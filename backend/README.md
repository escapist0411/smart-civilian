# SMART CIVILIAN backend

Educational civil-engineering research assistant using **FastAPI → SentenceTransformers → ChromaDB → Ollama**. LangChain's Chroma integration performs retrieval; its text splitter supports ingestion. The local model is `llama3:latest`. No paid service or Pinecone account is required.

**Answer mode is extractive:** Ollama selects relevant source IDs; the backend renders exact indexed passages with source/page labels. Live testing found unsupported paraphrases from the local model, so free-form synthesis is deliberately not published. Unsupported model output becomes an explicit evidence abstention.

This repository contains the backend. The frontend is in the sibling `smart_civilian` project. Phase 5 adds an educational deterministic slab calculator that runs separately from generated chat responses.

## Local data

Keep a separate copy of your authorized index and configuration. See the [local development guide](../docs/local-development.md) for setup.

## Setup

The current environment already has the required packages. No installation or upgrade is needed to run it.

For a new equivalent macOS arm64 / Python 3.14 environment:

```bash
python3 -m venv venv
venv/bin/python -m pip install -r requirements.txt -c requirements.lock.txt
venv/bin/python -m pip check
```

`requirements.txt` pins direct runtime dependencies; `requirements.lock.txt` records their installed transitive dependency closure. Other Python/platform combinations have not been verified. Pinecone and unused LangChain umbrella packages were removed from the requirements, not uninstalled from the existing environment.

For a NEW setup only, copy `.env.example` to `.env`. Never overwrite an existing `.env`. No API keys are needed for Ollama. Configuration reads the project-root `.env`; process environment variables override it.

The existing model must appear in `ollama list`, with Ollama running on `http://localhost:11434`. The embedding model must already exist in the Hugging Face cache. Runtime embedding loading is local-only: it will not silently download a model. For a new machine, obtain the documented model explicitly before startup:

```bash
venv/bin/python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('sentence-transformers/all-MiniLM-L6-v2')"
```

Transfer the existing `chroma_db/` and `data/is456.pdf` securely when moving machines. Do not run ingestion just to start the server.

## Configuration

| Variable | Default / purpose |
| --- | --- |
| `LLM_PROVIDER` | `ollama` |
| `OLLAMA_BASE_URL` | `http://localhost:11434` |
| `OLLAMA_MODEL` | `llama3:latest`; existing `llama3` also resolves to that model |
| `EMBEDDING_MODEL` | `sentence-transformers/all-MiniLM-L6-v2`, 384 dimensions |
| `CHROMA_PATH` | `chroma_db`, resolved relative to this project |
| `CHROMA_COLLECTION` | `smart_civilian`; chat requires it to exist |
| `PDF_PATH` | `data/is456.pdf`, resolved relative to this project |
| `PDF_SOURCE_LABEL` | Optional primary-document source label for future ingestion |
| `EXTRA_DOCUMENT_PATHS` | Optional comma-separated PDF/DOCX paths for future ingestion |
| `TOP_K` | `5`, maximum returned passages after deduplication |
| `MAX_RETRIEVAL_DISTANCE` | `1.1`, maximum squared-L2 distance; a heuristic, not confidence |
| `REQUEST_TIMEOUT` | `180` seconds for the complete chat operation |
| `FRONTEND_ORIGINS` | Localhost / 127.0.0.1 on ports 3000 and 3001 |
| `FRONTEND_ORIGIN_REGEX` | Optional trusted-origin pattern; empty by default |

Paths resolve from `config.py`, regardless of the terminal's directory. An absent database or collection is an error; chat will not silently create an empty replacement. The original optional Gemini adapter is retained but not live-tested or required for this MVP. Its failures now propagate as errors; local readiness is specifically for Ollama.

## Start

From this backend directory:

```bash
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 \
venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Interactive API documentation: <http://127.0.0.1:8000/docs>.

## API and frontend contract

### `GET /health`

HTTP 200 when the existing collection is nonempty, sampled stored dimension matches 384, and Ollama lists the configured model. Includes collection name/count/dimension and model availability. Returns 503 with `status: degraded` otherwise. This is a lightweight readiness check, not an embedding-inference or answer-quality test.

### `POST /api/chat/sync`

```bash
curl -s http://127.0.0.1:8000/api/chat/sync \
  -H 'Content-Type: application/json' \
  -d '{"message":"What minimum reinforcement is required for mild-steel and high-strength deformed bars in slabs?"}'
