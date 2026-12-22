'use client';

import { useCallback, type CSSProperties } from 'react';
import { useOptionalFamilyDetail } from './FamilyDetailContext';
import {
  DEFAULT_PAIRING_SUBHEADING_SIZE,
  type PairingLayout,
  type PairingTextState,
} from './typePlaygroundModel';

export interface PairingSlotStyle {
  familyName: string;
  styleLabel: string;
  fontFamily: string;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  letterSpacing: string;
  lineHeight: string;
  fontVariationSettings?: string;
  fontFeatureSettings?: string;
}

interface TypePlaygroundPairingCanvasProps {
  layout: PairingLayout;
  headingSlot: PairingSlotStyle;
  bodySlot: PairingSlotStyle | null;
  textState: PairingTextState;
  onPatchText: (patch: Partial<PairingTextState>) => void;
}

function buildTextStyle(slot: PairingSlotStyle, fontSize: number, fallbackLineHeight?: string): CSSProperties {
  return {
    fontFamily: slot.fontFamily,
    fontWeight: slot.fontWeight,
    fontStyle: slot.fontStyle,
    fontSize: `${fontSize}px`,
    letterSpacing: slot.letterSpacing,
    lineHeight: fallbackLineHeight ?? slot.lineHeight,
    fontVariationSettings: slot.fontVariationSettings,
    fontFeatureSettings: slot.fontFeatureSettings,
    direction: 'ltr',
    unicodeBidi: 'plaintext',
  };
}

export default function TypePlaygroundPairingCanvas({
  layout,
  headingSlot,
  bodySlot,
  textState,
  onPatchText,
}: TypePlaygroundPairingCanvasProps) {
  const ctx = useOptionalFamilyDetail();
  const registerEditor = ctx?.actions.registerEditor;
  const assignHeadingRef = useCallback(
    (node: HTMLTextAreaElement | null) => {
      registerEditor?.(node);
    },
    [registerEditor],
  );

  const effectiveBody = bodySlot ?? headingSlot;
  const headingCss = buildTextStyle(headingSlot, textState.headingSize, '1.08');
  const subheadingCss = buildTextStyle(headingSlot, DEFAULT_PAIRING_SUBHEADING_SIZE, '1.25');
  const bodyCss = buildTextStyle(effectiveBody, textState.bodySize, '1.55');

  return (
    <section className="mt-4" aria-label="Font pairing preview">
      <div
        className="specimen-container relative rule overflow-hidden rounded-[var(--radius)] p-5 sm:p-8"
        style={{ background: 'linear-gradient(180deg, color-mix(in srgb, var(--ink) 10%, transparent), transparent 60%)' }}
      >
        <div className="cover-stripe pointer-events-none absolute inset-0" />
        <div className={`relative z-10 ${layout === 'side-by-side' ? 'grid grid-cols-1 gap-6 md:grid-cols-2' : 'space-y-5'}`}>
          <div className="min-w-0 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wide opacity-55">
              Heading · {headingSlot.familyName} ({headingSlot.styleLabel})
            </div>
            <textarea
              ref={assignHeadingRef}
              dir="ltr"
              rows={2}
              value={textState.heading}
              onChange={(event) => onPatchText({ heading: event.target.value })}
              spellCheck={false}
              aria-label="Pairing heading preview"
              className="w-full resize-y border-0 bg-transparent p-0 outline-none"
              style={headingCss}
            />
          </div>

          {layout === 'hierarchy' && (
            <div className="min-w-0 space-y-1.5 rule-t pt-4">
              <div className="text-[11px] font-bold uppercase tracking-wide opacity-55">
                Subheading · {headingSlot.familyName}
              </div>
              <textarea
                dir="ltr"
                rows={2}
                value={textState.subheading}
                onChange={(event) => onPatchText({ subheading: event.target.value })}
                spellCheck={false}
                aria-label="Pairing subheading preview"
                className="w-full resize-y border-0 bg-transparent p-0 outline-none"
                style={subheadingCss}
              />
            </div>
          )}

          <div className={`min-w-0 space-y-2 ${layout === 'side-by-side' ? 'md:border-l md:border-[color-mix(in_srgb,var(--ink)_15%,transparent)] md:pl-6' : 'rule-t pt-4'}`}>
            <div className="text-[11px] font-bold uppercase tracking-wide opacity-55">
              Body · {bodySlot ? `${bodySlot.familyName} (${bodySlot.styleLabel})` : 'Select a secondary family above'}
            </div>
            <textarea
              dir="ltr"
              rows={4}
              value={textState.body}
              onChange={(event) => onPatchText({ body: event.target.value })}
              spellCheck={false}
              aria-label="Pairing body preview"
              className="w-full resize-y border-0 bg-transparent p-0 outline-none"
              style={bodyCss}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
