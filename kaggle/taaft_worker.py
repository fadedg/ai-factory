#!/usr/bin/env python3
"""Render one owner-approved TAAFT clip bundle and return the MP4 to AI Factory.

TAAFT generation and clip download remain manual. This worker only assembles
clips already supplied by the owner, then uploads the finished MP4 to the
existing private VIDEO_BUCKET route when that binding is configured.
"""
import base64
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import requests

FACTORY_URL = os.environ.get("AI_FACTORY_URL", "https://ai-factory.leoschneider1134.workers.dev").rstrip("/")
RENDERER = Path(__file__).with_name("taaft_ffmpeg_renderer.py")
OUTPUT_DIR = Path("/kaggle/working/ai_factory_render")
MAX_UPLOAD_BYTES = 50 * 1024 * 1024


def get_token():
    try:
        from kaggle_secrets import UserSecretsClient
        token = UserSecretsClient().get_secret("KAGGLE_BRIDGE_TOKEN")
    except Exception:
        token = os.environ.get("KAGGLE_BRIDGE_TOKEN")
    if not token or len(token) < 32:
        raise RuntimeError("KAGGLE_BRIDGE_TOKEN is missing from Kaggle Secrets.")
    return token


def api_headers(token, content_type=None):
    headers = {"Authorization": "Bearer " + token}
    if content_type:
        headers["Content-Type"] = content_type
    return headers


def claim_job(token):
    response = requests.post(FACTORY_URL + "/api/kaggle/taaft/next",
                             headers=api_headers(token), timeout=45)
    response.raise_for_status()
    return response.json().get("job")


def report(token, job_id, run_id, status, **fields):
    payload = {"status": status, "worker_run_id": run_id, **fields}
    response = requests.post(
        f"{FACTORY_URL}/api/kaggle/jobs/{job_id}/report",
        headers=api_headers(token, "application/json"),
        json=payload, timeout=60
    )
    response.raise_for_status()
    return response.json()


def locate_bundle():
    candidates = sorted(Path("/kaggle/input").rglob("*-clips-and-edit-plan.zip"))
    if len(candidates) != 1:
        raise RuntimeError(
            "Attach exactly one private Kaggle Dataset containing the exported "
            "*-clips-and-edit-plan.zip. Found: " + str([str(p) for p in candidates])
        )
    return candidates[0]


def render(bundle):
    if not RENDERER.is_file():
        raise FileNotFoundError("TAAFT FFmpeg renderer is missing: " + str(RENDERER))
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        raise RuntimeError("FFmpeg and FFprobe are required. Install ffmpeg in the notebook.")
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    command = [sys.executable, str(RENDERER), str(bundle),
               "--output-dir", str(OUTPUT_DIR), "--voice", "en-US-AriaNeural"]
    subprocess.run(command, check=True)
    candidates = sorted(OUTPUT_DIR.glob("*.mp4"), key=lambda p: p.stat().st_mtime)
    if not candidates:
        raise RuntimeError("Renderer completed without producing an MP4.")
    video = candidates[-1]
    if video.stat().st_size < 100_000:
        raise RuntimeError("Rendered MP4 is unexpectedly small.")
    return video


def upload_video(token, job_id, run_id, video):
    if video.stat().st_size > MAX_UPLOAD_BYTES:
        raise RuntimeError(
            f"Rendered MP4 is {video.stat().st_size} bytes; private site uploads are limited to "
            f"{MAX_UPLOAD_BYTES} bytes. Download it from Kaggle or re-render with a smaller bitrate."
        )
    with video.open("rb") as stream:
        response = requests.post(
            f"{FACTORY_URL}/api/kaggle/jobs/{job_id}/video",
            headers={**api_headers(token, "video/mp4"), "X-Worker-Run-ID": run_id},
            data=stream, timeout=240
        )
    if not response.ok:
        raise RuntimeError("Private site upload unavailable: HTTP " + str(response.status_code) +
                           " · " + response.text[:300])
    return response.json()


