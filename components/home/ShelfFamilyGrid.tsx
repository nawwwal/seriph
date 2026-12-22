'use client';

import { useMemo, useState } from 'react';
import { usePrefersReducedMotion } from '@/lib/motion/usePrefersReducedMotion';
import FamilyCover from '@/components/font/FamilyCover';
import { FontFamily } from '@/models/font.models';
import type { ShelfFamily } from '@/models/shelf.models';
import type { CatalogViewMode } from '@/lib/catalog/catalogPreviewStorage';
import type { ShelfSelectionState } from '@/lib/shelf/selectionState';

type FamilyMotionTokens = Map<string, string>;

interface ShelfFamilyGridProps {
  families: Array<FontFamily | ShelfFamily>;
  shelfMode: CatalogViewMode;
  coverSeed: number;
  isRefreshing: boolean;
  selectionState: ShelfSelectionState;
  onToggleSelected?: (familyId: string) => void;
  onOpenContextMenu: (event: { familyId: string; x: number; y: number }) => void;
}

function FamilyCard({
  family,
  className,
  shelfMode,
  coverSeed,
  isSelectionMode,
  isSelected,
  onToggleSelected,
  onOpenContextMenu,
}: {
  family: FontFamily | ShelfFamily;
  className: string;
  shelfMode: CatalogViewMode;
  coverSeed: number;
  isSelectionMode: boolean;
  isSelected: boolean;
  onToggleSelected?: (familyId: string) => void;
  onOpenContextMenu: (event: { familyId: string; x: number; y: number }) => void;
}) {
  return (
    <div className={className} data-shelf-family-id={family.id}>
      <FamilyCover
        family={family}
        mode={shelfMode}
        coverSeed={coverSeed}
        isSelectionMode={isSelectionMode}
        isSelected={isSelected}
        onToggleSelected={onToggleSelected}
        onOpenContextMenu={onOpenContextMenu}
      />
    </div>
  );
}

function familyMotionToken(family: FontFamily | ShelfFamily): string {
  const updatedAt = 'updatedAt' in family ? family.updatedAt : family.lastModified;
  return `${family.id}\u0000${updatedAt}`;
}

function buildFamilyMotionTokens(families: Array<FontFamily | ShelfFamily>): FamilyMotionTokens {
  return new Map(families.map((family) => [family.id, familyMotionToken(family)]));
}

export default function ShelfFamilyGrid(props: ShelfFamilyGridProps) {
  const shouldReduceMotion = usePrefersReducedMotion();
  const [previousFamilies, setPreviousFamilies] = useState(() => props.families);
  const [previousFamilyTokens, setPreviousFamilyTokens] = useState<FamilyMotionTokens>(
    () => buildFamilyMotionTokens(props.families)
  );
  const [animatedFamilyIds, setAnimatedFamilyIds] = useState<Set<string>>(() => new Set());

  if (previousFamilies !== props.families) {
    const nextFamilyTokens = buildFamilyMotionTokens(props.families);
    const nextAnimatedFamilyIds = shouldReduceMotion
      ? new Set<string>()
      : new Set(
        Array.from(nextFamilyTokens, ([familyId, token]) =>
          previousFamilyTokens.get(familyId) !== token ? familyId : null
        ).filter((familyId): familyId is string => familyId !== null)
      );

    setPreviousFamilies(props.families);
    setPreviousFamilyTokens(nextFamilyTokens);
    setAnimatedFamilyIds(nextAnimatedFamilyIds);
  }

  const isSelectionMode = props.selectionState.mode === 'selecting';
  const selectedIdSet = useMemo(
    () => (props.selectionState.mode === 'selecting'
      ? new Set(props.selectionState.selectedFamilyIds)
      : null),
    [props.selectionState],
  );

  return props.families.map((family) => (
    <FamilyCard
      key={family.id}
      family={family}
      shelfMode={props.shelfMode}
      coverSeed={props.coverSeed}
      isSelectionMode={isSelectionMode}
      isSelected={selectedIdSet?.has(family.id) ?? false}
      onToggleSelected={props.onToggleSelected}
      onOpenContextMenu={props.onOpenContextMenu}
      className={`h-full ${props.isRefreshing ? 'shimmer' : ''} ${animatedFamilyIds.has(family.id) ? 'shelf-card-enter' : ''}`}
    />
  ));
}
