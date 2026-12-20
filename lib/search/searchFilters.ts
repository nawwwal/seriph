import { isTaxonomyMood } from '@/lib/fontTaxonomy';
import type { SearchFacetOption, SearchFacets, SearchFilters, SearchResultItem, SearchStyleRange } from '@/models/search.models';

export const emptySearchFilters: SearchFilters = { classifications: [], moods: [], styleRanges: [], variable: 'any' };

export const STYLE_RANGE_LABELS: Record<SearchStyleRange, string> = {
  '1': '1 style',
  '2-4': '2-4 styles',
  '5-8': '5-8 styles',
  '9+': '9+ styles',
};

const styleRanges: Record<SearchStyleRange, { label: string; min: number; max: number }> = {
  '1': { label: STYLE_RANGE_LABELS['1'], min: 1, max: 1 },
  '2-4': { label: STYLE_RANGE_LABELS['2-4'], min: 2, max: 4 },
  '5-8': { label: STYLE_RANGE_LABELS['5-8'], min: 5, max: 8 },
  '9+': { label: STYLE_RANGE_LABELS['9+'], min: 9, max: Number.POSITIVE_INFINITY },
};

function inStyleRanges(count: number, ranges: SearchStyleRange[]): boolean {
  return !ranges.length || ranges.some((range) => count >= styleRanges[range].min && count <= styleRanges[range].max);
}

export function hasSearchFilters(filters: SearchFilters): boolean {
  return filters.variable !== 'any' || filters.classifications.length > 0 || filters.moods.length > 0 || filters.styleRanges.length > 0;
}

export function matchesSearchFilters(item: SearchResultItem, filters: SearchFilters): boolean {
  if (filters.variable === 'variable' && !item.isVariable) return false;
  if (filters.variable === 'static' && item.isVariable) return false;
  if (filters.classifications.length && !filters.classifications.includes(item.classification)) return false;
  if (filters.moods.length && !filters.moods.some((mood) => item.moods?.includes(mood))) return false;
  return inStyleRanges(item.styleCount, filters.styleRanges);
}

function countedOptions(counts: Map<string, number>, selected: string[] = [], limit = 10): SearchFacetOption[] {
  const selectedSet = new Set(selected);
  for (const value of selected) if (value && !counts.has(value)) counts.set(value, 0);
  return [...counts.entries()]
    .sort((a, b) => {
      const aSelected = selectedSet.has(a[0]) ? 1 : 0;
      const bSelected = selectedSet.has(b[0]) ? 1 : 0;
      return bSelected - aSelected || b[1] - a[1] || a[0].localeCompare(b[0]);
    })
    .slice(0, Math.max(limit, selected.length))
    .map(([value, count]) => ({ value, label: value, count }));
}

export function buildSearchFacets(items: SearchResultItem[], filters: SearchFilters): SearchFacets {
  const classificationSet = filters.classifications.length ? new Set(filters.classifications) : null;
  const moodSet = filters.moods.length ? new Set(filters.moods) : null;
  const hasStyleFilter = filters.styleRanges.length > 0;
  const classificationCounts = new Map<string, number>();
  const moodCounts = new Map<string, number>();
  const styleCounts: Record<SearchStyleRange, number> = { '1': 0, '2-4': 0, '5-8': 0, '9+': 0 };
  let variableCount = 0;
  let staticCount = 0;

  for (const item of items) {
    const matchesVar = filters.variable === 'any' || (filters.variable === 'variable' ? item.isVariable : !item.isVariable);
    const matchesClass = !classificationSet || classificationSet.has(item.classification);
    const matchesMood = !moodSet || Boolean(item.moods?.some((mood) => moodSet.has(mood)));
    const matchesStyle = !hasStyleFilter || inStyleRanges(item.styleCount, filters.styleRanges);

    if (matchesVar && matchesMood && matchesStyle && item.classification) {
      classificationCounts.set(item.classification, (classificationCounts.get(item.classification) ?? 0) + 1);
    }
    if (matchesVar && matchesClass && matchesStyle && item.moods) {
      for (const mood of item.moods) {
        if (mood && isTaxonomyMood(mood)) moodCounts.set(mood, (moodCounts.get(mood) ?? 0) + 1);
      }
    }
    if (matchesVar && matchesClass && matchesMood) {
      const count = item.styleCount;
      if (count === 1) styleCounts['1'] += 1;
      else if (count >= 2 && count <= 4) styleCounts['2-4'] += 1;
      else if (count >= 5 && count <= 8) styleCounts['5-8'] += 1;
      else if (count >= 9) styleCounts['9+'] += 1;
    }
    if (matchesClass && matchesMood && matchesStyle) {
      if (item.isVariable) variableCount += 1;
      else staticCount += 1;
    }
  }

  return {
    classifications: countedOptions(classificationCounts, filters.classifications, 8),
    moods: countedOptions(moodCounts, filters.moods, 12),
    styleRanges: (Object.entries(styleRanges) as Array<[SearchStyleRange, { label: string }]>).map(([value, range]) => ({
      value,
      label: range.label,
      count: styleCounts[value],
    })),
    variable: [
      { value: 'variable', label: 'Variable', count: variableCount },
      { value: 'static', label: 'Static', count: staticCount },
    ],
  };
}

export function filterSearchResults<T extends SearchResultItem>(items: T[], filters: SearchFilters): T[] {
  return hasSearchFilters(filters) ? items.filter((item) => matchesSearchFilters(item, filters)) : items;
}
