// Bot 001 <-> Kaggle diagnostic bridge.
// Routed from src/index.js for authenticated Kaggle diagnostic reports.
//
// Required Cloudflare Worker secret: KAGGLE_BRIDGE_TOKEN
// The Kaggle notebook must send: Authorization: Bearer <token>

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });

function authorized(request, env) {
  const expected = env.KAGGLE_BRIDGE_TOKEN;
  const supplied = request.headers.get("Authorization") || "";
  if (typeof expected !== "string" || expected.length < 32) return false;
  return supplied === `Bearer ${expected}`;
}

async function ensureReportsTable(db) {
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS kaggle_reports (
      id TEXT PRIMARY KEY,
      run_id TEXT,
      status TEXT NOT NULL,
      summary TEXT,
      error TEXT,
      code TEXT,
      logs TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `).run();
  const columns = await db.prepare("PRAGMA table_info(kaggle_reports)").all();
  if (!(columns.results || []).some(column => column.name === "images")) {
    await db.prepare("ALTER TABLE kaggle_reports ADD COLUMN images TEXT").run();
  }
  await db.prepare(
    "CREATE INDEX IF NOT EXISTS idx_kaggle_reports_created ON kaggle_reports(created_at)"
  ).run();
}

export async function handleKaggleBridge(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/kaggle/")) return null;

  if (!env.DB) return json({ error: "Factory database is unavailable." }, 503);
  if (!authorized(request, env)) return json({ error: "Unauthorized." }, 401);

  if (url.pathname === "/api/kaggle/report" && request.method === "POST") {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return json({ error: "Send a JSON request." }, 415);
    }

    let body;
    try {
      const raw = await request.text();
      if (raw.length > 250000) return json({ error: "Report is too large (250 KB maximum)." }, 413);
      body = JSON.parse(raw);
    } catch {
      return json({ error: "Invalid JSON report." }, 400);
    }

    const allowedStatuses = new Set(["started", "completed", "failed", "diagnostic"]);
    if (!body || typeof body.status !== "string" || !allowedStatuses.has(body.status)) {
      return json({ error: "status must be started, completed, failed, or diagnostic." }, 400);
    }

    const fields = ["run_id", "summary", "error", "code", "logs"];
    const limits = { run_id: 120, summary: 2000, error: 8000, code: 50000, logs: 50000 };
    for (const field of fields) {
      if (body[field] !== undefined &&
          (typeof body[field] !== "string" || body[field].length > limits[field])) {
        return json({ error: `${field} must be text no longer than ${limits[field]} characters.` }, 400);
      }
    }

    const images = body.images === undefined ? [] : body.images;
    if (!Array.isArray(images) || images.length > 3 || images.some(image =>
      !image || typeof image.name !== "string" || image.name.length > 120 ||
      typeof image.data !== "string" || image.data.length > 75000 ||
      !/^data:image\\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image.data)
    ) || images.reduce((total, image) => total + (typeof image?.data === "string" ? image.data.length : 0), 0) > 180000) {
      return json({ error: "images must contain up to 3 small JPEG, PNG, or WebP data images (180 KB combined maximum)." }, 400);
    }

    const id = crypto.randomUUID();
    try {
      await ensureReportsTable(env.DB);
      await env.DB.prepare(
        "INSERT INTO kaggle_reports (id, run_id, status, summary, error, code, logs, images) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      ).bind(
        id,
        body.run_id || null,
        body.status,
        body.summary || null,
        body.error || null,
        body.code || null,
        body.logs || null,
        images.length ? JSON.stringify(images) : null
      ).run();

      await env.DB.prepare(
        "INSERT INTO activity_log (id, activity_type, message, details) VALUES (?, ?, ?, ?)"
      ).bind(
        crypto.randomUUID(),
        "kaggle_report",
        "Bot 001 received a Kaggle notebook report: " + body.status,
        JSON.stringify({ report_id: id, run_id: body.run_id || null, summary: body.summary || null })
      ).run();

      return json({ ok: true, report_id: id });
    } catch (error) {
      console.error("Saving Kaggle report failed:", error);
      return json({ error: "The factory could not save the Kaggle report." }, 503);
    }
  }

  if (url.pathname === "/api/kaggle/reports/latest" && request.method === "GET") {
    try {
      await ensureReportsTable(env.DB);
      const result = await env.DB.prepare(
        "SELECT id, run_id, status, summary, error, code, logs, created_at FROM kaggle_reports ORDER BY created_at DESC LIMIT 10"
      ).all();
      return json({ ok: true, reports: result.results || [] });
    } catch (error) {
      console.error("Reading Kaggle reports failed:", error);
      return json({ error: "Kaggle reports could not be read." }, 503);
    }
  }

  return json({ error: "Method or Kaggle bridge route not found." }, 404);
}