```

`POST /api/chat` with `"stream": false` returns the same JSON contract:

```json
{
  "answer": "[S1] IS 456:2000, PDF page 49:\n> Exact indexed passage...",
  "answer_mode": "extractive",
  "sources": [{
    "id": "S1",
    "source": "IS 456:2000",
    "page": 49,
    "page_kind": "pdf",
    "file_name": "is456.pdf",
    "chunk_index": 7,
    "clause": null,
    "text": "Full retrieved passage",
    "preview": "First 150 characters",
    "distance": 0.48,
    "score": 0.676,
    "ranking_score": 0.826
  }],
  "visualization": null
}
```

The numbers above illustrate the schema, not a promised search result. `page` is the **1-based PDF page**, which can differ from the printed page number. `clause` is null unless actual clause metadata exists; it is never invented. Clause identifiers can occur in the passage text. `score = 1/(1+distance)`; lower distance is better. Ranking adds small intent and query-term preferences. None of these values is a calibrated confidence score.

Messages must be strings of at most 4,000 characters. Blank messages return 400; invalid/missing/oversized input returns 422. Provider errors return 502, retrieval/configuration errors 503, and timeouts 504:

```json
{"detail":{"code":"provider_unavailable","message":"Ollama or the configured model is unavailable."}}
```

No acceptable passages produces a successful evidence-abstention answer with empty sources and null visualization, without calling the model.

### `POST /api/chat` — streaming by default

```bash
curl -N http://127.0.0.1:8000/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"message":"Explain deflection control in slabs.","stream":true}'
```

Use browser `fetch` with POST and consume its readable response body; native `EventSource` does not send this JSON POST. Buffer network chunks until a blank-line event delimiter (`\n\n`); a network chunk need not contain a complete event. Each event is an unnamed SSE `data:` JSON payload:

```text
data: {"token":"Answer text with [S1].\n"}

data: {"done":true,"success":true,"sources":[...],"visualization":null}

```

Ollama source selections are buffered into lines and validated before the server emits the selected full evidence passages, so updates are passage-sized rather than individual model tokens. Preserve newlines when concatenating `token` values. The last event supplies sources and visualization. Only a source marker that points to a retrieved passage is accepted. Its text and page label come directly from the index; arbitrary model prose is rejected. This prevents generated clause/value substitutions, but does not validate the source text or prove that it fully answers the question. Successful completion includes `answer_mode: "extractive"`.

On failure after streaming headers have been sent, HTTP remains 200 and the stream emits:

```text
data: {"error":{"code":"provider_unavailable","message":"Ollama or the configured model is unavailable."}}

data: {"done":true,"success":false,"sources":[],"visualization":null}

