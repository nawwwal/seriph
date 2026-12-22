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
  groupOpenTypeFeatures,
  isOpenTypeFeatureEnabled,
  lookupOpenTypeFeature,
  toggleOpenTypeFeatureValue,
} = loadTs(resolve(rootDir, 'components/font/openTypeFeatures.ts'));
const {
  buildFeatureSettings,
  createPlaygroundState,
  reconcilePlaygroundState,
  resetFaceState,
  serializePlaygroundCss,
} = loadTs(resolve(rootDir, 'components/font/typePlaygroundModel.ts'));

function makeFace(id, subfamily, openTypeFeatures) {
  return {
    id,
    filename: `${id}.woff2`,
    format: 'WOFF2',
    subfamily,
    weight: 400,
    style: subfamily,
    italic: /italic/i.test(subfamily),
    isVariable: false,
    fileSize: 1024,
    metadata: { openTypeFeatures },
  };
}

test('groupOpenTypeFeatures filters shaping tags and groups user-facing features', () => {
  const groups = groupOpenTypeFeatures([
    'ccmp', 'locl', 'mark', 'mkmk', 'kern', 'abvm', 'blwm',
    'tnum', 'dlig', 'liga', 'smcp', 'ss02', 'ss01', 'calt', 'cv01', 'tnum',
  ]);
  assert.deepEqual(groups.map((g) => g.group), ['Ligatures', 'Figures', 'Capitals', 'Stylistic Sets', 'Alternates']);
  assert.deepEqual(groups[0].features.map((f) => f.tag), ['liga', 'dlig']);
  assert.deepEqual(groups[1].features.map((f) => f.tag), ['tnum']);
  assert.deepEqual(groups[2].features.map((f) => f.tag), ['smcp']);
  assert.deepEqual(groups[3].features.map((f) => f.tag), ['ss01', 'ss02']);
  assert.deepEqual(groups[4].features.map((f) => f.tag), ['calt', 'cv01']);
  assert.deepEqual(groupOpenTypeFeatures(['ccmp', 'locl', 'mark', 'mkmk', 'kern', 'abvm', 'blwm']), []);
  assert.deepEqual(groupOpenTypeFeatures(undefined), []);
});

test('toggleOpenTypeFeatureValue and buildFeatureSettings handle defaults, sorting, and explicit disable', () => {
  const tags = ['liga', 'calt', 'tnum', 'dlig', 'ccmp'];
  assert.equal(buildFeatureSettings(tags, {}), undefined);
  assert.equal(buildFeatureSettings(tags, { liga: true, calt: true, tnum: false }), undefined);
  assert.equal(buildFeatureSettings(tags, { tnum: true, dlig: true }), "'dlig' 1, 'tnum' 1");
  assert.equal(buildFeatureSettings(tags, { liga: false, tnum: true }), "'liga' 0, 'tnum' 1");
  assert.equal(buildFeatureSettings(tags, { smcp: true, ccmp: true }), undefined);

  const ligaDef = lookupOpenTypeFeature('liga');
  assert.equal(isOpenTypeFeatureEnabled(ligaDef, {}), true);
  const disabled = toggleOpenTypeFeatureValue({}, 'liga', false);
  assert.deepEqual(disabled, { liga: false });
  assert.equal(isOpenTypeFeatureEnabled(ligaDef, disabled), false);
  assert.deepEqual(toggleOpenTypeFeatureValue(disabled, 'liga', true), {});
});

test('serializePlaygroundCss emits font-feature-settings only when features are overridden', () => {
  const face = makeFace('regular', 'Regular', ['liga', 'tnum', 'dlig']);
  const baseState = resetFaceState(face, 'Ivar Text');
  assert.deepEqual(baseState.featureValues, {});
  const defaultCss = serializePlaygroundCss({ familyName: 'Ivar Text', face, state: baseState });
  assert.equal(defaultCss.includes('font-feature-settings'), false);

  const toggledCss = serializePlaygroundCss({
    familyName: 'Ivar Text',
    face,
    state: { ...baseState, featureValues: { tnum: true, dlig: true } },
  });
  assert.equal(toggledCss.includes("font-feature-settings: 'dlig' 1, 'tnum' 1;"), true);
});

test('reconcilePlaygroundState preserves valid per-face tags and drops unsupported or shaping tags', () => {
  const regular = makeFace('reg', 'Regular', ['liga', 'smcp', 'ccmp']);
  const italic = makeFace('ital', 'Italic', ['liga', 'onum']);
  const initial = createPlaygroundState([regular, italic], 'Ivar Text');
  const modified = {
    selectedFaceId: 'ital',
    faces: {
      reg: { ...initial.faces.reg, featureValues: { smcp: true, onum: true, ccmp: true } },
      ital: { ...initial.faces.ital, featureValues: { onum: true, smcp: true, liga: false } },
    },
  };
  const reconciled = reconcilePlaygroundState(modified, [regular, italic], 'Ivar Text');
  assert.deepEqual(reconciled.faces.reg.featureValues, { smcp: true });
  assert.deepEqual(reconciled.faces.ital.featureValues, { onum: true, liga: false });

  const legacy = {
    selectedFaceId: 'reg',
    faces: { reg: { ...initial.faces.reg, featureValues: undefined } },
  };
  assert.deepEqual(reconcilePlaygroundState(legacy, [regular], 'Ivar Text').faces.reg.featureValues, {});
});
