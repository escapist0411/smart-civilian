"""Hosted configuration and bounded request handling for one Uvicorn worker."""

import asyncio
import logging
import time
from collections import deque
from urllib.parse import urlsplit

from starlette.responses import JSONResponse

from config import Settings

logger = logging.getLogger(__name__)
CHAT_PATHS = {"/api/chat", "/api/chat/sync"}
CALCULATOR_PATH = "/api/calculator/slab"


def origins_for(config: Settings) -> list[str]:
    origins = [origin.strip() for origin in config.FRONTEND_ORIGINS.split(",") if origin.strip()]
    if config.APP_ENV not in {"local", "production"}:
        raise ValueError("APP_ENV must be local or production")
    if config.APP_ENV == "local":
        return origins
    if not origins or config.FRONTEND_ORIGIN_REGEX:
        raise ValueError("Production requires explicit HTTPS origins and no origin regex")
    for origin in origins:
        url = urlsplit(origin)
        if (
            url.scheme != "https" or not url.hostname or "." not in url.hostname
            or url.hostname.endswith((".localhost", ".local"))
            or url.hostname.startswith("127.") or url.username or url.password
            or url.path or url.query or url.fragment or "*" in origin
        ):
            raise ValueError("Production CORS values must be exact HTTPS origins without paths")
    if config.chat_enabled:
        upstream = urlsplit(config.OLLAMA_BASE_URL)
        if (
            not config.PUBLIC_CORPUS_APPROVED or config.LLM_PROVIDER != "ollama"
            or config.OLLAMA_MODEL != "llama3:latest"
            or upstream.scheme not in {"http", "https"} or not upstream.hostname
            or upstream.hostname in {"localhost", "127.0.0.1", "0.0.0.0", "::1"}
            or upstream.username or upstream.password
            or len(config.OLLAMA_EXPECTED_DIGEST) != 64
            or any(c not in "0123456789abcdef" for c in config.OLLAMA_EXPECTED_DIGEST)
        ):
            raise ValueError("Public chat requires an approved corpus and a hosted Ollama llama3:latest with expected digest")
    return origins


class RequestGuard:
    """Cap body size, admission rate, and concurrent streams before invoking routes.

    Budgets are per process and route group. Forwarded IP headers are deliberately
    ignored. Run one worker/replica, or enforce a shared budget at the edge.
    """

    def __init__(self, app, config: Settings):
        self.app = app
        self.config = config
        self.accepted = {"chat": deque(), "calculator": deque()}
        self.active_chats = 0

    async def __call__(self, scope, receive, send):
        path = scope.get("path", "").rstrip("/")
        if scope["type"] != "http" or scope.get("method") != "POST":
            return await self.app(scope, receive, send)
        if path not in CHAT_PATHS and path != CALCULATOR_PATH:
            return await self.app(scope, receive, send)

        async def reject(status, code, message, retry_after=None):
            headers = {"Retry-After": str(retry_after)} if retry_after is not None else {}
            if status in (429, 503):
                logger.info("request_rejected code=%s route=%s", code, path)
            await JSONResponse({"detail": {"code": code, "message": message}}, status_code=status,
                               headers=headers)(scope, receive, send)

        chat = path in CHAT_PATHS
        if chat and not (self.config.chat_enabled or self.config.hosted_chat_enabled):
            return await reject(503, "rag_disabled", "Chat is unavailable in this deployment. The slab calculator is available.")

        limited = self.config.APP_ENV == "production"
        if limited:
            times = self.accepted["chat" if chat else "calculator"]
            limit = self.config.CHAT_REQUESTS_PER_MINUTE if chat else self.config.CALCULATOR_REQUESTS_PER_MINUTE
            now = time.monotonic()
            while times and now - times[0] >= 60:
                times.popleft()
            if len(times) >= limit:
                return await reject(429, "rate_limited", "Request limit reached. Retry shortly.",
                                    max(1, 60 - int(now - times[0])))
            if chat and self.active_chats >= self.config.CHAT_CONCURRENCY:
                return await reject(429, "chat_busy", "Chat is busy. Retry shortly.", 5)
            times.append(now)
            if chat:
                self.active_chats += 1
        try:
            body = bytearray()
            try:
                async with asyncio.timeout(10):
                    while True:
                        event = await receive()
                        if event["type"] == "http.disconnect":
                            return
                        chunk = event.get("body", b"")
                        if len(body) + len(chunk) > 65536:
                            return await reject(413, "body_too_large", "Request body exceeds 64 KiB.")
                        body.extend(chunk)
                        if not event.get("more_body"):
                            break
            except TimeoutError:
                return await reject(408, "body_timeout", "Request body did not arrive in time.")

            async def replay():
                nonlocal body
                if body is not None:
                    message = {"type": "http.request", "body": bytes(body), "more_body": False}
                    body = None
                    return message
                return await receive()

            await self.app(scope, replay, send)
        finally:
            if limited and chat:
                self.active_chats -= 1
