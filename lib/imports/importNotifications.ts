import type { ImportBatchChild, ImportBatchChildren, ImportBatchSummary } from '@/lib/imports/mapImportBatch';
import { batchProgressCounts } from '@/lib/imports/importStatus';
import { toast } from '@/lib/ui/toast';
import type { DurableUploadSuccess } from '@/models/import-batch.models';

export interface FastBatchSnapshot {
  summary: ImportBatchSummary;
  children: ImportBatchChildren;
}

const familyLabel = (names: string[]): string => {
  if (names.length === 0) return 'fonts';
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]} + ${names.length - 1} families`;
};

export function buildFastBatchSnapshot(ownerId: string, result: DurableUploadSuccess): FastBatchSnapshot | null {
  const families = result.families ?? [];
  const failed = result.failed ?? [];
  if (families.length === 0 && failed.length === 0) return null;
  const now = Date.now();
  const outcome = failed.length === 0 ? 'succeeded' : families.length > 0 ? 'partial' : 'failed';
  const totalStyles = families.reduce((sum, f) => sum + (f.styleCount || 1), 0);
  const summary: ImportBatchSummary = {
    batchId: result.batchId,
    ownerId,
    label: familyLabel(families.map((f) => f.name)),
    expectedSourceCount: totalStyles + failed.length,
    outcome,
    counters: { sources: totalStyles + failed.length, discoveredItems: totalStyles + failed.length, fonts: totalStyles, families: families.length, duplicates: 0, review: 0, warnings: 0, failures: failed.length },
    phases: {
      upload: { state: 'uploaded' },
      planning: { state: failed.length ? 'partial' : 'applied' },
      application: { state: failed.length ? (families.length ? 'partial' : 'failed') : 'applied', total: families.length + failed.length, completed: families.length + failed.length, applied: families.length, review: 0, failed: failed.length },
    },
    createdAt: now,
    updatedAt: now,
  };
  const familyPlans: ImportBatchChild[] = [
    ...families.map((f) => ({ id: f.slug, familyPlanId: f.slug, familySlug: f.slug, familyName: f.name, styleCount: f.styleCount || 1, applied: true, catalogueState: 'applied', state: 'ready', retryable: false })),
    ...failed.map((f, index) => ({ id: `failed-${index}-${f.filename}`, familyPlanId: `failed-${index}`, familyName: f.filename, styleCount: 1, applied: false, catalogueState: 'failed', state: 'failed', reasonCode: f.error, retryable: false })),
  ];
  return { summary, children: { batch: summary, familyPlans, reviewItems: [], familyPlansCursor: null, reviewItemsCursor: null } };
}

export function notifyFastComplete(result: DurableUploadSuccess): void {
  const families = result.families ?? [];
  const failed = result.failed ?? [];
  if (families.length === 0 && failed.length === 0) return;
  if (failed.length === 0) {
    if (families.length === 1) {
      const f = families[0]!;
      toast.success(`Added ${f.name}`, { description: `${f.styleCount || 1} ${(f.styleCount || 1) === 1 ? 'style' : 'styles'} ready to use.` });
    } else {
      toast.success(`Added ${familyLabel(families.map((f) => f.name))}`);
    }
    return;
  }
  if (families.length > 0) {
    toast.warning(`Added ${families.length} ${families.length === 1 ? 'family' : 'families'}`, { description: `${failed.length} ${failed.length === 1 ? 'file' : 'files'} could not be added.` });
    return;
  }
  toast.error(failed.length === 1 ? `Could not add ${failed[0]!.filename}` : `Could not add ${failed.length} files`);
}

export function notifyBatchTerminal(batch: ImportBatchSummary): void {
  const { applied, total, issues } = batchProgressCounts(batch);
  if (batch.outcome === 'succeeded') {
    toast.success(applied > 0 ? `Added ${applied} ${applied === 1 ? 'family' : 'families'}` : 'Fonts added to your library');
    return;
  }
  if (batch.outcome === 'partial' || batch.outcome === 'needs_review') {
    if (applied > 0 && issues > 0) {
      toast.warning(`Added ${applied} of ${Math.max(total, applied + issues)} families`, { description: `${issues} could not be added.` });
    } else {
      toast.warning('Some fonts could not be added');
    }
    return;
  }
  if (batch.outcome === 'failed') {
    toast.error('Could not add fonts');
  }
}
