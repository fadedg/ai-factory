#!/usr/bin/env python3
"""Run one owner-approved multi-scene AI Factory YouTube Short in Kaggle.

Requires the existing Wan 2.1 model files, KAGGLE_BRIDGE_TOKEN, FFmpeg,
and the free gTTS Python package. One execution handles one approved job.
"""
import json
import os
import shutil
import subprocess
from pathlib import Path

import requests
from gtts import gTTS

FACTORY_URL = "https://ai-factory.leoschneider1134.workers.dev"
SD_CLI = Path("/kaggle/working/stable-diffusion.cpp/build/bin/sd-cli")
MODEL_DIR = Path("/kaggle/working/wan21")
OUTPUT_ROOT = Path("/kaggle/working/shorts")
DIFFUSION_MODEL = MODEL_DIR / "Wan2.1-T2V-1.3B-Q4_K_S.gguf"
VAE_MODEL = MODEL_DIR / "wan_2.1_vae.safetensors"
T5_MODEL = MODEL_DIR / "umt5-xxl-encoder-Q4_K_M.gguf"
ASSEMBLER = Path(__file__).with_name("assemble_short.py")


def get_token():
    try:
        from kaggle_secrets import UserSecretsClient
        token = UserSecretsClient().get_secret("KAGGLE_BRIDGE_TOKEN")
    except Exception:
        token = os.environ.get("KAGGLE_BRIDGE_TOKEN")
    if not token or len(token) < 32:
        raise RuntimeError("KAGGLE_BRIDGE_TOKEN is missing from Kaggle Secrets.")
    return token


TOKEN = get_token()
HEADERS = {"Authorization": "Bearer " + TOKEN}


def run(command):
    subprocess.run(command, check=True)


def probe(path):
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        check=True, capture_output=True, text=True
    )
    return float(result.stdout.strip())


def probe_video(path):
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=width,height", "-show_entries", "format=duration",
         "-of", "json", str(path)],
        check=True, capture_output=True, text=True
    )
    data = json.loads(result.stdout)
    stream = (data.get("streams") or [{}])[0]
    return float(data["format"]["duration"]), int(stream["width"]), int(stream["height"])


def report(job_id, run_id, status, **fields):
    payload = {"status": status, "worker_run_id": run_id, **fields}
    response = requests.post(
        f"{FACTORY_URL}/api/kaggle/jobs/{job_id}/report",
        headers={**HEADERS, "Content-Type": "application/json"},
        json=payload, timeout=60
    )
    response.raise_for_status()
    return response.json()


def make_srt(text, duration, destination):
    words = text.split()
    if not words:
        raise ValueError("The narration script is empty.")
    # Short readable caption groups, distributed over the measured TTS duration.
    groups = [words[i:i + 5] for i in range(0, len(words), 5)]
    weights = [max(1, sum(len(word) for word in group)) for group in groups]
    total_weight = sum(weights)
    cursor = 0.0
    lines = []
    for index, (group, weight) in enumerate(zip(groups, weights), start=1):
        start = cursor
        cursor += duration * weight / total_weight
        end = min(duration, cursor)
        def stamp(value):
            millis = int(max(0, value) * 1000)
            hours, millis = divmod(millis, 3600000)
            minutes, millis = divmod(millis, 60000)
            seconds, millis = divmod(millis, 1000)
            return f"{hours:02d}:{minutes:02d}:{seconds:02d},{millis:03d}"
        lines.append(f"{index}\n{stamp(start)} --> {stamp(end)}\n{' '.join(group)}\n")
    destination.write_text("\n".join(lines), encoding="utf-8")


def check_setup():
    missing = [str(path) for path in (SD_CLI, DIFFUSION_MODEL, VAE_MODEL, T5_MODEL, ASSEMBLER) if not path.is_file()]
    if missing:
        raise FileNotFoundError("Missing production files: " + ", ".join(missing))
    for tool in ("ffmpeg", "ffprobe"):
        if not shutil.which(tool):
            raise RuntimeError(tool + " is required. Install FFmpeg in the Kaggle notebook.")


