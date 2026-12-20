import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SHARE_CLIENT_PATH = path.resolve(process.cwd(), 'lib/api/familyShare.ts');
const USE_FONT_PANEL_PATH = path.resolve(process.cwd(), 'components/font/UseFontPanel.tsx');

test('UseFontPanel gates CSS embed links behind opt-in sharing and uses authenticated download API', () => {
  const panelSource = fs.readFileSync(USE_FONT_PANEL_PATH, 'utf8');
  assert.match(panelSource, /updateFamilyShare/);
  assert.match(panelSource, /downloadOriginalFont/);
  assert.match(panelSource, /Enable public CSS link/);
  assert.match(panelSource, /Rotate token/);
  assert.equal(panelSource.includes('<a href={info.downloadUrl}'), false);
});

test('familyShare client helper strips raw ownerId from public WOFF2 share URLs and appends token', () => {
  const helperSource = fs.readFileSync(SHARE_CLIENT_PATH, 'utf8');
  assert.match(helperSource, /\/api\/v1\/families\/\$\{encodeURIComponent\(familyId\)\}\/share/);
  assert.match(helperSource, /\/api\/v1\/families\/\$\{encodeURIComponent\(familyId\)\}\/fonts\/\$\{encodeURIComponent\(fontId\)\}\/download/);
  assert.match(helperSource, /publicWoff2\.searchParams\.set\('token', shareToken\)/);
  assert.match(helperSource, /const rawPrefix = `\/s\/\$\{ownerId\}\/`/);
});
