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
