"""
Embedding service using HuggingFace sentence-transformers.
Compatible with Chroma vector DB.
"""

import logging
from threading import Lock
from sentence_transformers import SentenceTransformer
from config import settings


class EmbeddingService:
    _instance = None
    _model = None
    _load_lock = Lock()

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def _load_model(self):
        with self._load_lock:
            if self._model is None:
                logging.getLogger(__name__).info("Loading embedding model")
                self._model = SentenceTransformer(settings.EMBEDDING_MODEL, local_files_only=True)
                if self._model.get_embedding_dimension() != settings.EMBEDDING_DIMENSION:
                    self._model = None
                    raise ValueError("Embedding model dimension does not match the index")
        return self._model

    def embed_text(self, text: str):
        model = self._load_model()
        embedding = model.encode(text, normalize_embeddings=True)
        return embedding.tolist()

    def embed_texts(self, texts: list[str]):
        model = self._load_model()
        embeddings = model.encode(
            texts,
            normalize_embeddings=True,
            show_progress_bar=True
        )
        return embeddings.tolist()

    # Chroma-compatible methods
    def embed_documents(self, texts):
        return self.embed_texts(texts)

    def embed_query(self, text):
        return self.embed_text(text)


embedding_service = EmbeddingService()
