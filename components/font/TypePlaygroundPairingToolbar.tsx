'use client';

import Link from 'next/link';
import { ArrowLeftRight, ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import type { Font } from '@/models/font.models';
import type { SearchIndexItem } from '@/models/search.models';
import TypePlaygroundFamilyPicker from './TypePlaygroundFamilyPicker';
import TypePlaygroundStyleSelect from './TypePlaygroundStyleSelect';
import {
  PAIRING_LAYOUT_OPTIONS,
  type PairingLayout,
  type PairingTarget,
} from './typePlaygroundModel';

interface TypePlaygroundPairingToolbarProps {
  primaryFamilyId: string;
  primaryFamilyName: string;
  primaryFonts: Font[];
  primaryFaceId: string;
  onSelectPrimaryFace: (faceId: string) => void;
  secondaryTarget: PairingTarget | null;
  secondaryFonts: Font[];
  secondaryFaceId: string;
  onSelectSecondaryTarget: (target: PairingTarget) => void;
  onSelectSecondaryFace: (faceId: string) => void;
  suggestedTargets: PairingTarget[];
  libraryItems: SearchIndexItem[];
  isLoadingLibrary: boolean;
  swapped: boolean;
  onSwap: () => void;
  layout: PairingLayout;
  onChangeLayout: (layout: PairingLayout) => void;
}

export default function TypePlaygroundPairingToolbar({
  primaryFamilyId,
  primaryFamilyName,
  primaryFonts,
  primaryFaceId,
  onSelectPrimaryFace,
  secondaryTarget,
  secondaryFonts,
  secondaryFaceId,
  onSelectSecondaryTarget,
  onSelectSecondaryFace,
  suggestedTargets,
  libraryItems,
  isLoadingLibrary,
  swapped,
  onSwap,
  layout,
  onChangeLayout,
}: TypePlaygroundPairingToolbarProps) {
  const primaryRole = swapped ? 'Body' : 'Heading';
  const secondaryRole = swapped ? 'Heading' : 'Body';

  return (
    <div className="mt-4 space-y-3">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_auto_1fr] lg:items-end">
        <div className="min-w-0 space-y-2 rounded-[var(--radius)] rule p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide opacity-65">
              Primary · {primaryRole}
            </span>
            <span className="truncate text-xs font-extrabold uppercase">{primaryFamilyName}</span>
          </div>
          <TypePlaygroundStyleSelect
            fonts={primaryFonts}
            value={primaryFaceId}
            onChange={onSelectPrimaryFace}
          />
        </div>

        <div className="flex items-center justify-center">
          <Button
            type="button"
            size="compact"
            onClick={onSwap}
            aria-label="Swap heading and body fonts"
            icon={<ArrowLeftRight size={14} aria-hidden="true" />}
          >
            Swap
          </Button>
        </div>

        <div className="min-w-0 space-y-2 rounded-[var(--radius)] rule p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide opacity-65">
              Secondary · {secondaryRole}
            </span>
            {secondaryTarget && (
              <Link
                href={`/family/${secondaryTarget.slug}`}
                className="inline-flex items-center gap-1 text-[11px] font-bold uppercase opacity-75 hover:opacity-100 theme-focus-ring rounded-[var(--radius-sharp)]"
                aria-label={`Open ${secondaryTarget.name} family page`}
              >
                <span>Open family</span>
                <ArrowUpRight size={12} aria-hidden="true" />
              </Link>
            )}
          </div>
          <TypePlaygroundFamilyPicker
            currentFamilyId={primaryFamilyId}
            suggested={suggestedTargets}
            libraryItems={libraryItems}
            value={secondaryTarget}
            isLoadingLibrary={isLoadingLibrary}
            onChange={onSelectSecondaryTarget}
          />
          {secondaryFonts.length > 0 && secondaryFaceId && (
            <TypePlaygroundStyleSelect
              fonts={secondaryFonts}
              value={secondaryFaceId}
              onChange={onSelectSecondaryFace}
            />
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wide opacity-60">Layout preset</span>
        <SegmentedControl
          label="Pairing layout"
          value={layout}
          options={PAIRING_LAYOUT_OPTIONS}
          onChange={onChangeLayout}
          size="xs"
        />
      </div>
    </div>
  );
}
