import test from "node:test";
import assert from "node:assert/strict";
import { chooseIdeaSlate, isDuplicateIdea, MATURE_COMEDY_GUIDANCE, validateTaaftPackage } from "../src/creative.js";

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


const lockedRenderStyle = "Stylized 3D animated comedy, soft cinematic lighting, shallow depth of field, glossy materials, warm moody color grading, vertical 9:16.";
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
      edit_notes: "Word-by-word captions; highlight TERRIBLE in yellow. Add a small pill label at four seconds: OFFICE POLICY. Add a soft CLICK sound at the button press."
    }))
  };
}

test("accepts exactly five 10-second TAAFT clip prompts in the locked style", () => {
  assert.equal(validateTaaftPackage(validTaaftPackage()), null);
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
  assert.match(validateTaaftPackage(pack), /missing separate editing notes/);
});

test("selects a mixed slate with two What If ideas and one original comedy idea", () => {
  const selected = chooseIdeaSlate([
    { title: "What If Gravity Paused", format: "WHAT IF", concept: "Gravity pauses for one minute every day and everyone must adapt." },
    { title: "The Elevator Applause", format: "ORIGINAL COMEDY", concept: "A man enters an elevator where every floor expects a different performance." },
    { title: "What If Sleep Was Optional", format: "WHAT IF", concept: "Nobody needs sleep, but dreams begin happening while people are awake." },
    { title: "What If Shadows Had Jobs", format: "WHAT IF", concept: "Shadows start leaving their owners to work night shifts." },
    { title: "The Polite Vacuum", format: "ORIGINAL COMEDY", concept: "A vacuum cleaner refuses to clean unless the room asks politely." }
  ]);
  assert.deepEqual(selected.map(item => item.format), ["WHAT IF", "WHAT IF", "ORIGINAL COMEDY"]);
});

test("does not select duplicate ideas into the mixed slate", () => {
  const selected = chooseIdeaSlate([
    { title: "What If Gravity Paused", format: "WHAT IF", concept: "Gravity pauses for one minute every day and everyone must adapt." },
    { title: "Gravity Pauses Again", format: "WHAT IF", concept: "Gravity stops for one minute every day and everyone has to adapt." },
    { title: "Elevator Applause", format: "ORIGINAL COMEDY", concept: "An elevator demands a performance at every floor." }
  ], [
    { title: "What If Gravity Paused", concept: "Gravity pauses for one minute every day and everyone must adapt." }
  ]);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].format, "ORIGINAL COMEDY");
});


test("Bot 001's humor guidance supports mature absurdist comedy safely", () => {
  assert.match(MATURE_COMEDY_GUIDANCE, /mature, edgy, irreverent absurdist comedy/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /adult cartoon dinosaur casually vaping/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /non-instructional, unbranded/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /captions remain clean and profanity-free/i);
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

test("Bot 001's mature-comedy guidance keeps the bold adult-comedy direction", () => {
  assert.match(MATURE_COMEDY_GUIDANCE, /mature, edgy, irreverent absurdist comedy/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /adult cartoon dinosaur casually vaping/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /non-instructional, unbranded/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /captions remain clean and profanity-free/i);
});
