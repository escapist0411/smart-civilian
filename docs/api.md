# API

FastAPI exposes machine-readable OpenAPI at `/openapi.json` and interactive docs at `/docs`.

| Method and route | Contract |
| --- | --- |
| `GET /live` | Process liveness. |
| `GET /health` | Model and index readiness when chat is enabled. Returns `rag_enabled: false` when calculator-only mode is configured. |
| `POST /api/chat` | Send `{"message":"…","stream":true}` for SSE, or use false for JSON. |
| `POST /api/chat/sync` | JSON with `answer`, `answer_mode`, `sources`, and illustrative visualization metadata. |
| `POST /api/calculator/slab` | Deterministic engineering calculations with steps, units, assumptions, and individual statuses. See the [worked request](../backend/README.md#phase-5--deterministic-one-way-slab-calculator). |

SSE uses unnamed `data:` JSON events. Append `token` fragments and attach sources only after `done: true` and `success: true`. A failure event is followed by `done: true, success: false`. End of transport without successful completion is an interrupted answer. Interpret source scores as retrieval similarity.

HTTP responses include 400 for blank input, 408 for a stalled request body, 413 above 64 KiB, 422 for validation, 429 for budgets or concurrency, 502 for provider failure, 503 for disabled or unavailable chat, and 504 for chat timeout. Payloads avoid echoing invalid request bodies. The model endpoint is private and the backend accepts only approved production CORS origins. CORS controls browser access and does not authenticate API callers.
