import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { analyzeQueryIntent, inferredQueryClassification } = require("../../lib/search/queryIntent.js");
const { exactMatchScore } = require("../../lib/search/scoring.js");
const { deterministicSameFamily } = require("../../lib/ai/jev/merge/stem.js");

test("queryIntent recognizes mood, occasion, and strict serif vs sans-serif", () => {
  const happy = analyzeQueryIntent("happy");
  assert.equal(happy.intent, "vibe");
  assert.equal(happy.inferredClass, null);

  const wedding = analyzeQueryIntent("wedding invitation");
  assert.equal(wedding.intent, "job");

  const warmSerif = analyzeQueryIntent("warm editorial serif");
  assert.equal(warmSerif.intent, "vibe");
  assert.equal(warmSerif.inferredClass, "Serif");

  assert.equal(inferredQueryClassification("clean geometric sans serif"), "Sans Serif");
  assert.equal(inferredQueryClassification("coding monospace"), "Monospace");
});

test("exactMatchScore does not score Sans Serif as Serif", () => {
  const sansFamily = {
    id: "abc-ginto",
    slug: "abc-ginto",
    name: "ABC Ginto",
    fileBase: "ABCGinto",
    category: "SANS_SERIF",
    classification: "Sans Serif",
    searchTokens: ["abc", "ginto", "sans", "serif"],
    faces: [],
    status: "enriched",
    version: 1,
  };
  const serifFamily = {
    ...sansFamily,
    id: "gt-super",
    slug: "gt-super",
    name: "GT Super",
    category: "SERIF",
    classification: "Serif",
    searchTokens: ["gt", "super", "serif"],
  };
  assert.equal(exactMatchScore("serif", sansFamily), 0);
  assert.ok(exactMatchScore("serif", serifFamily) >= 0.7);
});

test("deterministicSameFamily merges optical family splits without merging distinct families", () => {
  assert.equal(deterministicSameFamily(
    { name: "GT Super Display", faces: [] },
    { name: "GT Super Text", faces: [] },
  ), true);
  assert.equal(deterministicSameFamily(
    { name: "Inter Display", faces: [] },
    { name: "Roboto Display", faces: [] },
  ), false);
});
