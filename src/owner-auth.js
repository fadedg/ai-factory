// Owner-only session authentication for the AI Factory.
// Configure OWNER_PASSWORD and OWNER_SESSION_SECRET as Worker secrets.
// The password is never stored in browser storage; sessions use a signed HttpOnly cookie.

const COOKIE_NAME = "af_owner";
const SESSION_SECONDS = 12 * 60 * 60;

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  },
});

function base64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function signingKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function createSession(secret) {
  const payload = base64url(new TextEncoder().encode(JSON.stringify({
    exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS,
  })));
  const signature = await crypto.subtle.sign("HMAC", await signingKey(secret), new TextEncoder().encode(payload));
  return payload + "." + base64url(new Uint8Array(signature));
}

async function validSession(request, secret) {
  if (typeof secret !== "string" || secret.length < 32) return false;
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.split(";").map(part => part.trim()).find(part => part.startsWith(COOKIE_NAME + "="));
  if (!match) return false;
  const token = match.slice(COOKIE_NAME.length + 1);
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return false;
  try {
    const key = await signingKey(secret);
    const verified = await crypto.subtle.verify("HMAC", key, fromBase64url(signature), new TextEncoder().encode(payload));
    if (!verified) return false;
    const data = JSON.parse(new TextDecoder().decode(fromBase64url(payload)));
    return Number.isInteger(data.exp) && data.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

function sameOrigin(request, url) {
  return request.headers.get("Origin") === url.origin;
}

export async function isOwnerAuthenticated(request, env) {
  return validSession(request, env.OWNER_SESSION_SECRET);
}

export async function handleOwnerAuth(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/auth/")) return null;

  if (url.pathname === "/api/auth/session" && request.method === "GET") {
    const authenticated = await isOwnerAuthenticated(request, env);
    return json({ authenticated });
  }

  if (url.pathname === "/api/auth/login" && request.method === "POST") {
    if (!sameOrigin(request, url)) return json({ error: "This request is not allowed." }, 403);
    if (typeof env.OWNER_PASSWORD !== "string" || env.OWNER_PASSWORD.length < 20 ||
        typeof env.OWNER_SESSION_SECRET !== "string" || env.OWNER_SESSION_SECRET.length < 32) {
      return json({ error: "Owner login is not configured yet. Set the two required Worker secrets first." }, 503);
    }
    if (!request.headers.get("content-type")?.includes("application/json")) {
      return json({ error: "Send a JSON request." }, 415);
    }
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (env.CHAT_LIMITER) {
      const limit = await env.CHAT_LIMITER.limit({ key: "owner-login:" + ip });
      if (!limit.success) return json({ error: "Too many sign-in attempts. Please wait a minute and try again." }, 429);
    }
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid login request." }, 400); }
    if (typeof body.password !== "string" || body.password.length > 256) {
      return json({ error: "Enter your owner password." }, 400);
    }

    const suppliedHash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body.password));
    const expectedHash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(env.OWNER_PASSWORD));
    const a = new Uint8Array(suppliedHash);
    const b = new Uint8Array(expectedHash);
    let difference = 0;
    for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
    if (difference !== 0) return json({ error: "That password is not correct." }, 401);

    const token = await createSession(env.OWNER_SESSION_SECRET);
    return json({ ok: true }, 200, {
      "Set-Cookie": COOKIE_NAME + "=" + token + "; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=" + SESSION_SECONDS,
    });
  }

  if (url.pathname === "/api/auth/logout" && request.method === "POST") {
    if (!sameOrigin(request, url)) return json({ error: "This request is not allowed." }, 403);
    return json({ ok: true }, 200, {
      "Set-Cookie": COOKIE_NAME + "=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0",
    });
  }

  return json({ error: "Authentication route or method not found." }, 404);
}
