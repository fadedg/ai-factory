import test from "node:test";
import assert from "node:assert/strict";
import { isDuplicateIdea } from "../src/creative.js";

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
