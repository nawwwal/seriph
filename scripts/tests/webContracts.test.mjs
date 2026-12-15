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
