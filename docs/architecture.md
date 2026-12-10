# Architecture

The browser calls the FastAPI service directly with JSON and streaming fetch. Deploy the frontend to Vercel and the backend to a separate HTTPS origin on Railway. Direct streaming avoids a second function timeout in the frontend tier.

- Chat embeds questions with all-MiniLM-L6-v2 (384 dimensions), searches Chroma, asks Ollama to select source IDs, and emits source excerpts over SSE. Only validated source markers can select text for the response.
- The calculator runs deterministic Python in a separate module and performs no retrieval or model calls.
- A Railway volume holds the production Chroma index and embedding cache. A separate Ollama service runs over private networking and holds the exact approved model on its own volume.
- History and preferences stay in browser storage. The backend contains no user account system or cross-device storage.
- Hosted chat defaults to disabled. Public operation requires a corpus whose excerpts may be redistributed, an accessible hosted Ollama instance, and the expected model digest.
- The API has a per-process admission budget and concurrent-stream limit for hosted calls. Keep a single worker and replica with the Chroma volume. Shared quotas or user-level quotas require a gateway or shared state.
