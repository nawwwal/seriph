'use client';

import { useCallback, type CSSProperties } from 'react';
import { useOptionalFamilyDetail } from './FamilyDetailContext';
import { WATERFALL_SIZES } from './typePlaygroundModel';

interface TypePlaygroundWaterfallProps {
  value: string;
  onChange: (value: string) => void;
  fontFamily: string;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  letterSpacing: string;
  lineHeight: string;
  fontVariationSettings?: string;
  fontFeatureSettings?: string;
}

export default function TypePlaygroundWaterfall({
  value,
  onChange,
  fontFamily,
  fontWeight,
  fontStyle,
  letterSpacing,
  lineHeight,
  fontVariationSettings,
  fontFeatureSettings,
}: TypePlaygroundWaterfallProps) {
  const ctx = useOptionalFamilyDetail();
  const registerEditor = ctx?.actions.registerEditor;

  const assignRef = useCallback(
    (node: HTMLTextAreaElement | null) => {
      registerEditor?.(node);
    },
    [registerEditor],
  );

  const sharedStyle: CSSProperties = {
    fontFamily,
    fontWeight,
    fontStyle,
    letterSpacing,
    lineHeight,
    fontVariationSettings,
    fontFeatureSettings,
    direction: 'ltr',
    unicodeBidi: 'plaintext',
  };

  const sample = value.trim() ? value : 'The quick brown fox jumps over the lazy dog.';

  return (
    <section className="mt-4" aria-label="Waterfall preview">
      <div
        className="specimen-container relative rule overflow-hidden rounded-[var(--radius)] p-4 sm:p-6"
        style={{ background: 'linear-gradient(180deg, color-mix(in srgb, var(--ink) 10%, transparent), transparent 60%)' }}
      >
        <div className="cover-stripe pointer-events-none absolute inset-0" />
        <div className="relative z-10 space-y-4">
          <div className="rule-b pb-3">
            <label htmlFor="waterfall-sample-input" className="sr-only">
              Waterfall sample text
            </label>
            <textarea
              id="waterfall-sample-input"
              ref={assignRef}
              rows={1}
              dir="ltr"
              value={value}
              onChange={(event) => onChange(event.target.value)}
              spellCheck={false}
              placeholder="Type a sample phrase for the waterfall..."
              aria-label="Waterfall sample text"
              className="w-full resize-none rounded-[var(--radius)] bg-[var(--paper)]/70 px-3 py-2 text-sm font-medium rule outline-none theme-focus-ring"
            />
          </div>
          <div className="divide-y divide-[color-mix(in_srgb,var(--ink)_12%,transparent)]">
            {WATERFALL_SIZES.map((size) => (
              <div
                key={size}
                className="flex flex-col gap-1 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-baseline sm:gap-4"
              >
                <span className="w-12 shrink-0 font-mono text-[11px] font-bold uppercase tabular-nums opacity-55">
                  {size}px
                </span>
                <p
                  className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap"
                  style={{ ...sharedStyle, fontSize: `${size}px` }}
                >
                  {sample}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
