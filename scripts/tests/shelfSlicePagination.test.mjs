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
  const source = readFileSync(full, 'utf8');
  const { outputText } = ts.transpileModule(source, {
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

const {
  CLIENT_SHELF_PAGE_SIZE,
  advanceShelfSliceCount,
  buildShelfSliceResetKey,
  computeShelfSliceState,
} = loadTs(resolve(rootDir, 'components/home/shelfSlicePagination.ts'));

const emptyFilters = { builds: [], classifications: [], moods: [] };

test('computeShelfSliceState bounds initial slice to page size and reports hasMoreClient', () => {
  const families = Array.from({ length: 500 }, (_, index) => ({ id: `family-${index}` }));
  const initial = computeShelfSliceState(families, true, CLIENT_SHELF_PAGE_SIZE);

  assert.equal(initial.pagedItems.length, CLIENT_SHELF_PAGE_SIZE);
  assert.equal(initial.pagedItems[0].id, 'family-0');
  assert.equal(initial.pagedItems.at(-1).id, `family-${CLIENT_SHELF_PAGE_SIZE - 1}`);
  assert.equal(initial.hasMoreClient, true);
});

test('advanceShelfSliceCount increments by page size and exhausts hasMoreClient at the end', () => {
  const families = Array.from({ length: 120 }, (_, index) => ({ id: `family-${index}` }));
  let visibleCount = CLIENT_SHELF_PAGE_SIZE;

  const page1 = computeShelfSliceState(families, true, visibleCount);
  assert.equal(page1.pagedItems.length, 48);
  assert.equal(page1.hasMoreClient, true);

  visibleCount = advanceShelfSliceCount(visibleCount, families.length);
  const page2 = computeShelfSliceState(families, true, visibleCount);
  assert.equal(page2.pagedItems.length, 96);
  assert.equal(page2.hasMoreClient, true);

  visibleCount = advanceShelfSliceCount(visibleCount, families.length);
  const page3 = computeShelfSliceState(families, true, visibleCount);
  assert.equal(page3.pagedItems.length, 120);
  assert.equal(page3.hasMoreClient, false);

  const stable = advanceShelfSliceCount(visibleCount, families.length);
  assert.equal(stable, 120);
});

test('computeShelfSliceState passes items through unchanged when client pagination is disabled', () => {
  const families = Array.from({ length: 120 }, (_, index) => ({ id: `family-${index}` }));
  const state = computeShelfSliceState(families, false, CLIENT_SHELF_PAGE_SIZE);

  assert.equal(state.pagedItems, families);
  assert.equal(state.hasMoreClient, false);
});

test('buildShelfSliceResetKey changes on initial, filter, or sort updates', () => {
  const base = buildShelfSliceResetKey('ALL', emptyFilters, 'name-asc');
  const sorted = buildShelfSliceResetKey('ALL', emptyFilters, 'recent');
  const byLetter = buildShelfSliceResetKey('S', emptyFilters, 'name-asc');
  const byClassification = buildShelfSliceResetKey(
    'ALL',
    { ...emptyFilters, classifications: ['Sans Serif'] },
    'name-asc',
  );
  const byBuild = buildShelfSliceResetKey('ALL', { ...emptyFilters, builds: ['variable'] }, 'name-asc');
  const byMood = buildShelfSliceResetKey('ALL', { ...emptyFilters, moods: ['editorial'] }, 'name-asc');

  assert.notEqual(sorted, base);
  assert.notEqual(byLetter, base);
  assert.notEqual(byClassification, base);
  assert.notEqual(byBuild, base);
  assert.notEqual(byMood, base);
  assert.equal(buildShelfSliceResetKey('ALL', emptyFilters, 'name-asc'), base);
});
