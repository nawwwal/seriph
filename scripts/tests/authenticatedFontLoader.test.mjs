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
  const customRequire = (spec) =>
    spec.startsWith('@/') ? loadTs(resolve(rootDir, spec.slice(2)))
      : spec.startsWith('.') ? loadTs(resolve(dirname(full), spec))
        : require(spec);
  new Function('exports', 'module', 'require', outputText)(mod.exports, mod, customRequire);
  return mod.exports;
}

const loader = loadTs(resolve(rootDir, 'lib/fonts/authenticatedFontLoader.ts'));
const { subscribeToFontFamilyLoad } = loadTs(resolve(rootDir, 'components/font/fontLoadRegistry.ts'));
const { buildFamilyFontFaceDescriptors } = loadTs(resolve(rootDir, 'lib/hooks/fontFaceRules.ts'));
const { buildPlaygroundFaceRegistration } = loadTs(resolve(rootDir, 'components/font/typePlaygroundStyles.ts'));

function installFontEnv(fetchImpl) {
  const prev = { doc: globalThis.document, FontFace: globalThis.FontFace, fetch: globalThis.fetch };
  const added = new Set();
  globalThis.document = {
    fonts: { add: (f) => added.add(f), delete: (f) => added.delete(f), addEventListener() {}, removeEventListener() {} },
  };
  globalThis.FontFace = class MockFontFace {
    constructor(family, source, descriptors) { Object.assign(this, { family, source, descriptors, loaded: false }); }
    async load() { this.loaded = true; return this; }
  };
  globalThis.fetch = fetchImpl;
  loader.clearAuthenticatedFontCache();
  return {
    added,
    restore() {
      loader.clearAuthenticatedFontCache();
      globalThis.document = prev.doc;
      globalThis.FontFace = prev.FontFace;
      globalThis.fetch = prev.fetch;
    },
  };
}

test('loadAuthenticatedFontFace attaches Bearer auth, caches buffers, notifies registry, and clears on sign-out', async () => {
  const requests = [];
  const env = installFontEnv(async (url, init) => {
    requests.push({ url, auth: init?.headers?.Authorization });
    return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer };
  });
  try {
    let notified = 0;
    const unsub = subscribeToFontFamilyLoad('Ivar Text', () => { notified += 1; });
    const getIdToken = async () => 'owner-token-1';
    const url = 'https://seriph.web.app/s/owner-1/ivar-text/v1/regular.woff2';
    const face1 = await loader.loadAuthenticatedFontFace({
      ownerUid: 'owner-1', getIdToken, descriptor: { family: 'Ivar Text', url, weight: '400', style: 'normal' },
    });
    const face2 = await loader.loadAuthenticatedFontFace({
      ownerUid: 'owner-1', getIdToken, descriptor: { family: 'SeriphPlayground_Ivar_Text_f1', url, weight: '400', style: 'normal' },
    });
    unsub();

    assert.equal(requests.length, 1);
    assert.equal(requests[0].auth, 'Bearer owner-token-1');
    assert.equal(face1.family, "'Ivar Text'");
    assert.equal(face2.family, "'SeriphPlayground_Ivar_Text_f1'");
    assert.equal(env.added.size, 2);
    assert.equal(notified, 1);

    loader.clearAuthenticatedFontCache();
    assert.equal(env.added.size, 0);
  } finally {
    env.restore();
  }
});

test('loadAuthenticatedFontFace retries once with force-refreshed token on 401 and isolates owners', async () => {
  const calls = [];
  const env = installFontEnv(async (_url, init) => {
    const auth = init?.headers?.Authorization;
    calls.push(auth);
    if (auth === 'Bearer stale-token') return { ok: false, status: 401 };
    return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([9, 8]).buffer };
  });
  try {
    const face = await loader.loadAuthenticatedFontFace({
      ownerUid: 'owner-a',
      getIdToken: async (force) => (force ? 'fresh-token' : 'stale-token'),
      descriptor: { family: 'Canary', url: 'https://seriph.web.app/s/owner-a/canary/v1/canary.woff2', weight: '1 1000', style: 'normal' },
    });
    assert.ok(face);
    assert.deepEqual(calls, ['Bearer stale-token', 'Bearer fresh-token']);
    assert.equal(env.added.size, 1);

    await loader.loadAuthenticatedFontFace({
      ownerUid: 'owner-b',
      getIdToken: async () => 'owner-b-token',
      descriptor: { family: 'Other', url: 'https://seriph.web.app/s/owner-b/other/v1/o.woff2', weight: '400', style: 'normal' },
    });
    assert.equal(env.added.size, 1);
    assert.equal([...env.added][0].family, "'Other'");
  } finally {
    env.restore();
  }
});

test('client font loaders build descriptors and never inject unauthenticated @font-face style rules', () => {
  const sampleFont = {
    id: 'var-1', subfamily: 'Regular', style: 'Regular', filename: 'Inter-VF.woff2', format: 'WOFF2', weight: 400,
    isVariable: true,
    variableAxes: [{ tag: 'wght', minValue: 100, maxValue: 900 }, { tag: 'ital', minValue: 0, maxValue: 1 }],
    metadata: { cdnUrl: 'https://seriph.web.app/s/u1/inter/v1/inter.woff2' },
  };
  const descriptors = buildFamilyFontFaceDescriptors({ name: 'Inter', fonts: [sampleFont] }, false);
  assert.equal(descriptors.length, 2);
  assert.equal(descriptors[0].weight, '100 900');
  assert.deepEqual(descriptors.map((d) => d.style), ['normal', 'italic']);

  const reg = buildPlaygroundFaceRegistration('Inter', sampleFont);
  assert.equal(reg.url, sampleFont.metadata.cdnUrl);
  assert.equal('rule' in reg, false);

  for (const rel of [
    'components/font/FamilyCoverArt.tsx', 'lib/hooks/fontFaceRules.ts', 'lib/hooks/useRegisterFamilyFonts.ts',
    'components/font/typePlaygroundStyles.ts', 'components/font/TypePlayground.tsx', 'lib/hooks/useVariableFontFace.ts',
  ]) {
    assert.equal(readFileSync(resolve(rootDir, rel), 'utf8').includes('@font-face'), false, `${rel} must not inject @font-face`);
  }
  assert.match(readFileSync(resolve(rootDir, 'lib/contexts/AuthContext.tsx'), 'utf8'), /clearAuthenticatedFontCache\(\)/);
});
