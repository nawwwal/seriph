import { sortCatalogFamilies, type CatalogSort } from '@/lib/search/catalogSort';
import { mergeSearchResults, rankLocalSearch } from '@/lib/search/localSearch';
import { buildSearchFacets, filterSearchResults } from '@/lib/search/searchFilters';
import type { SearchFacets, SearchFilters, SearchIndexItem, SearchResultItem } from '@/models/search.models';

export type SearchResultPresentation = 'matches' | 'suggestions';

export interface LocalSearchView {
  facets: SearchFacets;
  resultCount: number;
  results: SearchResultItem[];
}

interface SearchRefinementStateInput {
  query: string;
  localView: LocalSearchView;
  semanticResults: SearchResultItem[];
  isRefining: boolean;
  hasCurrentSemanticResult: boolean;
  sort: CatalogSort;
  limit: number;
}

export interface SearchRefinementState {
  results: SearchResultItem[];
  totalCount: number;
  isRefining: boolean;
  resultPresentation: SearchResultPresentation;
}

function asLocalResult(item: SearchIndexItem): SearchResultItem {
  return { ...item, source: 'local' };
}

export function buildLocalSearchView(
  items: SearchIndexItem[],
  query: string,
  filters: SearchFilters,
  limit = 24,
  sort: CatalogSort = 'relevance',
): LocalSearchView {
  const hasQuery = query.trim().length > 0;
  if (hasQuery) {
    const candidates = rankLocalSearch(items, query, Number.POSITIVE_INFINITY);
    const filtered = filterSearchResults(candidates, filters);
    const ordered = sort === 'relevance' ? filtered : sortCatalogFamilies(filtered, sort);
    return { facets: buildSearchFacets(candidates, filters), resultCount: ordered.length, results: ordered.slice(0, limit) };
  }
  const filtered = filterSearchResults(items, filters);
  const ordered = sortCatalogFamilies(filtered, sort === 'relevance' ? 'name-asc' : sort);
  return { facets: buildSearchFacets(items, filters), resultCount: ordered.length, results: ordered.slice(0, limit).map(asLocalResult) };
}

export function buildSearchRefinementState({
  query,
  localView,
  semanticResults,
  isRefining,
  hasCurrentSemanticResult,
  sort,
  limit,
}: SearchRefinementStateInput): SearchRefinementState {
  const canUseSemanticResults = query.trim().length > 0 && hasCurrentSemanticResult && !isRefining;
  const merged = canUseSemanticResults
    ? mergeSearchResults(semanticResults, localView.results, Number.POSITIVE_INFINITY)
    : localView.results;
  const ordered = sort === 'relevance' ? merged : sortCatalogFamilies(merged, sort);
  const totalCount = Math.max(localView.resultCount, ordered.length);
  const resultPresentation: SearchResultPresentation = localView.resultCount === 0 && ordered.length > 0 ? 'suggestions' : 'matches';
  return { results: ordered.slice(0, limit), totalCount, isRefining, resultPresentation };
}
