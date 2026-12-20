'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Font, FontFamily } from '@/models/font.models';
import { useOptionalAuth } from '@/lib/contexts/AuthContext';
import { loadAuthenticatedFontFace } from '@/lib/fonts/authenticatedFontLoader';
import { useRegisterFamilyFonts } from '@/lib/hooks/useRegisterFamilyFonts';
import { useVariableFontFace } from '@/lib/hooks/useVariableFontFace';
import { buildPlaygroundFaceRegistration, uniqueFacesById } from './typePlaygroundModel';
import {
  createPlaygroundState,
  reconcilePlaygroundState,
  resetFaceState,
  type FacePlaygroundState,
  type TypePlaygroundState,
} from './typePlaygroundState';

export interface PlaygroundSelectionSync {
  selectedFaceId?: string | null;
  onSelectFace?: (face: Font | undefined) => void;
}

export function useTypePlayground(family: FontFamily, sync?: PlaygroundSelectionSync) {
  const auth = useOptionalAuth();
  const user = auth?.user ?? null;
  useRegisterFamilyFonts(family);
  const fonts = useMemo(() => uniqueFacesById(family.fonts ?? []), [family.fonts]);
  const [storedState, setStoredState] = useState(() => createPlaygroundState(fonts, family.name));
  const reconciled = useMemo(() => reconcilePlaygroundState(storedState, fonts, family.name), [family.name, fonts, storedState]);
  const activeFaceId = sync?.selectedFaceId ?? reconciled.selectedFaceId;
  const selectedFace = fonts.find((font) => font.id === activeFaceId) ?? fonts[0];
  const faceState = selectedFace ? reconciled.faces[selectedFace.id] ?? resetFaceState(selectedFace, family.name) : undefined;
  const axes = selectedFace?.isVariable ? selectedFace.variableAxes ?? [] : [];
  const variableFamily = useVariableFontFace(selectedFace, family.name, axes.length > 0);
  const fixedRegistration = useMemo(
    () => (selectedFace && axes.length === 0 ? buildPlaygroundFaceRegistration(family.name, selectedFace) : null),
    [axes.length, family.name, selectedFace],
  );

  useEffect(() => {
    if (!user || !fixedRegistration) return;
    void loadAuthenticatedFontFace({
      ownerUid: user.uid,
      getIdToken: (forceRefresh) => user.getIdToken(forceRefresh),
      descriptor: {
        family: fixedRegistration.cssFamily,
        url: fixedRegistration.url,
        weight: fixedRegistration.weight,
        style: fixedRegistration.style,
      },
    });
  }, [user, fixedRegistration]);

  const patchFace = useCallback((patch: Partial<FacePlaygroundState>) => {
    if (!selectedFace || !faceState) return;
    setStoredState((current) => {
      const next = reconcilePlaygroundState(current, fonts, family.name);
      const currentFace = next.faces[selectedFace.id] ?? faceState;
      return { ...next, faces: { ...next.faces, [selectedFace.id]: { ...currentFace, ...patch } } };
    });
  }, [faceState, family.name, fonts, selectedFace]);

  const onSelectSync = sync?.onSelectFace;
  const selectFace = useCallback((nextId: string) => {
    setStoredState((current) => ({ ...reconcilePlaygroundState(current, fonts, family.name), selectedFaceId: nextId }));
    onSelectSync?.(fonts.find((font) => font.id === nextId));
  }, [family.name, fonts, onSelectSync]);

  return {
    fonts,
    state: { ...reconciled, selectedFaceId: activeFaceId },
    selectedFace: selectedFace as Font | undefined,
    faceState,
    axes,
    variableFamily,
    fixedRegistration,
    patchFace,
    selectFace,
    setStoredState: setStoredState as (value: TypePlaygroundState) => void,
    familyName: family.name,
  };
}
