'use client';

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/contexts/AuthContext';
import { useSearchIndex } from '@/lib/hooks/useSearchIndex';
import { useSemanticFontSearch } from '@/lib/hooks/useSemanticFontSearch';
import type { CatalogSort } from '@/lib/search/catalogSort';
import { parseSearchFilters, parseSearchSort, sameSearchFilters, searchFiltersKey } from '@/lib/search/searchFilterUrl';
import { filterSearchResults } from '@/lib/search/searchFilters';
import { searchErrorForDisplay } from '@/lib/search/searchAvailability';
import { notifySearchQueryChange, queryFromSearchEvent, searchQueryChangedEvent } from '@/lib/search/searchRouteEvents';
import { buildLocalSearchView, buildSearchRefinementState } from '@/lib/search/searchView';
import type { SearchFilters } from '@/models/search.models';

export const SEARCH_PAGE_STEP = 24;

export function useFontSearch() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const urlQuery = searchParams.get('q') ?? '';
  const urlFilters = useMemo(() => parseSearchFilters(new URLSearchParams(searchParams.toString())), [searchParams]);
  const urlSort = useMemo(() => parseSearchSort(new URLSearchParams(searchParams.toString()), Boolean(urlQuery.trim())), [searchParams, urlQuery]);
  const urlKey = `${urlQuery}::${searchFiltersKey(urlFilters)}::${urlSort}`;
  const userId = user?.uid ?? null;
  const [draft, setDraft] = useState<{ urlKey: string; q: string; filters: SearchFilters; sort: CatalogSort; limit: number } | null>(null);
  const q = draft?.urlKey === urlKey ? draft.q : urlQuery;
  const filters = draft?.urlKey === urlKey ? draft.filters : urlFilters;
  const sort = draft?.urlKey === urlKey ? draft.sort : urlSort;
  const limit = draft?.urlKey === urlKey ? draft.limit : SEARCH_PAGE_STEP;
  const filtersKey = searchFiltersKey(filters);
  const routeSyncFrame = useRef<number | null>(null);
  const routeSyncQuery = useRef(urlQuery);
  const searchIndex = useSearchIndex({ enabled: Boolean(user) });
  const liveQuery = q.trim();
  const searchQuery = useDeferredValue(liveQuery);
  const searchState = useSemanticFontSearch(searchQuery, user ?? null, filters, searchIndex.libraryRevision, searchQuery === urlQuery.trim());

  useEffect(() => {
    const syncFromSearchEvent = (event: Event) => {
      const nextQ = queryFromSearchEvent(event);
      if (nextQ === null) return;
      setDraft((cur) => ({ urlKey, q: nextQ, filters: cur?.urlKey === urlKey ? cur.filters : urlFilters, sort: cur?.urlKey === urlKey ? cur.sort : urlSort, limit: SEARCH_PAGE_STEP }));
    };
    window.addEventListener(searchQueryChangedEvent, syncFromSearchEvent);
    return () => window.removeEventListener(searchQueryChangedEvent, syncFromSearchEvent);
  }, [urlKey, urlFilters, urlSort]);

  useEffect(() => () => {
    if (routeSyncFrame.current !== null) window.cancelAnimationFrame(routeSyncFrame.current);
  }, []);

  const scheduleRouteSync = useCallback((query: string) => {
    routeSyncQuery.current = query;
    if (routeSyncFrame.current !== null || typeof window === 'undefined') return;
    routeSyncFrame.current = window.requestAnimationFrame(() => {
      routeSyncFrame.current = null;
      notifySearchQueryChange(routeSyncQuery.current);
    });
  }, []);

  const localView = useMemo(
    () => buildLocalSearchView(searchIndex.items, searchQuery, filters, Number.POSITIVE_INFINITY, sort),
    [filters, searchIndex.items, searchQuery, sort],
  );
  const hasCurrentSearchState = searchQuery === liveQuery
    && searchState?.query === searchQuery
    && searchState.userId === userId
    && searchState.filtersKey === filtersKey
    && searchState.libraryRevision === searchIndex.libraryRevision;
  const semanticResults = hasCurrentSearchState ? filterSearchResults(searchState.results, filters) : [];
  const refining = Boolean(searchQuery && hasCurrentSearchState && searchState?.loading);
  const semanticError = hasCurrentSearchState && !searchState?.loading ? searchState?.error ?? null : null;
  const { results, totalCount, isRefining, resultPresentation } = buildSearchRefinementState({
    query: liveQuery,
    localView,
    semanticResults,
    isRefining: refining,
    hasCurrentSemanticResult: Boolean(hasCurrentSearchState),
    sort,
    limit,
  });
  const loading = Boolean(searchIndex.isLoading && results.length === 0);
  const error = searchErrorForDisplay({ hasResults: results.length > 0, indexError: searchIndex.error, indexLoading: searchIndex.isLoading });
  const setQ = (nextQ: string) => {
    setDraft({ urlKey, q: nextQ, filters, sort, limit: SEARCH_PAGE_STEP });
    scheduleRouteSync(nextQ);
  };
  const setFilters = (nextFilters: SearchFilters) => {
    if (sameSearchFilters(filters, nextFilters)) return;
    setDraft({ urlKey, q, filters: nextFilters, sort, limit: SEARCH_PAGE_STEP });
  };
  const setSort = (nextSort: CatalogSort) => {
    setDraft({ urlKey, q, filters, sort: nextSort, limit: SEARCH_PAGE_STEP });
  };
  const showMore = () => {
    setDraft({ urlKey, q, filters, sort, limit: limit + SEARCH_PAGE_STEP });
  };

  return {
    q,
    urlQuery,
    filters,
    sort,
    facets: localView.facets,
    resultCount: totalCount,
    hasMore: results.length < totalCount,
    setQ,
    setFilters,
    setSort,
    showMore,
    results,
    loading,
    refining: isRefining,
    resultPresentation,
    error,
    semanticError,
  };
}
