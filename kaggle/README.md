# AI Factory ↔ Kaggle Wan 2.1 connection

This branch adds an approval-gated video job workflow. It is not production-ready until the owner secrets are configured and the full preview test passes.

## What is included

- Bot 001 can turn an explicit video-generation request into a pending Wan 2.1 job.
- The Video Jobs page provides a private owner sign-in, job queue, and approve/reject controls.
- Only signed-in owner sessions can read the private queue or approve/reject jobs.
- Kaggle can claim only approved jobs and only with the existing `KAGGLE_BRIDGE_TOKEN`.
- The Kaggle runner uses fixed local model paths and a strict allow-list. It never executes arbitrary shell commands or notebook code supplied by Bot 001.
- After generation, Kaggle submits up to three preview frames. Bot 001 inspects them and saves a diagnostic proposal for the owner to review.

## Required Cloudflare Worker secrets

Set these as Worker secrets in the Cloudflare dashboard for the environment being tested:

- `OWNER_PASSWORD`: a unique password with at least 20 characters.
- `OWNER_SESSION_SECRET`: a separate random secret with at least 32 characters.
- `KAGGLE_BRIDGE_TOKEN`: the existing Kaggle bridge secret must remain configured.

Do not put these values in GitHub, notebook source, browser storage, or chat. Do not send them to anyone. The owner password is entered into the sign-in form and is not stored in localStorage. Sessions use a signed, HttpOnly, Secure, SameSite=Strict cookie and expire after 12 hours.

## Kaggle runner setup

Use the SAME Kaggle notebook where the working Wan 2.1 setup and models already exist. The runner expects:

- `/kaggle/working/stable-diffusion.cpp/build/bin/sd-cli`
- `/kaggle/working/wan21/Wan2.1-T2V-1.3B-Q4_K_S.gguf`
- `/kaggle/working/wan21/wan_2.1_vae.safetensors`
- `/kaggle/working/wan21/umt5-xxl-encoder-Q4_K_M.gguf`

The Kaggle Secret named `KAGGLE_BRIDGE_TOKEN` must already exist. Run `kaggle/kaggle_worker.py` as a notebook cell (or load its contents into a cell). It checks for one approved job, generates it with the existing Wan 2.1 configuration, submits preview frames, and asks Bot 001 to analyze them.

The runner processes one job each time the cell is run. Kaggle must be active; a free Kaggle notebook is not a permanent always-on worker. Do not leave the GPU running just to poll an empty queue.

## Current limitations

- MP4 transfer and playback inside the factory website are not included yet. The runner keeps the generated MP4 in Kaggle and reports its path; it does send preview frames and diagnostics back to the factory. A private object-storage binding (such as Cloudflare R2) and upload/download routes are still required for in-site playback.
- Bot 001's repair suggestions are proposals only. It does not edit or execute notebook code.
- This branch is a preview build only. Do not merge or deploy to production until owner secrets are configured, preview testing succeeds, and the remaining MP4 storage step is completed.


## Private MP4 storage (optional until an R2 bucket is created)

The Worker now supports private video upload and owner-only playback through a Cloudflare R2 binding named `VIDEO_BUCKET`.

1. In the Cloudflare dashboard, open **R2 Object Storage** and create a private bucket named `ai-factory-videos`.
2. Open **Workers & Pages → ai-factory → Settings → Bindings**.
3. Add an **R2 bucket** binding with variable name `VIDEO_BUCKET` and select `ai-factory-videos`.
4. Add the binding to both the production Worker and the preview environment. Do not make the bucket public.
5. Save and allow the Worker preview to rebuild.

The Kaggle runner attempts to upload each generated MP4 to `POST /api/kaggle/jobs/:id/video`. Uploads are limited to 50 MB and require the existing Kaggle bearer token plus the matching worker-run ID. The owner-only dashboard can then play completed videos through `GET /api/jobs/:id/video`. If the R2 binding is absent, generation can still finish and the MP4 remains in the Kaggle session.

## Preview isolation warning

The current Wrangler preview configuration references the existing D1 database ID. Before exercising job creation, approval, or diagnostic endpoints on a preview URL, create a separate preview D1 database and point the `previews.d1_databases` binding at that preview database. Do not use the production database for feature-branch tests. The preview URL is not safe for end-to-end testing until this isolation is in place.

## First end-to-end test checklist

- Configure the two owner-authentication secrets in the preview Worker.
- Create and bind a separate preview D1 database.
- Create and bind the private R2 bucket to the preview Worker.
- Open the preview site, sign in, and confirm the queue is private.
- Ask Bot 001 to generate a short test video. Confirm the job appears as `pending_approval`.
- Confirm Kaggle cannot claim the job before approval.
- Approve the job in Video Jobs, then run the Kaggle runner cell once.
- Confirm the MP4 is uploaded, the job becomes `completed`, preview frames appear, and Bot 001's diagnostic proposal is visible.
- Confirm no proposed code change is applied automatically.
- Test rejection, invalid parameters, missing storage, and failed generation paths.
