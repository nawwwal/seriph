import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];

function extractStaticValueSpecifiers(source) {
  const specifiers = [];
  const statementRe = /(?:^|\n)\s*(?:import|export)\s+(?!type\b)([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;
  for (const match of source.matchAll(statementRe)) {
    const clause = match[1].trim();
    const specifier = match[2];
    if (clause.startsWith('{') && clause.endsWith('}')) {
      const names = clause.slice(1, -1).split(',').map((part) => part.trim()).filter(Boolean);
      if (names.length > 0 && names.every((name) => name.startsWith('type '))) continue;
    }
    specifiers.push(specifier);
  }
  const sideEffectRe = /(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g;
  for (const match of source.matchAll(sideEffectRe)) specifiers.push(match[1]);
  return specifiers;
}

function resolveLocalModule(fromFile, specifier) {
  const base = specifier.startsWith('@/')
    ? resolve(rootDir, specifier.slice(2))
    : specifier.startsWith('.')
      ? resolve(dirname(fromFile), specifier)
      : null;
  if (!base) return null;
  for (const candidate of [base, ...EXTENSIONS.map((ext) => `${base}${ext}`), ...EXTENSIONS.map((ext) => resolve(base, `index${ext}`))]) {
    if (existsSync(candidate) && !candidate.endsWith('/')) return candidate;
  }
  return null;
}

function collectStaticImportGraph(entryRelPath) {
  const entry = resolve(rootDir, entryRelPath);
  const visited = new Set();
  const external = new Map();
  const localPaths = new Set();

  function walk(filePath, trail) {
    if (visited.has(filePath)) return;
    visited.add(filePath);
    const rel = relative(rootDir, filePath).split('\\').join('/');
    localPaths.add(rel);
    const source = readFileSync(filePath, 'utf8');
    for (const specifier of extractStaticValueSpecifiers(source)) {
      const target = resolveLocalModule(filePath, specifier);
      if (target) {
        walk(target, [...trail, rel]);
      } else if (!external.has(specifier)) {
        external.set(specifier, [...trail, rel]);
      }
    }
  }

  walk(entry, []);
  return { external, localPaths };
}

const FORBIDDEN_PACKAGES = ['firebase/firestore', 'firebase/storage', 'firebase/remote-config'];

for (const entry of ['app/layout.tsx', 'lib/firebase/performance.ts', 'lib/contexts/UploadContext.tsx', 'lib/contexts/AuthContext.tsx']) {
  test(`${entry} static import graph does not reach Firestore, Storage, Remote Config, or eager config`, () => {
    const { external, localPaths } = collectStaticImportGraph(entry);
    for (const pkg of FORBIDDEN_PACKAGES) {
      assert.equal(
        external.has(pkg),
        false,
        `${entry} statically reaches ${pkg} via: ${(external.get(pkg) ?? []).join(' -> ')}`,
      );
    }
    assert.equal(
      localPaths.has('lib/firebase/config.ts'),
      false,
      `${entry} statically imports lib/firebase/config.ts`,
    );
  });
}

test('lib/firebase/config.ts uses lazy dynamic imports for Firestore and Storage', () => {
  const source = readFileSync(resolve(rootDir, 'lib/firebase/config.ts'), 'utf8');
  const specifiers = extractStaticValueSpecifiers(source);
  assert.equal(specifiers.includes('firebase/firestore'), false, 'config.ts must not statically import firebase/firestore');
  assert.equal(specifiers.includes('firebase/storage'), false, 'config.ts must not statically import firebase/storage');
  assert.match(source, /export function getFirestoreDb\b/);
  assert.match(source, /export function getFirebaseStorage\b/);
  assert.match(source, /import\(['"]firebase\/firestore['"]\)/);
  assert.match(source, /import\(['"]firebase\/storage['"]\)/);
});

test('lib/hooks/durableRemoteConfig.ts imports app from @/lib/firebase/app', () => {
  const source = readFileSync(resolve(rootDir, 'lib/hooks/durableRemoteConfig.ts'), 'utf8');
  const specifiers = extractStaticValueSpecifiers(source);
  assert.equal(specifiers.includes('@/lib/firebase/config'), false);
  assert.equal(specifiers.includes('@/lib/firebase/app'), true);
});
