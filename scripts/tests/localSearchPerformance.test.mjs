import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const cache = new Map();

function loadTs(filePath) {
  const full = filePath.endsWith('.ts') ? filePath : `${filePath}.ts`;
  if (cache.has(full)) return cache.get(full);
  const { outputText } = ts.transpileModule(readFileSync(full, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const mod = { exports: {} };
  cache.set(full, mod.exports);
  const customRequire = (spec) => {
    if (spec.startsWith('@/')) return loadTs(resolve(rootDir, spec.slice(2)));
    if (spec.startsWith('.')) return loadTs(resolve(dirname(full), spec));
    return require(spec);
  };
  new Function('exports', 'module', 'require', outputText)(mod.exports, mod, customRequire);
  cache.set(full, mod.exports);
  return mod.exports;
}

const { rankLocalSearch } = loadTs(resolve(rootDir, 'lib/search/localSearch.ts'));
const { buildSearchFacets, emptySearchFilters, matchesSearchFilters, STYLE_RANGE_LABELS } = loadTs(resolve(rootDir, 'lib/search/searchFilters.ts'));
const { buildLocalSearchView, buildSearchRefinementState } = loadTs(resolve(rootDir, 'lib/search/searchView.ts'));
const { isTaxonomyMood } = loadTs(resolve(rootDir, 'lib/fontTaxonomy.ts'));

function makeItem(id, name, overrides = {}) {
  const classification = overrides.classification ?? 'Serif';
  const moods = overrides.moods ?? ['classic'];
  const slug = overrides.slug ?? name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const searchText = overrides.searchText ?? `${name} ${classification} ${moods.join(' ')}`;
  return {
    id: String(id), slug, name, normalizedName: name.toLowerCase(), category: classification,
    classification, moods, styleCount: overrides.styleCount ?? 4, isVariable: overrides.isVariable ?? false,
    updatedAt: '2026-01-01T00:00:00Z', searchText, searchPrimaryText: searchText, searchSecondaryText: '',
    searchTokens: searchText.toLowerCase().split(/\s+/), source: 'local', ...overrides,
  };
}

function referenceFacets(items, filters) {
  const ranges = { '1': [1, 1], '2-4': [2, 4], '5-8': [5, 8], '9+': [9, Number.POSITIVE_INFINITY] };
  const countOpts = (values, selected, limit) => {
    const map = new Map();
    for (const v of values) if (v) map.set(v, (map.get(v) ?? 0) + 1);
    for (const v of selected) if (v && !map.has(v)) map.set(v, 0);
    return [...map.entries()]
      .sort((a, b) => (selected.includes(b[0]) ? 1 : 0) - (selected.includes(a[0]) ? 1 : 0) || b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, Math.max(limit, selected.length))
      .map(([value, count]) => ({ value, label: value, count }));
  };
  const clsBase = items.filter((i) => matchesSearchFilters(i, { ...filters, classifications: [] }));
  const moodBase = items.filter((i) => matchesSearchFilters(i, { ...filters, moods: [] }));
  const styleBase = items.filter((i) => matchesSearchFilters(i, { ...filters, styleRanges: [] }));
  const varBase = items.filter((i) => matchesSearchFilters(i, { ...filters, variable: 'any' }));
  return {
    classifications: countOpts(clsBase.map((i) => i.classification), filters.classifications, 8),
    moods: countOpts(moodBase.flatMap((i) => i.moods ?? []).filter(isTaxonomyMood), filters.moods, 12),
    styleRanges: Object.entries(ranges).map(([value, [min, max]]) => ({
      value, label: STYLE_RANGE_LABELS[value], count: styleBase.filter((i) => i.styleCount >= min && i.styleCount <= max).length,
    })),
    variable: [
      { value: 'variable', label: 'Variable', count: varBase.filter((i) => i.isVariable).length },
      { value: 'static', label: 'Static', count: varBase.filter((i) => !i.isVariable).length },
    ],
  };
}

test('rankLocalSearch skips fuzzy scoring at Infinity limit when 24+ lexical matches exist', () => {
  const lexical = Array.from({ length: 26 }, (_, i) => makeItem(i, `Garamond ${String(i).padStart(2, '0')}`));
  const fuzzyOnly = makeItem('fuzzy', 'Garamnd', { slug: 'garamnd' });
  const results = rankLocalSearch([...lexical, fuzzyOnly], 'garamond', Number.POSITIVE_INFINITY);
  assert.equal(results.length, 26);
  assert.equal(results.some((r) => r.slug === 'garamnd'), false);
  assert.deepEqual(results.map((r) => r.name), lexical.map((i) => i.name));
});

test('rankLocalSearch rescues typo queries when < 24 lexical matches exist and respects strict serif rule', () => {
  const items = [
    makeItem('1', 'Garamond', { classification: 'Serif' }),
    makeItem('2', 'Garamond Sans', { classification: 'Sans Serif' }),
    makeItem('3', 'Baskerville', { classification: 'Serif' }),
  ];
  const typoResults = rankLocalSearch(items, 'garamnd', Number.POSITIVE_INFINITY);
  assert.ok(typoResults.some((r) => r.slug === 'garamond'));
  const strictSerif = rankLocalSearch(items, 'garamnd serif', Number.POSITIVE_INFINITY);
  assert.equal(strictSerif.some((r) => r.classification === 'Sans Serif'), false);
});

test('single-pass buildSearchFacets matches reference across empty, single, combined, and zero-match selected filters', () => {
  const items = [
    makeItem('1', 'Alpha', { classification: 'Serif', moods: ['classic', 'warm', 'not-a-mood'], styleCount: 1, isVariable: true }),
    makeItem('2', 'Beta', { classification: 'Sans Serif', moods: ['neutral', 'technical'], styleCount: 3, isVariable: false }),
    makeItem('3', 'Gamma', { classification: 'Display', moods: ['playful', 'warm'], styleCount: 6, isVariable: true }),
    makeItem('4', 'Delta', { classification: 'Monospace', moods: ['technical', 'minimalist'], styleCount: 12, isVariable: false }),
    makeItem('5', 'ZeroStyles', { classification: 'Serif', moods: undefined, styleCount: 0, isVariable: false }),
  ];
  const filterCases = [
    emptySearchFilters,
    { classifications: ['Serif'], moods: [], styleRanges: [], variable: 'any' },
    { classifications: ['Serif'], moods: ['warm'], styleRanges: ['1', '5-8'], variable: 'variable' },
    { classifications: ['Script'], moods: ['futuristic'], styleRanges: ['9+'], variable: 'static' },
  ];
  for (const filters of filterCases) {
    assert.deepEqual(buildSearchFacets(items, filters), referenceFacets(items, filters));
  }
  const zeroMatch = buildSearchFacets(items, { classifications: ['Script'], moods: ['futuristic'], styleRanges: [], variable: 'any' });
  assert.deepEqual(zeroMatch.classifications[0], { value: 'Script', label: 'Script', count: 0 });
  assert.deepEqual(zeroMatch.moods[0], { value: 'futuristic', label: 'futuristic', count: 0 });
});

test('buildLocalSearchView returns full list at Infinity limit and buildSearchRefinementState slices pagination', () => {
  const items = Array.from({ length: 30 }, (_, i) => makeItem(i, `Caslon ${String(i).padStart(2, '0')}`));
  const fullView = buildLocalSearchView(items, 'caslon', emptySearchFilters, Number.POSITIVE_INFINITY, 'relevance');
  assert.equal(fullView.resultCount, 30);
  assert.equal(fullView.results.length, 30);
  const page1 = buildSearchRefinementState({
    query: 'caslon', localView: fullView, semanticResults: [], isRefining: false,
    hasCurrentSemanticResult: false, sort: 'relevance', limit: 24,
  });
  const page2 = buildSearchRefinementState({
    query: 'caslon', localView: fullView, semanticResults: [], isRefining: false,
    hasCurrentSemanticResult: false, sort: 'relevance', limit: 48,
  });
  assert.equal(page1.results.length, 24);
  assert.equal(page1.totalCount, 30);
  assert.equal(page2.results.length, 30);
});
