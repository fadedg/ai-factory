# AI Factory — Bot 001 creative and video workflow

This branch is a review build. It is not live until the owner reviews and merges the pull request and deploys it. Do not test preview endpoints against the production D1 database.

## What this branch adds

- Scheduled autonomous idea generation twice daily, saved into the website's creative pipeline.
- Optional official YouTube Data API research. Bot 001 can use public video titles, channel names, publish dates, views, likes, and comments as niche signals, while proposing original ideas rather than copying existing videos.
- A Video Studio pipeline where Bot 001 can develop a selected idea into an episode outline, complete narration script, scene-by-scene visual prompts, motion notes, sound design, title options, thumbnail concept, and YouTube description.
- A Project Progress page that separates working features, code awaiting review, blocked configuration, and work not yet built. It does not present speculative percentages as completed progress.
- Owner-only review decisions for completed Shorts packages. Approving a script records your decision; it does not start generation or publish anything.
- An approval-gated Wan 2.1 job queue and fixed Kaggle runner. Kaggle can claim only owner-approved jobs.
- Preview-frame diagnostics. Bot 001 can suggest fixes, but does not edit or execute notebook code.

## Required Cloudflare Worker secrets

Keep the existing secrets:

- `OWNER_PASSWORD`: at least 20 characters.
- `OWNER_SESSION_SECRET`: at least 32 characters.
- `KAGGLE_BRIDGE_TOKEN`: the existing Kaggle bridge token.\n- `GOOGLE_DRIVE_CLIENT_ID`: OAuth 2.0 client ID for the Google Cloud project.\n- `GOOGLE_DRIVE_CLIENT_SECRET`: matching OAuth 2.0 client secret.\n- `GOOGLE_DRIVE_REFRESH_TOKEN`: offline refresh token authorized for the `https://www.googleapis.com/auth/drive.file` scope.\n\nGoogle Drive secrets are used only by the Worker. The Kaggle notebook keeps only the existing `KAGGLE_BRIDGE_TOKEN`; it receives a short-lived resumable upload URL from the Worker and sends the MP4 directly to Google Drive. The Worker stores the private Drive file ID in D1 and proxies playback after owner authentication. Files are not made public or shared. Do not add R2 bindings, create an R2 bucket, or enter payment details.\n\nDo not put secret values in GitHub, notebook source, browser storage, or chat. Owner sessions use a signed, HttpOnly, Secure, SameSite=Strict cookie and expire after 12 hours.

## Optional YouTube research setup

YouTube research is optional. Without it, Bot 001 still generates ideas, but the website labels them as **not research-backed**.

To enable research using Google's official YouTube Data API:

1. Create or select a Google Cloud project.
2. Enable **YouTube Data API v3** for that project.
3. Create an API key and restrict it to the YouTube Data API.
4. In Cloudflare, open **Workers & Pages → ai-factory → Settings → Variables and Secrets**.
5. Add `YOUTUBE_API_KEY` as a Worker secret. Never commit the key to GitHub or put it in browser code.

The integration uses the official search and video-statistics endpoints. Google applies quota limits and API terms; keep the search volume modest. The scheduled cycle runs twice daily and uses one niche search per cycle. A user-triggered research run also consumes quota. No paid analytics provider, scraper, or R2 storage is required.

The available public statistics are not retention, click-through rate, revenue, or audience demographics. Bot 001 must not claim those metrics or treat view counts as proof of why a video succeeded. Research is used to identify topic and packaging patterns; the generated story, script, and visuals must remain original.

## Private Google Drive connection (setup required)\n\nThe Worker integration uses Google OAuth refresh tokens and the Drive API. In Google Cloud, configure an OAuth consent screen and an OAuth client, enable the Google Drive API, and authorize the `https://www.googleapis.com/auth/drive.file` scope with offline access. Store the resulting client ID, client secret, and refresh token as the three Cloudflare Worker secrets listed above. Never paste these values into GitHub, Kaggle notebook code, or ChatGPT. The Drive account should be the account where you want private generated videos stored. Do not enable public link sharing. The actual OAuth authorization and secret entry are intentionally a separate owner-controlled setup step; this code does not initiate consent or change Google account settings.\n\n## Existing Kaggle Wan 2.1 setup

