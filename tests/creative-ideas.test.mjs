import test from "node:test";
import assert from "node:assert/strict";
import { chooseIdeaSlate, createIdeas, developIdea, isDuplicateIdea, MATURE_COMEDY_GUIDANCE, validateTaaftPackage, completeTaaftEditNotes } from "../src/creative.js";

const lockedRenderStyle = "Premium stylized 3D animated comedy, chunky rounded toy-like character design, expressive oversized heads and compact bodies, sculpted facial features, slightly glossy clay-vinyl materials, soft cinematic lighting, shallow depth of field, warm moody color grading, vertical 9:16.";
function validTaaftPackage() {
  const character = "A tired office worker with an oversized square head, tiny body, drooping eyelids, thick eyebrows, and a wrinkled green suit.";
  const setting = "A cramped office elevator with brushed steel walls, flickering ceiling light, and a tiny potted fern.";
  return {
    clips: Array.from({ length: 5 }, (_, index) => ({
      clip_number: index + 1,
      duration_seconds: 10,
      character_description: character,
      setting_description: setting,
      prompt: lockedRenderStyle + " " + character + " " + setting + " Quick cuts from a medium shot to an extreme close-up as the worker calmly presses the elevator button. The worker says, \"I have made a terrible professional decision.\"",
      edit_notes: "Word-by-word captions; highlight the punchline word TERRIBLE in yellow. Add a small pill label OFFICE POLICY from 0:03 to 0:05. Add a soft cartoon CLICK sound effect at 0:04." + (index === 4 ? " Hard cut on the final frame." : "")
    }))
  };
}

test("accepts five ten-second clips with ordinary quoted dialogue", () => {
  assert.equal(validateTaaftPackage(validTaaftPackage()), null);
});

test("does not require TAAFT dialogue tags, language markers, or speaker IDs", () => {
  const pack = validTaaftPackage();
  pack.clips[0].prompt = pack.clips[0].prompt.replace("The worker says, \"I have made a terrible professional decision.\"", "The worker says, \"No more special syntax.\"");
  assert.equal(validateTaaftPackage(pack), null);
});

test("accepts natural uncensored profanity in ordinary dialogue", () => {
  const pack = validTaaftPackage();
  pack.clips[0].prompt = pack.clips[0].prompt.replace("I have made a terrible professional decision.", "This is fucking ridiculous.");
  assert.equal(validateTaaftPackage(pack), null);
});

test("rejects packages that do not contain exactly five clips", () => {
  const pack = validTaaftPackage();
  pack.clips.pop();
  assert.match(validateTaaftPackage(pack), /exactly five TAAFT clips/);
});

test("rejects clips that are not exactly ten seconds", () => {
  const pack = validTaaftPackage();
  pack.clips[2].duration_seconds = 8;
  assert.match(validateTaaftPackage(pack), /exactly 10 seconds/);
});

test("rejects a prompt that omits the repeated character or setting description", () => {
  const pack = validTaaftPackage();
  pack.clips[0].prompt = pack.clips[0].prompt.replace(pack.clips[0].character_description, "A different character.");
  assert.match(validateTaaftPackage(pack), /repeat the full character and setting/);
});

test("completes the required editing notes deterministically", () => {
  const pack = validTaaftPackage();
  const clip = pack.clips[0];
  clip.edit_notes = completeTaaftEditNotes("", 1, { punchline: "The elevator is closed." }, clip.prompt);
  assert.match(clip.edit_notes, /word-by-word captions/i);
  assert.match(clip.edit_notes, /punchline word.*yellow/i);
  assert.match(clip.edit_notes, /pill-shaped.*0:00/i);
  assert.match(clip.edit_notes, /cartoon sound effects.*0:01.*0:06/i);
  assert.equal(validateTaaftPackage(pack), null);
});

test("adds a final-frame hard cut to clip five", () => {
  const pack = validTaaftPackage();
  pack.clips[4].edit_notes = completeTaaftEditNotes("", 5, { punchline: "The elevator is closed." }, pack.clips[4].prompt);
  assert.match(pack.clips[4].edit_notes, /hard cut on the final frame/i);
  assert.equal(validateTaaftPackage(pack), null);
});

