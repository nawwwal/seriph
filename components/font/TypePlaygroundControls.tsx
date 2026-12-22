'use client';

import type { VariableAxis } from '@/models/font.models';
import TypePlaygroundFeatures from './TypePlaygroundFeatures';
import TypePlaygroundSliders from './typePlaygroundSliders';
import type { FacePlaygroundState } from './typePlaygroundState';

interface TypePlaygroundControlsProps {
  state: FacePlaygroundState;
  axes: VariableAxis[];
  openTypeFeatures?: string[];
  onPatch: (patch: Partial<FacePlaygroundState>) => void;
  onAxisChange: (tag: string, value: number) => void;
  onFeatureToggle: (tag: string, enabled: boolean) => void;
  hideFontSize?: boolean;
}

/** Size / tracking / leading / axis sliders + OpenType feature chips. Reset + Copy live next to style. */
export default function TypePlaygroundControls({
  state,
  axes,
  openTypeFeatures,
  onPatch,
  onAxisChange,
  onFeatureToggle,
  hideFontSize = false,
}: TypePlaygroundControlsProps) {
  return (
    <>
      <TypePlaygroundSliders
        state={state}
        axes={axes}
        onPatch={onPatch}
        onAxisChange={onAxisChange}
        hideFontSize={hideFontSize}
      />
      <TypePlaygroundFeatures
        openTypeFeatures={openTypeFeatures}
        featureValues={state.featureValues}
        onToggleFeature={onFeatureToggle}
      />
    </>
  );
}
