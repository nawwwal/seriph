'use client';

import { useEffect, useMemo } from 'react';
import type { User } from 'firebase/auth';
import { useImportBatchChildren } from '@/lib/hooks/useImportBatchChildren';
import { useImportBatchFeed } from '@/lib/hooks/useImportBatchFeed';
import { useDurableUploadRunner } from '@/lib/imports/durableUploadRunner';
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
  const feed = useImportBatchFeed({ user, isAuthLoading, onCompletion: notifyCompleted });
  const childStatus = useImportBatchChildren({ user, isAuthLoading });
  const runner = useDurableUploadRunner({
    user,
    setNotice,
    registerClientUpload,
    setSourceProgress,
    setSourcePreviews,
    onFastCompleted: notifyCompleted,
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
