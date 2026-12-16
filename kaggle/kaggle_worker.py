# Kaggle job runner for the AI Factory.
# Run this cell in the SAME Kaggle notebook where Wan 2.1 already works.
# It only claims owner-approved, allow-listed wan_video jobs. It never runs
# arbitrary commands or notebook code received from Bot 001.

import os
import base64
import subprocess
from pathlib import Path
from io import BytesIO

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
    if not capture.isOpened():
        raise RuntimeError("Could not open the generated MP4 for frame extraction.")
    total = int(capture.get(cv2.CAP_PROP_FRAME_COUNT)) or 1
    indices = sorted(set([0, total // 2, total - 1]))
    images = []
    try:
        for index in indices:
            capture.set(cv2.CAP_PROP_POS_FRAMES, index)
            ok, frame = capture.read()
            if not ok:
                continue
            frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            image = Image.fromarray(frame)
            image.thumbnail((384, 216))
            buffer = BytesIO()
            image.save(buffer, format="JPEG", quality=45, optimize=True)
            raw = buffer.getvalue()
            # Keep each base64 data URL near 54 KB so all three frames stay
            # below the Worker API's 180 KB combined image-data limit.
            if len(raw) > 40000:
                buffer = BytesIO()
                image.save(buffer, format="JPEG", quality=28, optimize=True)
                raw = buffer.getvalue()
            if len(raw) > 40000:
                print(f"Skipping oversized preview frame {index}.")
                continue
            images.append({
                "name": f"{job_id}-frame-{index}.jpg",
                "data": "data:image/jpeg;base64," + base64.b64encode(raw).decode("ascii")
            })
    finally:
        capture.release()
    return images

def report_job(job_id, worker_run_id, status, **fields):
    payload = {"status": status, "worker_run_id": worker_run_id}
    payload.update(fields)
    response = requests.post(
        FACTORY_URL + f"/api/kaggle/jobs/{job_id}/report",
        headers={**HEADERS, "Content-Type": "application/json"},
        json=payload,
        timeout=45
    )
    response.raise_for_status()
    return response.json()

def run_one_approved_job():
    # Check local model files before claiming a job, so a missing setup does not
    # leave an approved job stuck in the running state.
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
    output_path = OUTPUT_DIR / f"{job_id}.mp4"

    try:
        params = job.get("parameters") or {}
        if job.get("job_type") != "wan_video":
            raise ValueError("Unsupported job type.")
        if params.get("width") != 832 or params.get("height") != 480 or params.get("fps") != 8:
            raise ValueError("Video dimensions or FPS are outside the allowed configuration.")
        if params.get("frames") not in (9, 17) or params.get("steps") not in (10, 20):
            raise ValueError("Frame count or step count is outside the allowed configuration.")
        prompt = job.get("prompt")
        if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 1200:
            raise ValueError("The job prompt is invalid.")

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
        process = subprocess.Popen(
            command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            text=True, bufsize=1
        )
        for line in process.stdout:
            print(line, end="")
        exit_code = process.wait()
        if exit_code != 0 or not output_path.is_file() or output_path.stat().st_size == 0:
            raise RuntimeError(f"sd-cli failed (exit code {exit_code}).")

        # Prepare a private Google Drive resumable upload through the Worker.
        # The large MP4 is sent directly from Kaggle to Google Drive, never through Worker memory.
        video_uploaded = False
        try:
            file_size = output_path.stat().st_size
            session_response = requests.post(
                FACTORY_URL + f"/api/kaggle/jobs/{job_id}/drive-upload-session",
                headers={
                    **HEADERS,
                    "Content-Type": "application/json",
                    "X-Worker-Run-ID": worker_run_id
                },
                json={"size": file_size},
                timeout=90
            )
            session_response.raise_for_status()
            upload_url = session_response.json().get("upload_url")
            if not isinstance(upload_url, str) or not upload_url.startswith("https://www.googleapis.com/upload/drive/"):
                raise RuntimeError("The factory returned an invalid Google Drive upload session.")

            with open(output_path, "rb") as video_file:
                upload_response = requests.put(
                    upload_url,
                    headers={
                        "Content-Type": "video/mp4",
                        "Content-Length": str(file_size)
                    },
                    data=video_file,
                    timeout=(30, 900)
                )
            upload_response.raise_for_status()
            uploaded_file = upload_response.json()
            file_id = uploaded_file.get("id")
            if not isinstance(file_id, str) or not file_id:
                raise RuntimeError("Google Drive did not return the uploaded file ID.")

            confirm_response = requests.post(
                FACTORY_URL + f"/api/kaggle/jobs/{job_id}/drive-upload-complete",
                headers={
                    **HEADERS,
                    "Content-Type": "application/json",
                    "X-Worker-Run-ID": worker_run_id
                },
                json={"file_id": file_id},
                timeout=90
            )
            confirm_response.raise_for_status()
            video_uploaded = True
            print("MP4 uploaded directly to private Google Drive storage.")
        except Exception as upload_error:
            print("Private Google Drive upload unavailable; MP4 remains in Kaggle:", str(upload_error)[:500])

        # Report the successful MP4. Preview/AI diagnosis is best-effort;
        # a temporary AI outage must not incorrectly mark a good video as failed.
        frames = []
        report_id = None
        diagnosis_summary = "Visual inspection not available."
        try:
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
            if report_id:
                diagnosis_response = requests.post(
                    FACTORY_URL + "/api/diagnostics/analyze",
                    headers={**HEADERS, "Content-Type": "application/json"},
                    json={"report_id": report_id},
                    timeout=180
                )
                diagnosis_response.raise_for_status()
                diagnosis = diagnosis_response.json().get("diagnosis") or {}
                diagnosis_summary = diagnosis.get("summary", diagnosis_summary)
                print("Bot 001 visual inspection:", diagnosis_summary)
        except Exception as inspection_error:
            print("Video generation succeeded, but Bot 001 inspection could not finish:", str(inspection_error)[:500])

        report_job(
            job_id, worker_run_id, "completed",
            result_report_id=report_id or "",
            output_path=("Google Drive/" + job_id + ".mp4" if video_uploaded else str(output_path)),
            summary=f"Video generated successfully. Private Google Drive upload: {video_uploaded}. {len(frames)} preview frames submitted. Bot 001: {diagnosis_summary}"
        )
        print("Job completed. MP4 saved in Kaggle:", output_path)
        print("Bot 001 report:", report_id or "not available")
        return True

    except Exception as error:
        try:
            report_job(
                job_id, worker_run_id, "failed",
                error=str(error)[:1800],
                summary="The Kaggle runner could not complete this video job."
            )
        except Exception as report_error:
            print("Could not report job failure to the factory:", str(report_error)[:500])
        raise

# Run one job per cell execution. Re-run this cell to check for another approved job.
# Keep the notebook session active; Kaggle is not an always-on worker.
run_one_approved_job()
