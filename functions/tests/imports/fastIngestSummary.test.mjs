import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const firestoreMod = require("firebase-admin/firestore");
const authMod = require("firebase-admin/auth");
const storageMod = require("firebase-admin/storage");
const parserMod = require("../../lib/parser/fontParser.js");
const artifactsMod = require("../../lib/storage/writeArtifacts.js");
const jobStoreMod = require("../../lib/enrichment/jobs/jobStore.js");
const summaryMod = require("../../lib/storage/catalogSummary.js");
const { upsertFace } = require("../../lib/storage/familyStore.js");
const { handleFastIngestRequest } = require("../../lib/imports/fast/ingestBatchFast.js");

function createFakeFirestore(ownerId, seedFamilyCount = 0) {
  const families = new Map();
  const summaries = new Map();
  const metrics = { familyScanPages: 0, familyScanDocs: 0, summaryTransactions: 0 };
  for (let i = 0; i < seedFamilyCount; i += 1) {
    const id = `${ownerId}__seed-${String(i).padStart(4, "0")}`;
    families.set(id, { id, ownerId, name: `Seed ${i}`, styleCount: 2, faces: [{ id: "r" }, { id: "b" }], createdAt: new Date(1700000000000 + i * 1000), hidden: false });
  }
  const makeQuery = (ownerFilter, cursorId, limitN) => ({
    where: (f, _op, v) => makeQuery(f === "ownerId" ? v : ownerFilter, cursorId, limitN),
    select: () => makeQuery(ownerFilter, cursorId, limitN),
    orderBy: () => makeQuery(ownerFilter, cursorId, limitN),
    startAfter: (doc) => makeQuery(ownerFilter, doc.id, limitN),
    limit: (n) => makeQuery(ownerFilter, cursorId, n),
    async get() {
      const all = [...families.entries()].filter(([, d]) => !ownerFilter || d.ownerId === ownerFilter).sort(([a], [b]) => a.localeCompare(b));
      const start = cursorId ? all.findIndex(([id]) => id > cursorId) : 0;
      const slice = start === -1 ? [] : all.slice(start, start + (limitN ?? all.length));
      metrics.familyScanPages += 1;
      metrics.familyScanDocs += slice.length;
      return { empty: slice.length === 0, docs: slice.map(([id, d]) => ({ id, data: () => d })) };
    },
  });
  const db = {
    collection: (name) => ({
      doc: (id) => ({ id, col: name, set: async (d, o) => { (name === "fontfamilies" ? families : summaries).set(id, o?.merge ? { ...((name === "fontfamilies" ? families : summaries).get(id) || {}), ...d } : d); } }),
      where: (f, _op, v) => makeQuery(f === "ownerId" ? v : undefined, undefined, undefined),
    }),
    async runTransaction(fn) {
      let touchedSummary = false;
      const tx = {
        async get(ref) {
          if (ref.col === "catalogSummaries") touchedSummary = true;
          const val = (ref.col === "fontfamilies" ? families : summaries).get(ref.id);
          return { exists: val !== undefined, data: () => val };
        },
        set(ref, data, opts) {
          if (ref.col === "catalogSummaries") touchedSummary = true;
          const store = ref.col === "fontfamilies" ? families : summaries;
          store.set(ref.id, opts?.merge ? { ...(store.get(ref.id) || {}), ...data } : data);
        },
      };
      const result = await fn(tx);
      if (touchedSummary) metrics.summaryTransactions += 1;
      return result;
    },
  };
  return { db, families, summaries, metrics };
}

function patchFastIngestDeps(t, db, parseOverride) {
  const saved = {
    getFirestore: firestoreMod.getFirestore, getAuth: authMod.getAuth, getStorage: storageMod.getStorage,
    parse: parserMod.serverParseFontFile, write: artifactsMod.writeArtifacts,
    job: jobStoreMod.ensureQueuedEnrichmentJob, rebuild: summaryMod.rebuildCatalogSummary,
  };
  let rebuildCalls = 0;
  firestoreMod.getFirestore = () => db;
  authMod.getAuth = () => ({ verifyIdToken: async () => ({ uid: "owner-1" }) });
  storageMod.getStorage = () => ({ bucket: () => ({ file: (p) => ({ download: async () => [Buffer.from(p)], delete: async () => undefined }) }) });
  parserMod.serverParseFontFile = parseOverride ?? (async (_b, name) => ({ familyName: name.replace(/\.woff2$/, ""), styleName: "Regular", weight: 400, italic: false, format: "WOFF2", classification: "Sans Serif" }));
  artifactsMod.writeArtifacts = async ({ slug, version, origFilename, woff2Filename }) => ({ origStoragePath: `s/${slug}/${version}/${origFilename}`, servedStoragePath: `s/${slug}/${version}/${woff2Filename}`, servedFilename: woff2Filename });
  jobStoreMod.ensureQueuedEnrichmentJob = async () => ({ job: { jobId: "job-1" } });
  summaryMod.rebuildCatalogSummary = async (...args) => { rebuildCalls += 1; return saved.rebuild(...args); };
  t.after(() => {
    firestoreMod.getFirestore = saved.getFirestore; authMod.getAuth = saved.getAuth; storageMod.getStorage = saved.getStorage;
    parserMod.serverParseFontFile = saved.parse; artifactsMod.writeArtifacts = saved.write;
    jobStoreMod.ensureQueuedEnrichmentJob = saved.job; summaryMod.rebuildCatalogSummary = saved.rebuild;
  });
  return () => rebuildCalls;
}

