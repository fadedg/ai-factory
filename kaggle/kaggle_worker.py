# Kaggle job runner for the AI Factory.
# Run this cell in the SAME Kaggle notebook where Wan 2.1 already works.
# It only claims owner-approved, allow-listed wan_video jobs. It never runs
# arbitrary commands or notebook code received from Bot 001.

import os
import time
import json
import base64
import subprocess
from pathlib import Path

import requests
from PIL import Image
import cv2

FACTORY_URL = "https://ai-factory.leoschneider1134.workers.dev"
SD_CLI = Path("/kaggle/working/stable-diffusion.cpp/build/bin/sd-cli")
MODEL_DIR = Path("/kaggle/working/wan21")
OUTPUT_DIR = MODEL_DIR / "factory_jobs"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

DIFFUSION_MODEL = MODEL_DIR / "Wan2.1-T2V-1.3B-Q4_K_S.gguf"
VAE_MODEL = MODEL_DIR / "wan_2.1_vae.safetensors"
T5_MODEL = MODEL_DIR / "umt5-xxl-encoder-Q4_K_M.gguf"

def get_bridge_token():
    try:
        from kaggle_secrets import UserSecretsClient
        token = UserSecretsClient().get_secret("KAGGLE_BRIDGE_TOKEN")
    except Exception:
        token = os.environ.get("KAGGLE_BRIDGE_TOKEN")
    if not token or len(token) < 32:
        raise RuntimeError("KAGGLE_BRIDGE_TOKEN is missing from Kaggle Secrets.")
    return token

BRIDGE_TOKEN = get_bridge_token()
HEADERS = {"Authorization": "Bearer " + BRIDGE_TOKEN}

def check_setup():
    required = [SD_CLI, DIFFUSION_MODEL, VAE_MODEL, T5_MODEL]
    missing = [str(path) for path in required if not path.is_file()]
    if missing:
        raise FileNotFoundError("Required Wan 2.1 files are missing: " + ", ".join(missing))

def report_frames(video_path, job_id):
    capture = cv2.VideoCapture(str(video_path))
    total = int(capture.get(cv2.CAP_PROP_FRAME_COUNT)) or 1
    indices = sorted(set([0, total // 2, total - 1]))
    images = []
    for index in indices:
        capture.set(cv2.CAP_PROP_POS_FRAMES, index)
        ok, frame = capture.read()
        if not ok:
            continue
        frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        image = Image.fromarray(frame)
        image.thumbnail((480, 270))
        from io import BytesIO
        buffer = BytesIO()
        image.save(buffer, format="JPEG", quality=65, optimize=True)
        encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
        images.append({
            "name": f"{job_id}-frame-{index}.jpg",
            "data": "data:image/jpeg;base64," + encoded
        })
    capture.release()
    return images

def run_one_approved_job():
    check_setup()
    response = requests.post(
        FACTORY_URL + "/api/kaggle/jobs/next",
        headers=HEADERS,
        timeout=30
    )
    response.raise_for_status()
    job = response.json().get("job")
    if not job:
        print("No owner-approved jobs are waiting.")
        return False

    job_id = job["id"]
    worker_run_id = job["worker_run_id"]
    params = job.get("parameters") or {}

    # Enforce the same narrow allow-list locally; never trust a queued payload blindly.
    if job.get("job_type") != "wan_video":
        raise ValueError("Unsupported job type.")
    if params.get("width") != 832 or params.get("height") != 480 or params.get("fps") != 8:
        raise ValueError("Video dimensions or FPS are outside the allowed configuration.")
    if params.get("frames") not in (9, 17) or params.get("steps") not in (10, 20):
        raise ValueError("Frame count or step count is outside the allowed configuration.")
    prompt = job.get("prompt")
    if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 1200:
        raise ValueError("The job prompt is invalid.")

    output_path = OUTPUT_DIR / f"{job_id}.mp4"
    command = [
        str(SD_CLI), "-M", "vid_gen",
        "--diffusion-model", str(DIFFUSION_MODEL),
        "--vae", str(VAE_MODEL),
        "--t5xxl", str(T5_MODEL),
        "-p", prompt,
        "--cfg-scale", "6.0",
        "--sampling-method", "euler",
        "--flow-shift", "3.0",
        "-W", "832", "-H", "480",
        "--video-frames", str(params["frames"]),
        "--fps", "8",
        "--steps", str(params["steps"]),
        "--vae-tiling",
        "-o", str(output_path),
        "-v",
    ]

    print(f"Starting approved Wan 2.1 job: {job_id}")
    print("Prompt:", prompt)
    print(f"Settings: 832x480, {params['frames']} frames, 8 FPS, {params['steps']} steps")
    try:
        process = subprocess.Popen(
            command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            text=True, bufsize=1
        )
        for line in process.stdout:
            print(line, end="")
        exit_code = process.wait()
        if exit_code != 0 or not output_path.is_file() or output_path.stat().st_size == 0:
            raise RuntimeError(f"sd-cli failed (exit code {exit_code}).")
        
        frames = report_frames(output_path, job_id)
        diagnostic_response = requests.post(
            FACTORY_URL + "/api/kaggle/report",
            headers={**HEADERS, "Content-Type": "application/json"},
            json={
                "status": "completed",
                "run_id": worker_run_id,
                "summary": f"Wan 2.1 generated {output_path.name}; size {output_path.stat().st_size} bytes.",
                "logs": "Generation completed successfully.",
                "images": frames
            },
            timeout=90
        )
        diagnostic_response.raise_for_status()
        report_id = diagnostic_response.json().get("report_id")
        diagnosis_response = requests.post(
            FACTORY_URL + "/api/diagnostics/analyze",
            headers={**HEADERS, "Content-Type": "application/json"},
            json={"report_id": report_id},
            timeout=180
        )
        diagnosis_response.raise_for_status()
        diagnosis = diagnosis_response.json().get("diagnosis") or {}
        print("Bot 001 visual inspection:", diagnosis.get("summary", "Analysis completed."))

        result_response = requests.post(
            FACTORY_URL + f"/api/kaggle/jobs/{job_id}/report",
            headers={**HEADERS, "Content-Type": "application/json"},
            json={
                "status": "completed",
                "worker_run_id": worker_run_id,
                "result_report_id": report_id or "",
                "output_path": str(output_path),
                "summary": f"Video generated successfully. {len(frames)} preview frames submitted; Bot 001 diagnosis: {diagnosis.get('summary', 'not available')}"
            },
            timeout=30
        )
        result_response.raise_for_status()
        print("Job completed. Output:", output_path)
        print("Bot 001 report:", report_id)
        return True

    except Exception as error:
        try:
            requests.post(
                FACTORY_URL + f"/api/kaggle/jobs/{job_id}/report",
                headers={**HEADERS, "Content-Type": "application/json"},
                json={
                    "status": "failed",
                    "worker_run_id": worker_run_id,
                    "error": str(error)[:1800],
                    "summary": "The Kaggle runner could not complete this video job."
                },
                timeout=30
            )
        except Exception:
            pass
        raise

# Run one job per cell execution. Re-run this cell when you want Kaggle
# to check for another approved job. Keep the notebook session active.
run_one_approved_job()
