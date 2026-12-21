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

const { clearAuthenticatedFontCache, fetchAuthenticatedFontBuffer, loadAuthenticatedFontFace } = loadTs('lib/fonts/authenticatedFontLoader.ts');
const { bufferCache, faceCache } = loadTs('lib/fonts/authenticatedFontCache.ts');
const { DEFAULT_FONT_FETCH_CONCURRENCY } = loadTs('lib/fonts/fontFetchQueue.ts');

test('fetchAuthenticatedFontBuffer caps 30 parallel requests to configured concurrency limit', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
    clearAuthenticatedFontCache();
  });

  let inFlight = 0;
  let peakInFlight = 0;
  globalThis.fetch = async () => {
    inFlight += 1;
    peakInFlight = Math.max(peakInFlight, inFlight);
    await new Promise((r) => setTimeout(r, 8));
    inFlight -= 1;
    return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
  };

  const results = await Promise.all(
    Array.from({ length: 30 }, (_, i) =>
      fetchAuthenticatedFontBuffer({
        uid: 'u1',
        url: `https://seriph.web.app/s/u1/f${i}/v1/reg.woff2`,
        getIdToken: async () => 'tok',
      }),
    ),
  );
  assert.equal(results.every((b) => b && b.byteLength === 3), true);
  assert.ok(peakInFlight <= DEFAULT_FONT_FETCH_CONCURRENCY, `peak ${peakInFlight} exceeded ${DEFAULT_FONT_FETCH_CONCURRENCY}`);
  assert.equal(peakInFlight, DEFAULT_FONT_FETCH_CONCURRENCY);
});

test('aborting queued or active font requests drops work, cleans cache, and allows retry', async (t) => {
  const originalFetch = globalThis.fetch;
  const originalDocument = globalThis.document;
  const originalFontFace = globalThis.FontFace;
  t.after(() => {
    globalThis.fetch = originalFetch;
    globalThis.document = originalDocument;
    globalThis.FontFace = originalFontFace;
    clearAuthenticatedFontCache();
  });

  const startedUrls = [];
  const abortedUrls = [];
  const resolvers = new Map();
  globalThis.fetch = (url, init) => {
    startedUrls.push(String(url));
    return new Promise((resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        abortedUrls.push(String(url));
        reject(new DOMException('Aborted', 'AbortError'));
      }, { once: true });
      resolvers.set(String(url), () => resolve(new Response(new Uint8Array([4, 5, 6]), { status: 200 })));
    });
  };
  globalThis.document = { fonts: { add() {}, delete() {} } };
  globalThis.FontFace = class FakeFace { async load() { return this; } };

  const activeControllers = Array.from({ length: DEFAULT_FONT_FETCH_CONCURRENCY }, () => new AbortController());
  const activeLoads = activeControllers.map((c, i) =>
    fetchAuthenticatedFontBuffer({ uid: 'u1', url: `https://seriph.web.app/s/u1/active-${i}/v1/a.woff2`, getIdToken: async () => 'tok', signal: c.signal }),
  );
  const queuedController = new AbortController();
  const queuedUrl = 'https://seriph.web.app/s/u1/queued/v1/q.woff2';
  const queuedLoad = loadAuthenticatedFontFace({
    uid: 'u1', getIdToken: async () => 'tok', signal: queuedController.signal,
    descriptor: { familyName: 'Queued', url: queuedUrl, weight: '400', style: 'normal' },
  });

  await new Promise((r) => setTimeout(r, 10));
  queuedController.abort();
  activeControllers[0].abort();
  assert.equal(await queuedLoad, null);
  assert.equal(await activeLoads[0], null);
  assert.equal(startedUrls.includes(queuedUrl), false, 'queued fetch should never start after abort');
  assert.equal(abortedUrls.includes('https://seriph.web.app/s/u1/active-0/v1/a.woff2'), true);
  assert.equal(bufferCache.has('u1::https://seriph.web.app/s/u1/active-0/v1/a.woff2'), false);
  assert.equal(faceCache.size, 0);

  for (let i = 1; i < activeControllers.length; i += 1) {
    resolvers.get(`https://seriph.web.app/s/u1/active-${i}/v1/a.woff2`)?.();
  }
  await Promise.all(activeLoads.slice(1));

  const retryPromise = fetchAuthenticatedFontBuffer({ uid: 'u1', url: 'https://seriph.web.app/s/u1/active-0/v1/a.woff2', getIdToken: async () => 'tok' });
  await new Promise((r) => setTimeout(r, 10));
  resolvers.get('https://seriph.web.app/s/u1/active-0/v1/a.woff2')?.();
  assert.equal((await retryPromise)?.byteLength, 3);
});

test('shared URL request completes when only one of two callers aborts, and UI hooks wire abort cleanup', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
    clearAuthenticatedFontCache();
  });

  let resolveFetch;
  let fetchAborted = false;
  let fetchCount = 0;
  globalThis.fetch = (_url, init) => {
    fetchCount += 1;
    return new Promise((resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        fetchAborted = true;
        reject(new DOMException('Aborted', 'AbortError'));
      }, { once: true });
      resolveFetch = () => resolve(new Response(new Uint8Array([7, 8, 9, 10]), { status: 200 }));
    });
  };

  const c1 = new AbortController();
  const c2 = new AbortController();
  const url = 'https://seriph.web.app/s/u1/shared/v1/s.woff2';
  const p1 = fetchAuthenticatedFontBuffer({ uid: 'u1', url, getIdToken: async () => 'tok', signal: c1.signal });
  const p2 = fetchAuthenticatedFontBuffer({ uid: 'u1', url, getIdToken: async () => 'tok', signal: c2.signal });

  await new Promise((r) => setTimeout(r, 10));
  c1.abort();
  assert.equal(await p1, null);
  assert.equal(fetchAborted, false);
  resolveFetch();
  assert.equal((await p2)?.byteLength, 4);
  assert.equal(fetchCount, 1);

  const cover = fs.readFileSync(path.resolve(rootDir, 'components/font/FamilyCover.tsx'), 'utf8');
  const marginMatch = cover.match(/PREVIEW_FONT_ROOT_MARGIN\s*=\s*'(\d+)px'/);
  assert.ok(marginMatch && Number(marginMatch[1]) <= 600, 'PREVIEW_FONT_ROOT_MARGIN should be <= 600px');
  for (const rel of ['components/font/FamilyCoverArt.tsx', 'lib/hooks/useRegisterFamilyFonts.ts']) {
    const src = fs.readFileSync(path.resolve(rootDir, rel), 'utf8');
    assert.match(src, /new AbortController\(\)/);
    assert.match(src, /return \(\) => controller\.abort\(\)/);
  }
});
