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

const { listAliasInputsForTargets } = loadTs(resolve(rootDir, 'lib/server/familyDeleteStore.ts'));
const EXPECTED_SELECT = ['id', 'ownerId', 'slug', 'mergedInto', 'aliasOf', 'faces'];

function createMockDb(records) {
  const queries = [];
  let docsRead = 0;
  let bytesTransferred = 0;
  const makeQuery = (filters = [], fields = null) => ({
    where(field, op, value) {
      if (op === 'in' && (!Array.isArray(value) || value.length === 0 || value.length > 30)) {
        throw new Error(`Invalid Firestore "in" clause length: ${Array.isArray(value) ? value.length : 'non-array'}`);
      }
      return makeQuery([...filters, { field, op, value }], fields);
    },
    select(...selectFields) {
      return makeQuery(filters, selectFields);
    },
    async get() {
      queries.push({ filters, fields });
      const matched = records.filter((rec) => filters.every(({ field, op, value }) => (
        op === '==' ? rec.data[field] === value : op === 'in' && value.includes(rec.data[field])
      )));
      const docs = matched.map((rec) => {
        const projected = fields
          ? Object.fromEntries(fields.filter((f) => f in rec.data).map((f) => [f, rec.data[f]]))
          : { ...rec.data };
        docsRead += 1;
        bytesTransferred += Buffer.byteLength(JSON.stringify(projected), 'utf8');
        return { id: rec.id, data: () => projected };
      });
      return { docs };
    },
  });
  return {
    db: { collection: () => makeQuery() },
    stats: () => ({ queries, docsRead, bytesTransferred }),
  };
}

test('listAliasInputsForTargets short-circuits without querying when targetIds is empty', async () => {
  const { db, stats } = createMockDb([{ id: 'a1', data: { ownerId: 'u1', mergedInto: 'f1' } }]);
  assert.deepEqual(await listAliasInputsForTargets(db, 'u1', []), []);
  assert.deepEqual(await listAliasInputsForTargets(db, 'u1', ['', '   ']), []);
  assert.equal(stats().queries.length, 0);
  assert.equal(stats().docsRead, 0);
});

test('listAliasInputsForTargets projects required fields and deduplicates dual-pointer aliases', async () => {
  const records = [
    { id: 'both', data: { id: 'both', slug: 'both-slug', ownerId: 'u1', mergedInto: 't1', aliasOf: 't1', faces: [{ id: 'f1' }], text_vec: [1, 2, 3], enrichment: { mood: 'warm' } } },
    { id: 'merged-only', data: { slug: 'merged-slug', ownerId: 'u1', mergedInto: 't1', faces: [], mood_vec: [4, 5] } },
    { id: 'legacy-alias', data: { slug: 'legacy-slug', ownerId: 'u1', aliasOf: 't1', faces: [], image_vec: [6, 7] } },
    { id: 'other-owner', data: { slug: 'other', ownerId: 'u2', mergedInto: 't1', aliasOf: 't1' } },
  ];
  const { db, stats } = createMockDb(records);
  const result = await listAliasInputsForTargets(db, 'u1', ['t1']);

  assert.deepEqual(result.map((r) => r.docId).sort(), ['both', 'legacy-alias', 'merged-only']);
  assert.equal(stats().queries.length, 2);
  for (const query of stats().queries) assert.deepEqual(query.fields, EXPECTED_SELECT);
  for (const item of result) {
    assert.equal('text_vec' in item.input.data, false);
    assert.equal('mood_vec' in item.input.data, false);
    assert.equal('image_vec' in item.input.data, false);
    assert.equal('enrichment' in item.input.data, false);
  }
});

test('listAliasInputsForTargets chunks targetIds into groups of at most 30', async () => {
  const targetIds = Array.from({ length: 65 }, (_, i) => `fam-${i}`);
  const records = [
    { id: 'a0', data: { ownerId: 'u1', mergedInto: 'fam-0', slug: 'a0' } },
    { id: 'a31', data: { ownerId: 'u1', aliasOf: 'fam-31', slug: 'a31' } },
    { id: 'a64', data: { ownerId: 'u1', mergedInto: 'fam-64', aliasOf: 'fam-64', slug: 'a64' } },
  ];
  const { db, stats } = createMockDb(records);
  const result = await listAliasInputsForTargets(db, 'u1', [...targetIds, 'fam-0', 'fam-64']);

  assert.deepEqual(result.map((r) => r.docId).sort(), ['a0', 'a31', 'a64']);
  assert.equal(stats().queries.length, 6);
  const chunkSizes = stats().queries.map((q) => q.filters.find((f) => f.op === 'in').value.length);
  assert.deepEqual(chunkSizes, [30, 30, 30, 30, 5, 5]);
});

test('payload benchmark: deleting 1 family in a 500-family catalog with 64 KB vectors', async () => {
  const vec16Kb = 'x'.repeat(16 * 1024);
  const catalog = Array.from({ length: 500 }, (_, i) => ({
    id: `fam-${i}`,
    data: {
      id: `fam-${i}`,
      slug: `fam-${i}`,
      ownerId: 'u1',
      ...(i === 499 ? { mergedInto: 'fam-0', aliasOf: 'fam-0' } : {}),
      faces: [{ id: `face-${i}`, woff2: { storagePath: `fonts/fam-${i}.woff2` } }],
      text_vec: vec16Kb,
      mood_vec: vec16Kb,
      use_case_vec: vec16Kb,
      image_vec: vec16Kb,
    },
  }));

  const baseline = createMockDb(catalog);
  await baseline.db.collection('fontfamilies').where('ownerId', '==', 'u1').get();
  const baseStats = baseline.stats();

  const optimized = createMockDb(catalog);
  const aliases = await listAliasInputsForTargets(optimized.db, 'u1', ['fam-0']);
  const optStats = optimized.stats();

  assert.equal(aliases.length, 1);
  assert.equal(baseStats.docsRead, 500);
  assert.ok(baseStats.bytesTransferred >= 500 * 64 * 1024);
  assert.equal(optStats.docsRead, 2);
  assert.ok(optStats.bytesTransferred < 4 * 1024);
  console.log(
    `[familyDeleteStore benchmark] baseline: ${baseStats.docsRead} docs, ${(baseStats.bytesTransferred / (1024 * 1024)).toFixed(2)} MiB (${baseStats.bytesTransferred} B) | ` +
    `post-fix: ${optStats.docsRead} docs, ${(optStats.bytesTransferred / 1024).toFixed(2)} KiB (${optStats.bytesTransferred} B)`
  );
});
