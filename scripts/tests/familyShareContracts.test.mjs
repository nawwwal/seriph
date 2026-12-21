import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const rootDir = process.cwd();
const SHARE_CLIENT_PATH = path.resolve(rootDir, 'lib/api/familyShare.ts');
const USE_FONT_PANEL_PATH = path.resolve(rootDir, 'components/font/UseFontPanel.tsx');
const EMBED_CONTROLS_PATH = path.resolve(rootDir, 'components/font/UseFontEmbedControls.tsx');

const moduleCache = new Map();
function loadTs(relPath) {
  const full = path.resolve(rootDir, relPath.endsWith('.ts') ? relPath : `${relPath}.ts`);
  if (moduleCache.has(full)) return moduleCache.get(full);
  const { outputText } = ts.transpileModule(fs.readFileSync(full, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const mod = { exports: {} };
  moduleCache.set(full, mod.exports);
  const localRequire = (spec) => {
    if (spec.startsWith('@/')) return loadTs(spec.slice(2));
    if (spec.startsWith('.')) return loadTs(path.relative(rootDir, path.resolve(path.dirname(full), spec)));
    return require(spec);
  };
  new Function('require', 'module', 'exports', outputText)(localRequire, mod, mod.exports);
  return mod.exports;
}

const { buildCss2Spec, buildPublicShareUrls } = loadTs('lib/api/familyShare.ts');
const {
  buildEmbedStyleOptions,
  getRegularOnlyKeys,
  resolveSelectedStyleKeys,
  toggleEmbedStyleKey,
} = loadTs('components/font/useFontEmbedOptions.ts');

const makeFont = (id, weight, subfamily = 'Regular', extra = {}) => ({
  id,
  filename: `${id}.woff2`,
  format: 'woff2',
  subfamily,
  weight,
  style: extra.italic ? 'italic' : 'normal',
  isVariable: false,
  fileSize: 1024,
  metadata: {},
  ...extra,
});

test('UseFontPanel gates CSS embed links behind opt-in sharing and uses authenticated download API', () => {
  const panelSource = fs.readFileSync(USE_FONT_PANEL_PATH, 'utf8');
  const controlsSource = fs.readFileSync(EMBED_CONTROLS_PATH, 'utf8');
  assert.match(panelSource, /updateFamilyShare/);
  assert.match(panelSource, /downloadOriginalFont/);
  assert.match(panelSource, /Enable public CSS link/);
  assert.match(panelSource, /Rotate token/);
  assert.match(panelSource, /UseFontEmbedControls/);
  assert.match(panelSource, /shareUrls\.importSnippet/);
  assert.match(controlsSource, /SegmentedControl/);
  assert.match(controlsSource, /Select all/);
  assert.match(controlsSource, /Regular only/);
  assert.equal(panelSource.includes('<a href={info.downloadUrl}'), false);
});

test('familyShare client helper strips raw ownerId from public WOFF2 share URLs and appends token', () => {
  const helperSource = fs.readFileSync(SHARE_CLIENT_PATH, 'utf8');
  assert.match(helperSource, /\/api\/v1\/families\/\$\{encodeURIComponent\(familyId\)\}\/share/);
  assert.match(helperSource, /\/api\/v1\/families\/\$\{encodeURIComponent\(familyId\)\}\/fonts\/\$\{encodeURIComponent\(fontId\)\}\/download/);
  assert.match(helperSource, /publicWoff2\.searchParams\.set\('token', shareToken\)/);
  assert.match(helperSource, /const rawPrefix = `\/s\/\$\{ownerId\}\/`/);
});

test('buildCss2Spec serializes only passed font subsets in sorted unique Google Fonts CSS2 format', () => {
  const regular = makeFont('reg', 400, 'Regular');
  const bold = makeFont('bold', 700, 'Bold');
  const boldItalic = makeFont('bi', 700, 'Bold Italic', { italic: true });

  assert.equal(buildCss2Spec([]), '');
  assert.equal(buildCss2Spec([regular]), '');
  assert.equal(buildCss2Spec([bold]), ':wght@700');
  assert.equal(buildCss2Spec([bold, regular, bold]), ':wght@400;700');
  assert.equal(buildCss2Spec([boldItalic, regular]), ':ital,wght@0,400;1,700');
});

test('buildPublicShareUrls supports display strategies, @import snippets, and ownerId stripping', () => {
  const fonts = [makeFont('reg', 400, 'Regular'), makeFont('bold', 700, 'Bold')];
  const baseArgs = {
    cdnUrl: 'https://seriph.web.app/s/owner-123/acid-grotesk/v1/reg.woff2',
    familyName: 'Acid Grotesk',
    fonts,
    shareToken: 'tok_abc',
    ownerId: 'owner-123',
  };

  const defaultRes = buildPublicShareUrls(baseArgs);
  assert.equal(
    defaultRes.cssHref,
    'https://seriph.web.app/css2?family=Acid+Grotesk:wght@400;700&display=swap&token=tok_abc',
  );
  assert.equal(defaultRes.linkSnippet, `<link rel="stylesheet" href="${defaultRes.cssHref}">`);
  assert.equal(defaultRes.importSnippet, `@import url('${defaultRes.cssHref}');`);
  assert.equal(defaultRes.woff2Url, 'https://seriph.web.app/s/acid-grotesk/v1/reg.woff2?token=tok_abc');

  const optionalRes = buildPublicShareUrls({ ...baseArgs, fonts: [fonts[0]], display: 'optional' });
  assert.equal(
    optionalRes.cssHref,
    'https://seriph.web.app/css2?family=Acid+Grotesk&display=optional&token=tok_abc',
  );
  assert.equal(optionalRes.importSnippet, `@import url('${optionalRes.cssHref}');`);

  const fallbackRes = buildPublicShareUrls({ ...baseArgs, fonts: [fonts[1]], display: 'fallback' });
  assert.match(fallbackRes.cssHref, /family=Acid\+Grotesk:wght@700&display=fallback&token=tok_abc$/);

  const missingToken = buildPublicShareUrls({ ...baseArgs, shareToken: undefined });
  assert.deepEqual(missingToken, { cssHref: '', linkSnippet: '', importSnippet: '', woff2Url: '' });
});

test('embed style options deduplicate tuples, prevent zero selection, and resolve Regular only fallbacks', () => {
  const f400a = makeFont('a', 400, 'Regular');
  const f400b = makeFont('b', 400, 'Book');
  const f700 = makeFont('c', 700, 'Bold');
  const f400i = makeFont('d', 400, 'Italic', { italic: true });

  const options = buildEmbedStyleOptions([f400i, f700, f400a, f400b]);
  assert.deepEqual(options.map((o) => o.key), ['0:400', '0:700', '1:400']);

  const allKeys = options.map((o) => o.key);
  assert.deepEqual(resolveSelectedStyleKeys(options, null), allKeys);
  assert.deepEqual(toggleEmbedStyleKey(['0:400'], '0:400', allKeys), ['0:400']);
  assert.deepEqual(toggleEmbedStyleKey(['0:400', '0:700'], '0:400', allKeys), ['0:700']);
  assert.deepEqual(getRegularOnlyKeys(options), ['0:400']);

  const noRegularOptions = buildEmbedStyleOptions([makeFont('l', 300, 'Light'), makeFont('b', 700, 'Bold')]);
  assert.deepEqual(getRegularOnlyKeys(noRegularOptions, makeFont('b', 700, 'Bold')), ['0:700']);
  assert.deepEqual(getRegularOnlyKeys(noRegularOptions), ['0:300']);
});
