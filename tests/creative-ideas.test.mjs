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


const lockedNegative = "photorealistic, live action, nature documentary, flat 2D, anime, realistic human proportions, plastic-looking low-detail CGI, deformed anatomy, deformed hands, misspelled text, watermark, logo, blurry, low quality";
const lockedPrefix = "high-quality stylized 3D animated cartoon, premium game-cutscene quality, tactile clay and vinyl-toy materials, chunky exaggerated proportions, expressive original character design, soft cinematic lighting, shallow depth of field, vertical 9:16,";
function validTaaftPackage() {
  const narration = "The dinosaur opened a vape shop inside the volcano. The volcano immediately filed a complaint.";
  return {
    narration_script: narration,
    scenes: Array.from({ length: 10 }, (_, i) => ({
      shot_type: i % 2 === 0 ? "wide establishing shot" : "close-up",
      duration_seconds: 3.5,
      spoken_line: i === 0 ? narration : "",
      narration_excerpt: i === 0 ? narration : "",
      visual_prompt: lockedPrefix + " " + (i % 2 === 0 ? "wide establishing shot" : "close-up") + ", an adult cartoon dinosaur in a tiny volcanic vape shop. The dinosaur looks at an erupting volcano. Molten rock glows behind the counter." + (i === 0 ? " The dinosaur (S1) says: <d>[English]" + narration + "</d>" : ""),
      negative_prompt: lockedNegative
    }))
  };
}

test("accepts a TAAFT package with locked 3D style, varied original world, and embedded spoken code", () => {
  assert.equal(validateTaaftPackage(validTaaftPackage()), null);
});

test("rejects a TAAFT scene when spoken code is missing", () => {
  const pack = validTaaftPackage();
  pack.scenes[0].visual_prompt = pack.scenes[0].visual_prompt.replace(" The cartoon boy (S1) says: <d>[English]I am too tired to move. The sofa looks very far away.</d>", "");
  assert.match(validateTaaftPackage(pack), /embed its exact spoken line/);
});

test("rejects a TAAFT scene when the locked 3D art-style prefix changes", () => {
  const pack = validTaaftPackage();
  pack.scenes[0].visual_prompt = pack.scenes[0].visual_prompt.replace(lockedPrefix, "photorealistic live action");
  assert.match(validateTaaftPackage(pack), /locked 3D art style/);
});

test("rejects a TAAFT scene with a changed negative prompt", () => {
  const pack = validTaaftPackage();
  pack.scenes[0].negative_prompt = "low quality, blurry";
  assert.match(validateTaaftPackage(pack), /exact required negative prompt/);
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


test("Bot 001's humor guidance supports mature absurdist What If comedy safely", () => {
  assert.match(MATURE_COMEDY_GUIDANCE, /mature, edgy, irreverent absurdist comedy/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /adult cartoon dinosaur casually vaping/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /non-instructional, unbranded/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /Do not depict the boy lead using tobacco, vapes, or alcohol/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /captions remain clean and profanity-free/i);
});

test("TAAFT validator allows different original characters, locations, and camera angles", () => {
  const pack = validTaaftPackage();
  pack.scenes[0].visual_prompt = lockedPrefix + " wide establishing shot, an adult cartoon dinosaur in a volcano-side vape shop. " + "Molten lava glows through the windows. The volcanic landscape stretches behind the shop. The dinosaur (S1) says: <d>[English]The dinosaur opened a vape shop inside the volcano. The volcano immediately filed a complaint.</d>";
  pack.scenes[1].shot_type = "top-down shot";
  pack.scenes[1].visual_prompt = lockedPrefix + " top-down shot, a tiny alien accountant drowning in paperwork inside a spaceship. " + "A starfield fills the window.";
  assert.equal(validateTaaftPackage(pack), null);
});

test("Bot 001's mature-comedy guidance keeps the bold adult-comedy direction", () => {
  assert.match(MATURE_COMEDY_GUIDANCE, /mature, edgy, irreverent absurdist comedy/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /adult cartoon dinosaur casually vaping/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /non-instructional, unbranded/i);
  assert.match(MATURE_COMEDY_GUIDANCE, /captions remain clean and profanity-free/i);
});
