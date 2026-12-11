# Environment variables

Configure the backend and frontend separately. See their `.env.example` files. Keep actual values out of Git.

| Backend key | Meaning |
| --- | --- |
| `APP_ENV` | `local` or `production`. Production enforces explicit HTTPS frontend origins, a per-instance request budget, and a public corpus gate. |
| `RAG_ENABLED` | Defaults on locally and off in production. The public calculator artifact forces false. |
| `PUBLIC_CORPUS_APPROVED` | Set true for a production corpus only after verifying permission to redistribute all text returned by chat. |
| `FRONTEND_ORIGINS` | Comma-separated exact origins. Include the production Vercel hostname, without a trailing slash. |
| `FRONTEND_ORIGIN_REGEX` | Optional local-only rule. Leave empty in production. |
| `LLM_PROVIDER`, `OLLAMA_MODEL` | The calculator profile forces `disabled`. Local mode defaults to `ollama` with `llama3:latest`. Set `disabled` to explicitly turn research off even when RAG is configured. |
| `OLLAMA_BASE_URL`, `OLLAMA_EXPECTED_DIGEST` | Private inference service URL, and full 64-character digest of the approved local manifest. Required when hosted chat is enabled. |
| `CHROMA_PATH`, `CHROMA_COLLECTION` | Existing Chroma directory and collection. The current hosted release has no Chroma storage. |
| `EMBEDDING_MODEL`, `HF_HOME` | Matching all-MiniLM-L6-v2 model and local cache path for the existing collection. |
| `TOP_K`, `MAX_RETRIEVAL_DISTANCE`, `REQUEST_TIMEOUT` | Retrieval limits and overall chat deadline. Default timeout 180 seconds. |
| `CHAT_REQUESTS_PER_MINUTE`, `CALCULATOR_REQUESTS_PER_MINUTE`, `CHAT_CONCURRENCY` | Default hosted budgets 12, 60, and 2 per process. |
| `PORT` | Supplied by the host. Defaults to 8000 in the container startup command. |

For Vercel, set `NEXT_PUBLIC_DEPLOYMENT_TARGET=hosted` and `NEXT_PUBLIC_API_BASE_URL` to the actual HTTPS backend origin. The build refuses a missing or local endpoint in hosted mode. Both variables appear in client code, so use an origin only, without credentials or tokens. The local default is `http://127.0.0.1:8000`.
