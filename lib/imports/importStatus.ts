import type { ImportBatchSummary } from './mapImportBatch';

export const IMPORT_STATUS_LABELS = ['Uploading', 'Adding fonts', 'Added', 'Import issue'] as const;
export type ImportStatus = typeof IMPORT_STATUS_LABELS[number];

export interface BatchProgressCounts {
  completed: number;
  total: number;
  applied: number;
  issues: number;
}

type Data = Record<string, unknown>;
const record = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};
const num = (data: Data, keys: string[]) => keys.map((key) => data[key]).find((value): value is number => typeof value === 'number' && Number.isFinite(value));
const state = (phase: unknown) => phase && typeof phase === 'object' && typeof (phase as { state?: unknown }).state === 'string'
  ? (phase as { state: string }).state
  : '';

export function phasePercent(phase: unknown, fallbackTotal: number): number | undefined {
  const data = record(phase);
  const explicit = num(data, ['progress', 'percent']);
  if (explicit !== undefined) return Math.max(0, Math.min(100, explicit));
  const total = num(data, ['total', 'expected', 'target']) ?? fallbackTotal;
  const completed = num(data, ['completed', 'processed', 'done', 'succeeded', 'indexed']) ?? 0;
  if (total > 0) return Math.round(Math.min(total, Math.max(0, completed)) / total * 100);
  return ['uploaded', 'discovered', 'validated', 'applied', 'complete', 'skipped_disabled'].includes(String(data.state)) ? 100 : undefined;
}

export function batchProgressCounts(batch: ImportBatchSummary): BatchProgressCounts {
  const app = record(batch.phases.application);
  const appTotal = num(app, ['total']) ?? 0;
  if (appTotal > 0) {
    const applied = num(app, ['applied']) ?? batch.counters.families;
    const issues = (num(app, ['review']) ?? 0) + (num(app, ['failed']) ?? 0);
    const completed = Math.min(appTotal, Math.max(num(app, ['completed']) ?? 0, applied + issues));
    return { completed, total: appTotal, applied, issues };
  }
  const issues = batch.counters.review + batch.counters.failures;
  const applied = batch.counters.families;
  const total = Math.max(batch.counters.fonts, batch.expectedSourceCount, applied + issues);
  return { completed: Math.min(total, applied + issues), total, applied, issues };
}

export function currentImportPercent(batch: ImportBatchSummary): number | undefined {
  if (batch.outcome === 'succeeded') return 100;
  const app = record(batch.phases.application);
  const appTotal = num(app, ['total']) ?? 0;
  if (appTotal > 0) {
    const { completed } = batchProgressCounts(batch);
    return Math.round(25 + Math.min(appTotal, Math.max(0, completed)) / appTotal * 75);
  }
  if (batch.expectedSourceCount > 0 && batch.counters.discoveredItems > 0) {
    const ratio = Math.min(1, batch.counters.discoveredItems / batch.expectedSourceCount);
    return Math.round(ratio * 25);
  }
  const names = ['upload', 'planning'];
  const terminal = ['uploaded', 'discovered', 'validated', 'applied', 'complete', 'skipped_disabled'];
  const name = names.find((key) => !terminal.includes(state(batch.phases[key])));
  if (!name) return undefined;
  return phasePercent(batch.phases[name], batch.counters.families);
}

export function importStatus(batch: ImportBatchSummary, hasClientUpload = false): ImportStatus {
  if (batch.outcome === 'succeeded') return 'Added';
  if (batch.outcome === 'failed' || batch.outcome === 'partial' || batch.outcome === 'needs_review') return 'Import issue';
  if (hasClientUpload && batch.counters.discoveredItems === 0) return 'Uploading';
  return 'Adding fonts';
}
