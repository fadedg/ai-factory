# Render a TAAFT edit bundle in Kaggle

This is the first rendering milestone for the AI Factory. It assembles the clips in the owner-approved edit plan into a picture-only MP4. It does **not** generate narration, mix music or sound effects, create captions, visually inspect footage, upload the result, or publish it.

## 1. Prepare the bundle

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
```

## 4. Render

Replace the example ZIP path with the exact path printed in step 2:

```bash
!python /kaggle/working/ai-factory/kaggle/taaft_ffmpeg_renderer.py "/kaggle/input/YOUR-PRIVATE-DATASET/your-clips-and-edit-plan.zip"
```

The output folder is:

- MP4: `/kaggle/working/ai_factory_render/`
- Report: `/kaggle/working/ai_factory_render/render-report.json`

The renderer creates a 30 FPS H.264 MP4 in the approved 9:16 or 16:9 format. It supports hard cuts and fade-to/from-black. Dissolve and match-cut requests are currently rendered as hard cuts and listed as warnings in the report. Source audio is intentionally omitted in this first milestone.

## 5. Download the result

Use Kaggle's notebook output/file panel to download the MP4 from `/kaggle/working/ai_factory_render/`. Save the render report too.

## Safety and limitations

- The script checks ZIP paths, rejects path traversal and special files, limits archive size, and validates scene IDs and trim points.
- It only processes the clip paths named in the approved edit package.
- It does not run commands supplied by the ZIP.
- The renderer runs only when you manually start the notebook cell; approving an edit plan in the factory does not start rendering.
- Kaggle sessions are temporary and may stop. Download important outputs before ending the session.
- This is an early renderer. Test with a small bundle first. No iPhone-to-Kaggle end-to-end test has been completed yet.
