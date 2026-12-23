import test from "node:test";
import assert from "node:assert/strict";
import { chooseIdeaSlate, createIdeas, isDuplicateIdea, MATURE_COMEDY_GUIDANCE, validateTaaftPackage } from "../src/creative.js";

test("rejects an exact title duplicate", () => {
  assert.equal(isDuplicateIdea(
    { title: "The Ocean Disappears", concept: "Every ocean suddenly vanishes and cities must adapt." },
    [{ title: "The Ocean Disappears", concept: "A different description." }]
  ), true);
});

test("rejects a paraphrased concept with substantially overlapping story details", () => {
  assert.equal(isDuplicateIdea(
    { title: "When the Seas Vanish", concept: "All oceans disappear overnight, exposing hidden cities beneath the water and forcing coastal survivors to adapt." },
    [{ title: "The Ocean Disappears", concept: "Every ocean vanishes overnight, revealing hidden underwater cities and forcing coastal survivors to adapt." }]
  ), true);
});

test("allows a clearly different hypothetical premise", () => {
  assert.equal(isDuplicateIdea(
    { title: "Everyone Hears Tomorrow", concept: "A mysterious signal lets each person hear one sentence from their own future, changing decisions across society." },
    [{ title: "The Ocean Disappears", concept: "Every ocean vanishes overnight, revealing hidden underwater cities and forcing coastal survivors to adapt." }]
  ), false);
});

test("does not classify an empty or underspecified concept as a duplicate", () => {
  assert.equal(isDuplicateIdea({ title: "", concept: "" }, [{ title: "", concept: "" }]), false);
});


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
      prompt: lockedRenderStyle + " " + character + " " + setting + " Quick cuts from a medium shot to an extreme close-up as the worker calmly presses the elevator button. The worker (S1) says: <d>[English]I have made a terrible professional decision.</d>",
      edit_notes: "Word-by-word captions; highlight the punchline word TERRIBLE in yellow. Add a small pill label OFFICE POLICY from 0:03 to 0:05. Add a soft cartoon CLICK sound effect at 0:04." + (index === 4 ? " Hard cut on the final frame." : "")
    }))
  };
}

test("accepts exactly five 10-second TAAFT clip prompts in the locked style", () => {
  assert.equal(validateTaaftPackage(validTaaftPackage()), null);
});

test("accepts harmless whitespace variations in TAAFT dialogue tag delimiters after normalization", () => {
  const pack = validTaaftPackage();
  pack.clips[0].prompt = pack.clips[0].prompt.replace("<d>[English]", "< d > [ English ]").replace("</d>", "< / d >");
  const clip = pack.clips[0];
  clip.prompt = clip.prompt.replace(/<\s*d\s*>\s*\[\s*English\s*\]/gi, "<d>[English]").replace(/<\s*\/\s*d\s*>/gi, "</d>");
  assert.equal(validateTaaftPackage(pack), null);
});

test("rejects unmatched or alternate malformed dialogue tags", () => {
  const pack = validTaaftPackage();
  pack.clips[0].prompt += " <d>[English]An unfinished line.";
  assert.match(validateTaaftPackage(pack), /malformed dialogue tags/);
});

test("rejects a package that does not contain exactly five clips", () => {
  const pack = validTaaftPackage();
  pack.clips.pop();
  assert.match(validateTaaftPackage(pack), /exactly five TAAFT clips/);
});

test("rejects a clip that is not exactly ten seconds", () => {
  const pack = validTaaftPackage();
  pack.clips[2].duration_seconds = 8;
  assert.match(validateTaaftPackage(pack), /exactly 10 seconds/);
});

test("rejects a clip when the render-style opening changes", () => {
  const pack = validTaaftPackage();
  pack.clips[0].prompt = pack.clips[0].prompt.replace(lockedRenderStyle, "photorealistic live action.");
  assert.match(validateTaaftPackage(pack), /locked render-style opening/);
});

test("rejects a clip without the repeated character or setting description", () => {
  const pack = validTaaftPackage();
  pack.clips[0].prompt = pack.clips[0].prompt.replace(pack.clips[0].character_description, "A different character.");
  assert.match(validateTaaftPackage(pack), /repeat the full character and setting/);
});

test("rejects a clip with more than 25 spoken words", () => {
  const pack = validTaaftPackage();
  pack.clips[0].prompt = pack.clips[0].prompt.replace(
    "<d>[English]I have made a terrible professional decision.</d>",
    "<d>[English]I have made a terrible professional decision and now I am going to explain every single complicated detail of this completely ridiculous situation to everyone in this elevator while the doors remain closed and nobody can escape.</d>"
  );
  assert.match(validateTaaftPackage(pack), /25 spoken-word limit/);
});

test("rejects a clip missing separate editing notes", () => {
  const pack = validTaaftPackage();
  pack.clips[0].edit_notes = "";
  assert.match(validateTaaftPackage(pack), /missing the required captions/);
});

test("selects two fresh comedy ideas without forcing a What If format", () => {
  const candidates = [
    { title: "Gravity's Lunch Break", format: "absurd rule", concept: "Gravity takes a scheduled lunch break and office workers must file incident reports." },
    { title: "The Elevator Applause", format: "social awkwardness", concept: "A man enters an elevator where every floor expects a different performance." },
    { title: "The Polite Vacuum", format: "object betrayal", concept: "A vacuum cleaner refuses to clean unless the room asks politely." },
    { title: "The Reaper's Review", format: "anti-climax", concept: "The Grim Reaper receives a performance review from a nervous middle manager." },
    { title: "The Pigeon Lawyer", format: "role reversal", concept: "A pigeon sues a city for taking away its favorite bench." }
  ];
  assert.equal(chooseIdeaSlate(candidates).length, 2);
  assert.deepEqual(chooseIdeaSlate(candidates).map(item => item.format), candidates.slice(0, 2).map(item => item.format));
});

