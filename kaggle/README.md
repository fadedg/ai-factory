# AI Factory — Bot 001 creative and video workflow

The `main` branch contains the current reviewable implementation. A GitHub commit does not by itself confirm that Cloudflare has deployed it; verify the Worker deployment before assuming new routes or UI changes are live. Do not test preview endpoints against the production D1 database.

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
- `KAGGLE_BRIDGE_TOKEN`: the existing Kaggle bridge token.

Do not put secret values in GitHub, notebook source, browser storage, or chat. Owner sessions use a signed, HttpOnly, Secure, SameSite=Strict cookie and expire after 12 hours.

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

## Existing Kaggle Wan 2.1 setup

Use the SAME Kaggle notebook where the working Wan 2.1 setup and models already exist. The runner expects:

- `/kaggle/working/stable-diffusion.cpp/build/bin/sd-cli`
- `/kaggle/working/wan21/Wan2.1-T2V-1.3B-Q4_K_S.gguf`
- `/kaggle/working/wan21/wan_2.1_vae.safetensors`
- `/kaggle/working/wan21/umt5-xxl-encoder-Q4_K_M.gguf`

The Kaggle Secret named `KAGGLE_BRIDGE_TOKEN` must already exist. Run `kaggle/kaggle_worker.py` as a notebook cell (or load its contents into a cell). It checks for one approved job, generates it with the existing Wan 2.1 configuration, submits preview frames, and asks Bot 001 to analyze them.

Kaggle must be active; a free Kaggle notebook is not a permanent always-on worker. Do not leave the GPU running just to poll an empty queue.

## Important production limitations

- The current Wan 2.1 runner produces very short landscape test clips (the existing tested setup is a 9-frame clip), not a finished vertical 30–60 second Short.
- A new multi-scene Shorts worker now connects approved scripts to 3–5 Wan scenes, free online English narration, script-timed captions, vertical FFmpeg assembly, and a completion report. This code has passed syntax checks but still needs a real Kaggle end-to-end run; visual and audio quality are not yet verified. 8–10 minute episodes remain deferred.
- Video storage is intentionally Kaggle-only. The finished MP4 stays in the active Kaggle session for the owner to download; the website stores only the job status and output path. No R2 bucket, paid storage, email-delivery service, or payment details are required or permitted for this project.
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


## New: vertical Shorts post-production assembler

The repository now includes `kaggle/assemble_short.py`. This is a real editing stage, not a video generator. It takes scene clips already generated in the Kaggle session and:

- normalizes every clip to vertical 9:16 (720×1280 or 1080×1920);
- joins the scenes in manifest order;
- adds a narration audio track;
- optionally mixes a background music file at a quieter level;
- optionally burns supplied SRT captions into the video;
- exports an H.264/AAC MP4 suitable for review as a Short.

It uses FFmpeg already available in the Kaggle environment; it does not require a paid API or upload the result anywhere.

### Input manifest

Create a folder for one episode, put the scene clips, narration, and optional SRT/music files in it, then create `manifest.json`:

```json
{
  "width": 720,
  "height": 1280,
  "fps": 30,
  "scenes": [
    { "file": "scene_01.mp4" },
    { "file": "scene_02.mp4" },
    { "file": "scene_03.mp4" }
  ],
  "narration_audio": "narration.wav",
  "captions_srt": "captions.srt",
  "music_audio": "music.mp3",
  "output": "finished_short.mp4"
}
```

Only `scenes` and `narration_audio` are required. Omit `captions_srt` or `music_audio` when those assets are not available. The script does not fabricate narration or captions: the audio and SRT must be supplied as real files.

Run in Kaggle:

```bash
python /kaggle/working/ai-factory/kaggle/assemble_short.py --manifest /kaggle/working/shorts/episode-001/manifest.json
```

The output is saved next to the manifest unless `output` specifies another relative path. Review the finished file before using it.

### Current boundary

