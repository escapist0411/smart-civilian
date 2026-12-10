# Smart Civilian frontend

A local civil engineering research workspace built with Next.js App Router, React, TypeScript, Tailwind CSS, Motion for React, and Lucide React. npm pins dependencies in `package-lock.json`. The verified environment uses Node 26.5.0 and npm 11.17.0.

| Location | Purpose |
| --- | --- |
| `app/` | Chat, reference library, deterministic slab calculator, settings, and error pages |
| `components/` | Responsive navigation, chat composer and messages, source cards, dialogs |
| `hooks/` | Conversation and theme state, cancellation, and readiness polling |
| `lib/` | Typed API, streaming decoder, source formatting, and storage |
| `tests/` | Chrome browser scenarios and stream/storage tests |

## Run locally

Start the existing FastAPI service and its local Ollama model first. Confirm `http://127.0.0.1:8000/health` reports `ok`. The backend uses the existing `smart_civilian` collection and `llama3:latest`.

```bash
cd frontend
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The frontend binds to loopback. For a different trusted API origin, copy `.env.example` to `.env.local`, set `NEXT_PUBLIC_API_BASE_URL`, and restart or rebuild Next.js. It defaults to `http://127.0.0.1:8000`. The backend must allow the exact frontend origin in CORS. Variables prefixed with `NEXT_PUBLIC_` are visible in the browser and must contain no credentials.

```bash
npm run typecheck
npm run lint
npm run build
npm run start
```

Use either the development server or the production server on port 3000.

## Chat and sources

The browser posts the current question to `/api/chat` with streaming enabled. A UTF-8 decoder and SSE parser incrementally handle split frames, CRLF line endings, and multiple frames per read. An answer is completed only after `done: true`, `success: true`, and `answer_mode: "extractive"`. The final event supplies the sources for that answer. Failure, timeout, cancellation, and incomplete streams discard partial text and preserve the question for retry. The client waits up to 210 seconds, which exceeds the backend default of 180 seconds.

The app renders backend excerpts as text and labels each source with available page and clause metadata. A personalized PDF distribution footer is omitted from displayed and saved excerpts. Retrieval distance and score describe similarity. Clause fields are shown only when supplied. The static library entry reflects the audited IS 456:2000 collection. Indexed excerpts can contain OCR defects and may omit surrounding qualifications. The calculator uses a separate deterministic backend endpoint.

Enter sends a question, Shift + Enter inserts a line, Ctrl/⌘ + K starts a new conversation, and Escape stops generation. The sidebar supports switching, renaming, and deleting conversations.

## Browser storage and limitations

History, source excerpts, and theme preference use browser localStorage. They are scoped to this browser and origin. History retains up to 50 recent conversations and 200 messages per conversation. The API receives each question independently, so local history does not provide conversational context to the model. There is no account, upload feature, or cross-device sync. Readiness polls every 30 seconds and reports index and model availability. It cannot verify the completeness of an answer.

## Testing

With both services running and Google Chrome installed, run `npm test`. The suite sends a real browser RAG request and checks streaming, source cards, copying, saved history, themes, the library, calculator, and mobile navigation. Controlled failure scenarios cover interrupted connections, rejected responses, cancellation, and retry. Parser tests cover split UTF-8, message framing, timeouts, and incomplete answers.


## RCC slab calculator

Open `/calculator`. Enter the effective span (determined from the supports), transverse slab width, thickness, cover, bar sizes, material grades, and live and finish loads. The optional spacing fields assess an entered layout. Use **Load worked example** to fill the form with example inputs. Results include the equations, numerical substitutions, trial bar spacings, individual statuses, and PDF page references. The form clears stale results when inputs change.

The form posts to `POST /api/calculator/slab` on the configured API origin. Validation errors return HTTP 422. The response assesses a simply supported, one-way solid slab under uniformly distributed gravity loading, with normal-weight M20 or M25 concrete and Fe415 steel. Full concrete shear resistance, deflection, anchorage, exposure, fire and aggregate clearance remain unverified. Use the calculation as an educational assessment. The backend README documents the full formulas and numerical benchmarks.
