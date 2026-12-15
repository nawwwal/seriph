'use client';

import { AutocompleteItem } from '@ui-sdk/react/autocomplete';
import Link from 'next/link';
import { useRegisterShelfFace } from '@/components/font/FamilyCoverArt';
import { useFamilyRoutePrefetch } from '@/lib/hooks/useFamilyRoutePrefetch';
import { searchQueryChangedEvent } from '@/lib/search/searchRouteEvents';
import type { SearchResultItem } from '@/models/search.models';
import type { ShelfFamily } from '@/models/shelf.models';

function toShelfFamily(item: SearchResultItem): ShelfFamily {
  return {
    id: item.slug || item.id,
    name: item.name,
    normalizedName: item.normalizedName || item.slug || item.id,
    classification: item.classification,
    styleCount: item.styleCount,
    isVariable: item.isVariable,
    updatedAt: item.updatedAt,
    coverFace: item.coverFace,
  };
}

export function readLocationSearchQ(): string {
  if (typeof window === 'undefined') return '';
  return window.location.pathname === '/search'
    ? new URLSearchParams(window.location.search).get('q') ?? ''
    : '';
}

export function subscribeUrlSearch(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  window.addEventListener(searchQueryChangedEvent, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(searchQueryChangedEvent, onChange);
  };
}

export function SearchTypeaheadItem({
  item,
  onPicked,
}: {
  item: SearchResultItem;
  onPicked: () => void;
}) {
  const family = toShelfFamily(item);
  const familyId = item.slug || item.id;
  const prefetchFamily = useFamilyRoutePrefetch(familyId, true, family);
  useRegisterShelfFace(family, true);

  return (
    <AutocompleteItem
      value={item.name}
      label={item.name}
      render={<Link href={`/family/${familyId}`} />}
      onPointerEnter={prefetchFamily}
      onFocus={prefetchFamily}
      onClick={() => {
        prefetchFamily();
        onPicked();
      }}
      className="flex items-center justify-between gap-3 cursor-pointer px-3 py-2.5 text-sm text-[var(--ink)] no-underline outline-none transition-colors data-[highlighted]:bg-[var(--ink)] data-[highlighted]:text-[var(--paper)]"
    >
      <span className="min-w-0 truncate font-bold" style={{ fontFamily: item.name }}>
        {item.name}
      </span>
      <span className="shrink-0 text-[11px] uppercase opacity-65 tabular-nums">
        {`${item.classification} · ${item.styleCount} ${item.styleCount === 1 ? 'style' : 'styles'}`}
      </span>
    </AutocompleteItem>
  );
}
