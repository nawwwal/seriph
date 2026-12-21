'use client';

import { startTransition } from 'react';
import { useRouter } from 'next/navigation';
import CatalogPreviewBar from '@/components/catalog/CatalogPreviewBar';
import { CatalogSortSelect } from '@/components/filters/CatalogSortSelect';
import { FilterBar, type ActiveFilterPill } from '@/components/filters/FilterPrimitives';
import AppShell from '@/components/layout/AppShell';
import SearchFilterPanel from '@/components/search/SearchFilterPanel';
import SearchResultCard from '@/components/search/SearchResultCard';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/TextInput';
import { useCatalogPreview } from '@/lib/contexts/CatalogPreviewContext';
import { useFontSearch } from '@/lib/hooks/useFontSearch';
import { SEARCH_SORT_OPTIONS, type CatalogSort } from '@/lib/search/catalogSort';
import { emptySearchFilters, STYLE_RANGE_LABELS } from '@/lib/search/searchFilters';
import { searchHref } from '@/lib/search/searchFilterUrl';
import { notifySearchQueryChange } from '@/lib/search/searchRouteEvents';
import type { SearchFilters } from '@/models/search.models';

export default function SearchWorkspace() {
  const router = useRouter();
  const { viewMode } = useCatalogPreview();
  const {
    q,
    urlQuery,
    filters,
    sort,
    facets,
    resultCount,
    hasMore,
    setQ,
    setFilters,
    setSort,
    showMore,
    results,
    loading,
    refining,
    resultPresentation,
    error,
    semanticError,
  } = useFontSearch();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = q.trim();
    notifySearchQueryChange(trimmed);
    router.push(searchHref(trimmed, filters, sort));
  }

  function onFiltersChange(next: SearchFilters) {
    startTransition(() => {
      setFilters(next);
      router.replace(searchHref(urlQuery, next, sort));
    });
  }

  function onSortChange(next: CatalogSort) {
    startTransition(() => {
      setSort(next);
      router.replace(searchHref(urlQuery, filters, next));
    });
  }

  const activePills: ActiveFilterPill[] = [
    ...filters.classifications.map((c) => ({ key: `c:${c}`, label: c, onRemove: () => onFiltersChange({ ...filters, classifications: filters.classifications.filter((x) => x !== c) }) })),
    ...(filters.variable !== 'any' ? [{ key: `v:${filters.variable}`, label: filters.variable, onRemove: () => onFiltersChange({ ...filters, variable: 'any' }) }] : []),
    ...filters.styleRanges.map((s) => ({ key: `s:${s}`, label: STYLE_RANGE_LABELS[s], onRemove: () => onFiltersChange({ ...filters, styleRanges: filters.styleRanges.filter((x) => x !== s) }) })),
    ...filters.moods.map((m) => ({ key: `m:${m}`, label: m, onRemove: () => onFiltersChange({ ...filters, moods: filters.moods.filter((x) => x !== m) }) })),
  ];

  return (
    <AppShell sidebar={<nav aria-label="Search filters" className="h-full min-w-0 w-full max-w-full overflow-x-hidden overflow-y-auto"><SearchFilterPanel filters={filters} facets={facets} onChange={onFiltersChange} /></nav>}>
      <main className="@container h-full min-h-0 w-full overflow-auto px-5 py-6 sm:px-6 md:px-8 md:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <form onSubmit={onSubmit} className="flex min-w-0 flex-1 max-w-3xl items-center gap-2">
            <TextInput
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by mood, intent, or name…"
              aria-label="Search fonts by mood, intent, or name"
              size="search"
            />
            <Button type="submit" disabled={loading} size="mdText" tone="solid" className="h-10">{loading ? '…' : refining ? 'Refining' : 'Search'}</Button>
          </form>
          <div className="w-44 shrink-0">
            <CatalogSortSelect
              value={sort}
              options={q.trim() ? SEARCH_SORT_OPTIONS : SEARCH_SORT_OPTIONS.filter((o) => o.value !== 'relevance')}
              onChange={onSortChange}
              triggerClassName="h-10"
            />
          </div>
        </div>
        <FilterBar.ActivePills pills={activePills} onReset={() => onFiltersChange(emptySearchFilters)} />
        <CatalogPreviewBar className="mt-4" />
        {error && results.length === 0 && <p className="mt-4 text-sm text-[var(--danger)]">{error}</p>}
        {semanticError && results.length > 0 && (
          <p className="mt-3 text-xs font-bold uppercase opacity-65">Showing exact matches · AI ranking unavailable</p>
        )}
        <p className="mt-5 text-xs uppercase tracking-wide opacity-60">
          {resultPresentation === 'suggestions' ? 'Related' : `${results.length < resultCount ? `${results.length} of ` : ''}${resultCount}`}{refining ? ' · refining' : ''}
        </p>
        <div
          className={
            viewMode === 'list'
              ? 'mt-4 flex flex-col gap-3'
              : 'mt-4 grid grid-cols-1 grid-poster-gap auto-rows-fr content-start @min-[34rem]:grid-cols-2 @min-[54rem]:grid-cols-3 @min-[74rem]:grid-cols-4'
          }
        >
          {results.map((r) => <SearchResultCard key={r.slug || r.id} r={r} mode={viewMode} />)}
        </div>
        {hasMore && (
          <div className="mt-6 flex justify-center">
            <Button onClick={showMore} size="mdText">Show more ({resultCount - results.length} left)</Button>
          </div>
        )}
        {results.length === 0 && !loading && !refining && <p className="mt-6 text-sm opacity-60">No matches</p>}
      </main>
    </AppShell>
  );
}
