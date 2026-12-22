import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function loadTs(filePath) {
  const source = readFileSync(filePath, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const mod = { exports: {} };
  new Function('exports', 'module', 'require', outputText)(mod.exports, mod, require);
  return mod.exports;
}

const {
  DEFAULT_CATALOG_PREVIEW_STATE,
  DEFAULT_PREVIEW_SIZE,
  MAX_PREVIEW_TEXT_LENGTH,
  PREVIEW_SIZE_MAX,
  PREVIEW_SIZE_MIN,
  clampPreviewSize,
  parseCatalogPreviewState,
  serializeCatalogPreviewState,
  shouldFocusPreviewOnKey,
} = loadTs(resolve(rootDir, 'lib/catalog/catalogPreviewStorage.ts'));

test('clampPreviewSize bounds values to 20..72 and falls back on non-finite input', () => {
  assert.equal(clampPreviewSize(12), PREVIEW_SIZE_MIN);
  assert.equal(clampPreviewSize(96), PREVIEW_SIZE_MAX);
  assert.equal(clampPreviewSize(44.6), 45);
  assert.equal(clampPreviewSize(Number.NaN), DEFAULT_PREVIEW_SIZE);
});

test('parseCatalogPreviewState handles missing, corrupt, and valid payloads', () => {
  assert.deepEqual(parseCatalogPreviewState(null), DEFAULT_CATALOG_PREVIEW_STATE);
  assert.deepEqual(parseCatalogPreviewState('{not-json'), DEFAULT_CATALOG_PREVIEW_STATE);
  assert.deepEqual(
    parseCatalogPreviewState(JSON.stringify({ previewText: 'Seriph', previewSize: 54, viewMode: 'list' })),
    { previewText: 'Seriph', previewSize: 54, viewMode: 'list' },
  );
  assert.deepEqual(
    parseCatalogPreviewState(JSON.stringify({ previewText: 'x'.repeat(300), previewSize: 999, viewMode: 'spines' })),
    { previewText: 'x'.repeat(MAX_PREVIEW_TEXT_LENGTH), previewSize: PREVIEW_SIZE_MAX, viewMode: 'covers' },
  );
});

test('serializeCatalogPreviewState round-trips normalized state', () => {
  const raw = serializeCatalogPreviewState({ previewText: 'Headline', previewSize: 48, viewMode: 'list' });
  assert.deepEqual(parseCatalogPreviewState(raw), {
    previewText: 'Headline',
    previewSize: 48,
    viewMode: 'list',
  });
});

test('shouldFocusPreviewOnKey matches plain P and ignores editable targets or browser shortcuts', () => {
  assert.equal(shouldFocusPreviewOnKey({ key: 'p', target: { tagName: 'BODY' } }), true);
  assert.equal(shouldFocusPreviewOnKey({ key: 'P', target: { tagName: 'DIV' } }), true);
  assert.equal(shouldFocusPreviewOnKey({ key: 'p', metaKey: true, target: { tagName: 'BODY' } }), false);
  assert.equal(shouldFocusPreviewOnKey({ key: 'p', ctrlKey: true, target: { tagName: 'BODY' } }), false);
  assert.equal(shouldFocusPreviewOnKey({ key: 'l', metaKey: true, target: { tagName: 'BODY' } }), false);
  assert.equal(shouldFocusPreviewOnKey({ key: 'p', target: { tagName: 'INPUT' } }), false);
  assert.equal(shouldFocusPreviewOnKey({ key: 'p', target: { tagName: 'TEXTAREA' } }), false);
  assert.equal(shouldFocusPreviewOnKey({ key: 'p', target: { tagName: 'DIV', isContentEditable: true } }), false);
});