test("removes previous concepts and keeps the remaining fresh ideas", () => {
  const selected = chooseIdeaSlate([
    { title: "The Ocean Disappears", format: "absurd hypothetical", concept: "Every ocean vanishes overnight and hidden cities appear." },
    { title: "Elevator Applause", format: "social awkwardness", concept: "An elevator demands a performance at every floor." },
    { title: "The Polite Vacuum", format: "object betrayal", concept: "A vacuum cleaner refuses to clean unless the room asks politely." }
  ], [
    { title: "The Ocean Disappears", concept: "Every ocean vanishes overnight and hidden cities appear." }
  ]);
  assert.equal(selected.length, 2);
  assert.equal(selected.some(item => item.title === "The Ocean Disappears"), false);
});

test("Bot 001's comedy guidance matches the reference animation and allows uncensored profanity", () => {
  assert.match(MATURE_COMEDY_GUIDANCE, /uncensored short-form animated comedy/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /must not be censored/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /chunky, rounded, toy-like characters/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /one coherent visual universe/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /distinct comedy engine/i);
});

test("TAAFT packages can use different original characters, locations, and camera angles across episodes", () => {
  const first = validTaaftPackage();
  const second = validTaaftPackage();
  const alien = "A tiny alien accountant with three eyes, a long purple nose, and a wrinkled silver uniform.";
  const spaceship = "A cramped spaceship accounting office with floating paperwork and a starfield window.";
  for (const clip of second.clips) {
    clip.character_description = alien;
    clip.setting_description = spaceship;
    clip.prompt = lockedRenderStyle + " " + alien + " " + spaceship + " Top-down camera angle as the accountant stamps a form. The alien (S1) says: <d>[English]The numbers are not from this planet.</d>";
  }
  assert.equal(validateTaaftPackage(first), null);
  assert.equal(validateTaaftPackage(second), null);
});




test("allows natural uncensored profanity in dialogue", () => {
  const pack = validTaaftPackage();
  pack.clips[0].prompt = pack.clips[0].prompt.replace(
    "<d>[English]I have made a terrible professional decision.</d>",
    "<d>[English]This is fucking ridiculous.</d>"
  );
  assert.equal(validateTaaftPackage(pack), null);
});

test("allows stylized animal characters in the shared animation universe", () => {
  const pack = validTaaftPackage();
  const animal = "A chunky stylized fox character with an oversized rounded head, expressive amber eyes, sculpted russet fur-like surfaces, and a tiny blue jacket.";
  for (const clip of pack.clips) {
    clip.character_description = animal;
    clip.prompt = lockedRenderStyle + " " + animal + " " + clip.setting_description + " A quick close-up catches the fox blinking and shrugging. The fox (S1) says: <d>[English]That was not my finest moment.</d>";
  }
  assert.equal(validateTaaftPackage(pack), null);
});

test("completes missing TAAFT editing-note requirements deterministically", async () => {
  const { completeTaaftEditNotes } = await import("../src/creative.js");
  const pack = validTaaftPackage();
  const clip = pack.clips[0];
  const notes = completeTaaftEditNotes("", 1, { punchline: "The elevator is closed." }, clip.prompt);
  assert.match(notes, /word-by-word captions/i);
  assert.match(notes, /punchline word.*yellow/i);
  assert.match(notes, /pill-shaped.*0:00/i);
  assert.match(notes, /cartoon sound effects.*0:01.*0:06/i);
  clip.edit_notes = notes;
  assert.equal(validateTaaftPackage(pack), null);
});

test("adds a final-frame hard cut to clip five editing notes when absent", async () => {
  const { completeTaaftEditNotes } = await import("../src/creative.js");
  const pack = validTaaftPackage();
  pack.clips[4].edit_notes = completeTaaftEditNotes(
    pack.clips[4].edit_notes.replace(/hard cut[^.]*/ig, ""),
    5, { punchline: "The elevator is closed." }, pack.clips[4].prompt
  );
  assert.match(pack.clips[4].edit_notes, /hard cut on the final frame/i);
  assert.equal(validateTaaftPackage(pack), null);
});


test("recovers a malformed first AI response inside the same idea-generation request", async () => {
  let calls = 0;
  const ideas = [
    { title: "The Pigeon Auditor", hook: "A pigeon audits a city park.", concept: "A pigeon discovers the city has been miscounting crumbs and launches a hostile audit of the park's accounting system.", format: "role reversal", why_promising: "A clear visual authority mismatch.", originality_angle: "The pigeon treats crumbs as public funds.", source_ids: [] },
    { title: "The Haunted Printer Union", hook: "A printer demands workplace rights.", concept: "An office printer becomes sentient, forms a union with the staplers, and negotiates increasingly ridiculous workplace protections before refusing to print its own resignation.", format: "object betrayal", why_promising: "Physical office comedy with escalating demands.", originality_angle: "The machines behave like an over-organized labor committee.", source_ids: [] }
  ];
  const db = {
    prepare() {
      return {
        all: async () => ({ results: [] }),
        bind() { return this; },
        run: async () => ({ meta: { changes: 1 } })
      };
    },
    batch: async () => ({ success: true })
  };
  const env = {
    DB: db,
    AI: {
      async run() {
        calls++;
        if (calls === 1) return { response: "The first response was truncated and is not valid JSON." };
        return { response: JSON.stringify({ ideas }) };
      }
    }
  };
  const result = await createIdeas(env, "Original visual-first comedy.", { status: "not_configured", note: "No research.", sources: [] });
  assert.equal(calls, 2);
  assert.equal(result.length, 2);
  assert.deepEqual(result.map(item => item.title), ideas.map(item => item.title));
});
