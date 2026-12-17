# Render a TAAFT edit bundle in Kaggle

The renderer assembles the owner-approved clips into an MP4, preserves source-clip audio, generates narration from the approved scene script using the free online Edge TTS service, creates an SRT caption file and burns captions into the MP4. Optional background music and per-scene sound effects can be supplied in the factory ZIP; use only audio you created or are licensed to use. It does not synthesize sound effects, perform semantic visual review, upload the result, or publish it.

A ready-to-run Kaggle notebook is included at `kaggle/taaft_video_editor.ipynb`. Use that notebook as the starting point; it installs the renderer dependencies, locates your attached ZIP, runs the render, and previews the output.\n\n## 1. Prepare the bundle

In the AI Factory Video Studio:

1. Import your TAAFT clips.
2. Describe what is visibly happening in each clip.
3. Generate and review the AI editing proposal.
4. Reorder or exclude scenes as needed.
5. Approve the plan.
6. Choose **Export clips + edit plan (.zip)**.

The ZIP is assembled on your device. This renderer accepts bundles up to 300 MB, but the factory's current browser ZIP exporter has a stricter 60 MB source-clip limit to reduce iPhone Safari memory pressure.

## 2. Make the ZIP available to a Kaggle notebook

Upload the ZIP as a **private Kaggle Dataset**, then attach that dataset to a Kaggle Notebook using the notebook's Add Input control. Keep the dataset private; it contains your original video clips.

In a notebook cell, locate the ZIP:

```python
from pathlib import Path
zips = list(Path("/kaggle/input").rglob("*-clips-and-edit-plan.zip"))
print("\n".join(str(path) for path in zips) if zips else "ZIP not found")
```

If no ZIP is listed, check that the private dataset is attached to this notebook.

## 3. Get the renderer

Run this in a notebook cell:

```bash
!git clone --depth 1 --branch feature/taaft-manual-handoff https://github.com/fadedg/ai-factory.git /kaggle/working/ai-factory
!apt-get -qq update && apt-get -qq install -y ffmpeg
!pip -q install edge-tts
```

## 4. Render

Replace the example ZIP path with the exact path printed in step 2:

```bash
!python /kaggle/working/ai-factory/kaggle/taaft_ffmpeg_renderer.py "/kaggle/input/YOUR-PRIVATE-DATASET/your-clips-and-edit-plan.zip"
```

The output folder is:

- MP4: `/kaggle/working/ai_factory_render/`
- Report: `/kaggle/working/ai_factory_render/render-report.json`

The renderer creates a 30 FPS H.264 MP4 in the approved 9:16 or 16:9 format. It retains source audio, mixes generated scene narration over it, optionally mixes your supplied per-scene sound effects, and mixes background music at a reduced level. It creates `captions.srt` and burns captions into the MP4 by default. Use `--no-narration` for an offline render without generated voice, or `--no-burn-captions` to keep captions as a sidecar only. Edge TTS requires Kaggle notebook internet access; it is a free online service, not an offline model. The narration text is sent to that external TTS service to synthesize speech. Dissolve and match-cut requests are currently rendered as hard cuts and listed as warnings in the report. Sound-design suggestions remain editorial notes and are not synthesized as effects.

## 5. Download the result

Use Kaggle's notebook output/file panel to download the MP4 from `/kaggle/working/ai_factory_render/`. Save the render report too.

## Safety and limitations

- The script checks ZIP paths, rejects path traversal and special files, limits archive size, and validates scene IDs and trim points.
- It only processes the clip paths named in the approved edit package.
- It does not run commands supplied by the ZIP. Narration text is treated as text, not executable instructions.
- FFprobe verifies that the final MP4 has both video and audio streams and checks the rendered duration. FFmpeg also scans for long black frames, frozen-picture segments and extended audio silence. These are technical warnings, not semantic visual review.
- The renderer runs only when you manually start the notebook cell; approving an edit plan in the factory does not start rendering.
- Kaggle sessions are temporary and may stop. Download important outputs before ending the session.
- Test with a small bundle first. Generated voice requires Kaggle internet access and `edge-tts`; source audio and captions can still be rendered with `--no-narration`.