```

Show the error and discard/mark partial text as failed. Treat disconnect without a terminal `done` as an interrupted request, not success. Use `AbortController` for cancellation. A connected completed request gets exactly one terminal event; a disconnected client cannot be guaranteed delivery. Keep frontend timeouts longer than the backend's configured timeout.

### Illustrative visualization

The existing slab visualization schema remains available, with `illustrative: true`, `verified_design: false`, and `confidence: null`. Values are extracted from text, not calculated or validated. Missing dimensions use documented drawing defaults (5 m by 3.5 m, 150 mm thickness; a single span is drawn square); support/type choices are guesses. Display an **Illustration — not a verified design** label. Do not use this payload as a design calculator.

## Retrieval and data preservation

Retrieval searches all source labels, deduplicates passages, honors `TOP_K`, and preserves a small preference for IS 456 on code questions or other sources on research questions. It uses semantic distance plus exact query-term coverage. Errors propagate instead of being silently ignored. The current collection contains only IS 456:2000; research/history sources are not installed.

The current PDF has 127 text-bearing pages. The existing collection has 1,208 records and 384-dimensional embeddings. Phase 2 does not ingest, rebuild, update, or delete records.

`ingest.py` remains an explicit offline tool for future approved additions. It supports PDFs and DOCX paragraphs, but not OCR or DOCX tables. Its random IDs make repeated ingestion non-idempotent: rerunning it adds duplicate records. Back up and plan additions before invoking it; do not use it as a startup command.

## Verification

Offline regression tests use mocks and temporary paths and do not modify the real collection:

```bash
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 venv/bin/python -m unittest discover -s tests -v
venv/bin/python -m pip check
```

Live smoke checks require the running backend and local Ollama. Check health, JSON and SSE answers, source metadata, validation, and failure events. Do not equate successful imports or `/health` alone with successful RAG.

## Phase 2 verification results — 10 December 2026

- Backup verification succeeded before edits; source changes and secrets were preserved outside Git.
- Started the backend from `/tmp` with `--app-dir`; it used the project-root database and `.env`.
- Required library imports and `pip check` passed. Fifteen offline regression tests passed.
- All five representative retrieval topics returned passages. Leading PDF page / squared-L2 distance: slab provisions 54 / 0.7705; minimum reinforcement 49 / 0.4981; one-way versus two-way 40 / 0.8017; depth/cover 47 / 0.7049; deflection 40 / 0.7975. These are relevance observations, not answer-accuracy scores.
- Final live JSON requests covered reinforcement, one-way/two-way slabs, depth/cover, and slab provisions. Live SSE covered deflection; `/api/chat` JSON mode also passed. Returned quotations were compared with whitespace-normalized source text and matched exactly.
- Health returned 200; blank input returned 400; missing, non-string, and oversized input returned 422; allowed/disallowed CORS preflights returned 200/400.
- A temporary second server using a deliberately nonexistent Ollama model returned health 503, JSON 502, and SSE error followed by exactly one unsuccessful terminal event. That test server was stopped. Timeout, retrieval failure, and truncated provider streams were additionally tested offline with controlled mocks.
- Collection count stayed **1,208 → 1,208**. Document rows, metadata rows, queued embeddings, and vector index files matched the pre-edit backup. `.env` and the PDF matched their backup hashes. No ingestion or record mutation was performed.
- Initial free-form answers failed grounding review (incorrect qualifications and interpretation of numeric values). The final extractive mode avoids publishing those paraphrases; it is not a verified free-form tutoring or structural-design system.

## Troubleshooting and limitations

- `ModuleNotFoundError: langchain_chroma`: use `venv/bin/python`, not `.venv/bin/python` or system Python.
- Missing index: check `CHROMA_PATH` and `CHROMA_COLLECTION`; restore the preserved database rather than creating or rebuilding one.
- Embedding failure: verify the cached model and its 384-dimensional output. Runtime loading is offline.
- Missing model/provider: check `ollama list`, the Ollama process, URL, and model name. Do not change or remove the index.
- CORS failure: explicitly allow the frontend's exact origin; do not use a broad wildcard for credentialed access.
- Timeout: retry after checking model load and machine resources; `REQUEST_TIMEOUT` covers retrieval plus generation. A timed-out CPU retrieval thread can finish in the background, but makes no document writes.
- Broad questions may retrieve specialized or incomplete passages. Existing 400-character chunks can split conditions and tables; OCR text has defects. The distance cutoff is heuristic and cannot establish sufficient evidence by itself.
- Ollama selects evidence rather than publishing free-form explanations. Exact full-passage rendering prevents the incorrect paraphrases observed during testing, but the selected passage may still be incomplete or irrelevant. Human review of source passages remains necessary. Free-form explanations and step-by-step calculation synthesis are not verified features.
- Long, instruction-heavy wording can exceed the retrieval distance cutoff and trigger abstention even when a shorter question retrieves useful passages. Ask one focused engineering question at a time.
- The backend has no authentication, server-side chat history, or public deployment hardening. Bind locally for this MVP. The sibling frontend provides browser-local history and the calculator form.
- The installed Starlette test client emits a deprecation warning about `httpx`; the verified tests pass without adding another HTTP library.

## Phase 5 · Deterministic one-way slab calculator

`POST /api/calculator/slab` runs a standalone Python engine. It requires no LLM, embedding model, or vector store calls. It accepts a solid rectangular slab simply supported along two opposite line supports, uniformly distributed gravity load, normal-weight concrete (25 kN/m³), M20/M25 concrete, and Fe415 high-strength deformed bars. Effective span is supplied by the caller, with support geometry assessed separately. The implemented range limits span to 10 m and requires span at least five times overall depth. These are application scope limits. They do not establish one-way action or design applicability.

```bash
curl -sS http://127.0.0.1:8000/api/calculator/slab \
  -H 'Content-Type: application/json' \
  -d '{"span_m":3,"width_mm":1200,"depth_mm":150,"cover_mm":20,"main_diameter_mm":10,"distribution_diameter_mm":8,"concrete_grade":"M20","steel_grade":"Fe415","live_load_kn_m2":3,"finish_load_kn_m2":1}'