Use the SAME Kaggle notebook where the working Wan 2.1 setup and models already exist. The runner expects:

- `/kaggle/working/stable-diffusion.cpp/build/bin/sd-cli`
- `/kaggle/working/wan21/Wan2.1-T2V-1.3B-Q4_K_S.gguf`
- `/kaggle/working/wan21/wan_2.1_vae.safetensors`
- `/kaggle/working/wan21/umt5-xxl-encoder-Q4_K_M.gguf`

The Kaggle Secret named `KAGGLE_BRIDGE_TOKEN` must already exist. Run `kaggle/kaggle_worker.py` as a notebook cell (or load its contents into a cell). It checks for one approved job, generates it with the existing Wan 2.1 configuration, submits preview frames, and asks Bot 001 to analyze them.

Kaggle must be active; a free Kaggle notebook is not a permanent always-on worker. Do not leave the GPU running just to poll an empty queue.

## Assemble scene clips into a vertical draft

After all approved scene jobs have completed in the SAME active Kaggle session, you can join their MP4s with the helper script:

```bash
python kaggle/assemble_short.py --clips \
  /kaggle/working/wan21/factory_jobs/SCENE_1_JOB_ID.mp4 \
  /kaggle/working/wan21/factory_jobs/SCENE_2_JOB_ID.mp4 \
  /kaggle/working/wan21/factory_jobs/SCENE_3_JOB_ID.mp4
```

Replace the example filenames with the actual job IDs, in story order. The script creates `/kaggle/working/wan21/factory_jobs/short_draft_vertical.mp4` at 720×1280 (9:16), using a blurred background behind each landscape clip. If you already have a narration audio file, add `--voiceover /path/to/narration.mp3`; the audio is padded to the end of the assembled video. The script does not synthesize narration, add music, create subtitles, or upload the finished draft.

With the current 17-frame, 8-FPS scene settings, each scene is only about 2.1 seconds. Three to five scenes therefore make a short visual assembly draft, not a finished 30–60 second Short. Longer scene generation and the full audio/editing workflow remain future work. Keep the original scene MP4s; the script does not modify them.

## Important production limitations

- The current Wan 2.1 runner produces very short landscape test clips (the existing tested setup is a 9-frame clip), not a finished vertical 30–60 second Short.
- Shorts production still needs vertical 9:16 generation, multi-scene orchestration, reliable scene generation, narration/voice, music and sound mixing, editing, subtitles, final MP4 export, and quality checks. This is the immediate production priority; 8–10 minute episodes are deferred until Shorts work reliably.
- Private Google Drive transfer and owner-only in-site playback are implemented in this review branch, but require the three Google Drive Worker secrets above before they can work. Kaggle uploads directly to Drive using a resumable session; the Worker does not buffer the MP4. The video player uses the authenticated Worker proxy and supports byte-range requests. This branch has not yet been merged or deployed, and no Drive credentials have been configured.
- YouTube publishing and channel-account integration are not implemented.
- Bot 001 is currently the only active robot. Other department agents are later work.

## Preview database isolation warning

The current Wrangler preview configuration references the existing D1 database ID. Before exercising any preview feature that reads or writes D1, create a separate preview D1 database and point the `previews.d1_databases` binding at that database. Do not run preview tests against production data.

## Review and test checklist

- Confirm the Worker secrets are configured in the intended environment.
- Confirm preview uses a separate D1 database before testing.
- If YouTube research is enabled, confirm the API key is stored as a Worker secret and restricted to YouTube Data API.
- Open Video Studio and load scheduled ideas.
- Generate a new idea batch. Confirm research-backed or not-research-backed status is labelled correctly and source links open the original videos.
- Develop one idea and inspect the outline, narration, scene prompts, and production notes.
- Sign in through Video Jobs and review the episode package. Confirm decisions are recorded without starting a production job.
- Confirm the video queue remains pending until owner approval.
- Confirm the Kaggle runner still uses the existing model files and fixed Wan 2.1 settings.
- Confirm diagnostics remain proposals only and no notebook code is automatically changed.
- Check that the Project Progress page accurately distinguishes live, review, blocked, and planned work.
