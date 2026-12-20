import type { BatchTerminalSummary, ImportBatchCounters } from "../contracts/batch";
import type { CleanupResult, ReconcileAudit, TerminalRecord } from "./reconcileBatch";

export interface ReconcileBatchComparison {
  outcome: string;
  counters: ImportBatchCounters;
  planningState: string;
  applicationPhase: TerminalRecord;
  enrichmentState: string;
  terminalSummary: BatchTerminalSummary & { warnings: readonly unknown[]; failureDetails: readonly unknown[] };
  audit: ReconcileAudit;
  cleanup?: readonly CleanupResult[];
  settleStalled: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCleared(value: unknown): boolean {
  return value === undefined || (typeof value === "object" && value !== null && "isEqual" in value);
}

function withoutUpdatedAt(record: TerminalRecord | undefined): TerminalRecord | undefined {
  if (!record) return undefined;
  const { updatedAt: _ignored, ...rest } = record;
  return rest;
}

export function deepEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (left instanceof Date && right instanceof Date) return left.getTime() === right.getTime();
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((item, index) => deepEqual(item, right[index]));
  }
  if (!isRecord(left) || !isRecord(right)) return false;
  const leftKeys = Object.keys(left).filter((key) => left[key] !== undefined);
  const rightKeys = Object.keys(right).filter((key) => right[key] !== undefined);
  if (leftKeys.length !== rightKeys.length) return false;
  return leftKeys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && deepEqual(left[key], right[key]));
}

export function batchReconcileMatches(existing: TerminalRecord | undefined, next: ReconcileBatchComparison): boolean {
  if (!existing) return false;
  const phases = isRecord(existing.phases) ? existing.phases : undefined;
  const planning = phases && isRecord(phases.planning) ? phases.planning : undefined;
  const application = phases && isRecord(phases.application) ? phases.application : undefined;
  const enrichment = phases && isRecord(phases.enrichment) ? phases.enrichment : undefined;
  const stallMatches = next.settleStalled
    ? typeof existing.failureCode === "string" && !isCleared(existing.stalledAt)
    : isCleared(existing.failureCode) && isCleared(existing.stalledAt);
  return existing.outcome === next.outcome
    && existing.status === next.outcome
    && planning?.state === next.planningState
    && deepEqual(withoutUpdatedAt(application), withoutUpdatedAt(next.applicationPhase))
    && enrichment?.state === next.enrichmentState
    && stallMatches
    && deepEqual(existing.counters, next.counters)
    && deepEqual(existing.terminalSummary, next.terminalSummary)
    && deepEqual(existing.audit, next.audit)
    && deepEqual(existing.cleanup, next.cleanup);
}
