import os
from pathlib import Path
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent
load_dotenv(PROJECT_ROOT / ".env")


def project_path(value: str) -> str:
    return str((PROJECT_ROOT / Path(value).expanduser()).resolve())


def flag(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    if value.lower() not in {"true", "false"}:
        raise ValueError(f"{name} must be true or false")
    return value.lower() == "true"


def positive(name: str, default: int) -> int:
    value = int(os.getenv(name, str(default)))
    if value < 1:
        raise ValueError(f"{name} must be positive")
    return value


class Settings:
    APP_ENV = os.getenv("APP_ENV", "local").lower()
    RAG_ENABLED = flag("RAG_ENABLED", APP_ENV == "local")
    PUBLIC_CORPUS_APPROVED = flag("PUBLIC_CORPUS_APPROVED", False)
    OLLAMA_EXPECTED_DIGEST = os.getenv("OLLAMA_EXPECTED_DIGEST", "").lower()
    CHAT_REQUESTS_PER_MINUTE = positive("CHAT_REQUESTS_PER_MINUTE", 12)
    CALCULATOR_REQUESTS_PER_MINUTE = positive("CALCULATOR_REQUESTS_PER_MINUTE", 60)
    CHAT_CONCURRENCY = positive("CHAT_CONCURRENCY", 2)

    CHROMA_PATH: str = project_path(os.getenv("CHROMA_PATH", "chroma_db"))
    CHROMA_COLLECTION: str = os.getenv("CHROMA_COLLECTION", "smart_civilian")

    LLM_PROVIDER: str = os.getenv("LLM_PROVIDER", "ollama").lower()
    HOSTED_GEMINI = flag("HOSTED_GEMINI", False)
    HOSTED_GEMINI_KEY = os.getenv("GEMINI_API_KEY") or os.getenv("Gemini", "")

    @property
    def hosted_chat_enabled(self) -> bool:
        return self.APP_ENV == "production" and self.HOSTED_GEMINI and bool(self.HOSTED_GEMINI_KEY.strip())

    @property
    def chat_enabled(self) -> bool:
        return self.RAG_ENABLED and self.LLM_PROVIDER != "disabled"

    OLLAMA_BASE_URL: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    OLLAMA_MODEL: str = os.getenv("OLLAMA_MODEL", "llama3:latest")
    REQUEST_TIMEOUT: float = float(os.getenv("REQUEST_TIMEOUT", "180"))
    MAX_MESSAGE_LENGTH: int = 4000
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-1.5-flash")
    FRONTEND_ORIGINS: str = os.getenv(
        "FRONTEND_ORIGINS",
        "http://localhost:3000,http://localhost:3001,http://127.0.0.1:3000,http://127.0.0.1:3001",
    )
    FRONTEND_ORIGIN_REGEX: str = os.getenv("FRONTEND_ORIGIN_REGEX", "")

    EMBEDDING_MODEL: str = os.getenv(
        "EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2"
    )
    EMBEDDING_DIMENSION: int = 384  # all-MiniLM-L6-v2 outputs 384-d vectors

    PDF_PATH: str = project_path(os.getenv("PDF_PATH", "data/is456.pdf"))
    PDF_SOURCE_LABEL: str = os.getenv("PDF_SOURCE_LABEL", "")

    # Comma-separated list of additional document paths (PDF or DOCX) to ingest
    EXTRA_DOCUMENT_PATHS: str = os.getenv("EXTRA_DOCUMENT_PATHS", "")

    # Chunking (smaller chunks for engineering clauses/tables)
    CHUNK_SIZE: int = 400
    CHUNK_OVERLAP: int = 100

    # Retrieval
    TOP_K: int = int(os.getenv("TOP_K", "5"))
    # Squared L2 distance for normalized embeddings; heuristic, not confidence.
    MAX_RETRIEVAL_DISTANCE: float = float(os.getenv("MAX_RETRIEVAL_DISTANCE", "1.1"))


settings = Settings()
