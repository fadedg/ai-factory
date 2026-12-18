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


const lockedCharacter = "a cartoon boy with an oversized head (40-50% of his body height), heavy half-closed droopy eyelids like thick flesh-colored pillows, small glossy black pupils, round rosy-pink cheeks, small round ball nose, tiny flat mouth, warm brown matte skin, thick dark-brown sculpted spiky hair that looks molded like clay, forest-green chunky knit sweater, dark navy jeans, chunky white-grey sneakers with red accents, small wristwatch, stubby body, deadpan tired expression";
const lockedNegative = "photorealistic, live action, real animal, real fur, nature documentary, 2D flat, anime, realistic proportions, thin limbs, big sparkly eyes, different outfit, different hair, deformed hands, misspelled text, watermark, logo, oversaturated neon colors, harsh daylight, blurry";
const lockedPrefix = "stylized 3D animated cartoon, game-cutscene quality, clay-toy materials, cozy mid-century living room at night, warm lamp glow, soft cinematic lighting, shallow depth of field, vertical 9:16,";
function validTaaftPackage() {
  return {
    narration_script: "I am too tired to move. The sofa looks very far away.",
    scenes: Array.from({ length: 10 }, (_, i) => ({
      shot_type: "centered full body",
      duration_seconds: 3.5,
      spoken_line: i === 0 ? "I am too tired to move. The sofa looks very far away." : "",
      narration_excerpt: i === 0 ? "I am too tired to move. The sofa looks very far away." : "",
      visual_prompt: lockedPrefix + " centered full body, " + lockedCharacter + ", the boy slowly walks toward the sofa. Warm beige walls, navy-blue sofa, wooden side table, cream floor lamp, framed abstract art, floor-length curtain, dusty-blue rug with white diamond patterns and orange stripes, small floor clutter." + (i === 0 ? " The cartoon boy (S1) says: <d>[English]I am too tired to move. The sofa looks very far away.</d>" : ""),
      negative_prompt: lockedNegative
    }))
  };
}

test("accepts a TAAFT package with locked style, exact character, and embedded spoken code", () => {
  assert.equal(validateTaaftPackage(validTaaftPackage()), null);
});

test("rejects a TAAFT scene when spoken code is missing", () => {
  const pack = validTaaftPackage();
  pack.scenes[0].visual_prompt = pack.scenes[0].visual_prompt.replace(" The cartoon boy (S1) says: <d>[English]I am too tired to move. The sofa looks very far away.</d>", "");
  assert.match(validateTaaftPackage(pack), /embed its exact spoken line/);
});

test("rejects a TAAFT scene when the locked character description changes", () => {
  const pack = validTaaftPackage();
  pack.scenes[0].visual_prompt = pack.scenes[0].visual_prompt.replace(lockedCharacter, "a lanky boy in a yellow hoodie");
  assert.match(validateTaaftPackage(pack), /exact locked visual style/);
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
