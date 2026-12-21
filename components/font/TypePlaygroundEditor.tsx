'use client';

import { useCallback, type CSSProperties } from 'react';
import { useOptionalFamilyDetail } from './FamilyDetailContext';

interface TypePlaygroundEditorProps {
  value: string;
  onChange: (value: string) => void;
  fontFamily: string;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  fontSize: number;
  letterSpacing: string;
  lineHeight: string;
  fontVariationSettings?: string;
  fontFeatureSettings?: string;
  familyId?: string;
}

export default function TypePlaygroundEditor({
  value,
  onChange,
  fontFamily,
  fontWeight,
  fontStyle,
  fontSize,
  letterSpacing,
  lineHeight,
  fontVariationSettings,
  fontFeatureSettings,
}: TypePlaygroundEditorProps) {
  const ctx = useOptionalFamilyDetail();
  const registerEditor = ctx?.actions.registerEditor;

  const assignRef = useCallback(
    (node: HTMLTextAreaElement | null) => {
      registerEditor?.(node);
    },
    [registerEditor],
  );

  const style: CSSProperties = {
    fontFamily,
    fontWeight,
    fontStyle,
    fontSize: `${fontSize}px`,
    letterSpacing,
    lineHeight,
    fontVariationSettings,
    fontFeatureSettings,
    direction: 'ltr',
    unicodeBidi: 'plaintext',
  };

  return (
    <section className="mt-4">
      <div
        className="specimen-container relative rule overflow-hidden rounded-[var(--radius)] p-6"
        style={{ background: 'linear-gradient(180deg, color-mix(in srgb, var(--ink) 10%, transparent), transparent 60%)' }}
      >
        <div className="cover-stripe pointer-events-none absolute inset-0" />
        <div className="relative z-10 grid">
          <div
            aria-hidden="true"
            className="specimen-text col-start-1 row-start-1 pointer-events-none invisible min-h-[12rem] whitespace-pre-wrap break-words md:min-h-[16rem]"
            style={style}
          >
            {value || ' '}{'\u200b'}
          </div>
          <textarea
            ref={assignRef}
            dir="ltr"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            spellCheck={false}
            aria-label="Type playground preview"
            className="specimen-text specimen-edge-fade col-start-1 row-start-1 min-h-[12rem] h-full w-full resize-y overflow-hidden border-0 bg-transparent p-0 outline-none md:min-h-[16rem]"
            style={style}
          />
        </div>
      </div>
    </section>
  );
}
