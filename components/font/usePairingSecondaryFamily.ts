'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Font, FontFamily } from '@/models/font.models';
import { loadFamilyDetail, refreshFamilyDetail } from '@/lib/cache/familyDetailClient';
import { useAuth } from '@/lib/contexts/AuthContext';
import { loadAuthenticatedFontFace } from '@/lib/fonts/authenticatedFontLoader';
import { useRegisterFamilyFonts } from '@/lib/hooks/useRegisterFamilyFonts';
import { useVariableFontFace } from '@/lib/hooks/useVariableFontFace';
import { quoteCssFontFamily } from '@/lib/utils/cssFont';
import {
  buildPlaygroundFaceRegistration,
  buildVariationSettings,
  createPlaygroundState,
  isItalicFace,
  reconcilePlaygroundState,
  resetFaceState,
  uniqueFacesById,
  type PairingTarget,
} from './typePlaygroundModel';
import type { FacePlaygroundState } from './typePlaygroundState';

export type SecondaryLoadStatus = 'idle' | 'loading' | 'loaded' | 'not-found' | 'load-error';

interface LoadState {
  targetId: string | null;
  status: SecondaryLoadStatus;
  family: FontFamily | null;
  errorMessage: string | null;
}

const IDLE_STATE: LoadState = { targetId: null, status: 'idle', family: null, errorMessage: null };

export function usePairingSecondaryFamily(target: PairingTarget | null, enabled: boolean) {
  const { user } = useAuth();
  const [loadState, setLoadState] = useState<LoadState>(IDLE_STATE);
  const [retryCount, setRetryCount] = useState(0);
  const requestIdRef = useRef(0);
  const targetId = target?.id ?? null;
  const targetName = target?.name ?? 'selected family';

  useEffect(() => {
    if (!enabled || !targetId) {
      setLoadState(IDLE_STATE);
      return;
    }
    if (!user) {
      setLoadState({ targetId, status: 'load-error', family: null, errorMessage: 'Sign in to load paired families from your library.' });
      return;
    }
    const reqId = ++requestIdRef.current;
    setLoadState((prev) => ({
      targetId,
      status: 'loading',
      family: prev.targetId === targetId ? prev.family : null,
      errorMessage: null,
    }));
    const fetcher = retryCount > 0 ? refreshFamilyDetail : loadFamilyDetail;
    void fetcher({
      uid: user.uid,
      familyId: targetId,
      getIdToken: (forceRefresh) => user.getIdToken(forceRefresh),
    }).then((outcome) => {
      if (requestIdRef.current !== reqId) return;
      if (outcome.kind === 'loaded') {
        setLoadState({ targetId, status: 'loaded', family: outcome.family, errorMessage: null });
      } else if (outcome.kind === 'not-found') {
        setLoadState({ targetId, status: 'not-found', family: null, errorMessage: `Could not find "${targetName}" in your library.` });
      } else {
        setLoadState({ targetId, status: 'load-error', family: null, errorMessage: `Failed to load "${targetName}". ${outcome.error.message}` });
      }
    });
  }, [enabled, retryCount, targetId, targetName, user]);

  const family = loadState.targetId === targetId ? loadState.family : null;
  useRegisterFamilyFonts(family, { enabled: Boolean(enabled && family) });
  const fonts = useMemo(() => uniqueFacesById(family?.fonts ?? []), [family]);
  const familyName = family?.name ?? targetName;
  const [storedState, setStoredState] = useState(() => createPlaygroundState(fonts, familyName));
  const reconciled = useMemo(() => reconcilePlaygroundState(storedState, fonts, familyName), [familyName, fonts, storedState]);
  const selectedFace: Font | undefined = fonts.find((f) => f.id === reconciled.selectedFaceId) ?? fonts[0];
  const faceState: FacePlaygroundState | undefined = selectedFace
    ? reconciled.faces[selectedFace.id] ?? resetFaceState(selectedFace, familyName)
    : undefined;
  const axes = selectedFace?.isVariable ? selectedFace.variableAxes ?? [] : [];
  const variableFamily = useVariableFontFace(selectedFace, familyName, Boolean(enabled && family && axes.length > 0));
  const fixedRegistration = useMemo(
    () => (selectedFace && axes.length === 0 ? buildPlaygroundFaceRegistration(familyName, selectedFace) : null),
    [axes.length, familyName, selectedFace],
  );

  useEffect(() => {
    if (!enabled || !user || !fixedRegistration) return;
    void loadAuthenticatedFontFace({
      uid: user.uid,
      getIdToken: (forceRefresh) => user.getIdToken(forceRefresh),
      descriptor: fixedRegistration.descriptor,
    });
  }, [enabled, fixedRegistration, user]);

  const selectFace = useCallback((nextId: string) => {
    setStoredState((current) => ({ ...reconcilePlaygroundState(current, fonts, familyName), selectedFaceId: nextId }));
  }, [familyName, fonts]);

  const reset = useCallback(() => {
    setStoredState(createPlaygroundState(fonts, familyName));
  }, [familyName, fonts]);

  const retry = useCallback(() => setRetryCount((n) => n + 1), []);
  const cssFamily = axes.length
    ? quoteCssFontFamily(variableFamily)
    : fixedRegistration
      ? quoteCssFontFamily(fixedRegistration.cssFamily)
      : quoteCssFontFamily(familyName);
  const hasDynamicItal = Boolean(axes.some((a) => a.tag === 'ital') && ((faceState?.axisValues.ital ?? 0) >= 0.5));
  const effectiveWeight = selectedFace
    ? (axes.length ? Math.round(faceState?.axisValues.wght ?? selectedFace.weight) : selectedFace.weight)
    : 400;
  const effectiveStyle: 'normal' | 'italic' = selectedFace && (hasDynamicItal || isItalicFace(selectedFace)) ? 'italic' : 'normal';
  const variations = faceState ? buildVariationSettings(axes, faceState.axisValues) : undefined;

  return {
    status: loadState.targetId === targetId ? loadState.status : 'idle',
    errorMessage: loadState.targetId === targetId ? loadState.errorMessage : null,
    family,
    fonts,
    selectedFace,
    faceState,
    cssFamily,
    effectiveWeight,
    effectiveStyle,
    variations,
    selectFace,
    reset,
    retry,
  };
}
