# Render a TAAFT edit bundle in Kaggle

This is the existing free post-production path for clips generated manually with TAAFT. AI Factory prepares the edit plan and a local ZIP; the Kaggle notebook uses FFmpeg to assemble the clips into a vertical MP4.

**No R2 bucket, paid storage, Resend account, email secret, or Worker bridge token is required for this direct-render workflow.** The private Kaggle Dataset is only a temporary input source. The finished MP4 stays in the Kaggle notebook session for you to review and download.

## 1. Prepare the edit bundle

In the AI Factory TAAFT Production Studio:

1. Import your downloaded TAAFT clips.
2. Add the episode brief.
3. Tap **Auto-edit my YouTube Short** to analyze the clips and build a first-cut proposal, or build the plan manually.
4. Review the scene order, trim points, narration, text, and sound design. Edit or exclude scenes if needed.
5. Approve the editing plan.
6. Tap **Export clips + edit plan (.zip)**. The ZIP is assembled on your device and is not uploaded by AI Factory.

The browser ZIP exporter currently limits the combined source clips and audio to 60 MB to reduce iPhone Safari memory pressure. If the export fails, use smaller clips or export the edit instructions separately.

## 2. Add the ZIP to a private Kaggle Dataset

1. Open Kaggle and create a **private** Dataset.
2. Upload the exported `*-clips-and-edit-plan.zip` file.
3. Keep the Dataset private.
4. Open the notebook at `kaggle/taaft_video_production.ipynb` in Kaggle and attach that private Dataset with **Add Input**.

The notebook expects exactly one matching ZIP in `/kaggle/input`.

## 3. Run the renderer

Run the notebook cells in order. It installs FFmpeg and the free `edge-tts` package, locates the ZIP, and runs `kaggle/taaft_ffmpeg_renderer.py`.

The renderer:
- trims and assembles the selected clips in the approved order;
- exports a 1080×1920, 30 FPS H.264 MP4;
- preserves source-clip audio;
- optionally generates narration from the approved scene script using the free online Edge TTS service;
- mixes owner-supplied music and sound-effect files when included in the ZIP;
- creates an SRT caption file and burns captions into the MP4 by default;
- checks the final video/audio streams and scans for long black frames, frozen frames, and extended audio silence.

If you want an offline render without generated narration, run the renderer with `--no-narration`. The original clip audio and captions remain available. Edge TTS requires Kaggle Internet access and sends the approved narration text to that free online service; it is not an offline voice model.

## 4. Review and download

The notebook previews the finished MP4 and prints the path to the MP4, SRT captions, and `render-report.json`. Download the MP4 from the Kaggle Files panel to your device.

## Safety and current limitations

- The ZIP is assembled locally in the browser. It is not uploaded to an AI Factory storage bucket.
- The private Kaggle Dataset is used only to provide the source clips to the notebook.
- The renderer validates ZIP paths, scene IDs, trim points, and output streams.
- Dissolve and match-cut requests are currently rendered as hard cuts and listed as warnings.
- Sound-design suggestions are not automatically synthesized. Supply sound-effect audio you own or are licensed to use.
- Captions are generated from the approved scene text, not transcribed from the final audio. Review timing and spelling.
- Automated checks cannot judge story quality, visual continuity, or copyright. Review the finished MP4 manually.
- Kaggle sessions are temporary. Download the finished MP4 before ending the session.
- This is a manual Kaggle render step, not a one-click render inside the website. The site does not store or publish the finished MP4.
