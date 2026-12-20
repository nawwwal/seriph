import type { BatchRef, ReconcileAudit, ReconcileBatchDependencies, ReconcileBatchResult, TerminalRecord } from "./reconcileBatch";
export type { TerminalRecord };
import type { ImportBatchCounters } from "../contracts/batch";
import { deriveBatchOutcome } from "../state/deriveBatchOutcome";
import { AggregateReadOverflowError } from "../../storage/paginatedRead";

const value = (row: TerminalRecord): string => String(row.status ?? row.state ?? "");
const itemStates = new Set(["classified", "applied", "duplicate", "review", "discarded", "failed"]);
const sourceStates = new Set(["discovered", "failed", "canceled", "timed_out"]);
const planStates = new Set(["applied", "partial", "failed"]);
const mutationStates = new Set(["committed", "applied", "rolled_back", "failed", "canceled", "review"]);
const enrichmentStates = new Set(["complete", "failed", "skipped_disabled"]);
export const APPLY_TASK_TERMINAL_STATES = new Set(["applied", "review", "failed", "replan_required", "canceled"]);
export const itemTerminal = (row: TerminalRecord): boolean => {
  if (!itemStates.has(value(row))) return false;
  const archive = row.archive as TerminalRecord | undefined;
  return !archive || (archive.inventoryDurable === true && Number(archive.terminalChildren) >= Number(archive.expectedChildren) && ["complete", "review"].includes(String(archive.state)));
};
export const sourceTerminal = (row: TerminalRecord): boolean => sourceStates.has(value(row));
export const applyTaskTerminal = (row: TerminalRecord): boolean => APPLY_TASK_TERMINAL_STATES.has(value(row));
export const planExecutionState = (row: TerminalRecord): string => String(row.executionState ?? row.status ?? row.state ?? "");
export const planTerminal = (row: TerminalRecord, applyTasks: readonly TerminalRecord[] = []): boolean =>
  planStates.has(planExecutionState(row)) || (applyTasks.length > 0 && applyTasks.every(applyTaskTerminal));
export const mutationTerminal = (row: TerminalRecord): boolean => mutationStates.has(value(row));
export const enrichmentTerminal = (row: TerminalRecord): boolean => enrichmentStates.has(value(row));
export const rowValue = value;
export const list = (row: TerminalRecord, key: string): unknown[] => Array.isArray(row[key]) ? row[key] as unknown[] : [];
export const issue = (rows: readonly TerminalRecord[], key: string): unknown[] => rows.flatMap((row) => list(row, key));
export const ids = (rows: readonly TerminalRecord[], key: string): Set<string> => new Set(rows.flatMap((row) => {
  const candidate = row[key]; return typeof candidate === "string" ? [candidate] : [];
}));
export function applyTaskFamilyId(row: TerminalRecord): string | undefined {
  if (typeof row.familyId === "string" && row.familyId) return row.familyId;
  const payload = row.payload as TerminalRecord | undefined;
  if (typeof payload?.resourceId === "string" && payload.resourceId) return payload.resourceId;
  return typeof row.id === "string" && row.id ? row.id : undefined;
}
export function applyTaskReviewId(row: TerminalRecord, index: number): string {
  return applyTaskFamilyId(row) ?? `apply-review:${index}`;
}
export function ownerBatch(ref: BatchRef): { ownerId: string; batchId: string } {
  const parts = ref.path.split("/");
  if (parts.length < 4 || parts[0] !== "users" || parts[2] !== "importBatches") throw new Error("invalid import batch reference");
  return { ownerId: parts[1]!, batchId: parts[3]! };
}
export function verifiedPath(path: unknown, ownerId: string, batchId: string): path is string {
  return typeof path === "string" && (path.startsWith(`intake/${ownerId}/${batchId}/`) || path.startsWith(`import_staging/${ownerId}/${batchId}/`));
}
export function appliedFamilies(
  plans: readonly TerminalRecord[],
  mutations: readonly TerminalRecord[],
  applyTasks: readonly TerminalRecord[] = [],
): Set<string> {
  const result = ids(mutations.filter((row) => ["committed", "applied"].includes(value(row))), "familyId");
  applyTasks.filter((row) => value(row) === "applied").forEach((row) => {
    const id = applyTaskFamilyId(row); if (id) result.add(id);
  });
  plans.forEach((row) => {
    list(row, "appliedFamilyIds").forEach((id) => { if (typeof id === "string") result.add(id); });
    if (planExecutionState(row) === "applied") list(row, "familyIds").forEach((id) => { if (typeof id === "string") result.add(id); });
  });
  return result;
}
export function applicationPhase(applyTasks: readonly TerminalRecord[], now = new Date()): TerminalRecord {
  const total = applyTasks.length;
  const applied = applyTasks.filter((row) => value(row) === "applied").length;
  const review = applyTasks.filter((row) => value(row) === "review").length;
  const failed = applyTasks.filter((row) => ["failed", "replan_required"].includes(value(row))).length;
  const nonterminal = applyTasks.filter((row) => !applyTaskTerminal(row)).length;
  const state = nonterminal > 0 ? "applying" : failed > 0 ? "failed" : review > 0 ? "partial" : total > 0 ? "applied" : "waiting";
  return { state, total, completed: total - nonterminal, applied, review, failed, updatedAt: now };
}
const coalesced = new Map<string, Promise<void>>();
export async function rebuildOnce(key: string, work: () => Promise<void>): Promise<void> {
  const prior = coalesced.get(key); if (prior) return prior;
  let current!: Promise<void>;
  current = work().finally(() => { if (coalesced.get(key) === current) coalesced.delete(key); });
  coalesced.set(key, current); return current;
}

export async function overflowReview(ref: BatchRef, deps: ReconcileBatchDependencies, error: AggregateReadOverflowError): Promise<ReconcileBatchResult> {
  const warning = { code: "aggregate_read_overflow", collection: error.collectionName, maxRows: error.maxRows };
  const warnings = [warning]; const failures: unknown[] = [];
  const terminalSummary = { appliedFamilies: 0, canceled: 0, duplicates: 0, failures: 0, nonterminal: 0, review: 1, warnings, failureDetails: failures };
  const counters: ImportBatchCounters = { sources: 0, discoveredItems: 0, fonts: 0, families: 0, duplicates: 0, review: 1, warnings: 1, failures: 0 };
  const audit: ReconcileAudit = { nonterminalItems: 0, claimCatalogueMismatches: 0, missingPublicObjects: 0, summaryCountMismatches: 0, orphanCandidates: [], aggregateReadOverflow: error.collectionName };
  const outcome = deriveBatchOutcome(terminalSummary);
  await deps.writeBatch(ref, { counters, outcome, terminalSummary, terminalIssues: { warnings, failures }, audit });
  return { outcome, counters, terminalSummary, cataloguedFamilies: 0, reviewItems: 1, warnings, failures, audit };
}
