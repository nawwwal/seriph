'use client';

import { useMemo, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useUploadActions, useUploadState } from '@/lib/contexts/UploadContext';
import {
  createIdempotencyKey,
  createImportBatchActions,
  publicImportActionError,
} from '@/lib/imports/importBatchActions';
import { currentImportPercent, importStatus, type ImportStatus } from '@/lib/imports/importStatus';
import type { ImportBatchSummary } from '@/lib/imports/mapImportBatch';
import { TrayStatusIcon, UploadTrayBody } from './UploadTrayContent';
import { uploadTrayPresentation } from './uploadTrayPresentation';

const average = (values: number[]) =>
  values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : undefined;

export default function UploadTray() {
  const { user } = useAuth();
  const { batches, childrenByBatch, isClientUploading, isTrayOpen, notice, sourcePreviews, sourceProgress } = useUploadState();
  const { cancelClientUpload, loadChildren, refreshChildren, collapseChildren, setNotice, setSourcePreviews, setTrayOpen } = useUploadActions();
  const [error, setError] = useState<string | null>(null);
  const [prevBatches, setPrevBatches] = useState<ImportBatchSummary[]>([]);
  const [trackedIds, setTrackedIds] = useState<Set<string>>(() => new Set());
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());

  if (prevBatches !== batches) {
    const nextTracked = new Set(trackedIds);
    const nextDismissed = new Set(dismissedIds);
    for (const batch of batches) {
      if (batch.outcome === 'active' || batch.batchId.startsWith('fast-')) {
        nextTracked.add(batch.batchId);
      } else if (batch.outcome === 'canceled') {
        nextTracked.delete(batch.batchId);
      }
      if (batch.outcome === 'active') nextDismissed.delete(batch.batchId);
    }
    setPrevBatches(batches);
    setTrackedIds(nextTracked);
    setDismissedIds(nextDismissed);
  }

  const batchActions = useMemo(
    () => (user ? createImportBatchActions(() => user.getIdToken()) : undefined),
    [user],
  );
  const activeBatches = batches.filter((b) => b.outcome === 'active');
  const recentBatches = batches.filter(
    (b) => b.outcome !== 'active' && b.outcome !== 'canceled' && trackedIds.has(b.batchId) && !dismissedIds.has(b.batchId),
  );
  const headline = activeBatches[0] ?? recentBatches[0];
  const progressValues = Object.values(sourceProgress);
  const uploadTransferred = isClientUploading && progressValues.length > 0 && progressValues.every((v) => v >= 100);
  const status: ImportStatus | null = uploadTransferred
    ? 'Adding fonts'
    : headline
      ? importStatus(headline, isClientUploading)
      : isClientUploading
        ? 'Uploading'
        : notice
          ? 'Import issue'
          : null;

  if (!status && !notice) return null;

  const families = headline ? (childrenByBatch[headline.batchId]?.familyPlans ?? []) : [];
  const rawProgress = uploadTransferred
    ? (headline ? currentImportPercent(headline) : undefined)
    : average(progressValues) ?? (headline ? currentImportPercent(headline) : undefined);
  const usefulProgress = status === 'Uploading' || (rawProgress ?? 0) > 0 ? rawProgress : undefined;
  const presentation = uploadTrayPresentation({ batch: headline, families, sources: sourcePreviews, sourceProgress, status, progress: usefulProgress, notice });
  const active = status === 'Uploading' || status === 'Adding fonts';

  const handleOpenChange = (nextOpen: boolean) => {
    setTrayOpen(nextOpen);
    if (!headline || headline.batchId.startsWith('fast-')) return;
    if (nextOpen) {
      void loadChildren(headline.batchId).catch(() => undefined);
      void refreshChildren(headline.batchId).catch(() => undefined);
    } else {
      collapseChildren(headline.batchId);
    }
  };

  const handleCancel = async () => {
    if (isClientUploading) { cancelClientUpload(); return; }
    if (!headline || !batchActions || headline.batchId.startsWith('fast-')) return;
    setError(null);
    try { await batchActions.cancel({ batchId: headline.batchId, idempotencyKey: createIdempotencyKey('cancel') }); }
    catch (cause) { setError(publicImportActionError(cause)); }
  };

  const handleDismiss = () => {
    if (headline) setDismissedIds((ids) => new Set(ids).add(headline.batchId));
    setTrayOpen(false);
    setSourcePreviews([]);
    if (notice) setNotice(null);
  };

  return (
    <Popover open={isTrayOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        aria-label={`${status}: ${presentation.detail}`}
        className="flex h-full items-center gap-1.5 border-l border-[var(--ink)] px-2.5 sm:px-3 text-[10px] font-bold uppercase tabular-nums whitespace-nowrap hover:bg-[var(--control-track)] theme-focus-ring"
      >
        <TrayStatusIcon status={status} size={13} />
        <span className="hidden sm:inline">{presentation.triggerLabel}</span>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" sideOffset={8} className="w-[min(92vw,30rem)] p-0 overflow-hidden">
        <UploadTrayBody
          status={status}
          presentation={presentation}
          active={active}
          error={error}
          headline={headline}
          families={families}
          sourcePreviews={sourcePreviews}
          sourceProgress={sourceProgress}
          batchActions={batchActions}
          onCancel={() => void handleCancel()}
          onDismiss={handleDismiss}
          onCollapse={() => handleOpenChange(false)}
        />
      </PopoverContent>
    </Popover>
  );
}
