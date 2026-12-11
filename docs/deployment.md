# ₹0 hosted deployment

The supported public release uses **two projects in a personal Vercel Hobby workspace**: the Next.js frontend and a small FastAPI function serving the calculator and optional general AI chat. Use their included HTTPS subdomains. The API package disables retrieval and includes no corpus, vector database, inference SDK, model weights, or remote storage integration. The complete local app still uses the existing Ollama and Chroma stack.

## Provider decisions (11 December 2026)

| Option | Current limits and decision |
| --- | --- |
| [Vercel Hobby](https://vercel.com/docs/plans/hobby) | Free for personal, noncommercial use. No billing cycle or paid overages under Hobby. If the quota is exhausted, availability can be limited until reset. The [privacy policy](https://vercel.com/legal/privacy-policy) describes payment information for paid services. Use a personal Hobby workspace without a card or a trial. Personal Git repositories can be linked subject to [plan limits](https://vercel.com/docs/limits). |
| [Vercel FastAPI](https://vercel.com/docs/frameworks/backend/fastapi) | Python 3.14 is a [supported runtime](https://vercel.com/docs/functions/runtimes/python). The calculator fits a lightweight stateless function. Function quota and cold starts still apply. Local process limits renew when the function process is recycled and do not constitute a cross-instance quota. |
| [Hugging Face Spaces](https://huggingface.co/docs/hub/en/spaces-overview) | CPU Basic lists 2 vCPU, 16 GB RAM, 50 GB ephemeral disk, no hourly hardware charge, and idle sleep. Current docs require a paid personal or organization plan to create a normal Docker or Gradio compute Space. Static Spaces cannot serve FastAPI. No Space is needed for this release. |
| [Hugging Face Inference Providers](https://huggingface.co/docs/inference-providers/en/pricing) | The free monthly credit is US$0.10, subject to change. The service supports paid credit purchases. It is not part of this release. |
| [Cloudflare Workers AI Free](https://developers.cloudflare.com/workers-ai/platform/pricing/) | A possible future inference candidate with 10,000 neurons/day and hard failure at the free cap. Some models require payment. No account entitlement, model, content terms, or inference result has been verified for this project, so no key or provider is enabled. |
| [Groq Free](https://console.groq.com/docs/rate-limits) | Model-specific quotas, with the limits page reflecting the actual account entitlement. There is a paid upgrade path and no compatible model has been approved or tested for this release. |
| [Qdrant Cloud Free](https://qdrant.tech/documentation/cloud/getting-started/) | No credit card required, 1 GB RAM and 4 GB disk. [Inactivity policy](https://qdrant.tech/documentation/cloud/pricing-payments/) allows suspension after one week and deletion three weeks later. A future public corpus would need a reproducible re-seeding process. |
| [Hugging Face dataset repositories](https://huggingface.co/docs/hub/storage-limits) | Public storage is best-effort and intended for shareable assets. A small versioned approved dataset could support a future rebuild, but it is not a persistent disk. Skip buckets or add-ons with paid overage paths. |

Railway and the earlier hosted Ollama topology are outside the ₹0 release. Prior deployment source is retained for reference. Do not connect those services, use an AI Gateway, enter payment details, or enable paid upgrades.

## Deploy the calculator and frontend

1. Sign in using `npx --yes vercel login`. Verify that the selected personal workspace is **Hobby**, the use is noncommercial, and the setup requires no payment method or trial. Stop if eligible free hosting cannot be confirmed.
2. Create two free Hobby project shells, one for the API and one for the frontend. Read their assigned production subdomains from Vercel. Before deploying, set the API project's production `FRONTEND_ORIGINS` to the exact frontend HTTPS origin (no path or trailing slash). Avoid guessing aliases or allowing all Vercel preview domains.
3. Stage the allowlisted calculator artifact from the repository root and link it to the API project in the verified Hobby workspace. The Vercel Python deployment discovers `app.py` and installs the lean `requirements.txt`. Deploy the staged directory, not the full `backend/` tree.

   ```sh
   scratch="$(mktemp -d)"
   python3 scripts/package_vercel_api.py "$scratch/api"
   cd "$scratch/api"
   npx --yes vercel link
   npx --yes vercel deploy --dry
   npx --yes vercel deploy --prod
   ```

4. In the frontend project's production environment configure `NEXT_PUBLIC_DEPLOYMENT_TARGET=hosted` and `NEXT_PUBLIC_API_BASE_URL` to the API's actual HTTPS subdomain. Link the frontend project from `frontend/`, then use `npx --yes vercel deploy --prod`. A Git import can use `frontend/` as its root. Hosted builds reject a missing or local API origin.
5. Run the public checks from outside the app. In a real mobile and desktop browser, confirm the expected chat mode and calculate the worked case. Repeat after a fresh deployment or a cold function instance. In the calculator release the result is computed entirely from the request, so restart recovery needs no disk, data seed, paid storage, or keepalive.

   ```sh
   # Calculator-only deployments, without a hosted inference secret
   python3 scripts/smoke.py https://frontend.vercel.app https://api.vercel.app --calculator-only
   ```

An accountless Vercel deployment was attempted for the API, but the CLI required login for that attempt. A temporary project, even if available, expires and does not replace a durable Hobby release. [Vercel temporary deployment rules](https://vercel.com/docs/deployments/deploy-without-logging-in)

## Optional hosted general AI chat

Set the sensitive server-side Production variable `GEMINI_API_KEY` on the API project only. The deployment also accepts the exact legacy name `Gemini`. Use a Google AI Studio Free Tier project with no linked billing account, then redeploy the API. The endpoint uses Gemini 3.5 Flash-Lite and no paid tools. The calculator is independent of inference. Hosted questions are sent to Gemini, with no document retrieval and no verified references. The chat API retains both JSON and SSE response formats. The hosted SSE endpoint sends the complete answer as one token event after generation and reference checks. Google applies the project's free quota, which may affect availability.

## Public corpus and inference gate

The existing 1,208-record IS 456 Chroma collection remains local. A serialized index contains recoverable document text and must not be published as a substitute for the PDF. There is no data seed in the public calculator.

[Engineering Statics: Open and Interactive](https://engineeringstatics.org/preface.html) is a candidate for a separate general mechanics demonstration. Its CC BY-NC-SA 4.0 license requires attribution, noncommercial use and share-alike handling where applicable. Verify individual assets for exceptions. Its coverage includes equilibrium and internal forces, so label it as a distinct collection with no claim of IS 456 coverage.

Before enabling a public RAG demo, document approved sources and their licenses, verify a selected free model in an eligible hard-capped account, and use an isolated corpus. Persist an approved versioned source manifest and checksums. Restore on a fresh host from a revision-pinned dataset or rebuild an ephemeral index from those sources, and verify source labels, record count, model compatibility, retrieval quality, and citations across two cold starts. Do not provision hosted storage or turn on inference for the independent calculator release.
