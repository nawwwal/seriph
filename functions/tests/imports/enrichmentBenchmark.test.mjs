import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { shouldReconcileEnrichmentTransition } = require("../../lib/triggers/enrich.js");
const { batchRecoveryDue } = require("../../lib/triggers/due.js");
const { rebuildCatalogSummary } = require("../../lib/storage/catalogSummary.js");
const { reconcileBatch } = require("../../lib/imports/reconcile/reconcileBatch.js");

const FAMILIES = 50;
const ITEMS = 250;
const CATALOG_SIZE = 500;
const WRITES_PER_FAMILY = ["queued", "rendering", "analyzing", "complete"];

function createSimulation(gated) {
  let summaryDoc = undefined;
  let batchDoc = { outcome: "active", updatedAtMs: 1_700_000_000_000 };
  let triggerRuns = 0; let fontfamilyReads = 0; let otherReads = 0; let batchWrites = 0; let recoverTasks = 0;
  const catalog = Array.from({ length: CATALOG_SIZE }, (_, i) => ({ name: `Font ${i}`, styleCount: 4, createdAt: "2026-01-01T00:00:00Z" }));
  const sources = [{ state: "discovered", storagePath: "intake/u1/b1/pack.zip" }];
  const items = Array.from({ length: ITEMS }, (_, i) => ({ status: "applied", itemId: `item-${i}`, role: "font" }));
  const plans = [{ status: "applied", familyIds: Array.from({ length: FAMILIES }, (_, i) => `fam-${i}`) }];
  const mutations = Array.from({ length: FAMILIES }, (_, i) => ({ status: "committed", familyId: `fam-${i}` }));
  const applyTasks = Array.from({ length: FAMILIES }, () => ({ status: "enqueued" }));
  const jobs = Array.from({ length: FAMILIES }, (_, i) => ({ ownerId: "u1", batchId: "b1", jobId: `j-${i}`, state: undefined }));

  const makeQuery = (startIdx = 0, limitN = Infinity) => ({
    where: () => makeQuery(startIdx, limitN),
    select: () => makeQuery(startIdx, limitN),
    orderBy: () => makeQuery(startIdx, limitN),
    startAfter: (doc) => makeQuery(doc._idx + 1, limitN),
    limit: (n) => makeQuery(startIdx, n),
    get: async () => {
      const slice = catalog.slice(startIdx, startIdx + limitN).map((row, offset) => ({ _idx: startIdx + offset, data: () => row }));
      fontfamilyReads += slice.length;
      return { docs: slice, empty: slice.length === 0 };
    },
  });
  const summaryRef = { get: async () => { otherReads += 1; return { exists: Boolean(summaryDoc), data: () => summaryDoc }; } };
  const db = {
    collection: (name) => (name === "catalogSummaries" ? { doc: () => summaryRef } : makeQuery()),
    runTransaction: async (fn) => fn({ get: () => summaryRef.get(), set: (_ref, next) => { summaryDoc = { ...next }; } }),
  };

  async function legacyRebuild(token) {
    const query = makeQuery();
    for (let i = 0; i < CATALOG_SIZE; i += 200) await query.startAfter({ _idx: i - 1 }).limit(200).get();
    await db.runTransaction(async (tx) => {
      const current = await tx.get(summaryRef);
      const tokens = current.data()?.catalogSummaryInvalidationTokens ?? [];
      if (tokens.includes(token)) return;
      tx.set(summaryRef, { familyCount: CATALOG_SIZE, catalogSummaryInvalidationTokens: [...tokens, token] });
    });
  }

  let clock = 1_700_000_000_000;
  const onBatchWrite = (beforeDoc, beforeMs, afterDoc, afterMs) => {
    if (!gated) { if (afterDoc.outcome === "active") recoverTasks += 1; return; }
    if (batchRecoveryDue(beforeDoc, afterDoc, beforeMs, afterMs) !== undefined) recoverTasks += 1;
  };
  onBatchWrite(undefined, undefined, batchDoc, clock);

  const batchRef = {
    path: "users/u1/importBatches/b1",
    get: async () => { otherReads += 1; return { exists: true, data: () => (gated ? batchDoc : undefined) }; },
  };
  const deps = {
    listSources: async () => { otherReads += sources.length; return sources; },
    listItems: async () => { otherReads += items.length; return items; },
    listPlans: async () => { otherReads += plans.length; return plans; },
    listMutations: async () => { otherReads += mutations.length; return mutations; },
    listEnrichments: async () => { otherReads += jobs.length; return jobs; },
    listApplyTasks: async () => { otherReads += applyTasks.length; return applyTasks; },
    writeBatch: async (_ref, update) => {
      batchWrites += 1; const beforeDoc = batchDoc; const beforeMs = clock; clock += 1_000;
      const next = { ...batchDoc, ...update };
      for (const [k, v] of Object.entries(next)) if (v && typeof v === "object" && "isEqual" in v) delete next[k];
      batchDoc = next;
      onBatchWrite(beforeDoc, beforeMs, batchDoc, clock);
    },
    rebuildSummary: async (ownerId, batchId, count) => {
      const token = `import-batch:${ownerId}:${batchId}:applied:${count}`;
      if (gated) await rebuildCatalogSummary(db, ownerId, token);
      else await legacyRebuild(token);
    },
  };

  return {
    async run() {
      for (const state of WRITES_PER_FAMILY) {
        for (let i = 0; i < jobs.length; i += 1) {
          const job = jobs[i];
          const before = job.state ? { ...job } : undefined;
          job.state = state;
          if (state === "complete") applyTasks[i].status = "applied";
          const after = { ...job };
          if (gated && !shouldReconcileEnrichmentTransition(before, after)) continue;
          triggerRuns += 1;
          otherReads += 1;
          await reconcileBatch(batchRef, deps);
        }
      }
      return { triggerRuns, fontfamilyReads, totalReads: fontfamilyReads + otherReads, batchWrites, recoverTasks, outcome: batchDoc.outcome };
    },
  };
}

test("before-and-after benchmark: 50 families x 4 writes in 500-family catalog cuts reads and recovery churn >75%", async () => {
  const before = await createSimulation(false).run();
  const after = await createSimulation(true).run();
  const readDropPct = ((before.totalReads - after.totalReads) / before.totalReads) * 100;
  const recoveryDropPct = ((before.recoverTasks - after.recoverTasks) / before.recoverTasks) * 100;
  console.log("Enrichment reconciliation benchmark (50 families, 250 items, 500-family catalog):");
  console.log(JSON.stringify({ before, after, readDropPct: Number(readDropPct.toFixed(1)), recoveryDropPct: Number(recoveryDropPct.toFixed(1)) }));
  assert.equal(before.triggerRuns, 200);
  assert.equal(after.triggerRuns, 50);
  assert.equal(before.fontfamilyReads, 100_000);
  assert.equal(after.fontfamilyReads, 500);
  assert.equal(after.recoverTasks, 1);
  assert.equal(before.outcome, "succeeded");
  assert.equal(after.outcome, "succeeded");
  assert.ok(readDropPct > 75, `expected >75% read drop, got ${readDropPct.toFixed(1)}%`);
  assert.ok(recoveryDropPct > 75, `expected >75% recovery drop, got ${recoveryDropPct.toFixed(1)}%`);
});
