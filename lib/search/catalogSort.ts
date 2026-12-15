export type CatalogSort = 'relevance' | 'name-asc' | 'name-desc' | 'recent' | 'styles-desc';

export interface CatalogSortOption {
  value: CatalogSort;
  label: string;
}

export const SHELF_SORT_OPTIONS: readonly CatalogSortOption[] = [
  { value: 'name-asc', label: 'A–Z' },
  { value: 'name-desc', label: 'Z–A' },
  { value: 'recent', label: 'Recently added' },
  { value: 'styles-desc', label: 'Most styles' },
];

export const SEARCH_SORT_OPTIONS: readonly CatalogSortOption[] = [
  { value: 'relevance', label: 'Best match' },
  ...SHELF_SORT_OPTIONS,
];

const ALL_SORT_VALUES = new Set<CatalogSort>([
  'relevance',
  'name-asc',
  'name-desc',
  'recent',
  'styles-desc',
]);

export function parseCatalogSort(
  raw: string | null | undefined,
  fallback: CatalogSort = 'name-asc',
  allowRelevance = false,
): CatalogSort {
  if (!raw || !ALL_SORT_VALUES.has(raw as CatalogSort)) return fallback;
  if (raw === 'relevance' && !allowRelevance) return fallback;
  return raw as CatalogSort;
}

export interface SortableFamily {
  name: string;
  styleCount: number;
  updatedAt: string;
}

export function sortCatalogFamilies<T extends SortableFamily>(items: readonly T[], sort: CatalogSort): T[] {
  if (sort === 'relevance') return [...items];
  const copy = [...items];
  if (sort === 'name-asc') return copy.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === 'name-desc') return copy.sort((a, b) => b.name.localeCompare(a.name));
  if (sort === 'styles-desc') {
    return copy.sort((a, b) => b.styleCount - a.styleCount || a.name.localeCompare(b.name));
  }
  return copy.sort((a, b) => {
    const aTime = Date.parse(a.updatedAt) || 0;
    const bTime = Date.parse(b.updatedAt) || 0;
    return bTime - aTime || a.name.localeCompare(b.name);
  });
}
