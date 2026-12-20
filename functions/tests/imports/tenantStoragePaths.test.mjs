import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { PassThrough } from "node:stream";

const require = createRequire(import.meta.url);
const storageMod = require("firebase-admin/storage");
const { servedPath, originalPath } = require("../../lib/config/catalogConfig.js");
const { writeArtifacts } = require("../../lib/storage/writeArtifacts.js");
const { writePlannedAssets } = require("../../lib/imports/apply/writePlannedAssets.js");
const { serveFontHandler } = require("../../lib/serve/handlers.js");

test("servedPath and originalPath scope paths by ownerId and reject invalid ownerId", () => {
  const aServed = servedPath("owner-a", "test-font", "deadbeef", "TestFont-Regular.woff2");
  const bServed = servedPath("owner-b", "test-font", "deadbeef", "TestFont-Regular.woff2");
  const aOrig = originalPath("owner-a", "test-font", "deadbeef", "TestFont-Regular.otf");
  const bOrig = originalPath("owner-b", "test-font", "deadbeef", "TestFont-Regular.otf");

  assert.equal(aServed, "s/owner-a/test-font/deadbeef/TestFont-Regular.woff2");
  assert.equal(bServed, "s/owner-b/test-font/deadbeef/TestFont-Regular.woff2");
  assert.equal(aOrig, "d/owner-a/test-font/deadbeef/TestFont-Regular.otf");
  assert.equal(bOrig, "d/owner-b/test-font/deadbeef/TestFont-Regular.otf");
  assert.notEqual(aServed, bServed);
  assert.notEqual(aOrig, bOrig);

  for (const bad of ["", "   ", "owner/a", "owner\\a", "..", "../owner", "owner..a", ".", " owner-a "]) {
    assert.throws(() => servedPath(bad, "test-font", "deadbeef", "TestFont.woff2"), /Invalid ownerId/);
    assert.throws(() => originalPath(bad, "test-font", "deadbeef", "TestFont.otf"), /Invalid ownerId/);
  }
});

test("writeArtifacts writes ownerId-prefixed public bucket objects", async (t) => {
  const saved = storageMod.getStorage;
  const savedPaths = [];
  storageMod.getStorage = () => ({
    bucket: () => ({
      file: (p) => ({ save: async () => { savedPaths.push(p); } }),
    }),
  });
  t.after(() => { storageMod.getStorage = saved; });

  const result = await writeArtifacts({
    ownerId: "owner-a",
    slug: "test-font",
    version: "deadbeef",
    fileBuffer: Buffer.from("wOF2dummy"),
    format: "WOFF2",
    origExt: "woff2",
    origFilename: "TestFont-Regular.woff2",
    woff2Filename: "TestFont-Regular.woff2",
    logLabel: "TestFont-Regular.woff2",
  });

  assert.equal(result.origStoragePath, "d/owner-a/test-font/deadbeef/TestFont-Regular.woff2");
  assert.equal(result.servedStoragePath, "s/owner-a/test-font/deadbeef/TestFont-Regular.woff2");
  assert.deepEqual(savedPaths.sort(), [
    "d/owner-a/test-font/deadbeef/TestFont-Regular.woff2",
    "s/owner-a/test-font/deadbeef/TestFont-Regular.woff2",
  ]);
});

test("writePlannedAssets produces distinct ownerId-scoped paths for two tenants", async () => {
  const bytes = Buffer.from("identical-woff2-bytes");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const runFor = (ownerId) => writePlannedAssets(
    {
      ownerId,
      familyId: "test-font",
      familySlug: "test-font",
      assets: [{ assetId: "a1", itemId: "i1", sha256, format: "WOFF2" }],
      claims: [{ ownerId, batchId: "b1", itemId: "i1", assetId: "a1", sha256, bytes, originalName: "TestFont.woff2" }],
    },
    { write: async () => undefined },
  );

  const [a] = await runFor("owner-a");
  const [b] = await runFor("owner-b");
  assert.equal(a.servedPath, `s/owner-a/test-font/${sha256}/a1.woff2`);
  assert.equal(b.servedPath, `s/owner-b/test-font/${sha256}/a1.woff2`);
  assert.equal(a.originalPath, `d/owner-a/test-font/${sha256}/TestFont.woff2`);
  assert.equal(b.originalPath, `d/owner-b/test-font/${sha256}/TestFont.woff2`);
  assert.notEqual(a.servedPath, b.servedPath);
  assert.notEqual(a.originalPath, b.originalPath);
});

test("serveFontHandler serves both tenant-scoped and legacy /s/** and /d/** paths", async (t) => {
  const saved = storageMod.getStorage;
  const requested = [];
  storageMod.getStorage = () => ({
    bucket: () => ({
      file: (storagePath) => ({
        exists: async () => { requested.push(storagePath); return [true]; },
        createReadStream: () => {
          const s = new PassThrough();
          s.end("font-bytes");
          return s;
        },
      }),
    }),
  });
  t.after(() => { storageMod.getStorage = saved; });

  const ownedFamily = {
    ownerId: "owner-a",
    slug: "test-font",
    faces: [{
      woff2: { storagePath: "s/test-font/deadbeef/TestFont-Regular.woff2" },
      original: { storagePath: "d/test-font/deadbeef/TestFont-Regular.otf" },
    }],
  };
  const deps = {
    auth: { verifyIdToken: async () => ({ uid: "owner-a" }) },
    db: {
      collection: () => ({
        doc: (id) => ({
          get: async () => ({ exists: id === "owner-a__test-font", id, data: () => ownedFamily }),
        }),
      }),
    },
  };

  const invoke = async (path) => {
    const headers = {};
    let statusCode = 200;
    const res = Object.assign(new PassThrough(), {
      headersSent: false,
      set(k, v) { headers[k] = v; return this; },
      status(c) { statusCode = c; return this; },
      json() { return this; },
      send() { return this; },
    });
    await serveFontHandler({ method: "GET", path, headers: { authorization: "Bearer owner-a-token" } }, res, deps);
    return { statusCode, headers };
  };

  const newServed = await invoke("/s/owner-a/test-font/deadbeef/TestFont-Regular.woff2");
  const legacyServed = await invoke("/s/test-font/deadbeef/TestFont-Regular.woff2");
  const newDownload = await invoke("/d/owner-a/test-font/deadbeef/TestFont-Regular.otf");
  const legacyDownload = await invoke("/d/test-font/deadbeef/TestFont-Regular.otf");
  const traversal = await invoke("/s/owner-a/../owner-b/test-font/deadbeef/TestFont.woff2");

  assert.equal(newServed.statusCode, 200);
  assert.equal(legacyServed.statusCode, 200);
  assert.equal(newDownload.headers["Content-Disposition"], 'attachment; filename="TestFont-Regular.otf"');
  assert.equal(legacyDownload.headers["Content-Disposition"], 'attachment; filename="TestFont-Regular.otf"');
  assert.equal(traversal.statusCode, 400);
  assert.deepEqual(requested, [
    "s/owner-a/test-font/deadbeef/TestFont-Regular.woff2",
    "s/test-font/deadbeef/TestFont-Regular.woff2",
    "d/owner-a/test-font/deadbeef/TestFont-Regular.otf",
    "d/test-font/deadbeef/TestFont-Regular.otf",
  ]);
});
