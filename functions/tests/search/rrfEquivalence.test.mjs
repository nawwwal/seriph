import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { rankMemoryCatalog } = require("../../lib/search/rrfScoring.js");
const { exactMatchScore, qualityScore, DEFAULT_SEARCH_WEIGHTS } = require("../../lib/search/scoring.js");
const { matchesSearchFilters } = require("../../lib/search/searchFilters.js");
const { canonicalSearchClassification } = require("../../lib/search/searchClassification.js");
const { toSearchItem } = require("../../lib/search/searchItem.js");
const { quantizeMrlVector, cosineInt8 } = require("../../lib/search/vectorMath.js");

function refFamilyClass(family) {
  return (
    canonicalSearchClassification(family.enrichment?.searchClass) ??
    canonicalSearchClassification(family.enrichment?.classification) ??
    canonicalSearchClassification(family.classification) ??
    canonicalSearchClassification(family.category) ??
    ""
  );
}

function refRankIndices(list, pick, threshold) {
  const eligible = list
    .map((item, index) => ({ index, val: pick(item) }))
    .filter((item) => item.val > threshold)
    .sort((a, b) => b.val - a.val);
  const ranks = new Map();
  eligible.forEach((item, rank) => ranks.set(item.index, rank + 1));
  return ranks;
}

function referenceRankMemoryCatalog({ entries, normalizedQuery, queryVector, req, topK, weights = DEFAULT_SEARCH_WEIGHTS, inferredClass }) {
  const similarTarget = req.similarTo ? entries.find((e) => e.id === req.similarTo || e.family.slug === req.similarTo) : undefined;
  const qImage = similarTarget ? (similarTarget.imageVec ?? similarTarget.textVec) : quantizeMrlVector(queryVector);
  const qText = similarTarget ? (similarTarget.textVec ?? similarTarget.imageVec) : quantizeMrlVector(queryVector);
  const strictSerif = /\bserif\b/i.test(normalizedQuery) && !/\bsans\b/i.test(normalizedQuery);
  const filtered = entries
    .filter((e) => matchesSearchFilters(e.family, req) && !(strictSerif && refFamilyClass(e.family) === "Sans Serif"))
    .map((entry) => ({
      family: entry.family,
      scores: {
        textSemantic: cosineInt8(qText, entry.textVec),
        moodSemantic: qText && !req.similarTo ? cosineInt8(qText, entry.moodVec) : 0,
        useCaseSemantic: qText && !req.similarTo ? cosineInt8(qText, entry.useCaseVec) : 0,
        imageSemantic: cosineInt8(qImage, entry.imageVec),
        exact: normalizedQuery && !req.similarTo ? exactMatchScore(normalizedQuery, entry.family) : 0,
        quality: qualityScore(entry.family),
      },
    }));
  if (filtered.length === 0 || topK <= 0) return [];
  const tr = refRankIndices(filtered, (c) => c.scores.textSemantic, 0.08);
  const mr = refRankIndices(filtered, (c) => c.scores.moodSemantic, 0.08);
  const ur = refRankIndices(filtered, (c) => c.scores.useCaseSemantic, 0.08);
  const ir = refRankIndices(filtered, (c) => c.scores.imageSemantic, 0.08);
  const er = refRankIndices(filtered, (c) => c.scores.exact, 0);
  const maxPossible = (weights.textSemantic + weights.moodSemantic + weights.useCaseSemantic + weights.imageSemantic + weights.exact) / 41 + 0.16;
  const scored = [];
  for (let i = 0; i < filtered.length; i++) {
    const { family, scores } = filtered[i];
    let rrf = 0;
    if (tr.has(i)) rrf += weights.textSemantic / (40 + tr.get(i));
    if (mr.has(i)) rrf += weights.moodSemantic / (40 + mr.get(i));
    if (ur.has(i)) rrf += weights.useCaseSemantic / (40 + ur.get(i));
    if (ir.has(i)) rrf += weights.imageSemantic / (40 + ir.get(i));
    if (er.has(i)) rrf += weights.exact / (40 + er.get(i));
    if (rrf === 0 && scores.exact === 0) continue;
    const anchor = scores.exact >= 0.85 ? 0.15 * scores.exact : 0.015 * scores.exact;
    let rawScore = rrf + anchor + weights.quality * (scores.quality / 41);
    const famClass = refFamilyClass(family);
    if (inferredClass) {
      if (famClass === inferredClass) rawScore *= 1.15;
      else if (famClass) rawScore *= 0.8;
    }
    scored.push({ family, rawScore, scores });
  }
  return scored
    .sort((a, b) => b.rawScore - a.rawScore || a.family.name.localeCompare(b.family.name))
    .slice(0, topK)
    .map(({ family, rawScore, scores }) => toSearchItem(family, Math.min(1, rawScore / maxPossible), req.debug ? scores : undefined));
}

