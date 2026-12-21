'use client';

import type { VariableAxis } from '@/models/font.models';
import { Slider } from '@/components/ui/Slider';
import TypePlaygroundRange from './TypePlaygroundRange';
import TypePlaygroundLineHeight from './typePlaygroundLineHeight';
import TypePlaygroundUnitToggle from './typePlaygroundUnitToggle';
import type { FacePlaygroundState } from './typePlaygroundState';
import { clampFontSize } from './typePlaygroundModel';
import {
  FONT_SIZE_RANGE,
  LETTER_SPACING_RANGES,
  convertLetterSpacing,
  convertLineHeight,
  type LetterSpacingMode,
  type LineHeightMode,
} from './typePlaygroundUnits';

interface SlidersProps {
  state: FacePlaygroundState;
  axes: VariableAxis[];
  onPatch: (patch: Partial<FacePlaygroundState>) => void;
  onAxisChange: (tag: string, value: number) => void;
  hideFontSize?: boolean;
}

export default function TypePlaygroundSliders({
  state,
  axes,
  onPatch,
  onAxisChange,
  hideFontSize = false,
}: SlidersProps) {
  const spacingRange = LETTER_SPACING_RANGES[state.letterSpacingMode];
  const setSpacingMode = (mode: LetterSpacingMode) =>
    onPatch({
      letterSpacingMode: mode,
      letterSpacingValue: convertLetterSpacing(
        state.letterSpacingValue, state.letterSpacingMode, mode, state.fontSize,
      ),
    });
  const setLineHeightMode = (mode: LineHeightMode) =>
    onPatch({
      lineHeightMode: mode,
      lineHeightValue: convertLineHeight(
        state.lineHeightValue, state.lineHeightMode, mode, state.fontSize,
      ),
    });

  return (
    <div className="mt-6 grid grid-cols-1 items-end gap-x-6 gap-y-5 md:grid-cols-2">
      {!hideFontSize && (
        <TypePlaygroundRange
          id="playground-font-size" label="Font size" {...FONT_SIZE_RANGE}
          value={state.fontSize} unit="px" ariaValueText={`${state.fontSize} pixels`}
          onChange={(fontSize) => onPatch({ fontSize: clampFontSize(fontSize) })}
        />
      )}
      <TypePlaygroundRange
        id="playground-letter-spacing"
        label="Letter spacing"
        {...spacingRange}
        value={state.letterSpacingValue}
        unit={state.letterSpacingMode}
        ariaValueText={`${state.letterSpacingValue}${state.letterSpacingMode} letter spacing`}
        onChange={(letterSpacingValue) => onPatch({ letterSpacingValue })}
        valuePrefix={(
          <TypePlaygroundUnitToggle
            modes={['em', 'px'] as const}
            value={state.letterSpacingMode}
            onChange={setSpacingMode}
            label="Letter spacing unit"
          />
        )}
      />
      <TypePlaygroundLineHeight state={state} setMode={setLineHeightMode} onPatch={onPatch} />
      {axes.map((axis) => {
        const range = axis.maxValue - axis.minValue;
        const step = axis.tag === 'wght' || range > 100 ? 1 : range / 100;
        const axisValue = state.axisValues[axis.tag] ?? axis.defaultValue;
        return (
          <Slider
            key={axis.tag}
            id={`slider-${axis.tag}`}
            label={`${axis.name} (${axis.tag})`}
            min={axis.minValue}
            max={axis.maxValue}
            step={step}
            value={axisValue}
            onChange={(next) => onAxisChange(axis.tag, next)}
            ariaLabel={`${axis.name} (${axis.tag})`}
            ariaValueText={`${axis.name} ${axisValue}`}
          />
        );
      })}
    </div>
  );
}
