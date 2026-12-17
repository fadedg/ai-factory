#!/usr/bin/env python3
"""Assemble approved scene clips into a vertical YouTube Short.

This is the post-production stage for the AI Factory Kaggle workflow. It does
not generate footage, publish videos, or contact external services. It accepts
a local manifest, normalizes each scene to 9:16, joins scenes, mixes narration
(and optional music), burns supplied SRT captions, and exports an MP4.

Example:
  python /kaggle/working/ai-factory/kaggle/assemble_short.py \
      --manifest /kaggle/working/shorts/job-123/manifest.json
"""
import argparse
import json
import shutil
import subprocess
import tempfile
from pathlib import Path


def run(command):
    subprocess.run(command, check=True)


def ffmpeg_path():
    path = shutil.which("ffmpeg")
    if not path:
        raise RuntimeError("ffmpeg is required. Install it in the Kaggle notebook first.")
    return path


def probe_duration(path, ffmpeg):
    ffprobe = shutil.which("ffprobe")
    if not ffprobe:
        raise RuntimeError("ffprobe is required alongside ffmpeg.")
    result = subprocess.run(
        [ffprobe, "-v", "error", "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        check=True, capture_output=True, text=True
    )
    duration = float(result.stdout.strip())
    if duration <= 0:
        raise ValueError(f"Could not determine clip duration: {path}")
    return duration


def escape_filter_path(path):
    # ffmpeg filter argument escaping (colon, quote, backslash, comma, brackets).
    value = str(path.resolve()).replace("\\", "\\\\")
    for char in (":", "'", ",", "[", "]"):
        value = value.replace(char, "\\" + char)
    return value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True, help="Path to manifest.json")
    args = parser.parse_args()
    manifest_path = Path(args.manifest).resolve()
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    base = manifest_path.parent

    scenes = manifest.get("scenes")
    if not isinstance(scenes, list) or not scenes:
        raise ValueError("manifest.scenes must be a non-empty list.")
    narration = manifest.get("narration_audio")
    if not narration:
        raise ValueError("manifest.narration_audio is required; provide a recorded or generated voice track.")
    narration_path = (base / narration).resolve()
    if not narration_path.is_file():
        raise FileNotFoundError(f"Narration audio not found: {narration_path}")

    width = int(manifest.get("width", 720))
    height = int(manifest.get("height", 1280))
    fps = int(manifest.get("fps", 30))
    if (width, height) not in ((720, 1280), (1080, 1920)) or fps not in (24, 30):
        raise ValueError("Output must be 720x1280 or 1080x1920 at 24 or 30 FPS.")

    output = (base / manifest.get("output", "finished_short.mp4")).resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg = ffmpeg_path()

    with tempfile.TemporaryDirectory(prefix="ai-factory-short-") as temp:
        temp_dir = Path(temp)
        normalized = []
        for index, scene in enumerate(scenes, start=1):
            if not isinstance(scene, dict) or not isinstance(scene.get("file"), str):
                raise ValueError(f"Scene {index} must contain a file path.")
            source = (base / scene["file"]).resolve()
            if not source.is_file():
                raise FileNotFoundError(f"Scene {index} clip not found: {source}")
            segment = temp_dir / f"scene_{index:02d}.mp4"
            # Fill a vertical frame without stretching. Center crop is predictable;
            # scene prompts should keep important subjects near the center.
            source_duration = probe_duration(source, ffmpeg)
            target_duration = float(scene.get("duration_seconds", 0) or 0)
            timing_filter = (
                f"setpts={target_duration / source_duration:.6f}*PTS,"
                if target_duration > 0 else ""
            )
            video_filter = (
                timing_filter +
                f"scale={width}:{height}:force_original_aspect_ratio=increase,"
                f"crop={width}:{height},fps={fps},setsar=1,format=yuv420p"
            )
            run([
                ffmpeg, "-y", "-i", str(source), "-an",
                "-vf", video_filter, "-c:v", "libx264", "-preset", "veryfast",
                "-crf", "23", "-movflags", "+faststart", str(segment)
            ])
            normalized.append(segment)

        concat_file = temp_dir / "concat.txt"
        concat_file.write_text(
            "".join("file '" + str(item).replace("'", "'\\''") + "'\n" for item in normalized),
            encoding="utf-8"
        )
        silent_video = temp_dir / "joined_video.mp4"
        run([
            ffmpeg, "-y", "-f", "concat", "-safe", "0", "-i", str(concat_file),
            "-c", "copy", str(silent_video)
        ])

        inputs = ["-i", str(silent_video), "-i", str(narration_path)]
        music = manifest.get("music_audio")
        has_music = bool(music)
        if has_music:
            music_path = (base / music).resolve()
            if not music_path.is_file():
                raise FileNotFoundError(f"Music file not found: {music_path}")
            inputs += ["-stream_loop", "-1", "-i", str(music_path)]

        captions = manifest.get("captions_srt")
        filters = []
        if captions:
            captions_path = (base / captions).resolve()
            if not captions_path.is_file():
                raise FileNotFoundError(f"Caption file not found: {captions_path}")
            filters.append(
                "[0:v]subtitles='" + escape_filter_path(captions_path) +
                "':force_style='FontName=Arial,FontSize=18,PrimaryColour=&H00FFFFFF,"
                "OutlineColour=&H00000000,BorderStyle=1,Outline=3,Shadow=1,"
                "Alignment=2,MarginV=90'[vout]"
            )
            video_map = "[vout]"
        else:
            video_map = "0:v"

        if has_music:
            filters.append("[1:a]aresample=48000,volume=1.0[voice]")
            filters.append("[2:a]aresample=48000,volume=0.12[music]")
            filters.append("[voice][music]amix=inputs=2:duration=first:dropout_transition=2[aout]")
        else:
            filters.append("[1:a]aresample=48000[aout]")

        output_args = [
            ffmpeg, "-y", *inputs,
            "-filter_complex", ";".join(filters),
            "-map", video_map, "-map", "[aout]",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
            "-c:a", "aac", "-b:a", "160k", "-pix_fmt", "yuv420p",
            "-movflags", "+faststart", "-shortest", str(output)
        ]
        run(output_args)

    print("Short assembled successfully:", output)
    print("Resolution:", f"{width}x{height}", "FPS:", fps)
    print("Scenes:", len(scenes))
    print("Narration:", narration_path.name)
    print("Captions burned in:", bool(manifest.get("captions_srt")))
    print("Music mixed:", bool(manifest.get("music_audio")))


if __name__ == "__main__":
    main()
