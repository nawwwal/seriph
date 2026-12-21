'use client';

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  CATALOG_PREVIEW_STORAGE_KEY,
  DEFAULT_CATALOG_PREVIEW_STATE,
  DEFAULT_PREVIEW_SIZE,
  clampPreviewSize,
  normalizePreviewText,
  parseCatalogPreviewState,
  serializeCatalogPreviewState,
  type CatalogPreviewState,
  type CatalogViewMode,
} from '@/lib/catalog/catalogPreviewStorage';

export type { CatalogPreviewState, CatalogViewMode };

interface CatalogPreviewContextValue extends CatalogPreviewState {
  setPreviewText: (text: string) => void;
  setPreviewSize: (size: number) => void;
  setViewMode: (mode: CatalogViewMode) => void;
  resetPreview: () => void;
  hasCustomPreview: boolean;
}

const PREVIEW_CHANGE_EVENT = 'seriph-catalog-preview-change';

const CatalogPreviewContext = createContext<CatalogPreviewContextValue | undefined>(undefined);

let cachedRaw: string | null | undefined;
let cachedState: CatalogPreviewState = DEFAULT_CATALOG_PREVIEW_STATE;

function readSnapshot(): CatalogPreviewState {
  if (typeof window === 'undefined') return DEFAULT_CATALOG_PREVIEW_STATE;
  try {
    const raw = window.localStorage.getItem(CATALOG_PREVIEW_STORAGE_KEY);
    if (raw === cachedRaw) return cachedState;
    cachedRaw = raw;
    cachedState = parseCatalogPreviewState(raw);
    return cachedState;
  } catch {
    return cachedState;
  }
}

function writeSnapshot(next: CatalogPreviewState) {
  const normalized: CatalogPreviewState = {
    previewText: normalizePreviewText(next.previewText),
    previewSize: clampPreviewSize(next.previewSize),
    viewMode: next.viewMode,
  };
  const serialized = serializeCatalogPreviewState(normalized);
  cachedRaw = serialized;
  cachedState = normalized;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CATALOG_PREVIEW_STORAGE_KEY, serialized);
  } catch {}
  window.dispatchEvent(new Event(PREVIEW_CHANGE_EVENT));
}

function subscribe(onStoreChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === CATALOG_PREVIEW_STORAGE_KEY) {
      cachedRaw = undefined;
      onStoreChange();
    }
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(PREVIEW_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(PREVIEW_CHANGE_EVENT, onStoreChange);
  };
}

export function CatalogPreviewProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(
    subscribe,
    readSnapshot,
    () => DEFAULT_CATALOG_PREVIEW_STATE,
  );

  const setPreviewText = useCallback((text: string) => {
    const current = readSnapshot();
    writeSnapshot({ ...current, previewText: text });
  }, []);

  const setPreviewSize = useCallback((size: number) => {
    const current = readSnapshot();
    writeSnapshot({ ...current, previewSize: size });
  }, []);

  const setViewMode = useCallback((viewMode: CatalogViewMode) => {
    const current = readSnapshot();
    writeSnapshot({ ...current, viewMode });
  }, []);

  const resetPreview = useCallback(() => {
    const current = readSnapshot();
    writeSnapshot({
      ...current,
      previewText: '',
      previewSize: DEFAULT_PREVIEW_SIZE,
    });
  }, []);

  const value = useMemo<CatalogPreviewContextValue>(() => ({
    ...state,
    setPreviewText,
    setPreviewSize,
    setViewMode,
    resetPreview,
    hasCustomPreview:
      state.previewText.length > 0 || state.previewSize !== DEFAULT_PREVIEW_SIZE,
  }), [resetPreview, setPreviewSize, setPreviewText, setViewMode, state]);

  return (
    <CatalogPreviewContext.Provider value={value}>
      {children}
    </CatalogPreviewContext.Provider>
  );
}

export function useCatalogPreview(): CatalogPreviewContextValue {
  const context = use(CatalogPreviewContext);
  if (!context) {
    throw new Error('useCatalogPreview must be used within a CatalogPreviewProvider');
  }
  return context;
}
