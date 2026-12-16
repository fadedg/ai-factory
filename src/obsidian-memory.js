const REPOSITORY = "fadedg/obsidian-ai-factory-memory";
const API_ROOT = "https://api.github.com";
const MEMORY_FILES = [
  "AI-Manager/Core-Memory.md",
  "Bot-001/Core-Memory.md",
  "Production/Production-Memory.md",
  "Research/Research-Memory.md",
  "Shared-Knowledge/Knowledge-Base.md",
];
const MAX_FILE_CHARACTERS = 12000;
const MAX_TOTAL_CHARACTERS = 30000;

function decodeBase64Utf8(value) {
  const binary = atob(value.replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export async function loadObsidianMemory(env) {
  if (typeof env.MEMORY_GITHUB_TOKEN !== "string" || !env.MEMORY_GITHUB_TOKEN.trim()) {
    throw new Error("The Obsidian memory GitHub token is not configured.");
  }

  const files = await Promise.all(MEMORY_FILES.map(async path => {
    const response = await fetch(
      API_ROOT + "/repos/" + REPOSITORY + "/contents/" + path.split("/").map(encodeURIComponent).join("/"),
      {
        headers: {
          "Accept": "application/vnd.github+json",
          "Authorization": "Bearer " + env.MEMORY_GITHUB_TOKEN,
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "AI-Factory-Obsidian-Memory",
        },
        cf: { cacheTtl: 0, cacheEverything: false },
      },
    );
    if (!response.ok) {
      const status = response.status;
      await response.body?.cancel();
      throw new Error("GitHub memory read failed for " + path + " (HTTP " + status + ").");
    }
    const file = await response.json();
    if (file.type !== "file" || file.encoding !== "base64" || typeof file.content !== "string") {
      throw new Error("GitHub returned an unsupported memory file format for " + path + ".");
    }
    const content = decodeBase64Utf8(file.content).slice(0, MAX_FILE_CHARACTERS).trim();
    return { path, content };
  }));

  const combined = files.map(file => "## " + file.path + "\n" + file.content).join("\n\n");
  if (combined.length > MAX_TOTAL_CHARACTERS) {
    throw new Error("The Obsidian memory set exceeds the configured size limit.");
  }
  return { repository: REPOSITORY, files, memoryText: combined };
}

export async function handleObsidianMemory(request, env, isOwnerAuthenticated) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/memory/obsidian") return null;
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Use GET to read Obsidian memory." }), {
      status: 405,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Allow": "GET" },
    });
  }
  if (!(await isOwnerAuthenticated(request, env))) {
    return new Response(JSON.stringify({ error: "Owner login required." }), {
      status: 401,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  try {
    const memory = await loadObsidianMemory(env);
    return new Response(JSON.stringify({ ok: true, ...memory }), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Obsidian memory read failed:", error);
    return new Response(JSON.stringify({ error: "Obsidian memory could not be loaded. Check the GitHub token and repository permissions." }), {
      status: 503,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
}
