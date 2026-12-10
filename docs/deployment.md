# Hosted deployment

Selected topology: Vercel frontend, Railway HTTPS FastAPI service, Chroma on a Railway volume, and Ollama on a separate private Railway service. The GitHub workflow runs tests and builds only. Enable provider deployments after explicitly connecting and approving hosting.

## Release sequence

1. Confirm corpus permissions and approve the hosting budget. Indexed text is recoverable from Chroma and is subject to the same restrictions as the original document. Store neither the original personalized IS 456 PDF nor its index in Git, a public bucket, or a public app without redistribution rights. Keep public chat disabled while permission is unresolved. A new authorized corpus is the default public route.
2. In Railway, connect the private monorepo and select `backend` as the root. Set Railway config path to `/backend/railway.toml` if required from the repository root. Create one replica and generate the HTTPS service domain. Set `APP_ENV=production`, `RAG_ENABLED=false`, and `FRONTEND_ORIGINS` to the anticipated exact Vercel HTTPS origin. `/live` is the process check. A calculator-only service needs no corpus or model.
3. In Vercel, import the private repo under an eligible account, choose Next.js and set the project root to `frontend`. Configure the public HTTPS backend origin and hosted mode before building. Apply the final Vercel origin to Railway, then verify preflight and calculator requests from the browser. Keep unrelated preview origins out of the production allowlist.
4. For full chat, attach an API volume at `/var/lib/smart-civilian` and set `CHROMA_PATH=/var/lib/smart-civilian/chroma`. Prepare the all-MiniLM-L6-v2 cache at `HF_HOME=/var/lib/smart-civilian/hf`. Provision through a private maintenance workflow, using the same dependencies. With no concurrent DB writers, transfer a consistent authorized Chroma snapshot in full, including SQLite and vector index files, or explicitly ingest an authorized replacement into an empty directory. Record the expected source labels, record count, and embedding model. An approved copy of the original collection must have 1,208 records and dimension 384. A replacement corpus has its own expected count.
5. Create a **private** Railway service using root `deploy/ollama`. Attach a volume at `/models` sized for the existing 4.7 GB manifest plus headroom. The image fetches the existing `llama3:latest` tag only if missing and rejects a different manifest. If the tag changes, seed the exact authorized local manifest and blobs through private transfer. Independently compare the full digest returned by Ollama's `/api/tags` against the local original. Configure FastAPI with the internal Ollama URL, full digest, and approved corpus settings. Open no public port on the inference service. Enable hosted chat only after the corpus review.
6. Run the smoke check below from a separate machine and run a real browser question. Confirm correct source metadata, SSE completion, an interrupted or unavailable service error followed by recovery, and a calculator result. Restart the API with its same volume and rerun the smoke check. Only then declare the public release deployed and verified.

```sh
python3 scripts/smoke.py https://frontend.example https://api.example --expect-count 1208
```

For an approved replacement corpus, give its verified count and a focused question it supports. The script intentionally fails when chat is disabled or a usable source is missing. A calculator-only preview is not a verified RAG release.

## Cost and alternatives

- [Vercel Hobby](https://vercel.com/docs/plans/hobby) is free for eligible personal, noncommercial use. A paid workspace or a different deployment policy requires separate approval.
- [Railway Free](https://docs.railway.com/pricing/free-plan) caps RAM and volume at 0.5 GB per service. That does not fit the existing Llama 3 model. [Railway Hobby and usage rates](https://docs.railway.com/pricing/plans) start at a $5 monthly minimum with usage credits. As an illustrative budget, 6 GB aggregate RAM used continuously, 0.5 average vCPU, and 8 GB volume usage total about **US$71.20/month** before egress and taxes. Actual resident memory, CPU, and model duty cycle must be measured. Use a soft and hard spending limit and budget for CPU latency. No paid resources were provisioned.
- [Render Free](https://render.com/docs/free) lacks a persistent disk and is unsuitable for this architecture. A fixed-price VM or paid disk-backed host is an alternative if Railway proves too expensive.
- Hosted inference APIs can reduce idle model costs, but generally offer a different model, quantization, or service contract. Keep the existing local Llama 3 identity. Any replacement needs explicit approval, pricing review, permission to send excerpts to that provider, and extractive regression testing.
