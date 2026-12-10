# Local development

Use Python 3.14.5 and Node 24 (also verified with Node 26). From the repository root:

```sh
cd backend
python3.14 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt -c requirements.lock.txt
.venv/bin/python -m pip check
.venv/bin/python -m unittest discover -s tests -v
```

The constraints above target macOS arm64. On Linux x86-64 install `requirements.linux.txt` instead. It uses CPU PyTorch and pins the versions used by CI.

For local calculator-only mode use `RAG_ENABLED=false`. For local research mode, use a private working copy of your authorized Chroma index at `backend/chroma_db` or set `CHROMA_PATH`. Keep originals and backups separate from the running copy. Place the matching embedding model in the Hugging Face cache and start Ollama with `llama3:latest`. Chat runtime loads the embedding model offline and will not create a missing collection. A new authorized source can be indexed explicitly with the documented `ingest.py` flow on a new database. Never ingest into the original collection merely to start the application.

```sh
# From backend/ with an authorized local corpus and model:
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 \
  .venv/bin/python -B -m uvicorn main:app --host 127.0.0.1 --port 8000

# From frontend/ in another terminal:
npm ci
npm run dev
```

Run `npm run typecheck && npm run lint && npm run build` from `frontend/`. With both services running and Chrome installed, run `npm test` for live browser checks. CI starts FastAPI in calculator-only mode and sets `REFERENCE_FIXTURE=1` to supply synthetic browser responses for the chat success case. CI tests the live calculator and exercises SSE framing and error paths without distributing the IS 456 PDF. Live RAG testing requires an authorized corpus and Ollama.
