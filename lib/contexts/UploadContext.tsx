'use client';

import dynamic from 'next/dynamic';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useAuth } from '@/lib/contexts/AuthContext';
import { clearFamilyDetailNegativeCacheForUser } from '@/lib/cache/familyDetailNegativeCache';
import { buildFastBatchSnapshot, notifyBatchTerminal, notifyFastComplete, type FastBatchSnapshot } from '@/lib/imports/importNotifications';
import {
  EMPTY_CHILDREN, EMPTY_SNAPSHOT, hasSavedRecoverySession,
  type UploadContextActions, type UploadContextMeta, type UploadContextState, type UploadContextValue,
  type UploadRuntimeHandles, type UploadRuntimeSnapshot, type UploadSourcePreview,
} from '@/lib/contexts/uploadContextTypes';
import type { ImportBatchChildren, ImportBatchSummary } from '@/lib/imports/mapImportBatch';
import type { DurableUploadResult, DurableUploadSuccess } from '@/models/import-batch.models';
import type { WalkedFile } from '@/utils/walkDirectoryEntries';

export type { UploadSourcePreview, UploadContextState, UploadContextActions, UploadContextMeta, UploadContextValue } from '@/lib/contexts/uploadContextTypes';

const UploadRuntimeBridge = dynamic(() => import('./UploadRuntimeBridge'), { ssr: false });
const subscribeNoop = () => () => {};
const UploadStateContext = createContext<UploadContextState | undefined>(undefined);
const UploadActionsContext = createContext<UploadContextActions | undefined>(undefined);
const UploadMetaContext = createContext<UploadContextMeta | undefined>(undefined);

