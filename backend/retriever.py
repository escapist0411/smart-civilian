"""
Retriever: searches Chroma for relevant chunks given a user query.
Uses intent detection for source balancing and better relevance ranking.
"""

import re
from threading import Lock
from config import settings
from langchain_chroma import Chroma
from embeddings import embedding_service


# Improved IS456 intent detection
_IS456_PATTERNS = re.compile(
    r"\b(is\s*456|clause\s*\d|section\s*\d|clause|"
    r"span[-\s]?to[-\s]?depth|reinforcement|cover|"
    r"effective\s+depth|bending\s+moment|shear|deflection|"
    r"one[-\s]?way\s+slab|two[-\s]?way\s+slab|flat\s+slab|"
    r"rcc\s+slab|concrete\s+grade|grade\s+of\s+concrete|"
    r"minimum\s+grade|m\d{2}|fe\s*\d{3}|limit\s+state)\b",
    re.IGNORECASE,
)

_DOCX_PATTERNS = re.compile(
    r"\b(history|historical|evolution|research|dataset|data\s+set|"
    r"origin|background|development|timeline|study|survey|"
    r"literature|review|past|ancient|traditional|introduced|"
    r"who\s+(invented|developed|created)|when\s+was|"
    r"case\s+study|example\s+data|reference\s+data)\b",
    re.IGNORECASE,
)


def _detect_intent(query: str) -> str:
    is456_hits = len(_IS456_PATTERNS.findall(query))
    docx_hits = len(_DOCX_PATTERNS.findall(query))

    if is456_hits > docx_hits:
        return "is456"
    if docx_hits > is456_hits:
        return "docx"
    return "balanced"


class Retriever:
    """Read an existing index only; never create collections during chat."""

    def __init__(self):
        from pathlib import Path
        from chromadb.config import Settings as ChromaSettings
        if not (Path(settings.CHROMA_PATH) / "chroma.sqlite3").is_file():
            raise RuntimeError("Existing Chroma database is missing")
        self.db = Chroma(
            collection_name=settings.CHROMA_COLLECTION,
            persist_directory=settings.CHROMA_PATH,
            embedding_function=embedding_service,
            client_settings=ChromaSettings(anonymized_telemetry=False),
            create_collection_if_not_exists=False,
        )

    def inspect(self):
        sample = self.db.get(limit=1, include=["embeddings", "metadatas"])
        embeddings = sample.get("embeddings")
        dimension = len(embeddings[0]) if embeddings is not None and len(embeddings) else None
        return {
            "collection": settings.CHROMA_COLLECTION,
            "count": self.db._collection.count(),
            "dimension": dimension,
        }

    def retrieve(self, query: str, top_k: int | None = None):
        return self.retrieve_balanced(query, top_k)

    def retrieve_balanced(self, query: str, top_k: int | None = None):
        k = settings.TOP_K if top_k is None else top_k
        if k < 1:
            raise ValueError("TOP_K must be positive")
        count = self.db._collection.count()
        if not count:
            return []
        # Search every source: new filenames and research labels remain discoverable.
        # Keep the original query to avoid diluting specific engineering terms.
        results = self.db.similarity_search_with_score(query, k=min(k * 6, count))
        intent = _detect_intent(query)
        stopwords = {"what", "which", "where", "when", "how", "the", "and", "for", "are", "does",
                     "with", "from", "that", "this", "explain", "requirements", "required", "cite",
                     "supporting", "versus", "provisions", "design", "slab", "slabs", "is", "456"}
        terms = set(re.findall(r"[a-z0-9]+", query.lower())) - stopwords
        terms = {t for t in terms if len(t) > 2}
        formatted = []
        seen = set()
        for doc, distance in results:
            distance = float(distance)
            if distance > settings.MAX_RETRIEVAL_DISTANCE:
                continue
            metadata = doc.metadata
            key = (metadata.get("source"), metadata.get("page"), doc.page_content)
            if key in seen or not doc.page_content.strip():
                continue
            seen.add(key)
            source = metadata.get("source", "Unknown")
            score = 1 / (1 + distance)
            # Small preference within semantic candidates, never an exclusion filter.
            is_code = bool(re.search(r"is\s*456", source, re.I))
            preference = 0.03 if ((intent == "is456" and is_code) or (intent == "docx" and not is_code)) else 0
            words = set(re.findall(r"[a-z0-9]+", doc.page_content.lower()))
            coverage = len(terms & words) / len(terms) if terms else 0
            formatted.append({
                "text": doc.page_content,
                "source": source,
                "page": metadata.get("page"),
                "file_name": metadata.get("file_name"),
                "chunk_index": metadata.get("chunk_index"),
                "clause": metadata.get("clause"),
                "distance": distance,
                "score": score,
                "ranking_score": score + preference + 0.12 * coverage,
            })
        formatted.sort(key=lambda c: (-c["ranking_score"], c["source"], c["page"] or 0, c["text"]))
        return formatted[:k]


_retriever_instance = None
_retriever_lock = Lock()


def get_retriever():
    global _retriever_instance
    with _retriever_lock:
        if _retriever_instance is None:
            _retriever_instance = Retriever()
    return _retriever_instance
