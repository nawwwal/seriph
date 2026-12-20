'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { useImportBatchChildren } from '@/lib/hooks/useImportBatchChildren';
import { useImportBatchFeed } from '@/lib/hooks/useImportBatchFeed';
import { useDurableUploadRunner } from '@/lib/imports/durableUploadRunner';
import { buildFastBatchSnapshot, notifyBatchTerminal, notifyFastComplete, type FastBatchSnapshot } from '@/lib/imports/importNotifications';
import type { ImportBatchSummary } from '@/lib/imports/mapImportBatch';
import type { DurableUploadResult } from '@/models/import-batch.models';
import type { WalkedFile } from '@/utils/walkDirectoryEntries';
import type { UploadRuntimeHandles, UploadRuntimeSnapshot } from '@/lib/contexts/uploadContextTypes';

export interface UploadRuntimeBridgeProps {
  user: User;
  isAuthLoading: boolean;
  setNotice: (notice: string | null) => void;
  registerClientUpload: (cancel: () => void) => () => void;
  setSourceProgress: (sourceId: string, percent: number | null) => void;
  setSourcePreviews: (previews: Array<{ sourceId: string; name: string }>) => void;
  notifyCompleted: () => void;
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
  onStateChange,
  onHandlesChange,
}: UploadRuntimeBridgeProps) {
  const [fastBatch, setFastBatch] = useState<FastBatchSnapshot | null>(null);
  const handleTerminal = useCallback((batch: ImportBatchSummary) => {
    notifyCompleted();
    notifyBatchTerminal(batch);
  }, [notifyCompleted]);
  const handleFastCompleted = useCallback((result: Extract<DurableUploadResult, { ok: true }>) => {
    setFastBatch(buildFastBatchSnapshot(user.uid, result));
    notifyCompleted();
    notifyFastComplete(result);
  }, [notifyCompleted, user.uid]);

  const feed = useImportBatchFeed({ user, isAuthLoading, onCompletion: notifyCompleted, onTerminal: handleTerminal });
  const { children: batchChildren, loadChildren, refreshChildren, collapse } = useImportBatchChildren({ user, isAuthLoading });
  const handleBatchReady = useCallback((batchId: string) => {
    void loadChildren(batchId).catch(() => undefined);
  }, [loadChildren]);
  const { upload: runnerUpload, cancel: runnerCancel, isUploading, recovery, enabled } = useDurableUploadRunner({
    user,
    setNotice,
    registerClientUpload,
    setSourceProgress,
    setSourcePreviews,
    onBatchReady: handleBatchReady,
    onFastCompleted: handleFastCompleted,
  });

  const upload = useCallback(async (files: WalkedFile[]) => {
    setFastBatch(null);
    return runnerUpload(files);
  }, [runnerUpload]);

  const handles = useMemo<UploadRuntimeHandles>(() => ({
    upload,
    cancel: runnerCancel,
    loadChildren,
    refreshChildren,
    collapseChildren: collapse,
  }), [collapse, loadChildren, refreshChildren, runnerCancel, upload]);

  useEffect(() => {
    const ownedFast = fastBatch && fastBatch.summary.ownerId === user.uid ? fastBatch : null;
    const batches = ownedFast ? [ownedFast.summary, ...feed.batches] : feed.batches;
    const childrenByBatch = ownedFast ? { ...batchChildren, [ownedFast.summary.batchId]: ownedFast.children } : batchChildren;
    onStateChange(user.uid, {
      batches,
      childrenByBatch,
      isUploading,
      recovery,
      uploadEnabled: enabled,
    });
  }, [batchChildren, enabled, fastBatch, feed.batches, isUploading, onStateChange, recovery, user.uid]);

  useEffect(() => {
    onHandlesChange(user.uid, handles);
  }, [handles, onHandlesChange, user.uid]);

  useEffect(() => () => {
    onHandlesChange(user.uid, null);
  }, [onHandlesChange, user.uid]);

  return null;
}
