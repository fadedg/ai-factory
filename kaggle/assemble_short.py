#!/usr/bin/env python3
"""Assemble ordered Wan 2.1 scene clips into a vertical 9:16 draft.

This does not generate scenes, narration, music, or subtitles. It only converts
existing silent scene MP4s into a consistent vertical sequence.
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import tempfile
from pathlib import Path


DEFAULT_SCENE_DIR = Path("/kaggle/working/wan21/factory_jobs")
DEFAULT_OUTPUT = Path("/kaggle/working/wan21/factory_jobs/short_draft_vertical.mp4")


def run(command: list[str]) -> None:
    print("+", " ".join(str(part) for part in command))
    subprocess.run(command, check=True)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Join Wan 2.1 scene MP4s into a vertical 720x1280 draft."
    )
    parser.add_argument(
        "--clips",
        nargs="+",
        required=True,
        help="Scene MP4 paths in story order. Pass at least two clips.",
    )
    parser.add_argument(
        "--output",
        default=str(DEFAULT_OUTPUT),
        help=f"Output MP4 path (default: {DEFAULT_OUTPUT}).",
    )
    parser.add_argument(
        "--voiceover",
        default=None,
        help="Optional narration audio file. If supplied, it is padded to the video duration.",
    )
    args = parser.parse_args()

    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("ffmpeg was not found. Install/enable ffmpeg in this Kaggle session first.")

    clips = [Path(value).expanduser() for value in args.clips]
    if len(clips) < 2:
        raise ValueError("Please provide at least two scene clips in story order.")
    for clip in clips:
        if not clip.is_file() or clip.stat().st_size == 0:
            raise FileNotFoundError(f"Scene clip is missing or empty: {clip}")

    voiceover = Path(args.voiceover).expanduser() if args.voiceover else None
    if voiceover and (not voiceover.is_file() or voiceover.stat().st_size == 0):
        raise FileNotFoundError(f"Voiceover file is missing or empty: {voiceover}")

    output = Path(args.output).expanduser()
    output.parent.mkdir(parents=True, exist_ok=True)
    if output.resolve() in {clip.resolve() for clip in clips}:
        raise ValueError("Output path must be different from every input scene clip.")

    with tempfile.TemporaryDirectory(prefix="ai_factory_short_") as temp_name:
        temp_dir = Path(temp_name)
        normalized: list[Path] = []

        for index, clip in enumerate(clips, start=1):
            normalized_clip = temp_dir / f"scene_{index:02d}.mp4"
            video_filter = (
                "[0:v]split=2[bg][fg];"
                "[bg]scale=720:1280:force_original_aspect_ratio=increase,"
                "crop=720:1280,boxblur=18:8[background];"
                "[fg]scale=720:1280:force_original_aspect_ratio=decrease[foreground];"
                "[background][foreground]overlay=(W-w)/2:(H-h)/2,"
                "setsar=1,fps=24,format=yuv420p[v]"
            )
            run([
                ffmpeg, "-y", "-i", str(clip),
                "-filter_complex", video_filter,
                "-map", "[v]", "-an",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
                "-movflags", "+faststart", str(normalized_clip),
            ])
            normalized.append(normalized_clip)

        concat_file = temp_dir / "scenes.txt"
        concat_file.write_text(
            "".join(f"file '{path.as_posix()}'\n" for path in normalized),
            encoding="utf-8",
        )
        silent_join = temp_dir / "joined_silent.mp4"
        run([
            ffmpeg, "-y", "-f", "concat", "-safe", "0", "-i", str(concat_file),
            "-c", "copy", "-movflags", "+faststart", str(silent_join),
        ])

        if voiceover:
            run([
                ffmpeg, "-y", "-i", str(silent_join), "-i", str(voiceover),
                "-filter_complex", "[1:a]apad[a]",
                "-map", "0:v:0", "-map", "[a]",
                "-c:v", "copy", "-c:a", "aac", "-b:a", "160k",
                "-shortest", "-movflags", "+faststart", str(output),
            ])
        else:
            shutil.copy2(silent_join, output)

    if not output.is_file() or output.stat().st_size == 0:
        raise RuntimeError("The vertical draft was not created successfully.")

    print(f"Vertical draft created: {output}")
    print(f"File size: {output.stat().st_size:,} bytes")
    print("Format: 720x1280 (9:16), 24 FPS, H.264.")
    if voiceover:
        print("Optional narration audio was included.")
    else:
        print("No narration/audio was added; this is a silent assembly draft.")
    print("Review the full draft before treating it as a finished Short.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
