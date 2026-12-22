'use client';

import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react';
import { Button } from '@/components/ui/Button';
import { useSearchIndex } from '@/lib/hooks/useSearchIndex';
import type { Font, FontFamily } from '@/models/font.models';
import TypePlaygroundPairingCanvas, { type PairingSlotStyle } from './TypePlaygroundPairingCanvas';
import TypePlaygroundPairingToolbar from './TypePlaygroundPairingToolbar';
import {
  createPairingTextState,
  resolvePairingRoles,
  serializePairingCss,
  suggestedPairingTargets,
  type PairingTarget,
  type PairingTextState,
} from './typePlaygroundModel';
import type { FacePlaygroundState } from './typePlaygroundState';
import { letterSpacingCss, lineHeightCss } from './typePlaygroundUnits';
import { usePairingSecondaryFamily } from './usePairingSecondaryFamily';

export interface PairingActionsHandle {
  copyCss: () => string;
  reset: () => void;
}

interface TypePlaygroundPairingProps {
  family: FontFamily;
  primaryFonts: Font[];
  primaryFace: Font;
  primaryState: FacePlaygroundState;
  primaryStyle: PairingSlotStyle;
  onSelectPrimaryFace: (faceId: string) => void;
  onResetPrimaryFace: () => void;
  pairingTarget: PairingTarget | null;
  onSelectPairingTarget: (target: PairingTarget | null) => void;
  actionsRef: RefObject<PairingActionsHandle | null>;
}

export default function TypePlaygroundPairing({
  family,
  primaryFonts,
  primaryFace,
  primaryState,
  primaryStyle,
  onSelectPrimaryFace,
  onResetPrimaryFace,
  pairingTarget,
  onSelectPairingTarget,
  actionsRef,
}: TypePlaygroundPairingProps) {
  const suggested = useMemo(() => suggestedPairingTargets(family), [family]);
  const { items: libraryItems, isLoading: isLoadingLibrary } = useSearchIndex({ enabled: true });
  const effectiveTarget = pairingTarget ?? suggested[0] ?? null;
  const secondary = usePairingSecondaryFamily(effectiveTarget, true);
  const [textState, setTextState] = useState<PairingTextState>(() =>
    createPairingTextState(family.name, effectiveTarget?.name),
  );

  useEffect(() => {
    if (!pairingTarget && suggested[0]) onSelectPairingTarget(suggested[0]);
  }, [onSelectPairingTarget, pairingTarget, suggested]);

  const secondarySlot: PairingSlotStyle | null = useMemo(() => {
    if (!secondary.family || !secondary.selectedFace || !secondary.faceState) return null;
    return {
      familyName: secondary.family.name,
      styleLabel: secondary.selectedFace.subfamily || 'Regular',
      fontFamily: secondary.cssFamily,
      fontWeight: secondary.effectiveWeight,
      fontStyle: secondary.effectiveStyle,
      letterSpacing: letterSpacingCss(secondary.faceState.letterSpacingValue, secondary.faceState.letterSpacingMode),
      lineHeight: lineHeightCss(secondary.faceState.lineHeightValue, secondary.faceState.lineHeightMode),
      fontVariationSettings: secondary.variations,
    };
  }, [secondary]);

  const roles = resolvePairingRoles(primaryStyle, secondarySlot, textState.swapped);
  const headingSlot = roles.heading ?? primaryStyle;
  const bodySlot = roles.heading ? roles.body : primaryStyle;

  const buildCss = useCallback(() => {
    const primaryCss = { familyName: family.name, face: primaryFace, state: primaryState };
    const secondaryCss = secondary.family && secondary.selectedFace && secondary.faceState
      ? { familyName: secondary.family.name, face: secondary.selectedFace, state: secondary.faceState }
      : null;
    const cssRoles = resolvePairingRoles(primaryCss, secondaryCss, textState.swapped);
    const heading = cssRoles.heading ?? primaryCss;
    const body = cssRoles.heading ? cssRoles.body : null;
    return serializePairingCss({
      heading: { ...heading, fontSize: textState.headingSize },
      body: body ? { ...body, fontSize: textState.bodySize } : null,
    });
  }, [family.name, primaryFace, primaryState, secondary.faceState, secondary.family, secondary.selectedFace, textState.bodySize, textState.headingSize, textState.swapped]);

  const resetAll = useCallback(() => {
    onResetPrimaryFace();
    secondary.reset();
    setTextState(createPairingTextState(family.name, effectiveTarget?.name));
  }, [effectiveTarget?.name, family.name, onResetPrimaryFace, secondary]);

  useEffect(() => {
    actionsRef.current = { copyCss: buildCss, reset: resetAll };
    return () => {
      actionsRef.current = null;
    };
  }, [actionsRef, buildCss, resetAll]);

  return (
    <div>
      <TypePlaygroundPairingToolbar
        primaryFamilyId={family.id}
        primaryFamilyName={family.name}
        primaryFonts={primaryFonts}
        primaryFaceId={primaryFace.id}
        onSelectPrimaryFace={onSelectPrimaryFace}
        secondaryTarget={effectiveTarget}
        secondaryFonts={secondary.fonts}
        secondaryFaceId={secondary.selectedFace?.id ?? ''}
        onSelectSecondaryTarget={onSelectPairingTarget}
        onSelectSecondaryFace={secondary.selectFace}
        suggestedTargets={suggested}
        libraryItems={libraryItems}
        isLoadingLibrary={isLoadingLibrary}
        swapped={textState.swapped}
        onSwap={() => setTextState((prev) => ({ ...prev, swapped: !prev.swapped }))}
        layout={textState.layout}
        onChangeLayout={(layout) => setTextState((prev) => ({ ...prev, layout }))}
      />

      {secondary.status === 'loading' && effectiveTarget && (
        <div role="status" className="mt-3 rounded-[var(--radius)] rule px-3 py-2 text-xs font-medium opacity-75">
          Loading {effectiveTarget.name}…
        </div>
      )}

      {(secondary.status === 'not-found' || secondary.status === 'load-error') && secondary.errorMessage && (
        <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] rule px-3 py-2 text-xs font-medium">
          <span>{secondary.errorMessage}</span>
          <Button type="button" size="compact" onClick={secondary.retry}>
            Retry
          </Button>
        </div>
      )}

      <TypePlaygroundPairingCanvas
        layout={textState.layout}
        headingSlot={headingSlot}
        bodySlot={bodySlot}
        textState={textState}
        onPatchText={(patch) => setTextState((prev) => ({ ...prev, ...patch }))}
      />
    </div>
  );
}