def run_one_approved_short():
    check_setup()
    response = requests.post(
        FACTORY_URL + "/api/kaggle/shorts/next",
        headers=HEADERS, timeout=30
    )
    response.raise_for_status()
    job = response.json().get("job")
    if not job:
        print("No owner-approved Shorts production jobs are waiting.")
        return False

    job_id = job["id"]
    run_id = job["worker_run_id"]
    params = job.get("parameters") or {}
    scenes = params.get("scenes") or []
    work = OUTPUT_ROOT / job_id
    work.mkdir(parents=True, exist_ok=True)

    try:
        if job.get("job_type") != "short_production":
            raise ValueError("Unsupported job type.")
        if not 3 <= len(scenes) <= 5:
            raise ValueError("A Short must contain between 3 and 5 scenes.")
        script = params.get("narration_script")
        if not isinstance(script, str) or len(script.strip()) < 30:
            raise ValueError("The approved narration script is missing.")
        if params.get("frames") != 17 or params.get("width") != 832 or params.get("height") != 480:
            raise ValueError("Production settings are outside the fixed Wan 2.1 allow-list.")

        print("Generating narration with free Google Text-to-Speech...")
        narration_path = work / "narration.mp3"
        gTTS(text=script, lang="en", slow=False).save(str(narration_path))
        narration_duration = probe(narration_path)
        if narration_duration < 15 or narration_duration > 90:
            raise ValueError(f"Narration duration ({narration_duration:.1f}s) is outside the safe production range.")

        scene_weights = [max(1.0, float(scene.get("duration_seconds", 8))) for scene in scenes]
        total_weight = sum(scene_weights)
        clips = []
        for index, (scene, weight) in enumerate(zip(scenes, scene_weights), start=1):
            prompt = str(scene.get("visual_prompt") or "").strip()
            if not prompt:
                raise ValueError(f"Scene {index} has no visual prompt.")
            # Wan's current local checkpoint is landscape. Keep the subject centered
            # so the editor can make a vertical center crop without losing the subject.
            prompt += (
                ". Cinematic original What If story, single main subject centered in the "
                "middle safe area, portrait-friendly composition, important action near "
                "the center, no text, no logos, coherent lighting and visual style."
            )
            clip_path = work / f"scene_{index:02d}.mp4"
            command = [
                str(SD_CLI), "-M", "vid_gen",
                "--diffusion-model", str(DIFFUSION_MODEL),
                "--vae", str(VAE_MODEL),
                "--t5xxl", str(T5_MODEL),
                "-p", prompt[:1200],
                "--cfg-scale", "6.0",
                "--sampling-method", "euler",
                "--flow-shift", "3.0",
                "-W", "832", "-H", "480",
                "--video-frames", "17",
                "--fps", "8",
                "--steps", "20",
                "--vae-tiling",
                "-o", str(clip_path), "-v"
            ]
            print(f"Generating scene {index}/{len(scenes)}...")
            run(command)
            if not clip_path.is_file() or clip_path.stat().st_size == 0:
                raise RuntimeError(f"Wan 2.1 did not produce scene {index}.")
            clips.append({"file": clip_path.name, "duration_seconds": narration_duration * weight / total_weight})

        captions_path = work / "captions.srt"
        make_srt(script, narration_duration, captions_path)
        manifest = {
            "width": 720, "height": 1280, "fps": 30,
            "scenes": clips,
            "narration_audio": narration_path.name,
            "captions_srt": captions_path.name,
            "output": "finished_short.mp4"
        }
        manifest_path = work / "manifest.json"
        manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

        print("Assembling vertical Short...")
        run(["python", str(ASSEMBLER), "--manifest", str(manifest_path)])
        final_video = work / "finished_short.mp4"
        if not final_video.is_file() or final_video.stat().st_size < 100000:
            raise RuntimeError("The editor did not produce a valid MP4.")
        actual_duration, actual_width, actual_height = probe_video(final_video)
        if (actual_width, actual_height) != (720, 1280):
            raise RuntimeError(f"Final video is not vertical 720x1280: {actual_width}x{actual_height}.")
        if not 15 <= actual_duration <= 90:
            raise RuntimeError(f"Final video duration is unexpected: {actual_duration:.1f} seconds.")

        # R2 is optional and is deliberately not required. Without it the MP4 stays
        # in Kaggle's working directory for the owner to download from the notebook.
        upload_note = "MP4 remains in Kaggle; private factory video storage is not configured."
        try:
            with open(final_video, "rb") as video_file:
                uploaded = requests.post(
                    f"{FACTORY_URL}/api/kaggle/jobs/{job_id}/video",
                    headers={**HEADERS, "Content-Type": "video/mp4", "X-Worker-Run-ID": run_id},
                    data=video_file, timeout=180
                )
            if uploaded.ok:
                upload_note = "MP4 uploaded to private factory storage."
            else:
                print("Private storage not enabled; keeping the MP4 in Kaggle.")
        except Exception as upload_error:
            print("Private storage unavailable:", str(upload_error)[:250])

        summary = (
            f"Short rendered and checked: {actual_duration:.1f}s, {actual_width}x{actual_height}, "
            f"{len(clips)} scenes, narration and burned-in captions. {upload_note}"
        )
        report(
            job_id, run_id, "completed",
            output_path=str(final_video),
            summary=summary
        )
        print("\nBOT 001 REPORT")
        print(summary)
        print("DOWNLOAD FROM KAGGLE:", final_video)
        return True

    except Exception as error:
        try:
            report(job_id, run_id, "failed", error=str(error)[:1800],
                   summary="The approved Shorts production could not be completed. See the Kaggle notebook output.")
        except Exception as report_error:
            print("Could not report failure to the factory:", str(report_error)[:300])
        raise


if __name__ == "__main__":
    run_one_approved_short()
