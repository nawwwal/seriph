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
  const customRequire = (spec) => {
    if (spec.startsWith('@/')) return loadTs(resolve(rootDir, spec.slice(2)));
    if (spec.startsWith('.')) return loadTs(resolve(dirname(full), spec));
    return require(spec);
  };
  new Function('exports', 'module', 'require', outputText)(mod.exports, mod, customRequire);
  cache.set(full, mod.exports);
  return mod.exports;
}

const { applyFamilyHardDelete } = loadTs(resolve(rootDir, 'lib/server/familyDeleteStore.ts'));

function createMockEnv(initialDocs, initialObjects) {
  const docs = new Map(Object.entries(initialDocs));
  const bucketObjects = new Set(initialObjects);
  let fullCollectionScans = 0;

  const makeQuery = (filters = [], fields = null) => ({
    where(field, op, value) { return makeQuery([...filters, { field, op, value }], fields); },
    select(...selectFields) { return makeQuery(filters, selectFields); },
    limit(n) { return makeQuery(filters, fields); },
    async get() {
      if (filters.length === 0) fullCollectionScans += 1;
      const matched = [...docs.entries()].filter(([, data]) =>
        filters.every(({ field, op, value }) => (op === '==' ? data[field] === value : op === 'in' && value.includes(data[field])))
      );
      return {
        docs: matched.map(([id, data]) => ({
          id,
          exists: true,
          data: () => (fields ? Object.fromEntries(fields.filter((f) => f in data).map((f) => [f, data[f]])) : { ...data }),
        })),
      };
    },
  });

  const db = {
    collection: (name) => ({
      ...makeQuery(),
      doc: (id) => ({
        id,
        collectionName: name,
        async get() {
          const data = docs.get(id);
          return { id, exists: data !== undefined, data: () => (data ? { ...data } : undefined) };
        },
      }),
    }),
    batch: () => {
      const pendingDeletes = [];
      return {
        delete(ref) { pendingDeletes.push(ref.id); },
        async commit() { for (const id of pendingDeletes) docs.delete(id); },
      };
    },
  };

  const storage = {
    bucket: () => ({
      file: (storagePath) => ({
        async delete() { bucketObjects.delete(storagePath); },
      }),
    }),
  };

  return { db, storage, docs, bucketObjects, getScans: () => fullCollectionScans };
}

test('hard-deleting tenant-scoped family removes only caller objects and skips collection scan', async () => {
  const ownerAServed = 's/owner-a/test-font/deadbeef/TestFont-Regular.woff2';
  const ownerAOrig = 'd/owner-a/test-font/deadbeef/TestFont-Regular.otf';
  const ownerBServed = 's/owner-b/test-font/deadbeef/TestFont-Regular.woff2';
  const ownerBOrig = 'd/owner-b/test-font/deadbeef/TestFont-Regular.otf';
  const env = createMockEnv(
    {
      'owner-a__test-font': { id: 'owner-a__test-font', slug: 'test-font', ownerId: 'owner-a', faces: [{ id: 'reg', woff2: { storagePath: ownerAServed }, original: { storagePath: ownerAOrig } }] },
      'owner-b__test-font': { id: 'owner-b__test-font', slug: 'test-font', ownerId: 'owner-b', faces: [{ id: 'reg', woff2: { storagePath: ownerBServed }, original: { storagePath: ownerBOrig } }] },
    },
    [ownerAServed, ownerAOrig, ownerBServed, ownerBOrig]
  );

  const result = await applyFamilyHardDelete({ db: env.db, storage: env.storage, uid: 'owner-b', familyIds: ['test-font'] });
  assert.equal(result.ok, true);
  assert.equal(env.bucketObjects.has(ownerAServed), true);
  assert.equal(env.bucketObjects.has(ownerAOrig), true);
  assert.equal(env.bucketObjects.has(ownerBServed), false);
  assert.equal(env.bucketObjects.has(ownerBOrig), false);
  assert.equal(env.getScans(), 0);
});

test('hard-deleting shared legacy unprefixed paths preserves objects still referenced by owner-a', async () => {
  const legacyServed = 's/test-font/deadbeef/TestFont-Regular.woff2';
  const legacyOrig = 'd/test-font/deadbeef/TestFont-Regular.otf';
  const env = createMockEnv(
    {
      'owner-a__test-font': { id: 'owner-a__test-font', slug: 'test-font', ownerId: 'owner-a', faces: [{ id: 'reg', woff2: { storagePath: legacyServed }, original: { storagePath: legacyOrig } }] },
      'owner-b__test-font': { id: 'owner-b__test-font', slug: 'test-font', ownerId: 'owner-b', faces: [{ id: 'reg', woff2: { storagePath: legacyServed }, original: { storagePath: legacyOrig } }] },
    },
    [legacyServed, legacyOrig]
  );

  const resB = await applyFamilyHardDelete({ db: env.db, storage: env.storage, uid: 'owner-b', familyIds: ['test-font'] });
  assert.equal(resB.ok, true);
  assert.equal(resB.value.storagePaths.length, 0);
  assert.equal(env.bucketObjects.has(legacyServed), true);
  assert.equal(env.bucketObjects.has(legacyOrig), true);

  const resA = await applyFamilyHardDelete({ db: env.db, storage: env.storage, uid: 'owner-a', familyIds: ['test-font'] });
  assert.equal(resA.ok, true);
  assert.equal(resA.value.storagePaths.length, 2);
  assert.equal(env.bucketObjects.has(legacyServed), false);
  assert.equal(env.bucketObjects.has(legacyOrig), false);
});

test('hard-delete never deletes another tenant scoped path even without a remaining doc', async () => {
  const ownerAServed = 's/owner-a/test-font/deadbeef/TestFont-Regular.woff2';
  const env = createMockEnv(
    {
      'owner-b__test-font': { id: 'owner-b__test-font', slug: 'test-font', ownerId: 'owner-b', faces: [{ id: 'reg', woff2: { storagePath: ownerAServed } }] },
    },
    [ownerAServed]
  );

  const res = await applyFamilyHardDelete({ db: env.db, storage: env.storage, uid: 'owner-b', familyIds: ['test-font'] });
  assert.equal(res.ok, true);
  assert.equal(env.bucketObjects.has(ownerAServed), true);
});
