'use client';

import { useState } from 'react';
import type { CatalogViewMode } from '@/lib/catalog/catalogPreviewStorage';
import { quoteCssFontFamily } from '@/lib/utils/cssFont';
import FittedSpecimenLine from './FittedSpecimenLine';

const UPPERCASE_SAMPLE = 'ABCDEFGHIJKLM';
const LOWERCASE_SAMPLE = 'abcdefghijklm';
const LIST_DEFAULT_SAMPLE = 'ABCDEFGHIJKLM abcdefghijklm';

interface FamilySpecimenViewProps {
  name: string;
  mode: CatalogViewMode;
  previewText: string;
  previewSize: number;
  inView: boolean;
  fontSizeAdjust?: string | number;
}

export default function FamilySpecimenView({
  name,
  mode,
  previewText,
  previewSize,
  inView,
  fontSizeAdjust,
}: FamilySpecimenViewProps) {
  const [specimenScale, setSpecimenScale] = useState(1);
  const trimmedPreview = previewText.trim();
  const specimenStyle = {
    fontFamily: quoteCssFontFamily(name),
    fontSizeAdjust,
    letterSpacing: '0',
  };

  if (mode === 'list') {
    const sample = trimmedPreview.length > 0 ? previewText : LIST_DEFAULT_SAMPLE;
    return (
      <div className="family-sample mt-3 w-full min-w-0 overflow-hidden" style={specimenStyle}>
        <p
          className="w-full overflow-hidden whitespace-nowrap font-normal leading-tight"
          style={{ fontSize: `${previewSize}px` }}
        >
          {sample}
        </p>
      </div>
    );
  }

  if (trimmedPreview.length > 0) {
    return (
      <div className="family-sample mt-auto flex min-h-[144px] w-full min-w-0 items-end overflow-hidden pt-6" style={specimenStyle}>
        <p
          className="max-h-[168px] w-full overflow-hidden break-words line-clamp-3 font-normal leading-[1.15]"
          style={{ fontSize: `${previewSize}px` }}
        >
          {previewText}
        </p>
      </div>
    );
  }

  return (
    <div className="family-sample mt-auto min-w-0 pt-8" style={specimenStyle}>
      <FittedSpecimenLine
        allowGrowth
        className="pb-[12px] text-6xl font-normal leading-none sm:text-7xl"
        fontFamily={name}
        frameClassName="h-24"
        hiddenFromScreenReaders
        inView={inView}
        minFill={0.18}
        onScaleChange={setSpecimenScale}
        targetFill={0.3}
      >
        Aa
      </FittedSpecimenLine>
      <FittedSpecimenLine
        className="text-2xl font-normal leading-snug"
        fontFamily={name}
        frameClassName="h-10"
        inView={inView}
        preferredScale={specimenScale}
      >
        {UPPERCASE_SAMPLE}
      </FittedSpecimenLine>
      <FittedSpecimenLine
        className="text-2xl font-normal leading-snug"
        fontFamily={name}
        frameClassName="h-10"
        inView={inView}
        preferredScale={specimenScale}
      >
        {LOWERCASE_SAMPLE}
      </FittedSpecimenLine>
    </div>
  );
}