This assembler completes the editing/export part once scene clips, narration, and optional captions exist. The live system still does not automatically create all those assets or orchestrate a multi-scene episode from an approved script. The existing Wan worker remains a manual, one-job-at-a-time runner and generates short landscape test clips. The next engineering step is to connect approved episode scene packages to multi-scene Kaggle generation, then add a free narration/caption path and return the finished MP4 to the owner-only review screen. Publishing remains separate and requires a future explicit owner approval.


## Multi-scene Shorts production (new)

The repository now has a separate, allow-listed production path for complete Shorts. It is intentionally separate from the legacy one-clip Wan queue.

### What the connected path does

1. Bot 001 develops an idea into a 3–5 scene package and a narration script.
2. You approve the script package in Video Studio.
3. Bot 001 prepares a `short_production` request.
4. You separately approve that production job in Video Jobs.
5. The Kaggle Shorts worker claims only approved `short_production` jobs.
6. Kaggle generates each scene with the existing local Wan 2.1 checkpoint.
7. It creates English narration using the free `gTTS` Python package (internet access is required), makes timed SRT captions from the script, and runs the FFmpeg assembler.
8. The worker checks that the final MP4 exists, is a vertical 720×1280 file, and has a plausible duration. It reports success or failure to the factory queue.

No job can publish to YouTube. The owner must review and publish manually.

### One-time Kaggle setup

Use the same Kaggle notebook where the Wan 2.1 model files and working `sd-cli` already exist. Turn **Internet** on in the notebook settings so GitHub and gTTS can be reached. In a new cell, run:

```bash
!git clone https://github.com/fadedg/ai-factory.git /kaggle/working/ai-factory
!pip -q install gTTS
!apt-get -qq update && apt-get -qq install -y ffmpeg
```

If the repository folder already exists, update it instead of cloning again:

```bash
!git -C /kaggle/working/ai-factory pull
!pip -q install gTTS
!apt-get -qq install -y ffmpeg
```

Confirm the Kaggle Secret `KAGGLE_BRIDGE_TOKEN` is configured. Do not paste the token into notebook code or chat.

### Run a production job

After approving a Short in Video Jobs, run this cell:

```bash
!python /kaggle/working/ai-factory/kaggle/shorts_worker.py
```

It processes one approved Short per run. Keep the Kaggle notebook session active until it finishes. Run the cell again to check for another approved Shorts job. Do not run the legacy `kaggle_worker.py` cell to process Shorts; that worker is reserved for the original single-clip Wan jobs.

The completed file is saved under:

```text
/kaggle/working/shorts/<job-id>/finished_short.mp4
```

To show a tap-to-download link in a following Kaggle notebook cell:

```python
from pathlib import Path
from IPython.display import FileLink, display

videos = sorted(Path("/kaggle/working/shorts").glob("*/finished_short.mp4"), key=lambda p: p.stat().st_mtime)
if videos:
    display(FileLink(str(videos[-1])))
else:
    print("No finished Short was found yet.")
```

The factory job queue receives the final status and output path only. The finished MP4 remains in the Kaggle session for the owner to download. The website does not upload, store, or stream video files. Do not add R2, another paid storage service, an email-delivery provider, or payment details.

### Important quality and reliability limits

- The existing Wan checkpoint is a landscape 832×480 model and emits a very short 17-frame clip per scene. The assembler center-crops to vertical, so scenes must keep the subject centered; this is a prototype pipeline and may lose detail or crop important objects.
- Each generated clip is slowed to the planned scene duration. Slow motion can look repetitive; review the MP4 before posting.
- gTTS uses an online Google text-to-speech endpoint. It is free to call without an API key but needs internet access and is not guaranteed to be available. The worker reports a failure rather than silently substituting a missing voice track.
- Captions are timed from the approved narration text, not transcribed from the final audio. Check synchronization and spelling.
- Background music and sound effects are not automatically added. Only add audio you own or are licensed to use.
- Kaggle free notebooks are not always-on. The owner starts the worker cell; the factory cannot wake a stopped Kaggle session.
- The current visual check validates file existence, duration, and export path. It is not yet a human-level story, visual continuity, copyright, or audio-quality review.
