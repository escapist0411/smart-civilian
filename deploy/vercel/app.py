"""Vercel entrypoint for a public calculator and optional general chat."""

import os

# Hosted general chat uses a server-side secret. Retrieval is always disabled.
os.environ["APP_ENV"] = "production"
os.environ["RAG_ENABLED"] = "false"
os.environ["HOSTED_GEMINI"] = "true"
os.environ["LLM_PROVIDER"] = "disabled"
os.environ["PUBLIC_CORPUS_APPROVED"] = "false"

from application import app  # noqa: E402,F401
