"""
Smart Civilian — FastAPI Backend
RAG-powered API for IS 456:2000 slab design queries.
"""

import asyncio
import logging

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from calculator_api import router as calculator_router
from config import settings
from errors import BackendError
from gemini_chat import general_answer, general_events
from production import RequestGuard, origins_for
from ollama_runtime import verify_ollama_model

logger = logging.getLogger(__name__)

# Keep model, embedding, and vector dependencies outside the calculator boot path.
async def query_rag(message: str):
    from rag_chain import query_rag as run

    return await run(message)


def query_rag_stream(message: str):
    from rag_chain import query_rag_stream as stream

    return stream(message)


def get_retriever():
    from retriever import get_retriever as get

    return get()


app = FastAPI(
    title="Smart Civilian API",
    description="Deterministic slab calculator and chat",
    version="1.0.0",
)

app.include_router(calculator_router)

# CORS — allow local and deployed frontends
frontend_origins = origins_for(settings)
app.add_middleware(RequestGuard, config=settings)

app.add_middleware(
    CORSMiddleware,
    allow_origins=frontend_origins,
    allow_origin_regex=settings.FRONTEND_ORIGIN_REGEX or None,
    allow_credentials=settings.APP_ENV == "local",
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
    expose_headers=["Retry-After"],
)


class ChatRequest(BaseModel):
    message: str = Field(strict=True, max_length=settings.MAX_MESSAGE_LENGTH)
    stream: bool = True


class ChatResponse(BaseModel):
    answer: str
    sources: list[dict]
    visualization: dict | None = None
    answer_mode: str = "extractive"


@app.get("/live")
async def live():
    return {"status": "ok", "service": "smart-civilian-rag"}


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError):
    detail = [{"loc": e["loc"], "msg": e["msg"], "type": e["type"]} for e in exc.errors()]
    return JSONResponse({"detail": detail}, status_code=422)


@app.get("/health")
async def health():
    checks = {}
    if settings.hosted_chat_enabled:
        return {"status": "ok", "service": "smart-civilian-rag", "rag_enabled": False, "chat_mode": "general", "checks": checks}
    if not settings.chat_enabled:
        return {"status": "ok", "service": "smart-civilian-rag", "rag_enabled": False, "checks": checks}

    try:
        async with asyncio.timeout(10):
            checks["index"] = await asyncio.to_thread(lambda: get_retriever().inspect())
            if not checks["index"]["count"] or checks["index"]["dimension"] != settings.EMBEDDING_DIMENSION:
                raise ValueError("Index empty or incompatible")
            if settings.LLM_PROVIDER != "ollama":
                raise ValueError("Local readiness requires Ollama")
            async with httpx.AsyncClient(timeout=5, trust_env=False) as client:
                canonical = await verify_ollama_model(client)
            checks["ollama"] = {"available": True, "model": canonical}
        return {"status": "ok", "service": "smart-civilian-rag", "rag_enabled": True, "checks": checks}
    except Exception as exc:
        logger.warning("Readiness failed: %s", type(exc).__name__)
        return JSONResponse(status_code=503, content={
            "status": "degraded", "service": "smart-civilian-rag", "rag_enabled": True, "checks": checks,
            "detail": "Check the existing index and local Ollama model. Health does not run embedding inference.",
        })


@app.exception_handler(BackendError)
async def backend_error_handler(request: Request, exc: BackendError):
    logger.warning("Request failed: %s %s", request.url.path, exc.code)
    return JSONResponse(status_code=exc.status_code, content={
        "detail": {"code": exc.code, "message": exc.message},
    })


@app.post("/api/chat")
async def chat(req: ChatRequest):
    """
    Main chat endpoint.
    - If stream=True (default): returns Server-Sent Events
    - If stream=False: returns full JSON response
    """
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    if settings.hosted_chat_enabled:
        result = await general_answer(req.message, settings.HOSTED_GEMINI_KEY)
        if req.stream:
            return StreamingResponse(
                general_events(result), media_type="text/event-stream",
                headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
            )
        return ChatResponse(**result)

    if req.stream:
        return StreamingResponse(
            query_rag_stream(req.message),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )
    else:
        result = await query_rag(req.message)
        return ChatResponse(**result)


@app.post("/api/chat/sync")
async def chat_sync(req: ChatRequest):
    """Non-streaming chat endpoint — always returns full JSON."""
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    if settings.hosted_chat_enabled:
        return ChatResponse(**await general_answer(req.message, settings.HOSTED_GEMINI_KEY))

    result = await query_rag(req.message)
    return ChatResponse(**result)
