'use client';

import { createContext, use, useCallback, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import type { Font, FontFamily } from '@/models/font.models';
import { defaultSampleText, selectDefaultFace } from '@/components/font/typePlaygroundState';
import type { PairingTarget, PlaygroundMode } from '@/components/font/typePlaygroundPairingModel';
import type {
  FamilyDetailContextActions,
  FamilyDetailContextMeta,
  FamilyDetailContextState,
  FamilyDetailContextValue,
} from './familyDetailContextTypes';

export type {
  FamilyDetailContextActions,
  FamilyDetailContextMeta,
  FamilyDetailContextState,
  FamilyDetailContextValue,
} from './familyDetailContextTypes';

const FamilyDetailContext = createContext<FamilyDetailContextValue | undefined>(undefined);

export function FamilyDetailProvider({
  family,
  isPreview,
  error,
  isDeleting = false,
  deleteError = null,
  onRetryLoad,
  onAddStyleFiles,
  onDeleteFamily,
  children,
}: {
  family: FontFamily;
  isPreview: boolean;
  error: string | null;
  isDeleting?: boolean;
  deleteError?: string | null;
  onRetryLoad: () => void;
  onAddStyleFiles: (event: ChangeEvent<HTMLInputElement>) => void;
  onDeleteFamily?: () => Promise<void>;
  children: ReactNode;
}) {
  const testerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const [selectedFaceId, setSelectedFaceId] = useState<string | null>(null);
  const [playgroundMode, setPlaygroundMode] = useState<PlaygroundMode>('single');
  const [pairingTarget, setPairingTarget] = useState<PairingTarget | null>(null);
  const [playgroundText, setPlaygroundText] = useState<string>(() => defaultSampleText(family.name));
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const selectedFace = useMemo(() => {
    const fonts = family.fonts ?? [];
    return fonts.find((font) => font.id === selectedFaceId) ?? selectDefaultFace(fonts) ?? fonts[0];
  }, [family.fonts, selectedFaceId]);

  const selectFace = useCallback((face: Font | undefined) => setSelectedFaceId(face?.id ?? null), []);
  const focusPlayground = useCallback(() => {
    testerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    requestAnimationFrame(() => editorRef.current?.focus({ preventScroll: true }));
  }, []);
  const openPairing = useCallback((target: PairingTarget) => {
    setPairingTarget(target);
    setPlaygroundMode('pairing');
    requestAnimationFrame(() => {
      testerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      requestAnimationFrame(() => editorRef.current?.focus({ preventScroll: true }));
    });
  }, []);
  const registerEditor = useCallback((node: HTMLTextAreaElement | null) => {
    editorRef.current = node;
  }, []);
  const requestDelete = useCallback(() => setIsDeleteOpen(true), []);
  const cancelDelete = useCallback(() => {
    if (!isDeleting) setIsDeleteOpen(false);
  }, [isDeleting]);
  const confirmDelete = useCallback(async () => {
    await onDeleteFamily?.();
  }, [onDeleteFamily]);

  const state = useMemo<FamilyDetailContextState>(() => ({
    family, isPreview, error, selectedFaceId, selectedFace,
    playgroundMode, pairingTarget, playgroundText,
    isDeleteOpen, isDeleting, deleteError,
  }), [family, isPreview, error, selectedFaceId, selectedFace, playgroundMode, pairingTarget, playgroundText, isDeleteOpen, isDeleting, deleteError]);

  const actions = useMemo<FamilyDetailContextActions>(() => ({
    selectFace, setPlaygroundMode, setPairingTarget, openPairing, setPlaygroundText,
    focusPlayground, retryLoad: onRetryLoad, addStyleFiles: onAddStyleFiles,
    registerEditor, requestDelete, cancelDelete, confirmDelete,
  }), [selectFace, openPairing, focusPlayground, onRetryLoad, onAddStyleFiles, registerEditor, requestDelete, cancelDelete, confirmDelete]);

  const meta = useMemo<FamilyDetailContextMeta>(() => ({ testerRef, editorRef }), []);
  const value = useMemo<FamilyDetailContextValue>(() => ({ state, actions, meta }), [state, actions, meta]);

  return <FamilyDetailContext.Provider value={value}>{children}</FamilyDetailContext.Provider>;
}

export function useOptionalFamilyDetail(): FamilyDetailContextValue | undefined {
  return use(FamilyDetailContext);
}

export function useFamilyDetailContext(): FamilyDetailContextValue {
  const ctx = use(FamilyDetailContext);
  if (!ctx) throw new Error('useFamilyDetailContext must be used within FamilyDetailProvider');
  return ctx;
}
