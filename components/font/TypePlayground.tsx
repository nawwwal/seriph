'use client';

import type { RefObject } from 'react';
import { toast } from '@/lib/ui/toast';
import { quoteCssFontFamily } from '@/lib/utils/cssFont';
import type { FontFamily } from '@/models/font.models';
import { useOptionalFamilyDetail } from './FamilyDetailContext';
import TypePlaygroundActions from './TypePlaygroundActions';
import TypePlaygroundControls from './TypePlaygroundControls';
import TypePlaygroundEditor from './TypePlaygroundEditor';
import TypePlaygroundStyleSelect from './TypePlaygroundStyleSelect';
import { toggleOpenTypeFeatureValue } from './openTypeFeatures';
import { copyTextWithFallback } from './typePlaygroundCopy';
import { useTypePlayground } from './typePlaygroundHooks';
import {
  buildFeatureSettings,
  buildVariationSettings,
  isItalicFace,
  serializePlaygroundCss,
} from './typePlaygroundModel';
import { resetFaceState } from './typePlaygroundState';
import { letterSpacingCss, lineHeightCss } from './typePlaygroundUnits';

interface TypePlaygroundProps {
  family: FontFamily;
  testerRef: RefObject<HTMLDivElement | null>;
}

export default function TypePlayground({ family, testerRef }: TypePlaygroundProps) {
  const ctx = useOptionalFamilyDetail();
  const pg = useTypePlayground(
    family,
    ctx ? { selectedFaceId: ctx.state.selectedFaceId, onSelectFace: ctx.actions.selectFace } : undefined,
  );
  const { selectedFace, faceState, axes, fonts } = pg;

  if (!selectedFace || !faceState) return null;

  const variations = buildVariationSettings(axes, faceState.axisValues);
  const featureSettings = buildFeatureSettings(selectedFace.metadata?.openTypeFeatures, faceState.featureValues);
  const cssFamily = axes.length
    ? quoteCssFontFamily(pg.variableFamily)
    : pg.fixedRegistration
      ? quoteCssFontFamily(pg.fixedRegistration.cssFamily)
      : quoteCssFontFamily(family.name);
  const hasDynamicItal = axes.some((axis) => axis.tag === 'ital') && (faceState.axisValues.ital ?? 0) >= 0.5;
  const effectiveWeight = axes.length ? Math.round(faceState.axisValues.wght ?? selectedFace.weight) : selectedFace.weight;
  const effectiveStyle: 'normal' | 'italic' = hasDynamicItal || isItalicFace(selectedFace) ? 'italic' : 'normal';

  const copyCss = async () => {
    const css = serializePlaygroundCss({ familyName: family.name, face: selectedFace, state: faceState });
    const ok = await copyTextWithFallback(css);
    if (ok) toast.success('Copied CSS');
    else toast.error('Could not copy CSS');
  };

  return (
    <div id="type-playground" ref={testerRef} className="mt-8 scroll-mt-4">
      <div className="mb-3 flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
        <TypePlaygroundStyleSelect fonts={fonts} value={selectedFace.id} onChange={pg.selectFace} />
        <div className="ml-auto">
          <TypePlaygroundActions
            onReset={() => pg.patchFace(resetFaceState(selectedFace, family.name))}
            onCopy={() => void copyCss()}
          />
        </div>
      </div>
      <TypePlaygroundEditor
        value={faceState.text}
        onChange={(text) => pg.patchFace({ text })}
        fontFamily={cssFamily}
        fontWeight={effectiveWeight}
        fontStyle={effectiveStyle}
        fontSize={faceState.fontSize}
        letterSpacing={letterSpacingCss(faceState.letterSpacingValue, faceState.letterSpacingMode)}
        lineHeight={lineHeightCss(faceState.lineHeightValue, faceState.lineHeightMode)}
        fontVariationSettings={variations}
        fontFeatureSettings={featureSettings}
        familyId={family.id}
      />
      <section className="mt-6">
        <div className="rounded-[var(--radius)] rule p-4 pt-[8px] sm:p-6 sm:pt-[8px]">
          <TypePlaygroundControls
            state={faceState}
            axes={axes}
            openTypeFeatures={selectedFace.metadata?.openTypeFeatures}
            onPatch={pg.patchFace}
            onAxisChange={(tag, value) => pg.patchFace({ axisValues: { ...faceState.axisValues, [tag]: value } })}
            onFeatureToggle={(tag, enabled) => pg.patchFace({
              featureValues: toggleOpenTypeFeatureValue(faceState.featureValues, tag, enabled),
            })}
          />
        </div>
      </section>
    </div>
  );
}
