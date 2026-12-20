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

const { quoteCssFontFamily } = loadTs(resolve(rootDir, 'lib/utils/cssFont.ts'));
const { rankLocalSearch } = loadTs(resolve(rootDir, 'lib/search/localSearch.ts'));
const { importStatus, currentImportPercent } = loadTs(resolve(rootDir, 'lib/imports/importStatus.ts'));
const { importReasonCopy } = loadTs(resolve(rootDir, 'lib/imports/importCopy.ts'));
const { uploadTrayPresentation } = loadTs(resolve(rootDir, 'components/upload/uploadTrayPresentation.ts'));

test('quoteCssFontFamily escapes quotes, backslashes, and control characters', () => {
  assert.equal(quoteCssFontFamily("Inter's \\ Mono\n"), "'Inter\\'s \\\\ Mono'");
});

test('rankLocalSearch prevents "serif" queries from matching Sans Serif fonts', () => {
  const items = [
    {
      id: '1', slug: 'ginto', name: 'Ginto', normalizedName: 'ginto', classification: 'Sans Serif',
      styleCount: 4, isVariable: false, updatedAt: '', searchText: 'Ginto Sans Serif',
      searchPrimaryText: 'Ginto Sans Serif', searchSecondaryText: '', searchTokens: ['ginto', 'sans', 'serif'], source: 'local',
    },
    {
      id: '2', slug: 'caslon', name: 'Caslon', normalizedName: 'caslon', classification: 'Serif',
      styleCount: 2, isVariable: false, updatedAt: '', searchText: 'Caslon Editorial Serif',
      searchPrimaryText: 'Caslon Serif', searchSecondaryText: '', searchTokens: ['caslon', 'serif', 'editorial'], source: 'local',
    },
  ];
  const results = rankLocalSearch(items, 'serif', 10);
  assert.deepEqual(results.map((r) => r.slug), ['caslon']);
});

test('importStatus stays active until succeeded and computes application progress', () => {
  const active = {
    batchId: 'b1', ownerId: 'u1', label: 'Browser import', expectedSourceCount: 19, outcome: 'active',
    counters: { sources: 19, discoveredItems: 19, fonts: 19, families: 3, duplicates: 0, review: 0, warnings: 0, failures: 0 },
    phases: { application: { state: 'applying', total: 19, completed: 10, applied: 3, review: 7, failed: 0 } },
    createdAt: 1, updatedAt: 2,
  };
  assert.equal(importStatus(active, false), 'Adding fonts');
  assert.equal(currentImportPercent(active), 64);
  const done = { ...active, outcome: 'succeeded' };
  assert.equal(importStatus(done, false), 'Added');
  assert.equal(currentImportPercent(done), 100);
});

test('importReasonCopy and uploadTrayPresentation use plain human language', () => {
  assert.equal(importReasonCopy('invalid_plan'), 'Could not verify this family');
  assert.equal(importReasonCopy('some_internal_enum_code'), 'Could not be added');
  const batch = {
    batchId: 'b1', ownerId: 'u1', label: 'Browser import', expectedSourceCount: 19, outcome: 'needs_review',
    counters: { sources: 19, discoveredItems: 19, fonts: 19, families: 3, duplicates: 0, review: 16, warnings: 0, failures: 0 },
    phases: { application: { state: 'partial', total: 19, completed: 19, applied: 3, review: 16, failed: 0 } },
    createdAt: 1, updatedAt: 2,
  };
  const view = uploadTrayPresentation({ batch, families: [], sources: [], status: 'Import issue' });
  assert.equal(view.triggerLabel, '16 issues');
  assert.equal(view.detail, "3 added · 16 couldn't be added");
});
