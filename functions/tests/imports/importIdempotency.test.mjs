import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { validatePlan, planContentHash } = require("../../lib/imports/planning/validatePlan.js");
const { buildImportPlan } = require("../../lib/imports/planning/buildPlan.js");
const { reconcileBatch } = require("../../lib/imports/reconcile/reconcileBatch.js");
const { decideStaleRecovery, MAX_BATCH_RECOVERY_ATTEMPTS } = require("../../lib/imports/reconcile/staleRecoveryPlan.js");

const sha = (ch) => ch.repeat(64);

function sampleBatchRef(data) {
  return {
    path: "users/owner-1/importBatches/batch-1",
    async get() { return { exists: true, data: () => data }; },
  };
}

test("immutable plan validation survives executionState updates and legacy state hydration", () => {
  const plan = buildImportPlan([
    { ownerId: "owner-1", batchId: "batch-1", itemId: "i1", sha256: sha("a"), familyName: "Alpha", styleName: "Regular", format: "OTF" },
    { ownerId: "owner-1", batchId: "batch-1", itemId: "i2", sha256: sha("b"), familyName: "Beta", styleName: "Regular", format: "OTF" },
  ]);
  const withExecState = { ...plan, executionState: "applying", appliedFamilyIds: ["alpha"] };
  assert.equal(validatePlan({
    ownerId: withExecState.ownerId, batchId: withExecState.batchId, planVersion: withExecState.planVersion,
    state: withExecState.state, items: withExecState.items, families: withExecState.families,
    reviewItems: withExecState.reviewItems, contentHash: withExecState.contentHash,
  }).contentHash, planContentHash(plan));

  const legacyStored = { ...plan, state: "partial" };
  assert.equal(validatePlan({
    ownerId: legacyStored.ownerId, batchId: legacyStored.batchId, planVersion: legacyStored.planVersion,
    state: "validated", items: legacyStored.items, families: legacyStored.families,
    reviewItems: legacyStored.reviewItems, contentHash: legacyStored.contentHash,
  }).state, "validated");
});

test("reconcileBatch treats review applyTasks as terminal and ignores non-terminal enrichment jobs", async () => {
  let written = null;
  let cleaned = null;
  const result = await reconcileBatch(sampleBatchRef({ outcome: "active", phases: { planning: { state: "validated" } } }), {
    listSources: async () => [{ state: "discovered", storagePath: "intake/owner-1/batch-1/s1/a.otf" }],
    listItems: async () => [{ itemId: "i1", state: "classified", role: "font", action: "apply" }],
    listPlans: async () => [{ state: "partial", reviewItems: [] }],
    listMutations: async () => [],
    listEnrichments: async () => [{ state: "analyzing" }],
    listApplyTasks: async () => [
      { id: "fam-a", status: "applied", payload: { resourceId: "fam-a" } },
      { id: "fam-b", status: "review", payload: { resourceId: "fam-b" }, result: { kind: "review", reasonCode: "invalid_plan" } },
    ],
    writeBatch: async (_ref, update) => { written = update; },
    rebuildSummary: async () => undefined,
    deleteContainers: async (_ref, paths) => { cleaned = paths; return paths.map((p) => ({ path: p, kind: "deleted" })); },
  });
  assert.equal(result.outcome, "needs_review");
  assert.equal(result.terminalSummary.nonterminal, 0);
  assert.equal(result.counters.families, 1);
  assert.equal(result.counters.review, 1);
  assert.equal(written.phases.application.applied, 1);
  assert.equal(written.phases.application.review, 1);
  assert.deepEqual(cleaned, ["intake/owner-1/batch-1/s1/a.otf"]);
});

test("reconcileBatch never flips a stalled batch back to active", async () => {
  let written = null;
  const result = await reconcileBatch(sampleBatchRef({ outcome: "failed", failureCode: "stale_batch", stalledAt: new Date() }), {
    listSources: async () => [{ state: "discovered" }],
    listItems: async () => [{ itemId: "i1", state: "classified", role: "font", action: "apply" }],
    listPlans: async () => [{ state: "validated" }],
    listMutations: async () => [],
    listEnrichments: async () => [],
    listApplyTasks: async () => [
      { id: "fam-a", status: "applied" },
      { id: "fam-b", status: "enqueued" },
    ],
    writeBatch: async (_ref, update) => { written = update; },
    rebuildSummary: async () => undefined,
  });
  assert.equal(result.outcome, "partial");
  assert.equal(result.terminalSummary.nonterminal, 0);
  assert.equal(result.counters.failures, 1);
  assert.equal(written.failureCode, "stale_batch");
});

test("decideStaleRecovery retries stalled applyTasks then exhausts cleanly after cap", () => {
  const base = {
    batch: { ownerId: "owner-1", batchId: "batch-1" },
    sources: [{ id: "s1", data: { state: "discovered" } }],
    items: [{ id: "i1", data: { state: "classified" } }],
    plan: { state: "validated" },
    planVersion: 1,
    applyTasks: [
      { id: "fam-a", data: { status: "applied" } },
      { id: "fam-b", data: { status: "enqueued" } },
    ],
  };
  const retry = decideStaleRecovery({ ...base, batchData: { outcome: "active", recovery: { attempts: 0 } } });
  assert.equal(retry.kind, "retry_task");
  assert.equal(retry.task.kind, "apply_family");
  assert.equal(retry.task.resourceId, "fam-b");
  assert.equal(retry.task.retryAttempt, 1);

  const exhausted = decideStaleRecovery({ ...base, batchData: { outcome: "active", recovery: { attempts: MAX_BATCH_RECOVERY_ATTEMPTS } } });
  assert.equal(exhausted.kind, "exhausted");
  assert.equal(exhausted.outcome, "partial");
  assert.deepEqual(exhausted.staleApplyTaskIds, ["fam-b"]);
});
