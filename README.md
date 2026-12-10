# Smart Civilian

An educational civil engineering workspace with extractive document research and a deterministic one-way RCC slab calculator. The calculator shows inputs, substitutions, units, and individual checks. Its output does not certify a design.

| Directory | Contents |
| --- | --- |
| `frontend/` | Next.js App Router, React, TypeScript, Tailwind CSS, and Playwright |
| `backend/` | FastAPI, calculator, Chroma retrieval, SentenceTransformers, Ollama integration, and tests |
| `deploy/ollama/` | Private inference service for the existing Llama 3 model |
| `docs/` | [Architecture](docs/architecture.md), [local setup and tests](docs/local-development.md), [deployment and costs](docs/deployment.md), [variables](docs/environment.md), and [API](docs/api.md) |
| `.github/workflows/` | CI on pushes and pull requests |
| `scripts/` | Integration smoke check for a running release |

The repository contains application source. Use your authorized document corpus and model cache separately. The original projects and their local data remain separate from this repository.

## Quick start

Backend (macOS arm64, Python 3.14.5):

```sh
cd backend
python3.14 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt -c requirements.lock.txt
RAG_ENABLED=false .venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Frontend (Node 24 and npm):

```sh
cd frontend
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). This starts the calculator independently. For local research chat, follow the [local corpus and Ollama setup](docs/local-development.md).

## Engineering scope

Simply supported one-way solid slabs, uniform gravity loads, M20/M25 concrete, and Fe415 bars. Detailed deflection, concrete shear resistance, anchorage, exposure and fire cover, and aggregate clearance remain unverified. Individual check results do not establish overall IS 456 compliance. See the [calculator validation and references](backend/README.md).
