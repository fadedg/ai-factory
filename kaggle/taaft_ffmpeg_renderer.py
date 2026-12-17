#!/usr/bin/env python3
"""Render an owner-approved TAAFT edit bundle in a Kaggle notebook.

Stage 1 deliberately renders picture-only MP4s. It does not synthesize narration,
mix music, create captions, inspect footage with AI, upload files, or publish.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path, PurePosixPath

MAX_ARCHIVE_BYTES = 300 * 1024 * 1024
MAX_CLIP_BYTES = 100 * 1024 * 1024
MAX_ENTRIES = 20
MAX_SCENES = 12
FADE_SECONDS = 0.35
ALLOWED_TRANSITIONS = {"cut", "fade", "dissolve", "match_cut"}
VIDEO_EXTENSIONS = {".mp4", ".mov", ".webm", ".m4v"}


def safe_member_name(name: str) -> str:
    if not isinstance(name, str) or not name or "\\" in name:
        raise ValueError("ZIP contains an invalid file path.")
    path = PurePosixPath(name)
    if path.is_absolute() or any(part in ("", ".", "..") for part in path.parts):
        raise ValueError("ZIP contains an unsafe file path.")
    if path.parts[0] not in {"clips", "edit-package.json", "README.txt"}:
        raise ValueError("ZIP contains an unexpected file outside the edit bundle.")
    return str(path)


def extract_bundle(archive: Path, destination: Path) -> Path:
    if not archive.is_file():
        raise FileNotFoundError(f"ZIP file not found: {archive}")
    if archive.stat().st_size > MAX_ARCHIVE_BYTES:
        raise ValueError("ZIP exceeds the 300 MB safety limit.")
    destination.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive) as bundle:
        infos = bundle.infolist()
        if len(infos) > MAX_ENTRIES:
            raise ValueError("ZIP contains too many files.")
        names = set()
        total = 0
        for info in infos:
            name = safe_member_name(info.filename)
            if info.is_dir():
                continue
            if name in names:
                raise ValueError("ZIP contains duplicate file names.")
            names.add(name)
            total += info.file_size
            if info.file_size > MAX_CLIP_BYTES or total > MAX_ARCHIVE_BYTES:
                raise ValueError("ZIP expands beyond the allowed file-size limits.")
            # Reject Unix symlinks and other non-regular special entries.
            mode = (info.external_attr >> 16) & 0o170000
            if mode not in (0, 0o100000):
                raise ValueError("ZIP contains a non-regular file.")
        if "edit-package.json" not in names:
            raise ValueError("ZIP is missing edit-package.json.")
        for info in infos:
            if info.is_dir():
                continue
            name = safe_member_name(info.filename)
            target = destination.joinpath(*PurePosixPath(name).parts)
            target.parent.mkdir(parents=True, exist_ok=True)
            with bundle.open(info) as source, target.open("wb") as output:
                shutil.copyfileobj(source, output, length=1024 * 1024)
    return destination / "edit-package.json"


def load_and_validate_plan(plan_path: Path, root: Path) -> tuple[dict, list[dict]]:
    try:
        package = json.loads(plan_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"Could not read edit-package.json: {exc}") from exc
    if package.get("schema") != "ai-factory-edit-package" or package.get("schema_version") != 1:
        raise ValueError("Unsupported AI Factory edit-package format.")
    if package.get("status") != "owner_approved_edit_proposal_not_rendered":
        raise ValueError("This package is not marked as an owner-approved edit proposal.")
    episode = package.get("episode") or {}
    fmt = episode.get("format")
    if fmt not in ("9:16", "16:9"):
        raise ValueError("Episode format must be 9:16 or 16:9.")
    scenes = package.get("scenes")
    if not isinstance(scenes, list) or not 1 <= len(scenes) <= MAX_SCENES:
        raise ValueError("The edit plan must contain between 1 and 12 scenes.")
    validated = []
    seen_ids = set()
    for index, scene in enumerate(scenes, 1):
        if not isinstance(scene, dict):
            raise ValueError(f"Scene {index} is invalid.")
        clip_id = scene.get("clip_id")
        if not isinstance(clip_id, str) or not clip_id or clip_id in seen_ids:
            raise ValueError("Every scene must reference a unique clip ID.")
        seen_ids.add(clip_id)
        start = scene.get("trim_start_seconds")
        end = scene.get("trim_end_seconds")
        if not isinstance(start, (int, float)) or not isinstance(end, (int, float)):
            raise ValueError(f"Scene {index} has invalid trim points.")
        if start < 0 or end <= start or end - start > 180:
            raise ValueError(f"Scene {index} has an invalid or overlong trim.")
        transition = scene.get("transition", "cut")
        if transition not in ALLOWED_TRANSITIONS:
            raise ValueError(f"Scene {index} has an unsupported transition: {transition}")
        bundle_path = safe_member_name(scene.get("bundle_path", ""))
        if not bundle_path.startswith("clips/"):
            raise ValueError(f"Scene {index} does not point to a clip in the ZIP.")
        source = root.joinpath(*PurePosixPath(bundle_path).parts)
        if not source.is_file() or source.suffix.lower() not in VIDEO_EXTENSIONS:
            raise ValueError(f"Scene {index} source clip is missing or has an unsupported format.")
        validated.append({**scene, "_source": source, "_duration": float(end - start)})
    return package, validated


def ensure_ffmpeg() -> str:
    binary = shutil.which("ffmpeg")
    if not binary:
        raise RuntimeError("FFmpeg was not found. In a Kaggle notebook, run: !apt-get -qq update && !apt-get -qq install -y ffmpeg")
    return binary


def render(package: dict, scenes: list[dict], output: Path, ffmpeg: str) -> dict:
    fmt = package["episode"]["format"]
    width, height = (1080, 1920) if fmt == "9:16" else (1920, 1080)
    command = [ffmpeg, "-hide_banner", "-y"]
    for scene in scenes:
        command += ["-ss", str(scene["trim_start_seconds"]), "-t", str(scene["_duration"]), "-i", str(scene["_source"])]

    filters = []
    labels = []
    warnings = []
    for index, scene in enumerate(scenes):
        label = f"v{index}"
        filters.append(
            f"[{index}:v]setpts=PTS-STARTPTS,"
            f"scale={width}:{height}:force_original_aspect_ratio=decrease,"
            f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,"
            f"setsar=1,fps=30,format=yuv420p"
            f"[base{index}]"
        )
        fade_in = index > 0 and scene.get("transition") == "fade"
        fade_out = index < len(scenes) - 1 and scenes[index + 1].get("transition") == "fade"
        chain = f"[base{index}]"
        if fade_in:
            filters.append(f"{chain}fade=t=in:st=0:d={FADE_SECONDS}[in{index}]")
            chain = f"[in{index}]"
        if fade_out:
            fade_start = max(0, scene["_duration"] - FADE_SECONDS)
            filters.append(f"{chain}fade=t=out:st={fade_start:.3f}:d={FADE_SECONDS}[out{index}]")
            chain = f"[out{index}]"
        filters.append(f"{chain}null[{label}]")
        labels.append(f"[{label}]")
        if scene.get("transition") in {"dissolve", "match_cut"}:
            warnings.append(
                f"Scene {index + 1}: requested {scene['transition']} was rendered as a hard cut in this first renderer."
            )

    filters.append("".join(labels) + f"concat=n={len(scenes)}:v=1:a=0[outv]")
    command += [
        "-filter_complex", ";".join(filters),
        "-map", "[outv]", "-an",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
        "-movflags", "+faststart", "-pix_fmt", "yuv420p",
        "-metadata", "title=" + str((package.get("episode") or {}).get("title", "AI Factory episode"))[:120],
        str(output)
    ]
    print("Rendering approved clips with FFmpeg…")
    print(f"Output format: {fmt} ({width}x{height}), 30 FPS")
    completed = subprocess.run(command, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    if completed.returncode != 0:
        tail = completed.stdout[-5000:]
        raise RuntimeError("FFmpeg rendering failed. Last output:\n" + tail)
    if not output.is_file() or output.stat().st_size == 0:
        raise RuntimeError("FFmpeg finished without creating a usable MP4.")
    return {
        "status": "rendered_picture_only",
        "output_file": str(output),
        "output_bytes": output.stat().st_size,
        "scene_count": len(scenes),
        "format": fmt,
        "resolution": f"{width}x{height}",
        "fps": 30,
        "audio": "not_rendered",
        "captions": "not_rendered",
        "visual_quality_control": "not_performed",
        "warnings": warnings,
        "not_yet_implemented": [
            "original narration generation and recording",
            "music and sound-effect mixing",
            "burned-in captions and subtitles",
            "visual footage analysis and media-based quality control",
            "publishing or upload"
        ]
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Render an AI Factory TAAFT edit ZIP in Kaggle.")
    parser.add_argument("zip_file", help="Path to the *-clips-and-edit-plan.zip downloaded from the factory.")
    parser.add_argument("--output-dir", default="/kaggle/working/ai_factory_render", help="Output and extraction folder.")
    args = parser.parse_args()
    work = Path(args.output_dir).resolve()
    work.mkdir(parents=True, exist_ok=True)
    try:
        archive = Path(args.zip_file).expanduser().resolve()
        plan_path = extract_bundle(archive, work / "bundle")
        package, scenes = load_and_validate_plan(plan_path, work / "bundle")
        ffmpeg = ensure_ffmpeg()
        title = str((package.get("episode") or {}).get("title", "ai-factory-episode"))
        safe_title = "".join(ch.lower() if ch.isalnum() else "-" for ch in title).strip("-")[:60] or "ai-factory-episode"
        output = work / f"{safe_title}.mp4"
        report = render(package, scenes, output, ffmpeg)
        report_path = work / "render-report.json"
        report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print("\nRENDER COMPLETE")
        print(json.dumps(report, indent=2))
        print(f"\nDownload from Kaggle output: {output}")
        print(f"Render report: {report_path}")
        return 0
    except Exception as exc:
        print(f"\nRENDER FAILED: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
