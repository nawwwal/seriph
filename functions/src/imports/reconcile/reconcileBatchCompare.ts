import type { BatchTerminalSummary, ImportBatchCounters } from "../contracts/batch";
import type { CleanupResult, ReconcileAudit, TerminalRecord } from "./reconcileBatch";

export interface ReconcileBatchComparison {
  outcome: string;
  counters: ImportBatchCounters;
  enrichmentState: string;
  terminalSummary: BatchTerminalSummary & { warnings: readonly unknown[]; failureDetails: readonly unknown[] };
  audit: ReconcileAudit;
  cleanup?: readonly CleanupResult[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
  const enrichment = phases && isRecord(phases.enrichment) ? phases.enrichment : undefined;
  return existing.outcome === next.outcome
    && enrichment?.state === next.enrichmentState
    && deepEqual(existing.counters, next.counters)
    && deepEqual(existing.terminalSummary, next.terminalSummary)
    && deepEqual(existing.audit, next.audit)
    && deepEqual(existing.cleanup, next.cleanup);
}
