"""Vercel entrypoint for a calculator-only public deployment."""

import os

# This release has no model, corpus, or provider account. Do not let a project
# environment variable enable chat in this artifact.
os.environ["APP_ENV"] = "production"
os.environ["RAG_ENABLED"] = "false"
os.environ["LLM_PROVIDER"] = "disabled"
os.environ["PUBLIC_CORPUS_APPROVED"] = "false"

from application import app  # noqa: E402,F401
