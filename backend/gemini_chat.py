"""Stateless hosted general chat. No retrieval, tools, or user-provided sources."""

import json
import logging
import re

import httpx

from errors import BackendError

logger = logging.getLogger(__name__)
MODEL = "gemini-3.5-flash-lite"
URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"
SYSTEM_INSTRUCTION = (
    "You are Smart Civilian's general AI assistant. Explain general concepts in plain English. "
    "You have no reference library. Do not quote, cite, or assert requirements from any standard, "
    "including IS 456. Do not provide source references, URLs, clause numbers, or code-compliance "
    "claims. For project-specific structural design, code interpretation, calculations for a "
    "real structure, or safety decisions, explain the limitation and direct the user to an "
    "authorized standard and a qualified structural engineer. The app's separate RCC calculator "
    "provides a deterministic educational worked example. Never claim your answers are verified."
)
REFERENCE = re.compile(
    r"https?://|www\.|\b(?:clauses?|sections?|tables?|figures?|pages?)\s*"
    r"(?:no\.?\s*)?\d+(?:\.\d+)*\b",
    re.IGNORECASE,
)


async def general_answer(message: str, key: str) -> dict:
    try:
        async with httpx.AsyncClient(timeout=20, trust_env=False) as client:
            response = await client.post(
                URL,
                headers={"x-goog-api-key": key.strip()},
                json={
                    "systemInstruction": {"parts": [{"text": SYSTEM_INSTRUCTION}]},
                    "contents": [{"role": "user", "parts": [{"text": message}]}],
                    "generationConfig": {"maxOutputTokens": 600, "thinkingConfig": {"thinkingLevel": "minimal"}},
                },
            )
            response.raise_for_status()
        candidates = response.json().get("candidates", [])
        candidate = next(iter(candidates), {})
        parts = candidate.get("content", {}).get("parts", [])
        answer = "".join(part.get("text", "") for part in parts if not part.get("thought")).strip()
    except httpx.HTTPStatusError as exc:
        status = exc.response.status_code
        logger.warning("Gemini request failed with HTTP %s", status)
        try:
            details = exc.response.json().get("error", {}).get("details", [])
            invalid_key = any(item.get("reason") in {"API_KEY_INVALID", "API_KEY_SERVICE_BLOCKED"} for item in details)
        except (ValueError, TypeError, AttributeError):
            invalid_key = False
        if invalid_key:
            raise BackendError("inference_credentials", "The AI provider rejected the deployment credential.", 503) from None
        if status == 429:
            raise BackendError("inference_quota", "The AI provider's request limit was reached. Try again later.", 429) from None
        raise BackendError("inference_unavailable", "The AI provider is unavailable. Try again later.", 503) from None
    except (httpx.RequestError, ValueError, TypeError, AttributeError):
        raise BackendError("inference_unavailable", "The AI provider is unavailable. Try again later.", 503) from None
    if not answer or candidate.get("finishReason") not in {"STOP", "MAX_TOKENS"}:
        raise BackendError("inference_no_answer", "The AI provider could not answer this request. Try rephrasing it.", 422)
    if REFERENCE.search(answer):
        raise BackendError("unverified_reference", "The response contained an unverified reference. Ask for a general explanation.", 422)
    return {"answer": answer, "sources": [], "answer_mode": "general", "visualization": None}


def general_events(result: dict):
    # Finish provider generation before returning text so failures remain HTTP errors
    # and the complete answer can be checked for unverified references.
    yield "data: " + json.dumps({"token": result["answer"]}) + "\n\n"
    yield "data: " + json.dumps({
        "done": True, "success": True, "answer_mode": result["answer_mode"],
        "sources": [], "visualization": None,
    }) + "\n\n"
