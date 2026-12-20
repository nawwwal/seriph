import type { ImportTaskPayload } from "../tasks/enqueue";
import type { PendingImportDispatch } from "./pendingDispatch";
import { applyTaskTerminal, itemTerminal, planTerminal, sourceTerminal, type TerminalRecord } from "./reconcileBatchSupport";

export const MAX_BATCH_RECOVERY_ATTEMPTS = 3;
const STALLED_APPLY_STATES = new Set(["pending", "enqueued", "retrying"]);
const STALE_SOURCE_UPLOAD_STATES = new Set(["registered", "uploading"]);
const STALE_SOURCE_DISCOVER_STATES = new Set(["uploaded", "discovering"]);

export interface RecoveryBatchRef {
  ownerId: string;
  batchId: string;
  documentPath: string;
  pendingDispatch?: PendingImportDispatch | null;
}

export const reconcileDispatch = (batch: Pick<RecoveryBatchRef, "ownerId" | "batchId">): PendingImportDispatch => {
  const observedAtMs = Date.now();
  return {
    token: `reconcile:${batch.batchId}:${observedAtMs}`,
    task: { kind: "reconcile_batch", ownerId: batch.ownerId, batchId: batch.batchId, resourceId: batch.batchId, observedAtMs },
  };
};

export interface RecoveryPlanInput {
  batch: Pick<RecoveryBatchRef, "ownerId" | "batchId">;
  batchData: TerminalRecord;
  sources: Array<{ id: string; data: TerminalRecord }>;
  items: Array<{ id: string; data: TerminalRecord }>;
  plan: TerminalRecord | null;
  planVersion: number;
  applyTasks: Array<{ id: string; data: TerminalRecord }>;
}

export type StaleRecoveryDecision =
  | { kind: "reconcile_only"; pending: PendingImportDispatch; attempts: number }
  | { kind: "seal_and_reconcile"; sourceIds: string[]; pending: PendingImportDispatch; attempts: number }
  | { kind: "retry_task"; task: ImportTaskPayload; extraTasks: ImportTaskPayload[]; applyTaskIds: string[]; attempts: number }
  | { kind: "exhausted"; outcome: "partial" | "failed"; staleSourceIds: string[]; staleItemIds: string[]; staleApplyTaskIds: string[]; pending: PendingImportDispatch; attempts: number };

export function decideStaleRecovery(input: RecoveryPlanInput): StaleRecoveryDecision {
  const { batch, batchData, sources, items, plan, planVersion, applyTasks } = input;
  const recoveryAttempts = Number((batchData.recovery as TerminalRecord | undefined)?.attempts ?? 0);
  const planning = (batchData.phases as TerminalRecord | undefined)?.planning as TerminalRecord | undefined;
  const planningFailed = planning?.state === "failed";
  const sourcesTerminal = sources.every((entry) => sourceTerminal(entry.data));
  const itemsTerminal = items.every((entry) => itemTerminal(entry.data));
  const applyRows = applyTasks.map((entry) => ({ id: entry.id, ...entry.data }));
  const planIsTerminal = Boolean(plan) && planTerminal(plan!, applyRows);
  const allTerminal = (sourcesTerminal && itemsTerminal && (planIsTerminal || planningFailed))
    || (sources.length === 0 && items.length === 0 && batchData.sealed === true);
  if (allTerminal) return { kind: "reconcile_only", pending: reconcileDispatch(batch), attempts: recoveryAttempts };

  const stalledApply = applyTasks.filter((entry) => STALLED_APPLY_STATES.has(String(entry.data.status ?? entry.data.state ?? "")));
  const appliedCount = applyTasks.filter((entry) => String(entry.data.status ?? entry.data.state ?? "") === "applied").length;
  const hasAppliedFamilies = appliedCount > 0 || Number((batchData.counters as TerminalRecord | undefined)?.families ?? 0) > 0;

  if (recoveryAttempts < MAX_BATCH_RECOVERY_ATTEMPTS) {
    const nextAttempt = recoveryAttempts + 1;
    const uploadingSources = sources.filter((entry) => STALE_SOURCE_UPLOAD_STATES.has(String(entry.data.state ?? "")));
    if (batchData.sealed !== true && uploadingSources.length > 0) {
      return { kind: "seal_and_reconcile", sourceIds: uploadingSources.map((entry) => entry.id), pending: reconcileDispatch(batch), attempts: nextAttempt };
    }
    const discoverSource = sources.find((entry) => STALE_SOURCE_DISCOVER_STATES.has(String(entry.data.state ?? "")));
    if (discoverSource) {
      const size = discoverSource.data.uploadedSize;
      const task: ImportTaskPayload = { kind: "discover_source", ownerId: batch.ownerId, batchId: batch.batchId, resourceId: discoverSource.id, retryAttempt: nextAttempt, ...(Number.isSafeInteger(size) ? { sourceSize: size as number } : {}) };
      return { kind: "retry_task", task, extraTasks: [], applyTaskIds: [], attempts: nextAttempt };
    }
    const discoverItem = items.find((entry) => String(entry.data.state ?? "") === "discovered");
    if (discoverItem) {
      const task: ImportTaskPayload = { kind: "discover_item", ownerId: batch.ownerId, batchId: batch.batchId, resourceId: discoverItem.id, planVersion: Math.max(1, planVersion), retryAttempt: nextAttempt };
      return { kind: "retry_task", task, extraTasks: [], applyTaskIds: [], attempts: nextAttempt };
    }
    if (sources.length > 0 && sourcesTerminal && items.length > 0 && itemsTerminal && !plan && !planningFailed) {
      const task: ImportTaskPayload = { kind: "finalize_plan", ownerId: batch.ownerId, batchId: batch.batchId, resourceId: batch.batchId, retryAttempt: nextAttempt };
      return { kind: "retry_task", task, extraTasks: [], applyTaskIds: [], attempts: nextAttempt };
    }
    if (plan && stalledApply.length > 0) {
      const tasks = stalledApply.map((entry): ImportTaskPayload => ({ kind: "apply_family", ownerId: batch.ownerId, batchId: batch.batchId, resourceId: entry.id, planVersion: Math.max(1, planVersion), retryAttempt: nextAttempt }));
      return { kind: "retry_task", task: tasks[0]!, extraTasks: tasks.slice(1), applyTaskIds: stalledApply.map((entry) => entry.id), attempts: nextAttempt };
    }
  }

  return {
    kind: "exhausted",
    outcome: hasAppliedFamilies ? "partial" : "failed",
    staleSourceIds: sources.filter((entry) => !sourceTerminal(entry.data)).map((entry) => entry.id),
    staleItemIds: items.filter((entry) => !itemTerminal(entry.data)).map((entry) => entry.id),
    staleApplyTaskIds: applyTasks.filter((entry) => !applyTaskTerminal(entry.data)).map((entry) => entry.id),
    pending: reconcileDispatch(batch),
    attempts: recoveryAttempts,
  };
}
