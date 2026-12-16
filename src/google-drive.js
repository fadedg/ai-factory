// Private Google Drive storage helpers for AI Factory.
// Required Worker secrets: GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET,
// GOOGLE_DRIVE_REFRESH_TOKEN. Files are never made public or shared.

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_API = "https://www.googleapis.com/drive/v3";

function configured(env) {
  return ["GOOGLE_DRIVE_CLIENT_ID", "GOOGLE_DRIVE_CLIENT_SECRET", "GOOGLE_DRIVE_REFRESH_TOKEN"]
    .every(key => typeof env[key] === "string" && env[key].length > 0);
}

export async function getDriveAccessToken(env) {
  if (!configured(env)) {
    throw new Error("Google Drive is not configured. Add the three Google Drive OAuth Worker secrets.");
  }
  const body = new URLSearchParams({
    client_id: env.GOOGLE_DRIVE_CLIENT_ID,
    client_secret: env.GOOGLE_DRIVE_CLIENT_SECRET,
    refresh_token: env.GOOGLE_DRIVE_REFRESH_TOKEN,
    grant_type: "refresh_token",
  });
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    console.error("Google Drive token refresh failed:", response.status, detail);
    throw new Error("Google Drive authorization could not be refreshed.");
  }
  const data = await response.json();
  if (typeof data.access_token !== "string" || !data.access_token) {
    throw new Error("Google did not return a Drive access token.");
  }
  return data.access_token;
}

export async function createDriveUploadSession(env, { name, size, jobId, workerRunId }) {
  if (!Number.isSafeInteger(size) || size < 1 || size > 1024 * 1024 * 1024) {
    throw new Error("Video size must be between 1 byte and 1 GB.");
  }
  const token = await getDriveAccessToken(env);
  const response = await fetch(DRIVE_API + "/files?uploadType=resumable&fields=id,name,mimeType,size", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": "video/mp4",
      "X-Upload-Content-Length": String(size),
    },
    body: JSON.stringify({
      name: String(name).slice(0, 120),
      mimeType: "video/mp4",
      appProperties: { aiFactoryJobId: jobId, aiFactoryWorkerRunId: workerRunId },
    }),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    console.error("Google Drive resumable session creation failed:", response.status, detail);
    throw new Error("Google Drive could not prepare a private video upload.");
  }
  const uploadUrl = response.headers.get("Location");
  if (!uploadUrl || !uploadUrl.startsWith("https://www.googleapis.com/upload/drive/")) {
    throw new Error("Google Drive returned an invalid resumable upload URL.");
  }
  return { upload_url: uploadUrl, size };
}

export async function getDriveFileMetadata(env, fileId) {
  const token = await getDriveAccessToken(env);
  const response = await fetch(DRIVE_API + "/files/" + encodeURIComponent(fileId) + "?fields=id,name,mimeType,size,trashed,appProperties", {
    headers: { Authorization: "Bearer " + token },
  });
  if (!response.ok) throw new Error("Google Drive could not verify the uploaded video.");
  const file = await response.json();
  if (file.trashed || file.mimeType !== "video/mp4" || !file.id || !file.appProperties?.aiFactoryJobId || !file.appProperties?.aiFactoryWorkerRunId) {
    throw new Error("The uploaded Drive file is not a valid MP4.");
  }
  return file;
}

export async function streamDriveFile(request, env, fileId) {
  const token = await getDriveAccessToken(env);
  const headers = { Authorization: "Bearer " + token };
  const range = request.headers.get("Range");
  if (range) headers.Range = range;
  const upstream = await fetch(
    DRIVE_API + "/files/" + encodeURIComponent(fileId) + "?alt=media",
    { headers }
  );
  if (!upstream.ok && upstream.status !== 206) {
    console.error("Google Drive media fetch failed:", upstream.status);
    return new Response(JSON.stringify({ error: "The private video could not be loaded from Google Drive." }), {
      status: upstream.status === 404 ? 404 : 502,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  const responseHeaders = new Headers();
  responseHeaders.set("Content-Type", "video/mp4");
  responseHeaders.set("Cache-Control", "private, no-store");
  responseHeaders.set("Content-Disposition", 'inline; filename="ai-factory-video.mp4"');
  for (const key of ["Content-Length", "Content-Range", "Accept-Ranges"]) {
    const value = upstream.headers.get(key);
    if (value) responseHeaders.set(key, value);
  }
  responseHeaders.set("Accept-Ranges", "bytes");
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}
