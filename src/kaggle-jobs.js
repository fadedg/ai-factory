import { isOwnerAuthenticated } from "./owner-auth.js";
import { createDriveUploadSession, getDriveFileMetadata, streamDriveFile } from "./google-drive.js";

// Approved, allow-listed Kaggle job queue for Bot 001.
// This module never accepts shell commands or arbitrary notebook code.
// Browser requests may create and approve jobs; Kaggle may only claim approved jobs
// and report the outcome of a job it has claimed.

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });

function authorizedKaggle(request, env) {
  const expected = env.KAGGLE_BRIDGE_TOKEN;
  return typeof expected === "string" &&
    expected.length >= 32 &&
    request.headers.get("Authorization") === `Bearer ${expected}`;
}

function sameOrigin(request, url) {
  return request.headers.get("Origin") === url.origin;
}

export async function ensureJobsTable(db) {
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS kaggle_jobs (
      id TEXT PRIMARY KEY,
      job_type TEXT NOT NULL,
      prompt TEXT NOT NULL,
      parameters TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_approval',
      requested_by TEXT NOT NULL DEFAULT 'bot001',
      approved_at TEXT,
      started_at TEXT,
      completed_at TEXT,
      worker_run_id TEXT,
      result_report_id TEXT,
      output_path TEXT,
      video_key TEXT,
      video_size INTEGER,
      result_summary TEXT,
      error TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `).run();
  const columns = await db.prepare("PRAGMA table_info(kaggle_jobs)").all();
  const names = (columns.results || []).map(column => column.name);
  if (!names.includes("video_key")) await db.prepare("ALTER TABLE kaggle_jobs ADD COLUMN video_key TEXT").run();
  if (!names.includes("video_size")) await db.prepare("ALTER TABLE kaggle_jobs ADD COLUMN video_size INTEGER").run();
  await db.prepare(
    "CREATE INDEX IF NOT EXISTS idx_kaggle_jobs_status_created ON kaggle_jobs(status, created_at)"
  ).run();
}

function validateVideoRequest(body) {
  if (!body || body.job_type !== "wan_video") {
    return { error: "Only the predefined wan_video job type is supported." };
  }
  if (typeof body.prompt !== "string" || !body.prompt.trim() || body.prompt.length > 1200) {
    return { error: "prompt must contain 1 to 1,200 characters." };
  }

  const input = body.parameters && typeof body.parameters === "object" ? body.parameters : {};
  const allowed = {
    width: [832, 832],
    height: [480, 480],
    frames: [9, 17],
    steps: [10, 20],
    fps: [8, 8],
  };
  const parameters = {};
  for (const [key, [minimum, maximum]] of Object.entries(allowed)) {
    const value = input[key] ?? ({ width: 832, height: 480, frames: 9, steps: 20, fps: 8 })[key];
    if (!Number.isInteger(value) || value < minimum || value > maximum) {
      return { error: `parameters.${key} must be an allowed integer (${minimum}-${maximum}).` };
    }
    parameters[key] = value;
  }
  return { prompt: body.prompt.trim(), parameters };
}

export async function createPendingVideoJob(db, prompt) {
  await ensureJobsTable(db);
  const id = crypto.randomUUID();
  const parameters = { width: 832, height: 480, frames: 9, steps: 20, fps: 8 };
  await db.prepare(
    "INSERT INTO kaggle_jobs (id, job_type, prompt, parameters, status, requested_by) VALUES (?, 'wan_video', ?, ?, 'pending_approval', 'bot001')"
  ).bind(id, prompt.trim().slice(0, 1200), JSON.stringify(parameters)).run();
  await db.prepare(
    "INSERT INTO activity_log (id, activity_type, message, details) VALUES (?, 'kaggle_job', ?, ?)"
  ).bind(crypto.randomUUID(), "Bot 001 proposed a Wan 2.1 video-generation job for owner approval.", JSON.stringify({ job_id: id, status: "pending_approval" })).run();
  return { id, parameters };
}

export async function handleKaggleJobs(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/kaggle/jobs") &&
      !url.pathname.startsWith("/api/jobs")) return null;

  if (!env.DB) return json({ error: "Factory database is unavailable." }, 503);

  try {
    await ensureJobsTable(env.DB);

    // User-facing list of jobs and approvals.
    if (url.pathname === "/api/jobs" && request.method === "GET") {
      if (!(await isOwnerAuthenticated(request, env))) return json({ error: "Owner login required." }, 401);
      const result = await env.DB.prepare(
        "SELECT id, job_type, prompt, parameters, status, requested_by, approved_at, started_at, completed_at, result_report_id, output_path, video_key, video_size, result_summary, error, created_at FROM kaggle_jobs ORDER BY created_at DESC LIMIT 50"
      ).all();
      return json({ ok: true, jobs: (result.results || []).map(job => ({
        ...job,
        parameters: JSON.parse(job.parameters)
      })) });
    }

    // Queue a proposed video task. It is NOT executable until explicitly approved.
    if (url.pathname === "/api/jobs/request" && request.method === "POST") {
      if (!sameOrigin(request, url)) return json({ error: "This request is not allowed." }, 403);
      if (env.CHAT_LIMITER) {
        const ip = request.headers.get("CF-Connecting-IP") || "unknown";
        const limit = await env.CHAT_LIMITER.limit({ key: "video-job-request:" + ip });
        if (!limit.success) return json({ error: "Too many video requests. Please wait a minute and try again." }, 429);
      }
      if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "Send a JSON request." }, 415);
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON request." }, 400); }
      const valid = validateVideoRequest(body);
      if (valid.error) return json({ error: valid.error }, 400);

      const id = crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO kaggle_jobs (id, job_type, prompt, parameters, status, requested_by) VALUES (?, 'wan_video', ?, ?, 'pending_approval', 'bot001')"
      ).bind(id, valid.prompt, JSON.stringify(valid.parameters)).run();

      await env.DB.prepare(
        "INSERT INTO activity_log (id, activity_type, message, details) VALUES (?, 'kaggle_job', ?, ?)"
      ).bind(crypto.randomUUID(), "Bot 001 proposed a Wan 2.1 video-generation job for approval.", JSON.stringify({ job_id: id, status: "pending_approval" })).run();

      return json({ ok: true, job_id: id, status: "pending_approval", parameters: valid.parameters }, 201);
    }

    // Explicit owner action. Rejection and approval are separate, auditable transitions.
    const decisionMatch = url.pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})\/(approve|reject)$/i);
    if (decisionMatch && request.method === "POST") {
      if (!sameOrigin(request, url)) return json({ error: "This request is not allowed." }, 403);
      if (!(await isOwnerAuthenticated(request, env))) return json({ error: "Owner login required." }, 401);
      const [, id, decision] = decisionMatch;
      const nextStatus = decision.toLowerCase() === "approve" ? "approved" : "rejected";
      const result = await env.DB.prepare(
        "UPDATE kaggle_jobs SET status = ?, approved_at = CASE WHEN ? = 'approved' THEN CURRENT_TIMESTAMP ELSE approved_at END, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'pending_approval' RETURNING id, status"
      ).bind(nextStatus, nextStatus, id).first();
      if (!result) return json({ error: "Job not found or it is no longer awaiting approval." }, 409);

      await env.DB.prepare(
        "INSERT INTO activity_log (id, activity_type, message, details) VALUES (?, 'kaggle_job_decision', ?, ?)"
      ).bind(crypto.randomUUID(), `Owner ${nextStatus} a Kaggle video job.`, JSON.stringify({ job_id: id, status: nextStatus })).run();

      return json({ ok: true, job: result });
    }

    // Kaggle worker: only a valid bridge token can claim a job already approved by the owner.
    if (url.pathname === "/api/kaggle/jobs/next" && request.method === "POST") {
      if (!authorizedKaggle(request, env)) return json({ error: "Unauthorized." }, 401);
      const workerRunId = crypto.randomUUID();
      const job = await env.DB.prepare(`
        UPDATE kaggle_jobs
        SET status = 'running', started_at = CURRENT_TIMESTAMP,
            worker_run_id = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = (
          SELECT id FROM kaggle_jobs
          WHERE status = 'approved'
          ORDER BY created_at ASC LIMIT 1
        ) AND status = 'approved'
        RETURNING id, job_type, prompt, parameters, worker_run_id
      `).bind(workerRunId).first();

      if (!job) return json({ ok: true, job: null, message: "No approved jobs are waiting." });
      return json({ ok: true, job: { ...job, parameters: JSON.parse(job.parameters) } });
    }

    // Owner-only MP4 playback proxied from the private Google Drive file.
    const videoViewMatch = url.pathname.match(/^\/api\/jobs\/([0-9a-f-]{36})\/video$/i);
    if (videoViewMatch && request.method === "GET") {
      if (!(await isOwnerAuthenticated(request, env))) return json({ error: "Owner login required." }, 401);
      const job = await env.DB.prepare(
        "SELECT status, video_key FROM kaggle_jobs WHERE id = ?"
      ).bind(videoViewMatch[1]).first();
      if (!job || job.status !== "completed" || !job.video_key) return json({ error: "Video is not available yet." }, 404);
      try {
        return await streamDriveFile(request, env, job.video_key);
      } catch (error) {
        console.error("Private Google Drive playback failed:", error);
        return json({ error: "Private video playback is temporarily unavailable." }, 503);
      }
    }

    // Kaggle asks the Worker to create a Drive resumable-upload session.
    // The Worker keeps OAuth credentials; the large MP4 travels directly from Kaggle to Drive.
    const driveSessionMatch = url.pathname.match(/^\/api\/kaggle\/jobs\/([0-9a-f-]{36})\/drive-upload-session$/i);
    if (driveSessionMatch && request.method === "POST") {
      if (!authorizedKaggle(request, env)) return json({ error: "Unauthorized." }, 401);
      if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "Send a JSON request." }, 415);
      const workerRunId = request.headers.get("X-Worker-Run-ID") || "";
      if (!workerRunId || workerRunId.length > 120) return json({ error: "A valid worker run ID is required." }, 400);
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid upload request." }, 400); }
      const size = Number(body.size);
      const job = await env.DB.prepare(
        "SELECT id FROM kaggle_jobs WHERE id = ? AND status = 'running' AND worker_run_id = ?"
      ).bind(driveSessionMatch[1], workerRunId).first();
      if (!job) return json({ error: "Job not found or worker run does not own this job." }, 409);
      try {
        const session = await createDriveUploadSession(env, {
          name: "ai-factory-" + driveSessionMatch[1] + ".mp4",
          size,
          jobId: driveSessionMatch[1],
          workerRunId
        });
        return json({ ok: true, ...session });
      } catch (error) {
        console.error("Google Drive upload session failed:", error);
        return json({ error: error.message || "Could not prepare Google Drive upload." }, 503);
      }
    }

    // Kaggle confirms the direct Drive upload. File appProperties bind it to this exact job/run.
    const driveCompleteMatch = url.pathname.match(/^\/api\/kaggle\/jobs\/([0-9a-f-]{36})\/drive-upload-complete$/i);
    if (driveCompleteMatch && request.method === "POST") {
      if (!authorizedKaggle(request, env)) return json({ error: "Unauthorized." }, 401);
      if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "Send a JSON request." }, 415);
      const workerRunId = request.headers.get("X-Worker-Run-ID") || "";
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid upload confirmation." }, 400); }
      if (typeof body.file_id !== "string" || body.file_id.length > 256) return json({ error: "A valid Drive file ID is required." }, 400);
      const job = await env.DB.prepare(
        "SELECT id FROM kaggle_jobs WHERE id = ? AND status = 'running' AND worker_run_id = ?"
      ).bind(driveCompleteMatch[1], workerRunId).first();
      if (!job) return json({ error: "Job not found or worker run does not own this job." }, 409);
      try {
        const file = await getDriveFileMetadata(env, body.file_id);
        if (file.appProperties.aiFactoryJobId !== driveCompleteMatch[1] ||
            file.appProperties.aiFactoryWorkerRunId !== workerRunId) {
          return json({ error: "Drive file does not belong to this job and worker run." }, 403);
        }
        const size = Number(file.size);
        if (!Number.isSafeInteger(size) || size < 1 || size > 1024 * 1024 * 1024) return json({ error: "Uploaded MP4 size is invalid." }, 400);
        await env.DB.prepare(
          "UPDATE kaggle_jobs SET video_key = ?, video_size = ?, output_path = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'running' AND worker_run_id = ?"
        ).bind(file.id, size, "Google Drive/" + file.name, driveCompleteMatch[1], workerRunId).run();
        return json({ ok: true, file_id: file.id, video_size: size });
      } catch (error) {
        console.error("Google Drive upload confirmation failed:", error);
        return json({ error: error.message || "Could not verify the Google Drive upload." }, 503);
      }
    }

    // Kaggle worker: report only against a job currently assigned to this worker run.
    const reportMatch = url.pathname.match(/^\/api\/kaggle\/jobs\/([0-9a-f-]{36})\/report$/i);
    if (reportMatch && request.method === "POST") {
      if (!authorizedKaggle(request, env)) return json({ error: "Unauthorized." }, 401);
      if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "Send a JSON request." }, 415);
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON report." }, 400); }
      if (!["completed", "failed"].includes(body.status)) return json({ error: "status must be completed or failed." }, 400);
      for (const key of ["worker_run_id", "result_report_id", "output_path", "summary", "error"]) {
        if (body[key] !== undefined && (typeof body[key] !== "string" || body[key].length > 2000)) {
          return json({ error: `${key} must be text no longer than 2,000 characters.` }, 400);
        }
      }
      if (typeof body.worker_run_id !== "string" || !body.worker_run_id) return json({ error: "worker_run_id is required." }, 400);
      const nextStatus = body.status;
      const result = await env.DB.prepare(
        "UPDATE kaggle_jobs SET status = ?, completed_at = CURRENT_TIMESTAMP, result_report_id = ?, output_path = ?, result_summary = ?, error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'running' AND worker_run_id = ? RETURNING id, status"
      ).bind(nextStatus, body.result_report_id || null, body.output_path || null, body.summary || null, body.error || null, reportMatch[1], body.worker_run_id).first();
      if (!result) return json({ error: "Job not found or worker run does not own this job." }, 409);

      await env.DB.prepare(
        "INSERT INTO activity_log (id, activity_type, message, details) VALUES (?, 'kaggle_job_result', ?, ?)"
      ).bind(crypto.randomUUID(), `Kaggle video job ${nextStatus}.`, JSON.stringify({ job_id: reportMatch[1], status: nextStatus, report_id: body.result_report_id || null })).run();

      return json({ ok: true, job: result });
    }

    return json({ error: "Job route or method not found." }, 404);
  } catch (error) {
    console.error("Kaggle job queue request failed:", error);
    return json({ error: "The job queue could not complete this request." }, 503);
  }
}
