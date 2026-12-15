import { parseCatalogSort, type CatalogSort } from '@/lib/search/catalogSort';
import {
  LETTER_INITIALS,
  type AlphabetInitial,
  type LetterInitial,
} from './alphabetFilter';
import {
  emptyShelfFilters,
  type ShelfBuildFilter,
  type ShelfFilterState,
} from './shelfFilters';

export interface ShelfUrlState {
  letter: AlphabetInitial;
  filters: ShelfFilterState;
  sort: CatalogSort;
}

const DEFAULT_SHELF_URL_STATE: ShelfUrlState = {
  letter: 'ALL',
  filters: emptyShelfFilters,
  sort: 'name-asc',
};

const LETTER_SET = new Set<string>(LETTER_INITIALS);
const BUILD_SET = new Set<ShelfBuildFilter>(['variable', 'static']);
const SHELF_URL_EVENT = 'seriph:shelf-url';

function splitCsv(raw: string | null): string[] {
  if (!raw) return [];
  return [...new Set(raw.split(',').map((item) => item.trim()).filter(Boolean))];
}

export function parseShelfUrlSearch(search: string): ShelfUrlState {
  const params = new URLSearchParams(search);
  const rawLetter = params.get('letter')?.trim().toUpperCase() ?? '';
  const letter: AlphabetInitial = LETTER_SET.has(rawLetter) ? (rawLetter as LetterInitial) : 'ALL';
  const classifications = splitCsv(params.get('voice'));
  const builds = splitCsv(params.get('build')).filter((b): b is ShelfBuildFilter =>
    BUILD_SET.has(b as ShelfBuildFilter),
  );
  const moods = splitCsv(params.get('mood'));
  const sort = parseCatalogSort(params.get('sort'), 'name-asc', false);
  return { letter, filters: { classifications, builds, moods }, sort };
}

export function buildShelfUrlSearch(state: ShelfUrlState): string {
  const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
  for (const key of ['letter', 'voice', 'build', 'mood', 'sort']) params.delete(key);
  if (state.letter !== 'ALL') params.set('letter', state.letter);
  if (state.filters.classifications.length) params.set('voice', state.filters.classifications.join(','));
  if (state.filters.builds.length) params.set('build', state.filters.builds.join(','));
  if (state.filters.moods.length) params.set('mood', state.filters.moods.join(','));
  if (state.sort !== 'name-asc') params.set('sort', state.sort);
  const text = params.toString();
  return text ? `?${text}` : '';
}

export function readShelfUrlSearchSnapshot(): string {
  return typeof window === 'undefined' ? '' : window.location.search;
}

export function getServerShelfUrlSnapshot(): string {
  return '';
}

export function subscribeShelfUrlSearch(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('popstate', callback);
  window.addEventListener(SHELF_URL_EVENT, callback);
  return () => {
    window.removeEventListener('popstate', callback);
    window.removeEventListener(SHELF_URL_EVENT, callback);
  };
}

export function writeShelfUrlState(next: ShelfUrlState): void {
  if (typeof window === 'undefined') return;
  const search = buildShelfUrlSearch(next);
  const nextUrl = `${window.location.pathname}${search}${window.location.hash}`;
  window.history.replaceState(window.history.state, '', nextUrl);
  window.dispatchEvent(new Event(SHELF_URL_EVENT));
}

export { DEFAULT_SHELF_URL_STATE };
