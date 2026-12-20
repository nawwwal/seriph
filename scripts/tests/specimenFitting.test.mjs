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
  calculateSpecimenScale,
  clearSpecimenInkDensityCache,
  invalidateSpecimenInkDensityForFamily,
  measureSpecimenInkDensity,
} = loadTs(resolve(rootDir, 'components/font/specimenInkMetrics.ts'));
const { createFontLoadRegistry, normalizeFontFamilyName } = loadTs(
  resolve(rootDir, 'components/font/fontLoadRegistry.ts'),
);

function installCanvasEnv(alphaValue = 255) {
  const counts = { canvasCreates: 0, getImageData: 0 };
  const prevDoc = globalThis.document;
  const prevComputed = globalThis.getComputedStyle;
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      counts.canvasCreates += 1;
      return {
        width: 0,
        height: 0,
        getContext() {
          return {
            font: '', fillStyle: '', textBaseline: '',
            measureText: () => ({ actualBoundingBoxLeft: 0, actualBoundingBoxRight: 20, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 0 }),
            clearRect() {},
            fillText() {},
            getImageData(_x, _y, w, h) {
              counts.getImageData += 1;
              const data = new Uint8ClampedArray(w * h * 4);
              for (let i = 3; i < data.length; i += 4) data[i] = alphaValue;
              return { data };
            },
          };
        },
      };
    },
  };
  globalThis.getComputedStyle = (el) => el.__style;
  clearSpecimenInkDensityCache();
  return {
    counts,
    restore() {
      clearSpecimenInkDensityCache();
      globalThis.document = prevDoc;
      globalThis.getComputedStyle = prevComputed;
    },
  };
}

function makeSpecimenEl(fontFamily, width = 100, height = 50, fontSize = '24px') {
  return {
    offsetWidth: width,
    offsetHeight: height,
    __style: { fontStyle: 'normal', fontWeight: '400', fontSize, fontFamily },
  };
}

test('calculateSpecimenScale skips measureSpecimenInkDensity when !allowGrowth && preferredScale > 1', () => {
  const env = installCanvasEnv(255);
  try {
    const scale = calculateSpecimenScale({
      allowGrowth: false,
      frame: { clientWidth: 260, clientHeight: 40 },
      minFill: 0,
      preferredScale: 1.5,
      targetFill: 0,
      text: 'ABCDEFGHIJKLM',
      textElement: makeSpecimenEl("'Ivar Text'", 120, 30),
    });
    assert.equal(scale, 1.5);
    assert.equal(env.counts.canvasCreates, 0);
    assert.equal(env.counts.getImageData, 0);
  } finally {
    env.restore();
  }
});

test('measureSpecimenInkDensity reuses one canvas, caches results, bounds at 512, and invalidates by family', () => {
  const env = installCanvasEnv(255);
  try {
    const el = makeSpecimenEl("'Ivar Text'");
    const first = measureSpecimenInkDensity(el, 'Aa');
    const second = measureSpecimenInkDensity(el, 'Aa');
    assert.equal(first, second);
    assert.equal(env.counts.canvasCreates, 1);
    assert.equal(env.counts.getImageData, 1);

    invalidateSpecimenInkDensityForFamily('Ivar Text');
    measureSpecimenInkDensity(el, 'Aa');
    assert.equal(env.counts.getImageData, 2);

    for (let i = 0; i < 520; i += 1) {
      measureSpecimenInkDensity(makeSpecimenEl(`'Family ${i}'`), 'Aa');
    }
    const beforeEvicted = env.counts.getImageData;
    measureSpecimenInkDensity(makeSpecimenEl("'Family 0'"), 'Aa');
    assert.equal(env.counts.getImageData, beforeEvicted + 1);
    assert.equal(env.counts.canvasCreates, 1);
  } finally {
    env.restore();
  }
});

test('createFontLoadRegistry notifies only matching families and falls back to ready when fontfaces is absent', async () => {
  assert.equal(normalizeFontFamilyName("'Inter\\'s \\\\ Mono'"), "inter's \\ mono");
  const handlers = new Set();
  let added = 0;
  let removed = 0;
  const mockFontSet = {
    addEventListener(type, fn) { if (type === 'loadingdone') { handlers.add(fn); added += 1; } },
    removeEventListener(type, fn) { if (type === 'loadingdone') { handlers.delete(fn); removed += 1; } },
    ready: Promise.resolve(),
  };
  const registry = createFontLoadRegistry(mockFontSet);
  const hits = { ivar: 0, caslon: 0 };
  const unsubIvar = registry.subscribe('Ivar Text', () => { hits.ivar += 1; });
  const unsubCaslon = registry.subscribe('Caslon', () => { hits.caslon += 1; });
  assert.equal(added, 1);

  for (const fn of handlers) fn({ fontfaces: [{ family: '"Ivar Text"' }] });
  assert.deepEqual(hits, { ivar: 1, caslon: 0 });

  for (const fn of handlers) fn({});
  await mockFontSet.ready;
  assert.deepEqual(hits, { ivar: 2, caslon: 1 });

  unsubIvar();
  unsubCaslon();
  assert.equal(removed, 1);
});
