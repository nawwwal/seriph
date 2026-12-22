'use client';

import { useRef, useState, type RefObject } from 'react';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { toast } from '@/lib/ui/toast';
import { quoteCssFontFamily } from '@/lib/utils/cssFont';
import type { FontFamily } from '@/models/font.models';
import { useOptionalFamilyDetail } from './FamilyDetailContext';
import TypePlaygroundActions from './TypePlaygroundActions';
import TypePlaygroundControls from './TypePlaygroundControls';
import TypePlaygroundEditor from './TypePlaygroundEditor';
import TypePlaygroundPairing, { type PairingActionsHandle } from './TypePlaygroundPairing';
import TypePlaygroundStyleSelect from './TypePlaygroundStyleSelect';
import TypePlaygroundWaterfall from './TypePlaygroundWaterfall';
import { toggleOpenTypeFeatureValue } from './openTypeFeatures';
import { copyTextWithFallback } from './typePlaygroundCopy';
import { useTypePlayground } from './typePlaygroundHooks';
import {
  PLAYGROUND_MODE_OPTIONS,
  buildFeatureSettings,
  buildVariationSettings,
  isItalicFace,
  serializePlaygroundCss,
  type PairingTarget,
  type PlaygroundMode,
} from './typePlaygroundModel';
import { resetFaceState } from './typePlaygroundState';
import { letterSpacingCss, lineHeightCss } from './typePlaygroundUnits';

interface TypePlaygroundProps {
  family: FontFamily;
  testerRef: RefObject<HTMLDivElement | null>;
}

export default function TypePlayground({ family, testerRef }: TypePlaygroundProps) {
  const ctx = useOptionalFamilyDetail();
  const [localMode, setLocalMode] = useState<PlaygroundMode>('single');
  const [localTarget, setLocalTarget] = useState<PairingTarget | null>(null);
  const pairingActionsRef = useRef<PairingActionsHandle | null>(null);

  const mode = ctx?.state.playgroundMode ?? localMode;
  const setMode = ctx?.actions.setPlaygroundMode ?? setLocalMode;
  const pairingTarget = ctx ? ctx.state.pairingTarget : localTarget;
  const setPairingTarget = ctx ? ctx.actions.setPairingTarget : setLocalTarget;
  const pg = useTypePlayground(
    family,
    ctx ? { selectedFaceId: ctx.state.selectedFaceId, onSelectFace: ctx.actions.selectFace } : undefined,
  );
  const { selectedFace, faceState, axes, fonts } = pg;
  if (!selectedFace || !faceState) return null;

  const variations = buildVariationSettings(axes, faceState.axisValues);
  const featureSettings = buildFeatureSettings(selectedFace.metadata?.openTypeFeatures, faceState.featureValues);
  const cssFamily = quoteCssFontFamily(
    axes.length ? pg.variableFamily : pg.fixedRegistration?.cssFamily ?? family.name,
  );
  const dynamicItal = axes.some((a) => a.tag === 'ital') && (faceState.axisValues.ital ?? 0) >= 0.5;
  const fontWeight = axes.length ? Math.round(faceState.axisValues.wght ?? selectedFace.weight) : selectedFace.weight;
  const fontStyle: 'normal' | 'italic' = dynamicItal || isItalicFace(selectedFace) ? 'italic' : 'normal';
  const letterSpacing = letterSpacingCss(faceState.letterSpacingValue, faceState.letterSpacingMode);
  const lineHeight = lineHeightCss(faceState.lineHeightValue, faceState.lineHeightMode);
  const sharedFace = {
    fontFamily: cssFamily,
    fontWeight,
    fontStyle,
    letterSpacing,
    lineHeight,
    fontVariationSettings: variations,
    fontFeatureSettings: featureSettings,
  };

  const handleTextChange = (text: string) => {
    pg.patchFace({ text });
    ctx?.actions.setPlaygroundText(text);
  };
  const resetPrimary = () => {
    const next = resetFaceState(selectedFace, family.name);
    pg.patchFace(next);
    ctx?.actions.setPlaygroundText(next.text);
  };
  const handleReset = () => (mode === 'pairing' && pairingActionsRef.current ? pairingActionsRef.current.reset() : resetPrimary());
  const copyCss = async () => {
    const css = mode === 'pairing' && pairingActionsRef.current
      ? pairingActionsRef.current.copyCss()
      : serializePlaygroundCss({ familyName: family.name, face: selectedFace, state: faceState });
    if (await copyTextWithFallback(css)) toast.success('Copied CSS');
    else toast.error('Could not copy CSS');
  };

  return (
    <div id="type-playground" ref={testerRef} className="mt-8 scroll-mt-4">
      <div className="mb-3 flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
        <SegmentedControl label="Playground mode" value={mode} options={PLAYGROUND_MODE_OPTIONS} onChange={setMode} />
        {mode !== 'pairing' && <TypePlaygroundStyleSelect fonts={fonts} value={selectedFace.id} onChange={pg.selectFace} />}
        <div className="ml-auto">
          <TypePlaygroundActions onReset={handleReset} onCopy={() => void copyCss()} />
        </div>
      </div>
      {mode === 'single' && (
        <TypePlaygroundEditor value={faceState.text} onChange={handleTextChange} fontSize={faceState.fontSize} familyId={family.id} {...sharedFace} />
      )}
      {mode === 'waterfall' && <TypePlaygroundWaterfall value={faceState.text} onChange={handleTextChange} {...sharedFace} />}
      {mode === 'pairing' && (
        <TypePlaygroundPairing
          family={family}
          primaryFonts={fonts}
          primaryFace={selectedFace}
          primaryState={faceState}
          primaryStyle={{ familyName: family.name, styleLabel: selectedFace.subfamily || 'Regular', ...sharedFace }}
          onSelectPrimaryFace={pg.selectFace}
          onResetPrimaryFace={resetPrimary}
          pairingTarget={pairingTarget}
          onSelectPairingTarget={setPairingTarget}
          actionsRef={pairingActionsRef}
        />
      )}

      {mode !== 'pairing' && (
        <section className="mt-6">
          <div className="rounded-[var(--radius)] rule p-4 pt-[8px] sm:p-6 sm:pt-[8px]">
            <TypePlaygroundControls
              state={faceState}
              axes={axes}
              openTypeFeatures={selectedFace.metadata?.openTypeFeatures}
              hideFontSize={mode === 'waterfall'}
              onPatch={pg.patchFace}
              onAxisChange={(tag, value) => pg.patchFace({ axisValues: { ...faceState.axisValues, [tag]: value } })}
              onFeatureToggle={(tag, enabled) => pg.patchFace({
                featureValues: toggleOpenTypeFeatureValue(faceState.featureValues, tag, enabled),
              })}
            />
          </div>
        </section>
      )}
    </div>
  );
}