test("selects two fresh comedy ideas without forcing a What If format", () => {
  const candidates = [
    { title: "Gravity's Lunch Break", format: "absurd rule", concept: "Gravity takes a scheduled lunch break and office workers must file incident reports." },
    { title: "The Elevator Applause", format: "social awkwardness", concept: "A man enters an elevator where every floor expects a different performance." },
    { title: "The Polite Vacuum", format: "object betrayal", concept: "A vacuum cleaner refuses to clean unless the room asks politely." }
  ];
  assert.equal(chooseIdeaSlate(candidates).length, 2);
  assert.deepEqual(chooseIdeaSlate(candidates).map(item => item.format), candidates.slice(0, 2).map(item => item.format));
});

test("Bot 001's creative guidance matches the reference animation and allows uncensored profanity", () => {
  assert.match(MATURE_COMEDY_GUIDANCE, /uncensored short-form animated comedy/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /must not be censored/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /chunky, rounded, toy-like characters/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /one coherent visual universe/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /distinct comedy engine/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /ADULT animated comedy/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /dark, cynical, absurd/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /Grim Reaper being fired/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /HARD REJECTIONS/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /water-droplet setups/i);
});

test("automatically retries a failed episode package using the fallback model", async () => {
  const pack = validTaaftPackage();
  Object.assign(pack, {
    title_options: ["The Last Bad Decision"],
    thumbnail_concept: "A character frozen in disbelief.",
    youtube_description: "An absurd adult comedy sketch.",
    character_type: "Exhausted office worker",
    character_description: pack.clips[0].character_description,
    setting_description: pack.clips[0].setting_description,
    comedy_type: "dark absurdist satire",
    dialogue_mode: "deadpan",
    ending_type: "hard-cut reversal",
    punchline: "Absolutely not.",
    production_notes: [],
    originality_check: "Original premise and punchline."
  });
  const models = [];
  const env = { AI: { async run(model) {
    models.push(model);
    if (models.length === 1) return { response: "not valid JSON" };
    return { response: JSON.stringify(pack) };
  } } };
  const result = await developIdea(env, { title: "A Bad Decision", concept: "A strange adult comedy premise." }, []);
  assert.equal(result.clips.length, 5);
  assert.deepEqual(models, ["@cf/google/gemma-4-26b-a4b-it", "@cf/meta/llama-3.2-11b-vision-instruct"]);
});

test("creates missing D1 tables before the first idea-history query and falls back to the second AI model", async () => {
  const calls = [];
  const db = {
    prepare(sql) {
      calls.push(sql);
      return {
        all: async () => ({ results: [] }),
        bind() { return this; },
        run: async () => ({ meta: { changes: 1 } })
      };
    },
    batch: async () => ({ success: true })
  };
  const ideas = [
    { title: "The Pigeon Auditor", hook: "A pigeon audits a city park.", concept: "A pigeon discovers the city has been miscounting crumbs and launches a hostile audit of the park's accounting system.", format: "role reversal", why_promising: "A clear visual authority mismatch.", originality_angle: "The pigeon treats crumbs as public funds.", source_ids: [] },
    { title: "The Haunted Printer Union", hook: "A printer demands workplace rights.", concept: "An office printer becomes sentient, forms a union with the staplers, and negotiates increasingly ridiculous workplace protections before refusing to print its own resignation.", format: "object betrayal", why_promising: "Physical office comedy with escalating demands.", originality_angle: "The machines behave like an over-organized labor committee.", source_ids: [] }
  ];
  const models = [];
  const env = {
    DB: db,
    AI: {
      async run(model) {
        models.push(model);
        if (models.length === 1) throw new Error("Primary model unavailable");
        return { response: JSON.stringify({ ideas }) };
      }
    }
  };
  const result = await createIdeas(env, "Original visual-first comedy.", { status: "not_configured", note: "No research.", sources: [] });
  assert.equal(result.length, 2);
  assert.deepEqual(models, ["@cf/google/gemma-4-26b-a4b-it", "@cf/meta/llama-3.2-11b-vision-instruct"]);
  const firstSelect = calls.findIndex(sql => sql.trim().startsWith("SELECT title, concept"));
  const firstCreate = calls.findIndex(sql => sql.trim().startsWith("CREATE TABLE IF NOT EXISTS autonomous_runs"));
  assert.ok(firstCreate >= 0 && firstCreate < firstSelect, "D1 schema must be initialized before reading idea history");
});
