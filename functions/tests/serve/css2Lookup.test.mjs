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

test("empty slugs or missing ownerId fails closed without calling Firestore", async () => {
  const { db, stats } = createMockFirestore([makeHeavyFamily("private-font")]);
  assert.equal((await loadCssFamiliesBySlug(db, [], { ownerId: "u1" })).size, 0);
  assert.equal((await loadCssFamiliesBySlug(db, ["private-font"])).size, 0);
  assert.equal(stats.roundTrips, 0);
});

test("20-family batch resolution uses 1 projected owner-scoped query and chunks >30 slugs", async () => {
  const docs = Array.from({ length: 35 }, (_, i) => makeHeavyFamily(`font-${i}`));
  const { db, stats } = createMockFirestore(docs);
  const res20 = await loadCssFamiliesBySlug(db, docs.slice(0, 20).map((d) => d.data.slug), { ownerId: "u1" });
  assert.equal(res20.size, 20);
  assert.equal(stats.queryCalls.length, 1);
  assert.equal(stats.getAllCalls.length, 0);
  assert.deepEqual(stats.queryCalls[0].select, EXPECTED_FIELDS);
  assert.equal("text_vec" in res20.get("font-0"), false);

  const { db: db35, stats: stats35 } = createMockFirestore(docs);
  const res35 = await loadCssFamiliesBySlug(db35, docs.map((d) => d.data.slug), { ownerId: "u1" });
  assert.equal(res35.size, 35);
  assert.equal(stats35.queryCalls.length, 2);
  assert.deepEqual(stats35.queryCalls.map((c) => c.value.length), [30, 5]);
});

test("legacy unowned documents are never returned and owner-scoped fallback uses getAll with fieldMask", async () => {
  const docs = [
    makeHeavyFamily("indexed"),
    { id: "u1__direct-a", data: { ownerId: "u1", name: "Direct A", status: "ready", faces: [], text_vec: [1, 2, 3] } },
    { id: "legacy-unowned", data: { slug: "legacy-unowned", name: "Legacy Unowned", status: "ready", faces: [] } },
  ];
  const { db, stats } = createMockFirestore(docs);
  const result = await loadCssFamiliesBySlug(db, ["indexed", "direct-a", "legacy-unowned", "bad/slug", "missing"], { ownerId: "u1" });
  assert.deepEqual([...result.keys()].sort(), ["direct-a", "indexed"]);
  assert.equal(result.has("legacy-unowned"), false);
  assert.equal("text_vec" in result.get("direct-a"), false);
  assert.equal(stats.getAllCalls.length, 1);
  assert.deepEqual(stats.getAllCalls[0].ids, ["u1__direct-a", "u1__legacy-unowned", "u1__missing"]);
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
  const result = await loadCssFamiliesBySlug(db, ["a0", "too-deep"], { ownerId: "u1" });
  assert.equal(result.get("a0")?.slug, "a6");
  assert.equal(result.has("too-deep"), false);
  assert.equal(stats.queryCalls.length, 7);
});

test("two tenants with the same slug never collide or shadow each other, and allowedFamilyId restricts scope", async () => {
  const docs = [
    makeHeavyFamily("shared-slug", { ownerId: "u1", name: "Tenant One Sans" }),
    makeHeavyFamily("shared-slug", { ownerId: "u2", name: "Tenant Two Serif" }),
    makeHeavyFamily("other-u1", { ownerId: "u1", name: "Other Private" }),
  ];
  const { db } = createMockFirestore(docs);
  const u1Res = await loadCssFamiliesBySlug(db, ["shared-slug"], { ownerId: "u1" });
  const u2Res = await loadCssFamiliesBySlug(db, ["shared-slug"], { ownerId: "u2" });
  assert.equal(u1Res.get("shared-slug")?.name, "Tenant One Sans");
  assert.equal(u2Res.get("shared-slug")?.name, "Tenant Two Serif");

  const scoped = await loadCssFamiliesBySlug(db, ["shared-slug", "other-u1"], {
    ownerId: "u1",
    allowedFamilyId: "u1__shared-slug",
  });
  assert.deepEqual([...scoped.keys()], ["shared-slug"]);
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
    { id: "dup-hidden", data: { ownerId: "u1", slug: "dup", name: "Hidden Dup", status: "ready", hidden: true, faces: [] } },
    { id: "dup-visible", data: { ownerId: "u1", slug: "dup", name: "Visible Dup", status: "ready", faces: [] } },
  ];
  const { db } = createMockFirestore(docs);
  const result = await loadCssFamiliesBySlug(
    db,
    ["self-loop", "cyc-a", "to-hidden", "to-merged", "to-missing", "dup"],
    { ownerId: "u1" },
  );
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
  const beforeRes = await loadCssFamiliesSequentialBaseline(before.db, requested, "u1");
  const after = createMockFirestore(docs);
  const afterRes = await loadCssFamiliesBySlug(after.db, requested, { ownerId: "u1" });

  assert.equal(afterRes.size, 20);
  assert.deepEqual([...afterRes.keys()].sort(), [...beforeRes.keys()].sort());
  assert.equal(before.stats.roundTrips, 28);
  assert.equal(after.stats.roundTrips, 2);
  assert.ok(after.stats.bytesTransferred < before.stats.bytesTransferred * 0.05);
});
