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
  WATERFALL_SIZES,
  createPairingTextState,
  resetFaceState,
  resolvePairingRoles,
  serializePairingCss,
  serializePlaygroundCss,
  suggestedPairingTargets,
} = loadTs(resolve(rootDir, 'components/font/typePlaygroundModel.ts'));

const headingFace = {
  id: 'f-display',
  filename: 'Fraunces.woff2',
  format: 'woff2',
  subfamily: 'Bold',
  weight: 700,
  style: 'normal',
  isVariable: true,
  variableAxes: [{ tag: 'wght', name: 'Weight', minValue: 100, maxValue: 900, defaultValue: 700 }],
  fileSize: 1024,
  metadata: {},
};

const bodyFace = {
  id: 'f-body',
  filename: 'Inter-Regular.woff2',
  format: 'woff2',
  subfamily: 'Regular',
  weight: 400,
  style: 'normal',
  isVariable: false,
  fileSize: 1024,
  metadata: {},
};

test('WATERFALL_SIZES spans seven decreasing sizes from 72px down to 12px', () => {
  assert.deepEqual([...WATERFALL_SIZES], [72, 48, 36, 24, 18, 14, 12]);
});

test('serializePairingCss exports heading and body rules and respects swapped roles', () => {
  const headingState = { ...resetFaceState(headingFace, 'Fraunces'), axisValues: { wght: 800 } };
  const bodyState = resetFaceState(bodyFace, 'Inter');
  const roles = resolvePairingRoles(
    { familyName: 'Fraunces', face: headingFace, state: headingState },
    { familyName: 'Inter', face: bodyFace, state: bodyState },
    true,
  );
  const css = serializePairingCss({
    heading: { ...roles.heading, fontSize: 48 },
    body: { ...roles.body, fontSize: 18 },
  });
  assert.match(css, /\/\* Heading: Inter \*\//);
  assert.match(css, /\.heading \{[\s\S]*font-family: 'Inter';[\s\S]*font-size: 48px;/);
  assert.match(css, /\/\* Body: Fraunces \*\//);
  assert.match(css, /\.body \{[\s\S]*font-family: 'Fraunces';[\s\S]*font-size: 18px;[\s\S]*font-variation-settings: 'wght' 800;/);
});

test('serializePlaygroundCss honors explicit fontSize override', () => {
  const state = resetFaceState(bodyFace, 'Inter');
  const css = serializePlaygroundCss({ familyName: 'Inter', face: bodyFace, state, fontSize: 24 });
  assert.match(css, /font-size: 24px;/);
});

test('createPairingTextState and suggestedPairingTargets build defaults', () => {
  const state = createPairingTextState('Fraunces', 'Inter');
  assert.equal(state.layout, 'article');
  assert.equal(state.swapped, false);
  assert.match(state.heading, /Fraunces/);
  assert.match(state.heading, /Inter/);
  const targets = suggestedPairingTargets({
    metadata: { enrichment: { pairingFamilies: [{ id: 'p1', slug: 'inter', name: 'Inter' }] } },
  });
  assert.deepEqual(targets, [{ id: 'p1', slug: 'inter', name: 'Inter' }]);
});
