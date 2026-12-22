import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const rootDir = process.cwd();
const moduleCache = new Map();

function loadTs(relPath) {
  const full = path.resolve(rootDir, relPath.endsWith('.ts') ? relPath : `${relPath}.ts`);
  if (moduleCache.has(full)) return moduleCache.get(full);
  const { outputText } = ts.transpileModule(fs.readFileSync(full, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const mod = { exports: {} };
  moduleCache.set(full, mod.exports);
  const localRequire = (spec) => (spec.startsWith('.') ? loadTs(path.relative(rootDir, path.resolve(path.dirname(full), spec))) : require(spec));
  new Function('require', 'module', 'exports', outputText)(localRequire, mod, mod.exports);
  return mod.exports;
}

const { createFontBufferLruCache } = loadTs('lib/fonts/fontBufferLruCache.ts');
const { clearAuthenticatedFontCache, fetchAuthenticatedFontBuffer, loadAuthenticatedFontFace } = loadTs('lib/fonts/authenticatedFontLoader.ts');
const { bufferCache } = loadTs('lib/fonts/authenticatedFontCache.ts');

test('createFontBufferLruCache bounds entries and bytes with LRU eviction', () => {
  const cache = createFontBufferLruCache({ maxEntries: 3, maxBytes: 10 });
  cache.set('a', new ArrayBuffer(4));
  cache.set('b', new ArrayBuffer(4));
  assert.equal(cache.size, 2);
  assert.equal(cache.totalBytes, 8);

  // Touch 'a' so 'b' becomes least recently used.
  assert.equal(cache.get('a')?.byteLength, 4);
  cache.set('c', new ArrayBuffer(4));
  assert.equal(cache.has('b'), false, 'least recently used entry should be evicted for byte cap');
  assert.equal(cache.has('a'), true);
  assert.equal(cache.has('c'), true);
  assert.equal(cache.totalBytes, 8);

  // Entry count eviction.
  cache.set('d', new ArrayBuffer(1));
  cache.set('e', new ArrayBuffer(1));
  assert.equal(cache.size, 3);
  assert.equal(cache.has('a'), false);
  assert.ok(cache.totalBytes <= 10);

  // Oversized single entry is not cached and does not wipe existing cache.
  cache.set('huge', new ArrayBuffer(100));
  assert.equal(cache.has('huge'), false);
  assert.equal(cache.size, 3);
});

test('browsing beyond bufferCache LRU cap evicts old buffers while keeping registered FontFaces', async (t) => {
  const originalFetch = globalThis.fetch;
  const originalDocument = globalThis.document;
  const originalFontFace = globalThis.FontFace;
  t.after(() => {
    globalThis.fetch = originalFetch;
    globalThis.document = originalDocument;
    globalThis.FontFace = originalFontFace;
    clearAuthenticatedFontCache();
  });

  const registeredFaces = new Set();
  globalThis.document = {
    fonts: {
      add: (face) => registeredFaces.add(face),
      delete: (face) => registeredFaces.delete(face),
    },
  };
  globalThis.FontFace = class FakeFontFace {
    constructor(family) {
      this.family = family;
    }
    async load() {
      return this;
    }
  };

  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    return new Response(new Uint8Array(1024), { status: 200 });
  };

  const total = bufferCache.maxEntries + 10;
  for (let i = 0; i < total; i += 1) {
    const face = await loadAuthenticatedFontFace({
      uid: 'u1',
      getIdToken: async () => 'tok',
      descriptor: {
        familyName: `Fam${i}`,
        url: `https://seriph.web.app/s/u1/fam-${i}/v1/reg.woff2`,
        weight: '400',
        style: 'normal',
      },
    });
    assert.ok(face);
  }

  assert.equal(bufferCache.size, bufferCache.maxEntries);
  assert.ok(bufferCache.totalBytes <= bufferCache.maxBytes);
  assert.equal(registeredFaces.size, total, 'evicting raw buffers must not remove active FontFaces');
  assert.equal(bufferCache.has('u1::https://seriph.web.app/s/u1/fam-0/v1/reg.woff2'), false);

  // Evicted buffer reloads cleanly on demand.
  const reloaded = await fetchAuthenticatedFontBuffer({
    uid: 'u1',
    url: 'https://seriph.web.app/s/u1/fam-0/v1/reg.woff2',
    getIdToken: async () => 'tok',
  });
  assert.equal(reloaded?.byteLength, 1024);
  assert.equal(fetchCalls, total + 1);
});