const sampleFace = { id: "reg", styleName: "Regular", weight: 400, weightName: "Regular", width: 100, italic: false, isVariable: false, format: "WOFF2", fileSize: 100, servedFilename: "A.woff2", servedStoragePath: "s/a/1/A.woff2", origStoragePath: "s/a/1/A.woff2", contentHash: "abc" };

test("upsertFace rebuilds summary by default and skips when skipSummaryRebuild is true", async (t) => {
  const { db, summaries, metrics } = createFakeFirestore("owner-1", 5);
  const getRebuildCalls = patchFastIngestDeps(t, db);
  await upsertFace({ slug: "alpha", name: "Alpha", fileBase: "Alpha", category: "sans-serif", ownerId: "owner-1", face: sampleFace }, db);
  assert.equal(getRebuildCalls(), 1);
  assert.equal(metrics.summaryTransactions, 1);
  assert.equal(summaries.get("owner-1")?.familyCount, 6);

  await upsertFace({ slug: "beta", name: "Beta", fileBase: "Beta", category: "sans-serif", ownerId: "owner-1", face: sampleFace, skipSummaryRebuild: true }, db);
  assert.equal(getRebuildCalls(), 1);
  assert.equal(metrics.summaryTransactions, 1);
});

test("handleFastIngestRequest rebuilds catalog summary once for 24 files in a 500-family catalog", async (t) => {
  const { db, summaries, metrics } = createFakeFirestore("owner-1", 500);
  const getRebuildCalls = patchFastIngestDeps(t, db);
  const files = Array.from({ length: 24 }, (_, i) => ({ storagePath: `intake/owner-1/fast/f${i}.woff2`, filename: `BatchFont${i}.woff2` }));
  let statusCode = 0; let body = null;
  const res = { status(c) { statusCode = c; return this; }, json(b) { body = b; }, send() {} };
  await handleFastIngestRequest({ method: "POST", headers: { authorization: "Bearer tok" }, body: { files, batchId: "fast-batch-24" } }, res);
  assert.equal(statusCode, 200);
  assert.equal(body.families.length, 24);
  assert.equal(body.failed.length, 0);
  assert.equal(getRebuildCalls(), 1);
  assert.equal(metrics.summaryTransactions, 1);
  assert.equal(metrics.familyScanDocs, 524);
  assert.equal(metrics.familyScanPages, 3);
  assert.equal(summaries.get("owner-1")?.familyCount, 524);
});

test("handleFastIngestRequest skips summary rebuild when all files fail and rebuilds once on partial success", async (t) => {
  const { db: dbFail, metrics: mFail } = createFakeFirestore("owner-1", 10);
  const getFailCalls = patchFastIngestDeps(t, dbFail, async () => null);
  let body = null;
  const res = { status() { return this; }, json(b) { body = b; }, send() {} };
  const files = [{ storagePath: "intake/owner-1/fast/bad.woff2", filename: "Bad.woff2" }, { storagePath: "intake/owner-1/fast/good.woff2", filename: "Good.woff2" }];
  await handleFastIngestRequest({ method: "POST", headers: { authorization: "Bearer tok" }, body: { files } }, res);
  assert.equal(body.families.length, 0);
  assert.equal(body.failed.length, 2);
  assert.equal(getFailCalls(), 0);
  assert.equal(mFail.summaryTransactions, 0);

  const { db: dbPart, metrics: mPart } = createFakeFirestore("owner-1", 10);
  const getPartCalls = patchFastIngestDeps(t, dbPart, async (_b, name) => (name === "Bad.woff2" ? null : { familyName: "Good", styleName: "Regular", weight: 400, italic: false, format: "WOFF2", classification: "Sans Serif" }));
  await handleFastIngestRequest({ method: "POST", headers: { authorization: "Bearer tok" }, body: { files } }, res);
  assert.equal(body.families.length, 1);
  assert.equal(body.failed.length, 1);
  assert.equal(getPartCalls(), 1);
  assert.equal(mPart.summaryTransactions, 1);
});
