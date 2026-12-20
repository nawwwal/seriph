'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { createImportBatchApi, createFirestoreBatchFeedListener } from '@/lib/imports/importBatchFeedAdapters';
import { createBatchFeedController, type BatchFeedApi, type BatchFeedListener, type BatchFeedState } from '@/lib/imports/importBatchFeedController';
import type { FamiliesAppliedEvent, ImportBatchSummary } from '@/lib/imports/mapImportBatch';

export type { BatchFeedApi, BatchFeedListener, BatchFeedState } from '@/lib/imports/importBatchFeedController';
export { createBatchFeedController } from '@/lib/imports/importBatchFeedController';
export { appliedFamilyCount } from '@/lib/imports/mapImportBatch';
export type { BatchFeedPage, BatchFeedRows, BatchFeedError, Unsubscribe } from '@/lib/imports/importBatchFeedController';

export function useImportBatchFeed({ user, isAuthLoading, onCompletion, onTerminal, listener, api }: { user: User | null; isAuthLoading: boolean; onCompletion?: (event: FamiliesAppliedEvent) => void; onTerminal?: (batch: ImportBatchSummary) => void; listener?: BatchFeedListener; api?: BatchFeedApi }) {
  const empty: BatchFeedState = { batches: [], activeCount: 0, transport: 'realtime', nextCursor: null };
  const [ownedFeed, setOwnedFeed] = useState<{ ownerId: string; feed: BatchFeedState }>({ ownerId: '', feed: empty });
  const controller = useRef<ReturnType<typeof createBatchFeedController> | null>(null);
  const loadOlder = useCallback(async () => { await controller.current?.loadOlder(); }, []);
  useEffect(() => {
    if (isAuthLoading || !user?.uid) return;
    const ownerId = user.uid; const next = createBatchFeedController({ listener: listener ?? createFirestoreBatchFeedListener(ownerId), api: api ?? createImportBatchApi(user), onChange: (feed) => setOwnedFeed({ ownerId, feed }), onCompletion, onTerminal }); controller.current = next; next.start();
    return () => { next.stop(); if (controller.current === next) controller.current = null; };
  }, [api, isAuthLoading, listener, onCompletion, onTerminal, user]);
  const feed = ownedFeed.ownerId === user?.uid ? ownedFeed.feed : empty;
  return { ...feed, loadOlder };
}
