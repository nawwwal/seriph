'use client';

import { startTransition, useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useUploadActions } from '@/lib/contexts/UploadContext';
import { clearFamilyDetailNegativeCacheForUser } from '@/lib/cache/familyDetailClient';
import { clearShelfFamilyCache, useInfiniteFamilies } from '@/lib/hooks/useInfiniteFamilies';
import { useShelfMutations } from '@/lib/hooks/useShelfMutations';
import { useSearchIndex } from '@/lib/hooks/useSearchIndex';
import { useMergeSuggestions } from '@/lib/hooks/useMergeSuggestions';
import { sortCatalogFamilies, type CatalogSort } from '@/lib/search/catalogSort';
import { clearSearchIndexCache } from '@/lib/search/searchIndexCache';
import type { SearchIndexItem } from '@/models/search.models';
import type { ShelfFamily } from '@/models/shelf.models';
import { deriveAvailableInitials, filterFamiliesByInitial, type AlphabetInitial, type LetterInitial } from './alphabetFilter';
import { applyShelfFilters, deriveShelfMoods, hasShelfFilters, type ShelfFilterState } from './shelfFilters';
import { buildShelfSliceResetKey } from './shelfSlicePagination';
import { useShelfSlicePagination } from './useShelfSlicePagination';
import {
  DEFAULT_SHELF_URL_STATE,
  getServerShelfUrlSnapshot,
  parseShelfUrlSearch,
  readShelfUrlSearchSnapshot,
  subscribeShelfUrlSearch,
  writeShelfUrlState,
} from './shelfUrlState';
import type { User } from 'firebase/auth';

function indexItemToShelfFamily(item: SearchIndexItem): ShelfFamily {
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

export function useHomeShelfView(user: User) {
  const { onCompleted, openImport } = useUploadActions();
  const shelf = useInfiniteFamilies();
  const searchIndex = useSearchIndex({ enabled: Boolean(user) });
  const urlSearch = useSyncExternalStore(
    subscribeShelfUrlSearch,
    readShelfUrlSearchSnapshot,
    getServerShelfUrlSnapshot,
  );
  const urlState = useMemo(() => parseShelfUrlSearch(urlSearch), [urlSearch]);
  const selectedInitial = urlState.letter;
  const filters = urlState.filters;
  const sort = urlState.sort;
  const merge = useMergeSuggestions(user);

  const refreshShelf = useCallback(async () => {
    clearFamilyDetailNegativeCacheForUser(user.uid);
    clearSearchIndexCache(user.uid);
    await clearShelfFamilyCache(user.uid);
    await shelf.reload();
    void searchIndex.reload();
    merge.reload();
  }, [merge, searchIndex, shelf, user.uid]);
  const mutations = useShelfMutations({ user, refreshShelf });
  useEffect(() => onCompleted(() => { void refreshShelf(); }), [onCompleted, refreshShelf]);

  const initialSource = searchIndex.items.length > 0 ? searchIndex.items : shelf.families;
  const presentInitials = useMemo(() => new Set(deriveAvailableInitials(initialSource)) as Set<LetterInitial>, [initialSource]);
  const activeInitial = selectedInitial !== 'ALL' && !presentInitials.has(selectedInitial) ? 'ALL' : selectedInitial;
  const indexById = useMemo(() => {
    const map = new Map(searchIndex.items.map((item) => [item.id, item]));
    for (const item of searchIndex.items) { map.set(item.slug, item); map.set(item.normalizedName, item); }
    return map;
  }, [searchIndex.items]);

  const hasActiveFilters = activeInitial !== 'ALL' || hasShelfFilters(filters);
  const needsFullPool = (hasActiveFilters || sort !== 'name-asc') && searchIndex.items.length > 0;
  const fullPool = useMemo(() => {
    if (!needsFullPool) return shelf.families;
    const byId = new Map(shelf.families.map((family) => [family.id, family]));
    for (const item of searchIndex.items) {
      const key = item.slug || item.id;
      if (!byId.has(key)) byId.set(key, indexItemToShelfFamily(item));
    }
    return [...byId.values()];
  }, [needsFullPool, searchIndex.items, shelf.families]);

  const visibleFamilies = useMemo(() => {
    const byFilters = applyShelfFilters(fullPool, filters, indexById);
    const byInitial = filterFamiliesByInitial(byFilters, activeInitial);
    return sortCatalogFamilies(byInitial, sort);
  }, [activeInitial, filters, fullPool, indexById, sort]);
  const sliceResetKey = useMemo(
    () => buildShelfSliceResetKey(activeInitial, filters, sort),
    [activeInitial, filters, sort],
  );
  const {
    pagedItems: pagedFamilies,
    hasMoreClient,
    loadMoreClient,
  } = useShelfSlicePagination({
    items: visibleFamilies,
    enabled: needsFullPool,
    resetKey: sliceResetKey,
  });
  const moods = useMemo(() => deriveShelfMoods(searchIndex.items), [searchIndex.items]);

  const updateInitial = useCallback((next: AlphabetInitial) => startTransition(() => {
    writeShelfUrlState({ ...urlState, letter: next });
  }), [urlState]);
  const updateFilters = useCallback((next: ShelfFilterState) => startTransition(() => {
    writeShelfUrlState({ ...urlState, filters: next });
  }), [urlState]);
  const updateSort = useCallback((next: CatalogSort) => startTransition(() => {
    writeShelfUrlState({ ...urlState, sort: next });
  }), [urlState]);
  const resetFilters = useCallback(() => startTransition(() => {
    writeShelfUrlState(DEFAULT_SHELF_URL_STATE);
  }), []);

  const showShelfSkeleton = shelf.isInitialLoading && shelf.families.length === 0;
  return {
    shelf, mutations, mergeSuggestions: merge.suggestions, onDismissSuggestion: merge.dismiss,
    handleAddFonts: openImport, activeInitial, setSelectedInitial: updateInitial, presentInitials,
    filters, setFilters: updateFilters, sort, setSort: updateSort, hasActiveFilters, resetFilters,
    moods, visibleFamilies, pagedFamilies, hasMoreClient, loadMoreClient, needsFullPool,
    showShelfSkeleton, isEmpty: !showShelfSkeleton && shelf.families.length === 0,
    hasBlockingError: Boolean(shelf.error && shelf.families.length === 0),
  };
}
