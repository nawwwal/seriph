import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const authMod = require("firebase-admin/auth");
const firestoreMod = require("firebase-admin/firestore");
const storageMod = require("firebase-admin/storage");
const parserMod = require("../../lib/parser/fontParser.js");
const transcodeMod = require("../../lib/storage/transcode.js");
const jobStoreMod = require("../../lib/enrichment/jobs/jobStore.js");
const summaryMod = require("../../lib/storage/catalogSummary.js");
const { fontContentType, writeArtifacts } = require("../../lib/storage/writeArtifacts.js");
const { handleFastIngestRequest } = require("../../lib/imports/fast/ingestBatchFast.js");

test("fontContentType maps allowlisted formats and falls back to application/octet-stream", () => {
  assert.equal(fontContentType("TTF"), "font/ttf");
  assert.equal(fontContentType("OTF"), "font/otf");
  assert.equal(fontContentType("WOFF"), "font/woff");
  assert.equal(fontContentType("WOFF2"), "font/woff2");
  assert.equal(fontContentType("EOT"), "application/octet-stream");
  assert.equal(fontContentType("text/html"), "application/octet-stream");
  assert.equal(fontContentType(""), "application/octet-stream");
});

test("writeArtifacts sets allowlisted Content-Type on original and fallback served objects", async (t) => {
  const saved = [];
  const origGetStorage = storageMod.getStorage;
  const origToWoff2 = transcodeMod.toWoff2;
  storageMod.getStorage = () => ({
    bucket: (name) => ({
      file: (path) => ({
        save: async (_buf, opts) => { saved.push({ bucket: name, path, contentType: opts.contentType }); },
      }),
    }),
  });
  transcodeMod.toWoff2 = async (_buf, fmt) => (fmt === "TTF" ? Buffer.from("woff2") : null);
  t.after(() => { storageMod.getStorage = origGetStorage; transcodeMod.toWoff2 = origToWoff2; });

  await writeArtifacts({ ownerId: "owner-1", slug: "f1", version: "v1", fileBuffer: Buffer.from("ttf"), format: "TTF", origFilename: "F1.ttf", woff2Filename: "F1.woff2", logLabel: "F1.ttf" });
  await writeArtifacts({ ownerId: "owner-1", slug: "f2", version: "v1", fileBuffer: Buffer.from("woff"), format: "WOFF", origFilename: "F2.woff", woff2Filename: "F2.woff2", logLabel: "F2.woff" });
  await writeArtifacts({ ownerId: "owner-1", slug: "f3", version: "v1", fileBuffer: Buffer.from("eot"), format: "EOT", origFilename: "F3.eot", woff2Filename: "F3.woff2", logLabel: "F3.eot" });

  assert.deepEqual(saved.map((s) => [s.path, s.contentType]), [
    ["d/owner-1/f1/v1/F1.ttf", "font/ttf"],
    ["s/owner-1/f1/v1/F1.woff2", "font/woff2"],
    ["d/owner-1/f2/v1/F2.woff", "font/woff"],
    ["s/owner-1/f2/v1/F2.woff", "font/woff"],
    ["d/owner-1/f3/v1/F3.eot", "application/octet-stream"],
    ["s/owner-1/f3/v1/F3.eot", "application/octet-stream"],
  ]);
});

test("handleFastIngestRequest ignores client contentType and writes parsed font MIME type", async (t) => {
  const savedObjects = [];
  const families = new Map();
  const orig = {
    getAuth: authMod.getAuth, getFirestore: firestoreMod.getFirestore, getStorage: storageMod.getStorage,
    parse: parserMod.serverParseFontFile, toWoff2: transcodeMod.toWoff2,
    job: jobStoreMod.ensureQueuedEnrichmentJob, rebuild: summaryMod.rebuildCatalogSummary,
  };
  authMod.getAuth = () => ({ verifyIdToken: async () => ({ uid: "test-user-1" }) });
  firestoreMod.getFirestore = () => ({
    collection: () => ({ doc: (id) => ({ id, set: async (d) => { families.set(id, d); } }) }),
    runTransaction: async (fn) => fn({
      get: async (ref) => ({ exists: families.has(ref.id), data: () => families.get(ref.id) }),
      set: (ref, d) => { families.set(ref.id, d); },
    }),
  });
  storageMod.getStorage = () => ({
    bucket: (name) => ({
      file: (path) => ({
        download: async () => [Buffer.from("fake-ttf-bytes")],
        delete: async () => undefined,
        save: async (_buf, opts) => { savedObjects.push({ bucket: name, path, contentType: opts.contentType }); },
      }),
    }),
  });
  parserMod.serverParseFontFile = async () => ({
    familyName: "VerifyTestFont", subfamilyName: "Regular", styleName: "Regular", weight: 400, italic: false, format: "TTF", classification: "Sans Serif",
  });
  transcodeMod.toWoff2 = async () => null;
  jobStoreMod.ensureQueuedEnrichmentJob = async () => ({ job: { jobId: "job-1" } });
  summaryMod.rebuildCatalogSummary = async () => undefined;
  t.after(() => {
    authMod.getAuth = orig.getAuth; firestoreMod.getFirestore = orig.getFirestore; storageMod.getStorage = orig.getStorage;
    parserMod.serverParseFontFile = orig.parse; transcodeMod.toWoff2 = orig.toWoff2;
    jobStoreMod.ensureQueuedEnrichmentJob = orig.job; summaryMod.rebuildCatalogSummary = orig.rebuild;
  });

  let statusCode = 0; let resBody = null;
  const res = { status(c) { statusCode = c; return this; }, json(b) { resBody = b; }, send() {} };
  await handleFastIngestRequest({
    method: "POST",
    headers: { authorization: "Bearer valid-token" },
    body: { files: [{ storagePath: "intake/test-user-1/fast/test.ttf", filename: "test.ttf", contentType: "text/plain; x-marker=unvalidated" }] },
  }, res);

  assert.equal(statusCode, 200);
  assert.equal(resBody.failed.length, 0);
  assert.equal(resBody.families.length, 1);
  assert.equal(savedObjects.length, 2);
  for (const obj of savedObjects) {
    assert.equal(obj.bucket, "seriph-fonts");
    assert.equal(obj.contentType, "font/ttf");
    assert.notEqual(obj.contentType, "text/plain; x-marker=unvalidated");
  }
  assert.ok(savedObjects.some((o) => o.path.startsWith("d/test-user-1/verifytestfont/") && o.path.endsWith("/VerifyTestFont-Regular.ttf")));
  assert.ok(savedObjects.some((o) => o.path.startsWith("s/test-user-1/verifytestfont/") && o.path.endsWith("/VerifyTestFont-Regular.ttf")));
});
