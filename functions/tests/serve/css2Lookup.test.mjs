import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  EXPECTED_FIELDS,
  createMockFirestore,
  makeHeavyFamily,
  loadCssFamiliesSequentialBaseline,
} from "./css2LookupMock.mjs";

const require = createRequire(import.meta.url);
const { loadCssFamiliesBySlug } = require("../../lib/serve/css2Lookup.js");

test("empty slugs array returns empty Map without calling Firestore", async () => {
  const { db, stats } = createMockFirestore([]);
  const result = await loadCssFamiliesBySlug(db, []);
  assert.equal(result.size, 0);
  assert.equal(stats.roundTrips, 0);
});

test("20-family batch resolution uses 1 projected query and chunks >30 slugs", async () => {
  const docs = Array.from({ length: 35 }, (_, i) => makeHeavyFamily(`font-${i}`));
  const { db, stats } = createMockFirestore(docs);
  const res20 = await loadCssFamiliesBySlug(db, docs.slice(0, 20).map((d) => d.data.slug));
  assert.equal(res20.size, 20);
  assert.equal(stats.queryCalls.length, 1);
  assert.equal(stats.getAllCalls.length, 0);
  assert.deepEqual(stats.queryCalls[0].select, EXPECTED_FIELDS);
  assert.equal("text_vec" in res20.get("font-0"), false);

  const { db: db35, stats: stats35 } = createMockFirestore(docs);
  const res35 = await loadCssFamiliesBySlug(db35, docs.map((d) => d.data.slug));
  assert.equal(res35.size, 35);
  assert.equal(stats35.queryCalls.length, 2);
  assert.deepEqual(stats35.queryCalls.map((c) => c.value.length), [30, 5]);
});

test("legacy document fallback uses batched getAll with fieldMask and skips slash slugs", async () => {
  const docs = [
    makeHeavyFamily("indexed"),
    { id: "legacy-a", data: { name: "Legacy A", status: "ready", faces: [], text_vec: [1, 2, 3] } },
    { id: "legacy-b", data: { name: "Legacy B", status: "ready", faces: [], text_vec: [4, 5, 6] } },
  ];
  const { db, stats } = createMockFirestore(docs);
  const result = await loadCssFamiliesBySlug(db, ["indexed", "legacy-a", "legacy-b", "bad/slug", "missing"]);
  assert.deepEqual([...result.keys()].sort(), ["indexed", "legacy-a", "legacy-b"]);
  assert.equal(result.get("legacy-a").slug, "legacy-a");
  assert.equal("text_vec" in result.get("legacy-a"), false);
  assert.equal(stats.getAllCalls.length, 1);
  assert.deepEqual(stats.getAllCalls[0].ids, ["legacy-a", "legacy-b", "missing"]);
  assert.deepEqual(stats.getAllCalls[0].fieldMask, EXPECTED_FIELDS);
});

test("multi-hop alias chains resolve up to 6 hops in batched waves and omit >6 hops", async () => {
  const docs = [
    makeHeavyFamily("a0", { aliasOf: "a1" }),
    makeHeavyFamily("a1", { mergedInto: "a2" }),
    makeHeavyFamily("a2", { aliasOf: "a3" }),
    makeHeavyFamily("a3", { mergedInto: "a4" }),
    makeHeavyFamily("a4", { aliasOf: "a5" }),
    makeHeavyFamily("a5", { aliasOf: "a6" }),
    makeHeavyFamily("a6"),
    makeHeavyFamily("too-deep", { aliasOf: "a0" }),
  ];
  const { db, stats } = createMockFirestore(docs);
  const result = await loadCssFamiliesBySlug(db, ["a0", "too-deep"]);
  assert.equal(result.get("a0")?.slug, "a6");
  assert.equal(result.has("too-deep"), false);
  assert.equal(stats.queryCalls.length, 7);
});

test("cycles, hidden, merged, and missing targets are omitted and visible duplicates win", async () => {
  const docs = [
    makeHeavyFamily("self-loop", { aliasOf: "self-loop" }),
    makeHeavyFamily("cyc-a", { aliasOf: "cyc-b" }),
    makeHeavyFamily("cyc-b", { mergedInto: "cyc-a" }),
    makeHeavyFamily("to-hidden", { aliasOf: "hidden-target" }),
    makeHeavyFamily("hidden-target", { hidden: true }),
    makeHeavyFamily("to-merged", { aliasOf: "merged-target" }),
    makeHeavyFamily("merged-target", { status: "merged" }),
    makeHeavyFamily("to-missing", { aliasOf: "nope" }),
    { id: "dup-hidden", data: { slug: "dup", name: "Hidden Dup", status: "ready", hidden: true, faces: [] } },
    { id: "dup-visible", data: { slug: "dup", name: "Visible Dup", status: "ready", faces: [] } },
  ];
  const { db } = createMockFirestore(docs);
  const result = await loadCssFamiliesBySlug(db, [
    "self-loop", "cyc-a", "to-hidden", "to-merged", "to-missing", "dup",
  ]);
  assert.deepEqual([...result.keys()], ["dup"]);
  assert.equal(result.get("dup").id, "dup-visible");
});

test("benchmark: 20-family request with alias hops slashes round-trips and payload bytes", async () => {
  const docs = [];
  const requested = [];
  for (let i = 0; i < 12; i += 1) {
    docs.push(makeHeavyFamily(`direct-${i}`));
    requested.push(`direct-${i}`);
  }
  for (let i = 0; i < 8; i += 1) {
    docs.push(makeHeavyFamily(`alias-${i}`, { aliasOf: `target-${i}` }));
    docs.push(makeHeavyFamily(`target-${i}`));
    requested.push(`alias-${i}`);
  }

  const before = createMockFirestore(docs);
  const beforeRes = await loadCssFamiliesSequentialBaseline(before.db, requested);
  const after = createMockFirestore(docs);
  const afterRes = await loadCssFamiliesBySlug(after.db, requested);

  assert.equal(afterRes.size, 20);
  assert.deepEqual([...afterRes.keys()].sort(), [...beforeRes.keys()].sort());
  assert.equal(before.stats.roundTrips, 28);
  assert.equal(after.stats.roundTrips, 2);
  assert.ok(after.stats.bytesTransferred < before.stats.bytesTransferred * 0.05);
});
