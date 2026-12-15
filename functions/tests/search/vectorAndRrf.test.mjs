import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { quantizeMrlVector, cosineInt8 } = require("../../lib/search/vectorMath.js");
const { rankMemoryCatalog } = require("../../lib/search/rrfScoring.js");
const { matchesSearchFilters } = require("../../lib/search/searchFilters.js");

test("quantizeMrlVector + cosineInt8 preserves similarity ordering", () => {
  const q = Array.from({ length: 1024 }, (_, i) => (i < 16 ? 1 : 0));
  const near = Array.from({ length: 1024 }, (_, i) => (i < 16 ? 0.9 : 0.01));
  const far = Array.from({ length: 1024 }, (_, i) => (i >= 100 && i < 120 ? 1 : 0));
  const q8 = quantizeMrlVector(q);
  const near8 = quantizeMrlVector(near);
  const far8 = quantizeMrlVector(far);
  assert.ok(q8 && near8 && far8);
  assert.equal(q8.length, 512);
  assert.ok(cosineInt8(q8, near8) > 0.9);
  assert.equal(cosineInt8(q8, far8), 0);
});

test("rankMemoryCatalog fuses lanes with RRF, excludes Sans Serif for strict serif, and keeps soft fallback", () => {
  const makeVec = (idx) => quantizeMrlVector(Array.from({ length: 512 }, (_, i) => (i === idx ? 1 : 0)));
  const serifMatch = {
    id: "u1__caslon",
    family: {
      id: "u1__caslon",
      slug: "caslon",
      name: "Caslon Pro",
      classification: "Serif",
      status: "enriched",
      enrichment: { classification: "Serif", moods: ["editorial"], useCases: ["books"], summary: "Classic book serif" },
    },
    textVec: makeVec(0),
    moodVec: makeVec(0),
    useCaseVec: makeVec(0),
    imageVec: makeVec(0),
  };
  const sansNoise = {
    id: "u1__ginto",
    family: {
      id: "u1__ginto",
      slug: "ginto",
      name: "Ginto Sans",
      classification: "Sans Serif",
      status: "enriched",
      searchTokens: ["ginto", "sans", "serif"],
      enrichment: { classification: "Sans Serif", moods: ["modern"], useCases: ["ui"] },
    },
    textVec: makeVec(0),
    moodVec: makeVec(1),
    useCaseVec: makeVec(1),
    imageVec: makeVec(1),
  };

  const results = rankMemoryCatalog({
    entries: [sansNoise, serifMatch],
    normalizedQuery: "warm serif",
    queryVector: Array.from({ length: 512 }, (_, i) => (i === 0 ? 1 : 0)),
    req: { q: "warm serif", filters: { ownerId: "u1" } },
    topK: 10,
    inferredClass: "Serif",
  });
  assert.deepEqual(results.map((r) => r.slug), ["caslon"]);
});

test("matchesSearchFilters matches moods with OR semantics", () => {
  const family = {
    id: "u1__f1",
    slug: "f1",
    name: "F1",
    status: "enriched",
    enrichment: { moods: ["editorial", "calm"], useCases: ["books"] },
  };
  assert.equal(matchesSearchFilters(family, { filters: { moods: ["calm", "playful"] } }), true);
  assert.equal(matchesSearchFilters(family, { filters: { moods: ["playful"] } }), false);
});
