"""
Document ingestion pipeline:
    1. Extract text from PDF (PyMuPDF) or DOCX (python-docx)
    2. Split into overlapping chunks
    3. Generate embeddings using HuggingFace
    4. Store into local Chroma vector DB
"""

import os
import uuid
from pathlib import Path

import fitz
from docx import Document as DocxDocument
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_chroma import Chroma

from config import settings
from embeddings import embedding_service


def resolve_source_label(file_path: str) -> str:
    file_stem = Path(file_path).stem
    normalized = file_stem.lower().replace(" ", "")
    if normalized.startswith("is456") or normalized.startswith("is.456.2000"):
        return "IS 456:2000"
    return file_stem


def extract_text_from_pdf(pdf_path: str, source_label: str) -> list[dict]:
    doc = fitz.open(pdf_path)
    pages = []

    for page_num in range(len(doc)):
        page = doc[page_num]
        text = page.get_text("text")

        if text.strip():
            pages.append(
                {
                    "text": text,
                    "metadata": {
                        "source": source_label,
                        "file_name": Path(pdf_path).name,
                        "page": page_num + 1,
                    },
                }
            )

    doc.close()
    print(f"Extracted text from {len(pages)} pages")
    return pages


def extract_text_from_docx(docx_path: str, source_label: str) -> list[dict]:
    doc = DocxDocument(docx_path)

    full_text = "\n".join(
        para.text for para in doc.paragraphs if para.text.strip()
    )

    if not full_text.strip():
        return []

    return [
        {
            "text": full_text,
            "metadata": {
                "source": source_label,
                "file_name": Path(docx_path).name,
                "page": 1,
            },
        }
    ]


def extract_text(file_path: str, source_label: str) -> list[dict]:
    ext = Path(file_path).suffix.lower()

    if ext == ".pdf":
        return extract_text_from_pdf(file_path, source_label)
    elif ext == ".docx":
        return extract_text_from_docx(file_path, source_label)
    else:
        raise ValueError(f"Unsupported file type: {ext}")


def chunk_pages(pages: list[dict]) -> list[dict]:
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=settings.CHUNK_SIZE,
        chunk_overlap=settings.CHUNK_OVERLAP,
        separators=["\n\n", "\n", ". ", " ", ""],
    )

    chunks = []

    for page in pages:
        page_chunks = splitter.split_text(page["text"])

        for i, chunk_text in enumerate(page_chunks):
            chunks.append(
                {
                    "text": chunk_text,
                    "metadata": {
                        **page["metadata"],
                        "chunk_index": i,
                    },
                }
            )

    print(f"Created {len(chunks)} chunks")
    return chunks


def init_chroma():
    print("Initializing Chroma DB...")
    db = Chroma(
        collection_name=settings.CHROMA_COLLECTION,
        persist_directory=settings.CHROMA_PATH,
        embedding_function=embedding_service
    )
    return db


def store_to_chroma(db, chunks: list[dict]):
    texts = [chunk["text"] for chunk in chunks]
    metadatas = [chunk["metadata"] for chunk in chunks]
    ids = [str(uuid.uuid4()) for _ in chunks]

    print("Storing chunks in Chroma...")
    db.add_texts(
        texts=texts,
        metadatas=metadatas,
        ids=ids
    )

    print(f"Stored {len(chunks)} chunks in Chroma")


def resolve_paths(script_dir: str) -> list[str]:
    paths = []

    primary = os.path.normpath(os.path.join(script_dir, settings.PDF_PATH))
    print("Looking for PDF at:", primary)

    if os.path.exists(primary):
        paths.append(primary)
    else:
        print(f"Warning: Primary document not found: {primary}")

    extra_paths = getattr(settings, "EXTRA_DOCUMENT_PATHS", "")

    if extra_paths and extra_paths.strip():
        for raw in extra_paths.split(","):
            p = raw.strip()
            if not p:
                continue

            resolved = os.path.normpath(os.path.join(script_dir, p))

            if os.path.exists(resolved):
                paths.append(resolved)
            else:
                print(f"Warning: Extra document not found: {resolved}")

    return paths


def ingest():
    print("RUNNING CHROMA INGEST FILE")
    print("Current file:", __file__)

    script_dir = os.path.dirname(os.path.abspath(__file__))
    paths = resolve_paths(script_dir)

    if not paths:
        raise FileNotFoundError(
            "No documents found. Check PDF_PATH and EXTRA_DOCUMENT_PATHS."
        )

    db = init_chroma()

    for file_path in paths:
        source_label = (settings.PDF_SOURCE_LABEL if file_path == settings.PDF_PATH else "") or resolve_source_label(file_path)

        print(f"\nIngesting: {file_path}")
        print(f"Source label: {source_label}")
        print("-" * 60)

        pages = extract_text(file_path, source_label)

        if not pages:
            print("No text extracted, skipping.")
            continue

        chunks = chunk_pages(pages)
        store_to_chroma(db, chunks)

    print("=" * 60)
    print(f"Ingestion complete! Processed {len(paths)} document(s).")


if __name__ == "__main__":
    ingest()