def get_optional_secret(name):
    try:
        from kaggle_secrets import UserSecretsClient
        value = UserSecretsClient().get_secret(name)
        if value:
            return value
    except Exception:
        pass
    return os.environ.get(name)


def send_email_fallback(video, episode_title, job_id):
    """Send the MP4 as an attachment only when the owner configured Resend secrets."""
    api_key = get_optional_secret("RESEND_API_KEY")
    recipient = get_optional_secret("VIDEO_DELIVERY_EMAIL")
    sender = get_optional_secret("RESEND_FROM_EMAIL")
    if not (api_key and recipient and sender):
        return "Email fallback is not configured (RESEND_API_KEY, VIDEO_DELIVERY_EMAIL, RESEND_FROM_EMAIL)."
    # Resend permits up to 40 MB per message after Base64 encoding; keep a margin.
    if video.stat().st_size > 25 * 1024 * 1024:
        return "Email fallback skipped: MP4 exceeds the 25 MB raw attachment safety limit."
    encoded = base64.b64encode(video.read_bytes()).decode("ascii")
    response = requests.post(
        "https://api.resend.com/emails",
        headers={"Authorization": "Bearer " + api_key,
                 "Content-Type": "application/json",
                 "Idempotency-Key": "ai-factory-taaft-" + job_id},
        json={
            "from": sender,
            "to": [recipient],
            "subject": "Your AI Factory Short is ready: " + str(episode_title)[:120],
            "text": "Your finished AI Factory Short is attached. It has been rendered and checked. Please review it before publishing.",
            "attachments": [{"filename": video.name, "content": encoded,
                             "content_type": "video/mp4"}]
        },
        timeout=180
    )
    if not response.ok:
        raise RuntimeError("Resend email failed: HTTP " + str(response.status_code) + " · " + response.text[:400])
    data = response.json()
    return "MP4 email attachment sent (Resend message ID " + str(data.get("id", "accepted")) + ")."


def run_one():
    token = get_token()
    job = claim_job(token)
    if not job:
        print("No owner-approved TAAFT render jobs are waiting.")
        return False
    job_id, run_id = job["id"], job["worker_run_id"]
    params = job.get("parameters") or {}
    if job.get("job_type") != "taaft_short_production" or params.get("workflow") != "taaft_manual_clips_ffmpeg_render":
        report(token, job_id, run_id, "failed", error="Unsupported TAAFT render job package.")
        raise RuntimeError("Claimed job is not a TAAFT manual-clip render job.")
    try:
        bundle = locate_bundle()
        print("Using owner-supplied edit bundle:", bundle)
        video = render(bundle)
        report_summary = "TAAFT clips assembled and checked by FFmpeg renderer. MP4: " + video.name
        upload_note = "MP4 remains in Kaggle because private site storage is not configured or upload failed."
        try:
            uploaded = upload_video(token, job_id, run_id, video)
            upload_note = "MP4 uploaded to private AI Factory storage (" + str(uploaded.get("video_size", video.stat().st_size)) + " bytes)."
        except Exception as upload_error:
            print("Private site delivery not available:", str(upload_error)[:500])
            try:
                email_note = send_email_fallback(video, params.get("episode_title", job.get("prompt", "AI Factory Short")), job_id)
                upload_note += " " + email_note
            except Exception as email_error:
                upload_note += " Email fallback failed: " + str(email_error)[:350]
                print("Email fallback not available:", str(email_error)[:500])
        report_summary += " " + upload_note
        report(token, job_id, run_id, "completed",
               output_path=str(video), summary=report_summary)
        print("\nRENDER COMPLETE:", video)
        print(report_summary)
        return True
    except Exception as error:
        try:
            report(token, job_id, run_id, "failed",
                   output_path="", summary="TAAFT clip render failed.",
                   error=str(error)[:1800])
        except Exception as report_error:
            print("Could not report failure:", str(report_error)[:300])
        raise


if __name__ == "__main__":
    run_one()