function buildTestCatalog() {
  const classes = ["Serif", "Sans Serif", "Display & Decorative", "Monospace", "Script & Handwriting"];
  const moods = ["warm", "editorial", "clean", "bold", "playful"];
  const useCases = ["books", "ui", "branding", "code", "posters"];
  const vec = (seed) => quantizeMrlVector(Array.from({ length: 64 }, (_, i) => Math.sin(seed * 7 + i * 0.3)));
  return Array.from({ length: 40 }, (_, i) => {
    const cls = classes[i % classes.length];
    const mood = moods[i % moods.length];
    const uc = useCases[i % useCases.length];
    const slug = `fam-${i}`;
    const family = {
      id: `u1__${slug}`,
      slug,
      name: i % 8 === 0 ? `Tie Name ${i % 16}` : `${mood} ${cls} ${i}`,
      classification: cls,
      category: cls.toUpperCase().replace(/[^A-Z]+/g, "_"),
      status: i % 13 === 0 ? "merged" : i % 7 === 0 ? "ready" : "enriched",
      isVariable: i % 2 === 0,
      styleCount: (i % 10) + 1,
      searchTokens: i % 4 === 0 ? undefined : [mood, uc, ...cls.toLowerCase().split(/\s+/), "serif"],
      enrichment: { classification: cls, searchClass: cls, moods: [mood, moods[(i + 1) % 5]], useCases: [uc], confidence: 0.4 + (i % 5) * 0.1 },
    };
    return { id: family.id, family, textVec: vec(i + 1), moodVec: vec(i + 11), useCaseVec: vec(i + 21), imageVec: vec(i + 31) };
  });
}

test("rankMemoryCatalog matches reference across canonical, non-canonical, strict serif, filtered, unfiltered, similarTo, and debug queries", () => {
  const entries = buildTestCatalog();
  const queryVector = Array.from({ length: 64 }, (_, i) => Math.sin(3 * 7 + i * 0.3));
  const cases = [
    { name: "unfiltered non-canonical", normalizedQuery: "warm editorial", queryVector, req: { q: "warm editorial", debug: true }, topK: 10, inferredClass: null },
    { name: "canonical serif strict", normalizedQuery: "warm editorial serif", queryVector, req: { q: "warm editorial serif", debug: true }, topK: 8, inferredClass: "Serif" },
    { name: "canonical sans serif", normalizedQuery: "clean sans serif", queryVector, req: { q: "clean sans serif", debug: true }, topK: 10, inferredClass: "Sans Serif" },
    { name: "filtered multi-predicate", normalizedQuery: "warm editorial", queryVector, req: { q: "warm editorial", debug: true, filters: { classifications: ["Serif", "Display & Decorative"], moods: ["warm", "bold"], isVariable: true, styleRanges: ["1", "2-4", "5-8"] } }, topK: 6, inferredClass: "Serif" },
    { name: "similarTo by slug", normalizedQuery: "", queryVector: null, req: { similarTo: "fam-2", debug: true }, topK: 10, inferredClass: null },
    { name: "similarTo missing fallback", normalizedQuery: "", queryVector, req: { similarTo: "nonexistent", debug: false }, topK: 5, inferredClass: null },
    { name: "empty result filter", normalizedQuery: "warm", queryVector, req: { q: "warm", filters: { moods: ["nonexistent-mood"] } }, topK: 10, inferredClass: null },
    { name: "topK zero", normalizedQuery: "warm", queryVector, req: { q: "warm" }, topK: 0, inferredClass: null },
  ];

  for (const tc of cases) {
    const actual = rankMemoryCatalog({ entries, ...tc });
    const expected = referenceRankMemoryCatalog({ entries, ...tc });
    assert.deepEqual(actual, expected, `Mismatch in case: ${tc.name}`);
  }
});
