import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { shouldReconcileEnrichmentTransition } = require("../../lib/triggers/enrich.js");
const { BATCH_RECOVERY_WINDOW_MS, batchRecoveryDue } = require("../../lib/triggers/due.js");
const { rebuildCatalogSummary } = require("../../lib/storage/catalogSummary.js");
const { reconcileBatch } = require("../../lib/imports/reconcile/reconcileBatch.js");

function mockCatalogDb(families, initialSummary) {
  let summaryDoc = initialSummary ? { ...initialSummary } : undefined;
  let familyReads = 0; let summaryReads = 0; let transactions = 0;
  const makeQuery = (startIdx = 0, limitN = Infinity) => ({
    where: () => makeQuery(startIdx, limitN),
    select: () => makeQuery(startIdx, limitN),
    orderBy: () => makeQuery(startIdx, limitN),
    startAfter: (doc) => makeQuery(doc._idx + 1, limitN),
    limit: (n) => makeQuery(startIdx, n),
    get: async () => {
      const slice = families.slice(startIdx, startIdx + limitN).map((row, offset) => ({ _idx: startIdx + offset, data: () => row }));
      familyReads += slice.length;
      return { docs: slice, empty: slice.length === 0 };
    },
  });
  const summaryRef = {
    get: async () => { summaryReads += 1; return { exists: Boolean(summaryDoc), data: () => summaryDoc }; },
  };
  const db = {
    collection: (name) => (name === "catalogSummaries" ? { doc: () => summaryRef } : makeQuery()),
    runTransaction: async (fn) => {
      transactions += 1;
      await fn({ get: () => summaryRef.get(), set: (_ref, next) => { summaryDoc = { ...next }; } });
    },
  };
  return { db, stats: () => ({ familyReads, summaryReads, transactions, summaryDoc }) };
}

test("shouldReconcileEnrichmentTransition filters non-terminal and duplicate terminal writes", () => {
  const base = { ownerId: "u1", batchId: "b1" };
  for (const state of ["queued", "rendering", "analyzing", "retrying"]) {
    assert.equal(shouldReconcileEnrichmentTransition({ ...base, state: "queued" }, { ...base, state }), false);
  }
  assert.equal(shouldReconcileEnrichmentTransition({ ...base, state: "analyzing", leaseId: "l1" }, { ...base, state: "analyzing", leaseId: "l2" }), false);
  for (const terminal of ["complete", "failed", "skipped_disabled"]) {
    assert.equal(shouldReconcileEnrichmentTransition({ ...base, state: "analyzing" }, { ...base, state: terminal }), true);
    assert.equal(shouldReconcileEnrichmentTransition(undefined, { ...base, state: terminal }), true);
    assert.equal(shouldReconcileEnrichmentTransition({ ...base, state: terminal }, { ...base, state: terminal }), false);
  }
  assert.equal(shouldReconcileEnrichmentTransition({ ...base, state: "complete" }, undefined), false);
});

test("rebuildCatalogSummary pre-check skips fontfamilies reads when invalidationToken is already processed", async () => {
  const families = Array.from({ length: 12 }, (_, i) => ({ name: `Family ${i}`, styleCount: 2, createdAt: "2026-01-01T00:00:00Z" }));
  const token = "import-batch:u1:b1:applied:12";
  const { db, stats } = mockCatalogDb(families, undefined);
  await rebuildCatalogSummary(db, "u1", token);
  assert.equal(stats().familyReads, 12);
  assert.equal(stats().transactions, 1);
  await rebuildCatalogSummary(db, "u1", token);
  assert.equal(stats().familyReads, 12);
  assert.equal(stats().transactions, 1);
  assert.equal(stats().summaryReads, 3);
});

test("reconcileBatch suppresses no-op writes and writes when fields or cleanup change", async () => {
  let stored = undefined; let writes = 0; let cleanups = 0;
  const ref = { path: "users/u1/importBatches/b1", get: async () => ({ exists: Boolean(stored), data: () => stored }) };
  let applyState = "enqueued"; let enrichState = "analyzing";
  const deps = {
    listSources: async () => [{ state: "discovered", storagePath: "intake/u1/b1/a.zip" }],
    listItems: async () => [{ status: "applied", itemId: "i1", role: "font" }],
    listPlans: async () => [{ status: "applied", familyIds: ["f1"] }],
    listMutations: async () => [{ status: "committed", familyId: "f1" }],
    listEnrichments: async () => [{ state: enrichState }],
    listApplyTasks: async () => [{ status: applyState }],
    writeBatch: async (_ref, update) => {
      writes += 1;
      const next = { ...stored, ...update };
      for (const [k, v] of Object.entries(next)) if (v && typeof v === "object" && "isEqual" in v) delete next[k];
      stored = next;
    },
    rebuildSummary: async () => {},
    deleteContainers: async (_ref, paths) => { cleanups += 1; return paths.map((path) => ({ path, kind: "deleted" })); },
  };
  await reconcileBatch(ref, deps);
  assert.equal(writes, 1);
  assert.equal(cleanups, 0);
  await reconcileBatch(ref, deps);
  assert.equal(writes, 1);
  applyState = "applied";
  enrichState = "complete";
  const finalResult = await reconcileBatch(ref, deps);
  assert.equal(writes, 2);
  assert.equal(cleanups, 1);
  assert.equal(finalResult.outcome, "succeeded");
  assert.deepEqual(finalResult.cleanup, [{ path: "intake/u1/b1/a.zip", kind: "deleted" }]);
  await reconcileBatch(ref, deps);
  assert.equal(writes, 2);
});

test("batchRecoveryDue deduplicates active writes within a recovery window and reschedules on advance", () => {
  const base = BATCH_RECOVERY_WINDOW_MS * 10;
  assert.equal(batchRecoveryDue(undefined, { outcome: "active" }, undefined, base + 1_000), base + 1_000 + BATCH_RECOVERY_WINDOW_MS);
  assert.equal(batchRecoveryDue({ outcome: "active" }, { outcome: "active" }, base + 1_000, base + 5_000), undefined);
  assert.equal(batchRecoveryDue({ outcome: "active" }, { outcome: "active" }, base + 5_000, base + BATCH_RECOVERY_WINDOW_MS + 100), base + BATCH_RECOVERY_WINDOW_MS + 100 + BATCH_RECOVERY_WINDOW_MS);
  assert.equal(batchRecoveryDue({ outcome: "active" }, { outcome: "succeeded" }, base + 1_000, base + 2_000), undefined);
});
