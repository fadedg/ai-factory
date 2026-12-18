import test from "node:test";
import assert from "node:assert/strict";
import { handleVideoEditor } from "../src/video-editor.js";


const SECRET = "test-only-session-secret-that-is-at-least-32-characters";

async function ownerCookie() {
  const payload = Buffer.from(JSON.stringify({
    exp: Math.floor(Date.now() / 1000) + 3600
  })).toString("base64url");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payload)
  );
  return "af_owner=" + payload + "." + Buffer.from(signature).toString("base64url");
}

function mockEnv(aiRun) {
  return {
    OWNER_SESSION_SECRET: SECRET,
    CHAT_LIMITER: { limit: async () => ({ success: true }) },
    AI: { run: aiRun }
  };
}

function request(path, { cookie, headers = {}, body, method = "POST" } = {}) {
  return new Request("https://factory.test" + path, {
    method,
    headers: {
      Origin: "https://factory.test",
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers
    },
    ...(body === undefined ? {} : { body })
  });
}

test("raw MP4 upload reaches Clef-Omni and returns a clip description", async () => {
  const cookie = await ownerCookie();
  const video = Buffer.from("test-mp4-bytes");
  const calls = [];
  const env = mockEnv(async (model, input) => {
    calls.push({ model, input });
    if (model === "@cf/cloudflare/clef-omni") {
      return { answers: { main_subject: "person", audio_content: "music" } };
    }
    if (model === "@cf/google/gemma-4-26b-a4b-it") {
      return { response: "A person appears in the clip with music in the soundtrack." };
    }
    throw new Error("Unexpected model: " + model);
  });

  const response = await handleVideoEditor(request("/api/video-editor/analyze", {
    cookie,
    headers: {
      "Content-Type": "video/mp4",
      "X-Clip-Duration": "8",
      "X-Clip-Title": "test%20clip",
      "X-Episode-Brief": "A%20short%20story"
    },
    body: video
  }), env);

  assert.equal(response.status, 200);
  const data = await response.json();
  assert.match(data.analysis.description, /person/);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].model, "@cf/cloudflare/clef-omni");
  assert.equal(calls[0].input.videos.length, 1);
  assert.equal(calls[0].input.videos[0], "data:video/mp4;base64," + video.toString("base64"));
  assert.equal(calls[0].input.questions.main_subject.type, "choice");
  assert.equal(calls[1].model, "@cf/google/gemma-4-26b-a4b-it");
});

test("analysis rejects requests without an owner session", async () => {
  let called = false;
  const env = mockEnv(async () => { called = true; return {}; });
  const response = await handleVideoEditor(request("/api/video-editor/analyze", {
    headers: { "Content-Type": "video/mp4", "X-Clip-Duration": "8" },
    body: Buffer.from("clip")
  }), env);
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test("analysis rejects unsupported media types before calling AI", async () => {
  const cookie = await ownerCookie();
  let called = false;
  const env = mockEnv(async () => { called = true; return {}; });
  const response = await handleVideoEditor(request("/api/video-editor/analyze", {
    cookie,
    headers: { "Content-Type": "application/octet-stream", "X-Clip-Duration": "8" },
    body: Buffer.from("clip")
  }), env);
  assert.equal(response.status, 415);
  assert.equal(called, false);
});

test("analysis rejects invalid clip duration before reading video or calling AI", async () => {
  const cookie = await ownerCookie();
  let called = false;
  const env = mockEnv(async () => { called = true; return {}; });
  const response = await handleVideoEditor(request("/api/video-editor/analyze", {
    cookie,
    headers: { "Content-Type": "video/mp4", "X-Clip-Duration": "61" },
    body: Buffer.from("clip")
  }), env);
  assert.equal(response.status, 413);
  assert.equal(called, false);
});

test("analysis rejects clips over the 16 MB model limit", async () => {
  const cookie = await ownerCookie();
  let called = false;
  const env = mockEnv(async () => { called = true; return {}; });
  const response = await handleVideoEditor(request("/api/video-editor/analyze", {
    cookie,
    headers: { "Content-Type": "video/mp4", "X-Clip-Duration": "8" },
    body: new Uint8Array(16 * 1024 * 1024 + 1)
  }), env);
  assert.equal(response.status, 413);
  assert.equal(called, false);
});

test("editing planner returns a bounded proposal for supplied clips", async () => {
  const cookie = await ownerCookie();
  const env = mockEnv(async (model) => {
    assert.equal(model, "@cf/google/gemma-4-26b-a4b-it");
    return {
      response: JSON.stringify({
        episode_title: "A Short Test",
        creative_direction: "Build a clear hook and payoff.",
        target_duration_seconds: 30,
        scenes: [{
          clip_id: "clip-1",
          scene_role: "Opening",
          trim_start_seconds: 0,
          trim_end_seconds: 5,
          transition: "cut",
          narration: "Something unexpected happens.",
          sound_design: "Use the original soundtrack.",
          on_screen_text: "What happens next?",
          editorial_reason: "Establish the premise."
        }],
        retention_beats: ["Open with a question."],
        quality_checks: ["Check trim points."],
        monetization_safeguards: ["Use licensed audio."]
      })
    };
  });

  const response = await handleVideoEditor(request("/api/video-editor/plan", {
    cookie,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      brief: "Create a short suspenseful story.",
      format: "vertical",
      target_seconds: 30,
      clips: [{
        id: "clip-1",
        title: "Test clip",
        duration_seconds: 8,
        description: "A person enters a room."
      }]
    })
  }), env);

  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.plan.scenes.length, 1);
  assert.equal(data.plan.scenes[0].clip_id, "clip-1");
  assert.equal(data.plan.scenes[0].trim_end_seconds, 5);
  assert.equal(data.plan.scenes[0].source_title, "Test clip");
});


test("YouTube Shorts planner rejects durations over 180 seconds before calling AI", async () => {
  const cookie = await ownerCookie();
  let called = false;
  const env = mockEnv(async () => { called = true; return {}; });
  const response = await handleVideoEditor(request("/api/video-editor/plan", {
    cookie,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      brief: "Create an original short story.",
      format: "landscape",
      target_seconds: 181,
      clips: [{ id: "clip-1", title: "Test", duration_seconds: 8, description: "A person enters a room." }]
    })
  }), env);
  assert.equal(response.status, 400);
  assert.equal(called, false);
});
