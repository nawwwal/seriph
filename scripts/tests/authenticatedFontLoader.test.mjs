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

const {
  clearAuthenticatedFontCache,
  fetchAuthenticatedFontBuffer,
  isTrustedFontAuthUrl,
  loadAuthenticatedFontFace,
} = loadTs('lib/fonts/authenticatedFontLoader.ts');

function read(relPath) {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

test('isTrustedFontAuthUrl restricts bearer tokens to Seriph asset origins and paths', () => {
  assert.equal(isTrustedFontAuthUrl('https://seriph.web.app/s/owner/slug/v1/a.woff2'), true);
  assert.equal(isTrustedFontAuthUrl('https://seriph.web.app/d/owner/slug/v1/a.otf'), true);
  assert.equal(isTrustedFontAuthUrl('https://seriph.firebaseapp.com/s/slug/v1/a.woff2'), true);
  assert.equal(isTrustedFontAuthUrl('https://evil.example/s/owner/slug/v1/a.woff2'), false);
  assert.equal(isTrustedFontAuthUrl('https://seriph.web.app/api/other'), false);
  assert.equal(isTrustedFontAuthUrl('http://seriph.web.app/s/slug/v1/a.woff2'), false);
});

test('fetchAuthenticatedFontBuffer caches per uid, retries once on 401, and avoids leaking tokens externally', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
    clearAuthenticatedFontCache();
  });

  const calls = [];
  let tokenCount = 0;
  globalThis.fetch = async (url, init) => {
    calls.push({ url, auth: init?.headers?.Authorization ?? null });
    if (String(url).includes('retry.woff2') && calls.filter((c) => String(c.url).includes('retry.woff2')).length === 1) {
      return new Response('expired', { status: 401 });
    }
    return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
  };
  const getIdToken = async (force) => {
    tokenCount += 1;
    return force ? `fresh-${tokenCount}` : `tok-${tokenCount}`;
  };

  const url = 'https://seriph.web.app/s/u1/font/v1/retry.woff2';
  const [bufA, bufB] = await Promise.all([
    fetchAuthenticatedFontBuffer({ uid: 'u1', url, getIdToken }),
    fetchAuthenticatedFontBuffer({ uid: 'u1', url, getIdToken }),
  ]);
  assert.equal(bufA.byteLength, 4);
  assert.equal(bufB.byteLength, 4);
  assert.equal(calls.length, 2);
  assert.match(calls[0].auth, /^Bearer tok-/);
  assert.match(calls[1].auth, /^Bearer fresh-/);

  const extUrl = 'https://evil.example/s/u1/font/v1/ext.woff2';
  await fetchAuthenticatedFontBuffer({ uid: 'u1', url: extUrl, getIdToken });
  assert.equal(calls[2].auth, null);

  clearAuthenticatedFontCache('u1');
  await fetchAuthenticatedFontBuffer({ uid: 'u1', url: 'https://seriph.web.app/s/u1/font/v1/after.woff2', getIdToken });
  assert.equal(calls.length, 4);
});

test('loadAuthenticatedFontFace registers FontFace in document.fonts and clears tracked faces on sign-out', async (t) => {
  const originalFetch = globalThis.fetch;
  const originalDocument = globalThis.document;
  const originalFontFace = globalThis.FontFace;
  t.after(() => {
    globalThis.fetch = originalFetch;
    globalThis.document = originalDocument;
    globalThis.FontFace = originalFontFace;
    clearAuthenticatedFontCache();
  });

  const added = new Set();
  globalThis.document = {
    fonts: {
      add: (face) => added.add(face),
      delete: (face) => added.delete(face),
    },
  };
  globalThis.FontFace = class FakeFontFace {
    constructor(family, source, descriptors) {
      this.family = family;
      this.source = source;
      this.descriptors = descriptors;
      this.loaded = false;
    }
    async load() {
      this.loaded = true;
      return this;
    }
  };
  globalThis.fetch = async () => new Response(new Uint8Array([9, 8, 7]), { status: 200 });

  const face = await loadAuthenticatedFontFace({
    uid: 'u1',
    getIdToken: async () => 'tok-1',
    descriptor: {
      familyName: 'Acid Grotesk',
      url: 'https://seriph.web.app/s/u1/acid/v1/reg.woff2',
      weight: '400',
      style: 'normal',
      display: 'swap',
    },
  });
  assert.ok(face);
  assert.equal(face.family, 'Acid Grotesk');
  assert.equal(face.loaded, true);
  assert.equal(added.has(face), true);

  clearAuthenticatedFontCache('u1');
  assert.equal(added.size, 0);
});

test('all client font loaders avoid unauthenticated @font-face style tags and sign-out clears cache', () => {
  for (const rel of [
    'components/font/FamilyCoverArt.tsx',
    'lib/hooks/fontFaceRules.ts',
    'lib/hooks/useRegisterFamilyFonts.ts',
    'lib/hooks/useVariableFontFace.ts',
    'components/font/typePlaygroundStyles.ts',
    'components/font/TypePlayground.tsx',
  ]) {
    const source = read(rel);
    assert.equal(source.includes('@font-face'), false, `${rel} must not inject raw @font-face CSS`);
  }
  assert.match(read('lib/contexts/AuthContext.tsx'), /clearAuthenticatedFontCache\(user\.uid\)/);
  assert.match(read('app/api/v1/families/[familyId]/fonts/[fontId]/download/route.ts'), /isOtherTenantScopedStoragePath/);
  assert.match(read('app/api/v1/families/[familyId]/fonts/[fontId]/download/route.ts'), /\/\^\(d\|s\)\\\//);
  assert.match(read('lib/server/familyShare.ts'), /token:\s*FieldValue\.delete\(\)/);
});
