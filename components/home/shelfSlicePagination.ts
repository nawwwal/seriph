import type { CatalogSort } from '@/lib/search/catalogSort';
import type { AlphabetInitial } from './alphabetFilter';
import type { ShelfFilterState } from './shelfFilters';

export const CLIENT_SHELF_PAGE_SIZE = 48;

export interface ShelfSliceState<T> {
  pagedItems: T[];
  hasMoreClient: boolean;
  visibleCount: number;
}

export function buildShelfSliceResetKey(
  activeInitial: AlphabetInitial,
  filters: ShelfFilterState,
  sort: CatalogSort,
): string {
  return JSON.stringify([
    activeInitial,
    sort,
    filters.classifications,
    filters.builds,
    filters.moods,
  ]);
}

export function advanceShelfSliceCount(
  currentCount: number,
  totalCount: number,
  pageSize = CLIENT_SHELF_PAGE_SIZE,
): number {
  if (totalCount <= 0) return pageSize;
  return Math.min(totalCount, currentCount + pageSize);
}

export function computeShelfSliceState<T>(
  items: T[],
  enabled: boolean,
  visibleCount: number,
  pageSize = CLIENT_SHELF_PAGE_SIZE,
): ShelfSliceState<T> {
  if (!enabled) {
    return {
      pagedItems: items,
      hasMoreClient: false,
      visibleCount: items.length,
    };
  }
  const boundedCount = Math.max(pageSize, visibleCount);
  const pagedItems = items.length > boundedCount ? items.slice(0, boundedCount) : items;
  return {
    pagedItems,
    hasMoreClient: pagedItems.length < items.length,
    visibleCount: boundedCount,
  };
}
