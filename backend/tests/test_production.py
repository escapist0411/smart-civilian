"""Runtime security and compatibility checks, with no provider or index dependency."""

import unittest
import httpx

from errors import BackendError
from ollama_runtime import verify_ollama_model
from unittest.mock import patch

from fastapi.testclient import TestClient

from config import Settings, settings
from main import app
from production import origins_for


class ProductionTests(unittest.TestCase):
    def test_production_origin_and_rag_policy(self):
        config = Settings()
        config.APP_ENV = "production"
        config.RAG_ENABLED = False
        config.FRONTEND_ORIGINS = "https://workspace.example"
        config.FRONTEND_ORIGIN_REGEX = ""
        self.assertEqual(origins_for(config), ["https://workspace.example"])
        for origin in ("*", "http://workspace.example", "https://localhost", "https://workspace.example/path"):
            config.FRONTEND_ORIGINS = origin
            with self.subTest(origin=origin), self.assertRaises(ValueError):
                origins_for(config)
        config.FRONTEND_ORIGINS = "https://workspace.example"
        config.RAG_ENABLED = True
        config.PUBLIC_CORPUS_APPROVED = False
        with self.assertRaises(ValueError):
            origins_for(config)
        config.PUBLIC_CORPUS_APPROVED = True
        config.OLLAMA_BASE_URL = "http://ollama.railway.internal:11434"
        config.OLLAMA_EXPECTED_DIGEST = "a" * 64
        config.OLLAMA_MODEL = "llama3:latest"
        config.LLM_PROVIDER = "ollama"
        self.assertEqual(origins_for(config), ["https://workspace.example"])

    def test_disabled_chat_and_readiness_never_touch_retrieval(self):
        with patch.object(settings, "RAG_ENABLED", False), patch("main.get_retriever") as retriever, TestClient(app) as client:
            self.assertEqual(client.get("/live").status_code, 200)
            self.assertFalse(client.get("/health").json()["rag_enabled"])
            for path in ("/api/chat", "/api/chat/sync", "/api/chat/"):
                response = client.post(path, json={"message": "example"})
                self.assertEqual(response.status_code, 503)
                self.assertEqual(response.json()["detail"]["code"], "rag_disabled")
            retriever.assert_not_called()

    def test_general_chat_preserves_json_and_sse_without_retrieval(self):
        result = {"answer": "Example response", "sources": [], "answer_mode": "general", "visualization": None}
        with (
            patch.object(settings, "APP_ENV", "production"),
            patch.object(settings, "RAG_ENABLED", False),
            patch.object(settings, "HOSTED_GEMINI", True),
            patch.object(settings, "HOSTED_GEMINI_KEY", "test-key"),
            patch("main.get_retriever") as retriever,
            patch("main.general_answer", return_value=result) as answer,
            TestClient(app) as client,
        ):
            health = client.get("/health").json()
            self.assertFalse(health["rag_enabled"])
            self.assertEqual(health["chat_mode"], "general")
            self.assertEqual(client.post("/api/chat/sync", json={"message": "example"}).json(), result)
            self.assertEqual(client.post("/api/chat", json={"message": "example", "stream": False}).json(), result)
            stream = client.post("/api/chat", json={"message": "example"})
            self.assertIn("text/event-stream", stream.headers["content-type"])
            self.assertIn('"token": "Example response"', stream.text)
            self.assertIn('"answer_mode": "general"', stream.text)
            answer.assert_awaited_with("example", "test-key")
            retriever.assert_not_called()

    def test_massive_body_rejected_and_validation_input_not_echoed(self):
        with TestClient(app) as client:
            self.assertEqual(client.post("/api/chat", json={"message": "a" * 66000}).status_code, 413)
            rejected = client.post("/api/chat", json={"message": {"secret": "sensitive-test-value"}})
            self.assertEqual(rejected.status_code, 422)
            self.assertNotIn("sensitive-test-value", rejected.text)

    def test_production_budgets_ignore_untrusted_forwarded_headers(self):
        with patch.object(settings, "APP_ENV", "production"), patch.object(settings, "CALCULATOR_REQUESTS_PER_MINUTE", 2), TestClient(app) as client:
            for peer in ("192.0.2.2", "192.0.2.3"):
                self.assertEqual(client.post("/api/calculator/slab", json={}, headers={"X-Forwarded-For": peer}).status_code, 422)
            response = client.post("/api/calculator/slab", json={}, headers={"X-Forwarded-For": "192.0.2.9"})
            self.assertEqual(response.status_code, 429)
            self.assertIn("Retry-After", response.headers)


class ModelIdentityTests(unittest.IsolatedAsyncioTestCase):
    async def test_same_model_name_with_different_digest_is_rejected(self):
        def tags(_):
            return httpx.Response(200, json={"models": [{"name": "llama3:latest", "digest": "b" * 64}]})

        async with httpx.AsyncClient(transport=httpx.MockTransport(tags)) as client:
            with patch.object(settings, "OLLAMA_EXPECTED_DIGEST", "a" * 64):
                with self.assertRaises(BackendError):
                    await verify_ollama_model(client)
            with patch.object(settings, "OLLAMA_EXPECTED_DIGEST", "b" * 64):
                self.assertEqual(await verify_ollama_model(client), "llama3:latest")
