'use client';

import { Field, FieldLabel } from '@ui-sdk/react/field';
import { NumberInput, NumberInputControl, NumberInputGroup } from '@ui-sdk/react/number-input';
import {
  Slider as SdkSlider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from '@ui-sdk/react/slider';
import type { ReactNode } from 'react';

export interface SliderProps {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  unit?: string;
  ariaLabel?: string;
  ariaValueText?: string;
  valuePrefix?: ReactNode;
}

export function Slider({
  id,
  label,
  min,
  max,
  step,
  value,
  onChange,
  unit,
  ariaLabel,
  ariaValueText,
  valuePrefix,
}: SliderProps) {
  const thumbLabel = ariaLabel ?? label;
  const fractionDigits = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3;

  return (
    <div className="flex w-full min-w-0 flex-col gap-2 select-none">
      <div className="flex min-h-[1.625rem] items-center justify-between gap-2">
        <label htmlFor={`${id}-input`} className="min-w-0 truncate text-xs font-extrabold uppercase opacity-70">
          {label}
        </label>
        <div className="flex min-w-0 shrink-0 items-center justify-end gap-1">
          {valuePrefix}
          <NumberInput
            min={min}
            max={max}
            step={step}
            value={value}
            format={{ maximumFractionDigits: fractionDigits, useGrouping: false }}
            onValueChange={(next) => {
              if (next !== null && Number.isFinite(next)) onChange(next);
            }}
            onValueCommit={(next) => {
              if (next !== null && Number.isFinite(next)) onChange(next);
            }}
          >
            <NumberInputGroup className="inline-flex h-[1.625rem] w-20 shrink-0 items-center justify-end gap-0.5 rule rounded-[var(--radius)] bg-[var(--paper)] px-1.5 text-[var(--ink)]">
              <NumberInputControl
                id={`${id}-input`}
                aria-label={`${thumbLabel} value`}
                className="w-full min-w-0 border-0 bg-transparent p-0 text-right font-mono text-xs font-extrabold leading-none outline-none"
              />
              {unit && (
                <span className="shrink-0 font-mono text-[10px] font-extrabold leading-none opacity-75">
                  {unit}
                </span>
              )}
            </NumberInputGroup>
          </NumberInput>
        </div>
      </div>

      <Field>
        <FieldLabel className="sr-only">{thumbLabel}</FieldLabel>
        <SdkSlider
          min={min}
          max={max}
          step={step}
          value={value}
          thumbAlignment="edge"
          format={ariaValueText ? () => ariaValueText : undefined}
          onValueChange={(next) => {
            if (typeof next === 'number') onChange(next);
          }}
        >
          <SliderControl className="relative flex h-8 w-full touch-none items-center cursor-grab active:cursor-grabbing">
            <SliderTrack className="relative h-5 w-full rule rounded-[var(--radius)] bg-[color-mix(in_srgb,var(--ink)_7%,var(--paper))]">
              <SliderIndicator className="border-r border-[var(--ink)] bg-[color-mix(in_srgb,var(--ink)_72%,var(--paper))]" />
              <SliderThumb
                aria-label={thumbLabel}
                className="flex h-7 w-9 items-center justify-center gap-[3px] rule rounded-[var(--radius)] bg-[var(--paper)] shadow-[0_2px_0_var(--ink)] data-[dragging]:bg-[var(--ink)] [&[data-dragging]>span]:bg-[var(--paper)]"
              >
                <span className="h-3 w-[1.5px] bg-[var(--ink)] opacity-85" />
                <span className="h-3 w-[1.5px] bg-[var(--ink)] opacity-85" />
                <span className="h-3 w-[1.5px] bg-[var(--ink)] opacity-85" />
              </SliderThumb>
            </SliderTrack>
          </SliderControl>
        </SdkSlider>
      </Field>
    </div>
  );
}
