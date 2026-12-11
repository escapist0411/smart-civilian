# Architecture

The Next.js frontend calls FastAPI directly. Both layers can run on Vercel Hobby for the noncommercial calculator release. The frontend uses the assigned backend HTTPS origin and the API allows only the assigned frontend origin.

- The public artifact packages FastAPI, validation and request guarding, and the deterministic calculator. It enforces disabled chat and returns a structured 503 from both chat endpoints. There is no persistent state to recover.
- Locally, chat embeds questions with all-MiniLM-L6-v2, searches Chroma, asks Ollama to select source IDs, and emits only indexed excerpts selected by validated IDs over SSE.
- No local PDF, index, cache, or provider credentials are included in the hosted artifact. No other reference corpus has replaced IS 456.
- History and preferences stay in browser storage. The backend has no user account system or cross-device storage.
- The API uses in-memory, per-instance rate limits. Hosted concurrency and cold starts mean these are not account-wide quotas. Vercel Hobby quotas and the no-inference artifact bound hosted consumption without a paid gateway.

See [₹0 deployment and corpus policy](deployment.md).
