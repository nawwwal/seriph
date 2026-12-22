import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { rankMemoryCatalog } = require("../../lib/search/rrfScoring.js");
const { ensureEntryLexicalMetadata } = require("../../lib/search/memoryVectorIndex.js");
const { exactMatchScore, prepareExactQuery, exactMatchScorePrepared, computeFamilyLexicalMetadata } = require("../../lib/search/scoring.js");
const { quantizeMrlVector } = require("../../lib/search/vectorMath.js");

test("rankMemoryCatalog excludes non-matching and strict-serif Sans Serif families before vector scoring", () => {
  const vec = quantizeMrlVector(Array.from({ length: 64 }, (_, i) => (i === 0 ? 1 : 0)));
  let touchedExcluded = 0;

  function guardedEntry(family) {
    const entry = { id: family.id, family };
    for (const key of ["textVec", "moodVec", "useCaseVec", "imageVec"]) {
      Object.defineProperty(entry, key, {
        enumerable: true,
        get() {
          touchedExcluded++;
          return vec;
        },
      });
    }
    return entry;
  }

  const keptSerif = {
    id: "u1__caslon",
    family: {
      id: "u1__caslon",
      slug: "caslon",
      name: "Caslon Pro",
      classification: "Serif",
      status: "enriched",
      isVariable: true,
      enrichment: { classification: "Serif", searchClass: "Serif", moods: ["warm"], useCases: ["books"] },
    },
    textVec: vec,
    moodVec: vec,
    useCaseVec: vec,
    imageVec: vec,
  };

  const excludedByFilter = guardedEntry({
    id: "u1__static-serif",
    slug: "static-serif",
    name: "Static Serif",
    classification: "Serif",
    status: "enriched",
    isVariable: false,
    enrichment: { classification: "Serif", searchClass: "Serif", moods: ["warm"], useCases: ["books"] },
  });

  const excludedByStrictSerif = guardedEntry({
    id: "u1__ginto-sans",
    slug: "ginto-sans",
    name: "Ginto Sans",
    classification: "Sans Serif",
    status: "enriched",
    isVariable: true,
    searchTokens: ["ginto", "sans", "serif"],
    enrichment: { classification: "Sans Serif", searchClass: "Sans Serif", moods: ["warm"], useCases: ["books"] },
  });

  const results = rankMemoryCatalog({
    entries: [excludedByFilter, excludedByStrictSerif, keptSerif],
    normalizedQuery: "warm serif",
    queryVector: Array.from({ length: 64 }, (_, i) => (i === 0 ? 1 : 0)),
    req: { q: "warm serif", filters: { isVariable: true } },
    topK: 10,
    inferredClass: "Serif",
  });

  assert.deepEqual(results.map((r) => r.slug), ["caslon"]);
  assert.equal(touchedExcluded, 0, "Vector properties on excluded entries must not be read");
});

test("exactMatchScorePrepared matches exactMatchScore across edge cases including serif vs Sans Serif", () => {
  const families = [
    {
      id: "sans-with-serif-token",
      slug: "abc-ginto",
      name: "ABC Ginto",
      fileBase: "ABCGinto",
      category: "SANS_SERIF",
      classification: "Sans Serif",
      searchTokens: ["abc", "ginto", "sans", "serif"],
      status: "enriched",
    },
    {
      id: "gt-super",
      slug: "gt-super",
      name: "GT Super",
      category: "SERIF",
      classification: "Serif",
      searchTokens: ["gt", "super", "serif"],
      status: "enriched",
    },
    {
      id: "custom-class",
      slug: "retro-slab",
      name: "Retro Slab Pro",
      classification: "Warm Editorial Custom",
      status: "ready",
      enrichment: { moods: ["warm"], useCases: ["editorial"] },
    },
  ];

  const queries = ["", "   ", "serif", "sans serif", "warm editorial", "gt super", "gt", "super", "c++ (mono)", "retro slab"];
  for (const q of queries) {
    const prepared = prepareExactQuery(q);
    for (const family of families) {
      const meta = computeFamilyLexicalMetadata(family);
      assert.equal(
        exactMatchScorePrepared(prepared, meta),
        exactMatchScore(q, family),
        `Mismatch for query="${q}" family="${family.id}"`,
      );
    }
  }
  assert.equal(exactMatchScorePrepared(prepareExactQuery("serif"), computeFamilyLexicalMetadata(families[0])), 0);
});

test("ensureEntryLexicalMetadata populates missing fields lazily and handles frozen entries", () => {
  const entry = {
    id: "u1__mono",
    family: { id: "u1__mono", slug: "mono", name: "JetBrains Mono", classification: "Monospace", status: "enriched" },
  };
  const meta = ensureEntryLexicalMetadata(entry);
  assert.equal(entry.normalizedName, "jet brains mono");
  assert.equal(entry.canonicalClass, "Monospace");
  assert.equal(entry.filterClass, "Monospace");
  assert.equal(entry.hasSansToken, false);
  assert.ok(entry.tokenSet.has("mono"));
  assert.equal(ensureEntryLexicalMetadata(entry), entry);
  assert.equal(ensureEntryLexicalMetadata(entry).tokenSet, meta.tokenSet);

  const frozen = Object.freeze({ id: "u1__f", family: entry.family });
  const frozenMeta = ensureEntryLexicalMetadata(frozen);
  assert.equal(frozenMeta.normalizedName, "jet brains mono");
});
