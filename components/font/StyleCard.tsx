'use client';

import type { Font as FontVariant } from '@/models/font.models';
import { quoteCssFontFamily } from '@/lib/utils/cssFont';
import { useOptionalFamilyDetail } from './FamilyDetailContext';
import { isItalicFace } from './typePlaygroundState';

interface StyleCardProps {
  subfamilyName: string;
  variants: FontVariant[];
  familyName: string;
  previewText?: string;
}

export default function StyleCard({ subfamilyName, variants, familyName, previewText }: StyleCardProps) {
  const ctx = useOptionalFamilyDetail();
  const primaryVariant = variants[0];
  if (!primaryVariant) return null;
  const weight = primaryVariant.weight || 400;
  const isItalic = isItalicFace(primaryVariant);
  const isVariable = variants.some((v) => v.isVariable);
  const cssFamily = quoteCssFontFamily(familyName);
  const isActive = ctx?.state.selectedFace?.id === primaryVariant.id;
  const faceStyle = { fontFamily: cssFamily, fontWeight: weight, fontStyle: isItalic ? 'italic' : 'normal' } as const;
  const phrase = previewText?.trim();

  const activate = () => {
    if (!ctx) return;
    ctx.actions.selectFace(primaryVariant);
    ctx.actions.focusPlayground();
  };

  return (
    <button
      type="button"
      onClick={activate}
      aria-pressed={isActive}
      className={`style-card seriph-card-hover block w-full text-left rule rounded-[var(--radius)] overflow-hidden theme-focus-ring ${isActive ? 'ring-2 ring-[var(--ink)]' : ''}`}
    >
      <div className="flex items-center justify-between gap-2 p-4 pb-2">
        <div className="truncate uppercase text-xs font-bold opacity-80">{subfamilyName}</div>
        {isVariable ? (
          <span className="uppercase text-[10px] font-bold rule px-1.5 py-0.5 rounded-[var(--radius)] btn-ink shrink-0">
            Variable
          </span>
        ) : (
          <span className="shrink-0 text-xs font-bold opacity-60">{weight}</span>
        )}
      </div>
      <div className="px-4 pb-4">
        {phrase ? (
          <div className="min-h-[5.5rem] text-2xl leading-snug line-clamp-3 [overflow-wrap:anywhere]" style={faceStyle}>
            {phrase}
          </div>
        ) : (
          <>
            <div className="text-5xl leading-tight" style={faceStyle}>
              Aa
            </div>
            <div className="mt-2 text-lg" style={faceStyle}>
              ABCDEFGHIJKLM
              <br />
              abcdefghijklm
            </div>
          </>
        )}
      </div>
    </button>
  );
}
