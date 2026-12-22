import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
const FORBIDDEN_MOTION_PACKAGES = ['framer-motion', 'motion'];

function isForbiddenMotionSpecifier(specifier) {
  return FORBIDDEN_MOTION_PACKAGES.some(
    (pkg) => specifier === pkg || specifier.startsWith(`${pkg}/`),
  );
}

function extractStaticSpecifiers(source) {
  const specifiers = [];
  const statementRe = /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;
  for (const match of source.matchAll(statementRe)) specifiers.push(match[2]);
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
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

function collectStaticImportGraph(entryRelPath) {
  const visited = new Set();
  const external = new Map();

  function walk(filePath, trail) {
    if (visited.has(filePath)) return;
    visited.add(filePath);
    const rel = relative(rootDir, filePath).split('\\').join('/');
    const source = readFileSync(filePath, 'utf8');
    for (const specifier of extractStaticSpecifiers(source)) {
      const target = resolveLocalModule(filePath, specifier);
      if (target) {
        walk(target, [...trail, rel]);
      } else if (!external.has(specifier)) {
        external.set(specifier, [...trail, rel]);
      }
    }
  }

  walk(resolve(rootDir, entryRelPath), []);
  return external;
}

function collectClientFiles(dirs) {
  const results = [];
  function walk(dirPath) {
    if (!existsSync(dirPath)) return;
    for (const entry of readdirSync(dirPath)) {
      const fullPath = join(dirPath, entry);
      const stat = statSync(fullPath);
      if (stat.isDirectory()) {
        walk(fullPath);
      } else if (stat.isFile() && EXTENSIONS.includes(extname(fullPath))) {
        const source = readFileSync(fullPath, 'utf8');
        if (/^\s*['"]use client['"];?/.test(source)) {
          results.push(relative(rootDir, fullPath).split('\\').join('/'));
        }
      }
    }
  }
  for (const dir of dirs) walk(resolve(rootDir, dir));
  return results.sort();
}

test('app/layout.tsx static import graph does not reach framer-motion or motion', () => {
  const external = collectStaticImportGraph('app/layout.tsx');
  for (const [specifier, trail] of external) {
    assert.equal(
      isForbiddenMotionSpecifier(specifier),
      false,
      `app/layout.tsx statically reaches ${specifier} via: ${trail.join(' -> ')}`,
    );
  }
});

test('no client component statically imports framer-motion or motion', () => {
  const clientFiles = collectClientFiles(['app', 'components', 'lib']);
  assert.ok(clientFiles.length > 0, 'expected client components to exist');
  for (const relPath of clientFiles) {
    const source = readFileSync(resolve(rootDir, relPath), 'utf8');
    for (const specifier of extractStaticSpecifiers(source)) {
      assert.equal(
        isForbiddenMotionSpecifier(specifier),
        false,
        `${relPath} must not statically import ${specifier}`,
      );
    }
  }
});

test('package.json does not declare framer-motion or motion', () => {
  const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));
  for (const depName of FORBIDDEN_MOTION_PACKAGES) {
    assert.equal(pkg.dependencies?.[depName], undefined, `dependencies must not include ${depName}`);
    assert.equal(pkg.devDependencies?.[depName], undefined, `devDependencies must not include ${depName}`);
  }
});
