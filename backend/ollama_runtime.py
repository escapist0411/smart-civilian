"""Readiness and model identity for the existing Ollama provider."""

import httpx

from config import settings
from errors import BackendError


async def verify_ollama_model(client: httpx.AsyncClient) -> str:
    response = await client.get(f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/tags")
    response.raise_for_status()
    model = settings.OLLAMA_MODEL
    canonical = model if ":" in model else f"{model}:latest"
    for candidate in response.json().get("models", []):
        if candidate.get("name") == canonical:
            if not settings.OLLAMA_EXPECTED_DIGEST or candidate.get("digest") == settings.OLLAMA_EXPECTED_DIGEST:
                return canonical
            break
    raise BackendError("model_identity_mismatch", "The configured Ollama model is missing or its identity changed.", 502)
