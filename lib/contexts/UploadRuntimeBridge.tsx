'use client';

import { useCallback, useEffect, useMemo } from 'react';
import type { User } from 'firebase/auth';
import { useImportBatchChildren } from '@/lib/hooks/useImportBatchChildren';
import { useImportBatchFeed } from '@/lib/hooks/useImportBatchFeed';
import { useDurableUploadRunner } from '@/lib/imports/durableUploadRunner';
import type { ImportBatchSummary } from '@/lib/imports/mapImportBatch';
import type { DurableUploadSuccess } from '@/models/import-batch.models';
import { ACTIVE_IMPORT_STORAGE_KEY, type UploadRuntimeHandles, type UploadRuntimeSnapshot } from '@/lib/contexts/uploadContextTypes';

export interface UploadRuntimeBridgeProps {
  user: User;
  isAuthLoading: boolean;
  setNotice: (notice: string | null) => void;
  registerClientUpload: (cancel: () => void) => () => void;
  setSourceProgress: (sourceId: string, percent: number | null) => void;
  setSourcePreviews: (previews: Array<{ sourceId: string; name: string }>) => void;
  notifyCompleted: () => void;
  onTerminal: (batch: ImportBatchSummary) => void;
  onFastCompleted: (result: DurableUploadSuccess) => void;
  onStateChange: (ownerId: string, snapshot: UploadRuntimeSnapshot) => void;
  onHandlesChange: (ownerId: string, handles: UploadRuntimeHandles | null) => void;
}

export default function UploadRuntimeBridge({
  user,
  isAuthLoading,
  setNotice,
  registerClientUpload,
  setSourceProgress,
  setSourcePreviews,
  notifyCompleted,
  onTerminal,
  onFastCompleted,
  onStateChange,
  onHandlesChange,
}: UploadRuntimeBridgeProps) {
  const handleTerminal = useCallback((batch: ImportBatchSummary) => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(ACTIVE_IMPORT_STORAGE_KEY) ?? 'null') as { batchId?: unknown } | null;
      if (saved?.batchId === batch.batchId) sessionStorage.removeItem(ACTIVE_IMPORT_STORAGE_KEY);
    } catch { /* ignore storage errors */ }
    onTerminal(batch);
  }, [onTerminal]);

  const feed = useImportBatchFeed({ user, isAuthLoading, onCompletion: notifyCompleted, onTerminal: handleTerminal });
  const childStatus = useImportBatchChildren({ user, isAuthLoading });

  const handleBatchReady = useCallback((batchId: string) => {
    try { sessionStorage.setItem(ACTIVE_IMPORT_STORAGE_KEY, JSON.stringify({ ownerId: user.uid, batchId })); } catch { /* ignore storage errors */ }
    void childStatus.loadChildren(batchId).catch(() => undefined);
  }, [childStatus, user.uid]);

  const runner = useDurableUploadRunner({
    user,
    setNotice,
    registerClientUpload,
    setSourceProgress,
    setSourcePreviews,
    onBatchReady: handleBatchReady,
    onFastCompleted,
  });

  const handles = useMemo<UploadRuntimeHandles>(() => ({
    upload: runner.upload,
    cancel: runner.cancel,
    loadChildren: childStatus.loadChildren,
    refreshChildren: childStatus.refreshChildren,
    collapseChildren: childStatus.collapse,
  }), [childStatus.collapse, childStatus.loadChildren, childStatus.refreshChildren, runner.cancel, runner.upload]);

  useEffect(() => {
    onStateChange(user.uid, {
      batches: feed.batches,
      childrenByBatch: childStatus.children,
      isUploading: runner.isUploading,
      recovery: runner.recovery,
      uploadEnabled: runner.enabled,
    });
  }, [childStatus.children, feed.batches, onStateChange, runner.enabled, runner.isUploading, runner.recovery, user.uid]);

  useEffect(() => {
    onHandlesChange(user.uid, handles);
  }, [handles, onHandlesChange, user.uid]);

  useEffect(() => () => {
    onHandlesChange(user.uid, null);
  }, [onHandlesChange, user.uid]);

  return null;
}
