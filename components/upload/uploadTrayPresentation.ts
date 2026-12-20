import type { UploadSourcePreview } from '@/lib/contexts/UploadContext';
import type { ImportBatchChild, ImportBatchSummary } from '@/lib/imports/mapImportBatch';
import { redactImportDisplayText } from '@/lib/imports/importBatchActions';
import { batchProgressCounts, type ImportStatus } from '@/lib/imports/importStatus';

const num = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : 0;
const text = (value: unknown) => typeof value === 'string' && value.trim() ? redactImportDisplayText(value) : '';
const familyName = (family: ImportBatchChild) => text(family.familyName ?? family.intendedFamily ?? family.name);
const styleCount = (family: ImportBatchChild) => num(family.styleCount) || num(family.faceCount) || (Array.isArray(family.faces) ? family.faces.length : 0);

const sourceTitle = (sources: UploadSourcePreview[]) => {
  const names = sources.map((source) => text(source.name)).filter(Boolean);
  if (names.length === 0) return '';
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return names.join(' + ');
  return `${names[0]} + ${names.length - 1} more`;
};

const canonicalTitle = (families: ImportBatchChild[]) => {
  const names = [...new Set(families.map(familyName).filter(Boolean))];
  if (names.length === 0) return '';
  if (names.length <= 2) return names.join(' + ');
  return `${names[0]} + ${names.length - 1} families`;
};

export interface UploadTrayPresentation {
  triggerLabel: string;
  title: string;
  detail: string;
  familyCount: number;
  styleCount: number;
  progress?: number;
}

export function uploadTrayPresentation(input: {
  batch?: ImportBatchSummary;
  families: ImportBatchChild[];
  sources: UploadSourcePreview[];
  sourceProgress?: Record<string, number>;
  status: ImportStatus | null;
  progress?: number;
  notice?: string | null;
}): UploadTrayPresentation {
  const { batch, families, sources, sourceProgress = {}, status, progress, notice } = input;
  const familyCount = families.length || batch?.counters.families || 0;
  const styles = families.reduce((sum, family) => sum + styleCount(family), 0) || batch?.counters.fonts || 0;
  const title = canonicalTitle(families) || sourceTitle(sources) || (batch?.label && batch.label !== 'Browser import' ? text(batch.label) : '') || (batch ? 'Font import' : 'Upload');
  const counts = familyCount
    ? `${familyCount} ${familyCount === 1 ? 'family' : 'families'}${styles ? ` · ${styles} ${styles === 1 ? 'style' : 'styles'}` : ''}`
    : '';
  const fileCount = sources.length || batch?.expectedSourceCount || 1;
  const uploadedFiles = Object.values(sourceProgress).filter((v) => v >= 100).length;
  const progressCounts = batch ? batchProgressCounts(batch) : null;
  const applied = progressCounts?.applied ?? families.filter((f) => f.applied === true || f.catalogueState === 'applied').length;
  const issues = progressCounts?.issues ?? families.filter((f) => ['failed', 'review', 'replan_required'].includes(String(f.catalogueState ?? f.state ?? ''))).length;
  const total = progressCounts?.total ?? familyCount;
  const completed = progressCounts?.completed ?? applied + issues;

  let triggerLabel = status ?? '';
  let detail = status ?? '';

  if (status === 'Uploading') {
    triggerLabel = progress !== undefined ? `Uploading ${progress}%` : 'Uploading';
    detail = uploadedFiles > 0 ? `Uploading ${uploadedFiles} of ${fileCount} ${fileCount === 1 ? 'file' : 'files'}` : `Uploading ${fileCount} ${fileCount === 1 ? 'file' : 'files'}`;
  } else if (status === 'Adding fonts') {
    if (total > 0 && completed > 0) {
      triggerLabel = `Adding ${completed}/${total}`;
      detail = `Adding ${completed} of ${total} families`;
    } else if (batch && batch.counters.discoveredItems > 0) {
      triggerLabel = 'Adding fonts';
      detail = `Checking ${batch.counters.discoveredItems} ${batch.counters.discoveredItems === 1 ? 'file' : 'files'}`;
    } else {
      triggerLabel = 'Adding fonts';
      detail = `Preparing ${fileCount} ${fileCount === 1 ? 'file' : 'files'}`;
    }
  } else if (status === 'Added') {
    triggerLabel = applied > 0 ? `Added ${applied}` : 'Added';
    detail = counts || 'Ready in your library';
  } else if (status === 'Import issue') {
    triggerLabel = issues > 0 ? `${issues} ${issues === 1 ? 'issue' : 'issues'}` : 'Import issue';
    if (notice) detail = text(notice);
    else if (applied > 0 && issues > 0) detail = `${applied} added · ${issues} couldn't be added`;
    else if (issues > 0) detail = `${issues} couldn't be added`;
    else detail = 'Could not add these fonts';
  }

  return { triggerLabel, title, detail, familyCount, styleCount: styles, ...(progress === undefined ? {} : { progress }) };
}