export function UploadProvider({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const uid = user?.uid ?? '';
  const canReadIngests = !isLoading && Boolean(uid);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isTrayOpen, setTrayOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [isClientUploading, setIsClientUploading] = useState(false);
  const [fastBatch, setFastBatch] = useState<FastBatchSnapshot | null>(null);
  const [sourceProgress, setSourceProgressState] = useState<Record<string, number>>({});
  const [sourcePreviews, setSourcePreviews] = useState<UploadSourcePreview[]>([]);
  const [runtimeOwnerId, setRuntimeOwnerId] = useState('');
  const [runtimeState, setRuntimeState] = useState<{ ownerId: string; snapshot: UploadRuntimeSnapshot }>({ ownerId: '', snapshot: EMPTY_SNAPSHOT });
  const clientCancel = useRef<(() => void) | null>(null);
  const completedCbs = useRef(new Set<() => void>());
  const handlesRef = useRef<{ ownerId: string; handles: UploadRuntimeHandles } | null>(null);
  const waitersRef = useRef<Array<{ ownerId: string; resolve: (handles: UploadRuntimeHandles) => void; reject: (error: Error) => void }>>([]);

  const hasRecovery = useSyncExternalStore(subscribeNoop, () => hasSavedRecoverySession(uid), () => false);
  const shouldMountRuntime = canReadIngests && (runtimeOwnerId === uid || hasRecovery);

  useEffect(() => {
    const activeUid = canReadIngests ? uid : '';
    if (handlesRef.current && handlesRef.current.ownerId !== activeUid) handlesRef.current = null;
    if (waitersRef.current.length === 0) return;
    const remaining: typeof waitersRef.current = [];
    for (const waiter of waitersRef.current) {
      if (waiter.ownerId === activeUid) remaining.push(waiter);
      else waiter.reject(new Error('Durable upload is unavailable'));
    }
    waitersRef.current = remaining;
  }, [canReadIngests, uid]);

  useEffect(() => () => {
    for (const waiter of waitersRef.current) waiter.reject(new Error('UploadProvider unmounted'));
    waitersRef.current = [];
  }, []);

  const notifyCompleted = useCallback(() => { if (uid) clearFamilyDetailNegativeCacheForUser(uid); completedCbs.current.forEach((cb) => cb()); }, [uid]);
  const handleTerminal = useCallback((batch: ImportBatchSummary) => { notifyCompleted(); notifyBatchTerminal(batch); }, [notifyCompleted]);
  const handleFastCompleted = useCallback((result: DurableUploadSuccess) => {
    if (uid) setFastBatch(buildFastBatchSnapshot(uid, result));
    notifyCompleted();
    notifyFastComplete(result);
  }, [notifyCompleted, uid]);

  const setSourceProgress = useCallback((sourceId: string, percent: number | null) => {
    setSourceProgressState((prev) => {
      if (percent === null) { if (!(sourceId in prev)) return prev; const next = { ...prev }; delete next[sourceId]; return next; }
      return { ...prev, [sourceId]: Math.max(0, Math.min(100, percent)) };
    });
  }, []);
  const onCompleted = useCallback((cb: () => void) => { completedCbs.current.add(cb); return () => { completedCbs.current.delete(cb); }; }, []);
  const registerClientUpload = useCallback((cancel: () => void) => {
    clientCancel.current = cancel; setIsClientUploading(true);
    return () => { if (clientCancel.current !== cancel) return; clientCancel.current = null; setIsClientUploading(false); };
  }, []);

  const onRuntimeStateChange = useCallback((ownerId: string, snapshot: UploadRuntimeSnapshot) => { setRuntimeState({ ownerId, snapshot }); }, []);
  const onRuntimeHandlesChange = useCallback((ownerId: string, handles: UploadRuntimeHandles | null) => {
    if (!handles) { if (handlesRef.current?.ownerId === ownerId) handlesRef.current = null; return; }
    handlesRef.current = { ownerId, handles };
    const remaining: typeof waitersRef.current = [];
    for (const waiter of waitersRef.current) {
      if (waiter.ownerId === ownerId) waiter.resolve(handles);
      else remaining.push(waiter);
    }
    waitersRef.current = remaining;
  }, []);

  const waitForRuntime = useCallback((): Promise<UploadRuntimeHandles> => {
    if (!canReadIngests || !uid) return Promise.reject(new Error('Durable upload is unavailable'));
    if (handlesRef.current?.ownerId === uid) return Promise.resolve(handlesRef.current.handles);
    setRuntimeOwnerId(uid);
    return new Promise((resolve, reject) => { waitersRef.current.push({ ownerId: uid, resolve, reject }); });
  }, [canReadIngests, uid]);

  const upload = useCallback(async (files: WalkedFile[]): Promise<DurableUploadResult> => {
    if (!canReadIngests || !uid || files.length === 0) return { ok: false, phase: 'setup', mutationStarted: false, error: new Error('Durable upload is unavailable') };
    setFastBatch(null);
    setTrayOpen(true);
    try { return await (await waitForRuntime()).upload(files); }
    catch (error) { return { ok: false, phase: 'setup', mutationStarted: false, error }; }
  }, [canReadIngests, uid, waitForRuntime]);

  const loadChildren = useCallback(async (batchId: string): Promise<ImportBatchChildren> => (!canReadIngests || !uid ? EMPTY_CHILDREN : (await waitForRuntime()).loadChildren(batchId)), [canReadIngests, uid, waitForRuntime]);
  const refreshChildren = useCallback(async (batchId: string): Promise<ImportBatchChildren> => (!canReadIngests || !uid ? EMPTY_CHILDREN : (await waitForRuntime()).refreshChildren(batchId)), [canReadIngests, uid, waitForRuntime]);
  const collapseChildren = useCallback((batchId: string) => { if (handlesRef.current?.ownerId === uid) handlesRef.current.handles.collapseChildren(batchId); }, [uid]);
  const cancelClientUpload = useCallback(() => { if (handlesRef.current?.ownerId === uid) handlesRef.current.handles.cancel(); clientCancel.current?.(); }, [uid]);
  const openImport = useCallback(() => { setIsImportOpen(true); if (canReadIngests && uid) setRuntimeOwnerId(uid); }, [canReadIngests, uid]);
  const closeImport = useCallback(() => setIsImportOpen(false), []);

  const activeRuntime = canReadIngests && runtimeState.ownerId === uid ? runtimeState.snapshot : EMPTY_SNAPSHOT;
  const state = useMemo<UploadContextState>(() => {
    const ownedFast = fastBatch && fastBatch.summary.ownerId === uid ? fastBatch : null;
    const batches = canReadIngests ? (ownedFast ? [ownedFast.summary, ...activeRuntime.batches] : activeRuntime.batches) : [];
    const childrenByBatch = canReadIngests ? (ownedFast ? { ...activeRuntime.childrenByBatch, [ownedFast.summary.batchId]: ownedFast.children } : activeRuntime.childrenByBatch) : {};
    return { batches, childrenByBatch, notice, isImportOpen, isTrayOpen, isClientUploading: isClientUploading || activeRuntime.isUploading, sourceProgress, sourcePreviews, recovery: canReadIngests ? activeRuntime.recovery : null };
  }, [activeRuntime, canReadIngests, fastBatch, isClientUploading, isImportOpen, isTrayOpen, notice, sourcePreviews, sourceProgress, uid]);

  const actions = useMemo<UploadContextActions>(() => ({
    setNotice, openImport, closeImport, setTrayOpen, upload, registerClientUpload, cancelClientUpload,
    setSourceProgress, setSourcePreviews, loadChildren, refreshChildren, collapseChildren, onCompleted,
  }), [cancelClientUpload, closeImport, collapseChildren, loadChildren, onCompleted, openImport, refreshChildren, registerClientUpload, setSourceProgress, upload]);
  const meta = useMemo<UploadContextMeta>(() => ({ uploadEnabled: canReadIngests && activeRuntime.uploadEnabled }), [activeRuntime.uploadEnabled, canReadIngests]);

  return (
    <UploadActionsContext.Provider value={actions}>
      <UploadMetaContext.Provider value={meta}>
        <UploadStateContext.Provider value={state}>
          {shouldMountRuntime && user && (
            <UploadRuntimeBridge
              user={user} isAuthLoading={isLoading} setNotice={setNotice} registerClientUpload={registerClientUpload}
              setSourceProgress={setSourceProgress} setSourcePreviews={setSourcePreviews} notifyCompleted={notifyCompleted}
              onTerminal={handleTerminal} onFastCompleted={handleFastCompleted}
              onStateChange={onRuntimeStateChange} onHandlesChange={onRuntimeHandlesChange}
            />
          )}
          {children}
        </UploadStateContext.Provider>
      </UploadMetaContext.Provider>
    </UploadActionsContext.Provider>
  );
}

export function useUploadState(): UploadContextState { const ctx = use(UploadStateContext); if (!ctx) throw new Error('useUploadState must be used within an UploadProvider'); return ctx; }
export function useUploadActions(): UploadContextActions { const ctx = use(UploadActionsContext); if (!ctx) throw new Error('useUploadActions must be used within an UploadProvider'); return ctx; }
export function useUploadMeta(): UploadContextMeta { const ctx = use(UploadMetaContext); if (!ctx) throw new Error('useUploadMeta must be used within an UploadProvider'); return ctx; }
export function useUploads(): UploadContextValue { return { state: useUploadState(), actions: useUploadActions(), meta: useUploadMeta() }; }