```

All fields shown above are required. Optional `main_spacing_mm` and `distribution_spacing_mm` override trial spacings for assessment. Invalid or missing fields, unsupported grades, and invalid bar geometry return HTTP 422. An in-scope submission can return HTTP 200 with failing individual checks. Results contain full-precision numerical values, equations, substitutions, units, assumptions, warnings, and reference identifiers linked to the top-level code references. The browser rounds values for display.

| Calculation | Basis |
| --- | --- |
| Effective depth and service loads | Main bars nearest underside, d = D − cover − φmain/2. Self-weight = 25D/1000 kN/m². Add finish and live load. |
| ULS strip actions | IS 456 §36.4.1 and Table 18, 1.5(DL + IL). Simple-span equilibrium gives wL²/8 and wL/2 per 1 m width. Entered width scales the summed moment and reaction. |
| Flexure | §38.1 and Annex G-1.1. Use the smaller root of the singly reinforced capacity equation, with the Fe415 xᵤ/d limit 0.48 and Annex G limiting moment. Over-limit sections get no calculated main-steel target. |
| Reinforcement | §26.5.2.1–2 gives 0.12% of gross section per direction and D/8 maximum diameter. Compare the main area to both minimum and flexural demand, and screen the neutral axis for the assessed steel. |
| Spacing and cover | §26.3.3(b) and Amendment 3 give min(3d, 300 mm) and min(5d, 300 mm). Suggested spacing rounds down to a 5 mm increment. Steel per metre = 1000πφ²/(4s). Assess the bar-diameter component of the clear gap and basic cover to the outermost bottom bar. |
| Shear ceiling screen | §40.1 and §40.2.3.1 with Table 20. Compare nominal stress using the idealized support reaction to 1.40 N/mm² (M20) or 1.55 N/mm² (M25). The geometry-dependent critical section and Table 19 concrete resistance remain unverified. |
| Deflection | Compute L/d. §23.2.1 gives a basic simply supported reference of 20. Modification factors, cracked stiffness, and time-dependent effects remain unverified. |

The PDF page references are one-based positions in the local source and can differ from its printed page numbers. The spacing rule uses Amendment 3 on PDF page 112, which changes the distribution cap to 300 mm. Durability and fire cover, aggregate requirements, anchorage, bearing, critical shear section and concrete shear resistance, and full serviceability are unverified. Continuous spans, other boundary conditions, point loads, openings, punching, two-way action, and lateral actions are excluded. Trial spacings and individual passes are educational outputs and do not establish overall design suitability.

### Numerical validation

Two benchmarks use the published [One-way slabs worked examples 1 and 3](https://indiaconcivilengineering.com/book/rcc-design/ch05-slabs-and-stairs/5-1-one-way-slabs/). The third uses a separate M25 hand-derived load and geometry calculation. Tests solve the forward Annex G equation using independent high-precision Decimal bisection to verify the analytical steel root. The published deflection and concrete shear examples are outside the validated feature set. The 25 kN/m³ load assumption also appears in the [IIT Kharagpur NPTEL one-way slabs lecture](https://archive.nptel.ac.in/content/storage2/courses/105105104/pdf/m8l18.pdf).

| Case | d (mm) | Factored load (kN/m²) | Moment (kN·m/m) | Reaction (kN/m) | Flexural steel (mm²/m) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Published M20 design, 3.6 m | 125 | 11.625 | 18.8325 | 20.925 | 451.0559 |
| Published M20 existing slab, 3 m | 100 | 9.1875 | 10.3359375 | 13.78125 | 305.6608 |
| Independent M25 case, 2.5 m | 149 | 7.5 | 5.859375 | 9.375 | 110.2722 |

The existing slab provides 251.3274 mm²/m, which clears the 150 mm²/m minimum but fails flexural demand. In the M25 case the 216 mm²/m minimum governs. Entering 310 mm distribution spacing fails the amended cap even though the area passes. Tests also cover both shear ceiling thresholds, flexural limit, spacing equality, invalid geometry, grade and unit bounds, numerical precision, and API validation.
