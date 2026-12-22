'use client';

import type { CatalogViewMode } from '@/lib/catalog/catalogPreviewStorage';
import { useSafeCoverFontNormalization } from './useSafeCoverFontNormalization';
import FamilySpecimenView from './FamilySpecimenView';

/** Single-plane identity and specimen layout for a family cover card or list row. */
export default function FamilyCoverBody({
  name,
  styleCount,
  isVariable,
  classification,
  mode = 'covers',
  previewText = '',
  previewSize = 36,
  inView = true,
  normalizeFont,
}: {
  name: string;
  styleCount: number;
  isVariable?: boolean;
  classification: string;
  mode?: CatalogViewMode;
  previewText?: string;
  previewSize?: number;
  inView?: boolean;
  normalizeFont: boolean;
}) {
  const fontSizeAdjust = useSafeCoverFontNormalization(name, normalizeFont);
  const styleLabel = `${styleCount} ${styleCount === 1 ? 'style' : 'styles'}`;
  const isList = mode === 'list';

  return (
    <div
      className={
        isList
          ? 'flex w-full min-w-0 flex-1 flex-col bg-[var(--paper)] px-5 py-4 sm:px-6'
          : 'flex min-h-[260px] flex-1 flex-col bg-[var(--paper)] p-5 sm:p-6'
      }
    >
      <div
        className={
          isList
            ? 'flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pr-10'
            : 'min-w-0 pr-10'
        }
      >
        <h2 className="truncate text-base font-bold leading-tight">{name}</h2>
        <p className={isList ? 'truncate text-sm font-normal opacity-60' : 'mt-1 truncate text-sm font-normal opacity-60'}>
          {styleLabel} · {isVariable ? 'Variable' : 'Static'} · {classification}
        </p>
      </div>

      <FamilySpecimenView
        name={name}
        mode={mode}
        previewText={previewText}
        previewSize={previewSize}
        inView={inView}
        fontSizeAdjust={fontSizeAdjust}
      />
    </div>
  );
}
