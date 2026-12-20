import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { Readable } from "node:stream";
import { crc32, deflateRawSync } from "node:zlib";
import { randomBytes } from "node:crypto";

const require = createRequire(import.meta.url);
const { createArchiveWorkerServer } = require("../../lib/imports/archiveWorker/server.js");
const { handleArchive } = require("../../lib/imports/archiveWorker/handleArchive.js");
const { discoverZip } = require("../../lib/imports/discovery/discoverZip.js");
const { reconcileArchiveBytesOnce } = require("../../lib/imports/store/batchStore.js");

const LIMITS = { maxDepth: 2, maxEntries: 1000, maxExpandedBatchBytes: 80 * 1024, maxEntryBytes: 128 * 1024, maxCompressionRatio: 100, maxPathBytes: 512 };

function buildDeflateZip(entries, { streaming = false, zeroUncompressed = false } = {}) {
  const locals = []; const centrals = []; let offset = 0;
  for (const { path, data } of entries) {
    const name = Buffer.from(path, "utf8"); const crc = crc32(data) >>> 0; const deflated = deflateRawSync(data);
    const flags = streaming ? 0x0008 : 0; const uSize = zeroUncompressed ? 0 : data.length;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(flags, 6); local.writeUInt16LE(8, 8);
    local.writeUInt32LE(streaming ? 0 : crc, 14); local.writeUInt32LE(streaming ? 0 : deflated.length, 18);
    local.writeUInt32LE(streaming ? 0 : uSize, 22); local.writeUInt16LE(name.length, 26);
    locals.push(local, name, deflated);
    if (streaming) {
      const dd = Buffer.alloc(16);
      dd.writeUInt32LE(0x08074b50, 0); dd.writeUInt32LE(crc, 4); dd.writeUInt32LE(deflated.length, 8); dd.writeUInt32LE(data.length, 12);
      locals.push(dd);
    }
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8); central.writeUInt16LE(8, 10); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(deflated.length, 20); central.writeUInt32LE(uSize, 24);
    central.writeUInt16LE(name.length, 28); central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += 30 + name.length + deflated.length + (streaming ? 16 : 0);
  }
  const cdSize = centrals.reduce((s, b) => s + b.length, 0); const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdSize, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, eocd]);
}

function makeBudget(maxBytes) {
  let reservedBytes = 0; const reservations = new Map();
  return {
    get reservedBytes() { return reservedBytes; },
    async reserve(id, bytes) {
      if (reservations.has(id)) return { kind: "exists", remainingBytes: Math.max(0, maxBytes - reservedBytes), reservationBytes: reservations.get(id) };
      if (reservedBytes + bytes > maxBytes) return { kind: "exceeded", remainingBytes: Math.max(0, maxBytes - reservedBytes), reservationBytes: 0 };
      reservedBytes += bytes; reservations.set(id, bytes);
      return { kind: "reserved", remainingBytes: maxBytes - reservedBytes, reservationBytes: bytes };
    },
  };
}

async function postWorkerZip(zipBytes, limits = LIMITS) {
  const budget = makeBudget(limits.maxExpandedBatchBytes); const persisted = []; const completed = [];
  const server = createArchiveWorkerServer({
    limits, oversizedMinBytes: 1, oversizedMaxBytes: 10 * 1024 * 1024, queueName: "seriph-import",
    source: { get: async () => ({ ownerId: "u1", batchId: "b1", sourceId: "s1", originalPath: "a.zip", filename: "a.zip", declaredSize: zipBytes.length, uploadedSize: zipBytes.length, declaredMimeType: "application/zip", storagePath: "imports/a.zip", state: "uploaded", createReadStream: () => Readable.from([zipBytes]) }) },
    lease: { claim: async () => ({ kind: "claimed", attempt: 1 }), renew: async () => {}, fail: async () => {}, complete: async () => {} },
    persistence: { createArchive: async () => {}, reserve: ({ reservationId, bytes }) => budget.reserve(reservationId, bytes), persistChild: async (child) => { persisted.push(child.staging.bytes.byteLength); }, completeArchive: async (data) => { completed.push(data); }, transitionSource: async () => {}, updateArchiveMetadata: async () => {} },
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-cloudtasks-taskname": "t1", "x-cloudtasks-queuename": "seriph-import" },
      body: JSON.stringify({ kind: "discover_source", ownerId: "u1", batchId: "b1", resourceId: "s1", planVersion: 1 }),
    });
    return { status: res.status, budget, persisted, completed: completed[0] };
  } finally {
    await new Promise((r) => server.close(r));
  }
}

test("createArchiveWorkerServer rejects bit-3 streaming ZIP exceeding compression ratio and enforces expanded budget", async () => {
  const bombZip = buildDeflateZip([{ path: "a.otf", data: Buffer.alloc(64 * 1024, 0x41) }, { path: "b.otf", data: Buffer.alloc(64 * 1024, 0x41) }], { streaming: true });
  const bomb = await postWorkerZip(bombZip);
  assert.equal(bomb.status, 204);
  assert.equal(bomb.persisted.length, 0);
  assert.equal(bomb.budget.reservedBytes, 0);
  assert.ok(bomb.completed.reviews.some((r) => r.reasonCode === "compression_ratio"));

  const bigZip = buildDeflateZip([{ path: "r1.otf", data: randomBytes(50 * 1024) }, { path: "r2.otf", data: randomBytes(50 * 1024) }], { streaming: true });
  const big = await postWorkerZip(bigZip);
  assert.equal(big.status, 204);
  const totalPersisted = big.persisted.reduce((s, n) => s + n, 0);
  assert.equal(totalPersisted, 50 * 1024);
  assert.equal(big.budget.reservedBytes, totalPersisted);
  assert.ok(big.completed.reviews.some((r) => r.reasonCode === "expanded_size"));
});

test("discoverZip rejects crafted zero-uncompressedSize ZIPs for ratio and expanded_size and reconciles budget idempotently", async () => {
  const base = { ownerId: "u1", batchId: "b1", sourceId: "s1", originalPath: "c.zip", archiveLineage: [], filename: "c.zip", extension: ".zip", declaredMimeType: "application/zip", archiveItemId: "arc-c", limits: LIMITS };
  const bombZip = buildDeflateZip([{ path: "a.otf", data: Buffer.alloc(64 * 1024, 0x41) }, { path: "b.otf", data: Buffer.alloc(64 * 1024, 0x41) }], { zeroUncompressed: true });
  const bombBudget = makeBudget(LIMITS.maxExpandedBatchBytes);
  const bombRes = await discoverZip({ ...base, bytes: bombZip, reserve: (id, b) => bombBudget.reserve(id, b) });
  assert.equal(bombRes.children.length, 0);
  assert.equal(bombBudget.reservedBytes, 0);
  assert.equal(bombRes.reviews.filter((r) => r.reasonCode === "compression_ratio").length, 2);

  const bigZip = buildDeflateZip([{ path: "r1.otf", data: randomBytes(50 * 1024) }, { path: "r2.otf", data: randomBytes(50 * 1024) }], { zeroUncompressed: true });
  const bigBudget = makeBudget(LIMITS.maxExpandedBatchBytes);
  const r1 = await discoverZip({ ...base, bytes: bigZip, reserve: (id, b) => bigBudget.reserve(id, b) });
  const r2 = await discoverZip({ ...base, bytes: bigZip, reserve: (id, b) => bigBudget.reserve(id, b) });
  assert.equal(r1.children.length, 1); assert.equal(r2.children.length, 1);
  assert.equal(bigBudget.reservedBytes, 50 * 1024);
  assert.ok(r1.reviews.some((r) => r.reasonCode === "expanded_size"));
});

test("legitimate 0-byte files in standard and streaming ZIPs succeed without compression_ratio false positives", async () => {
  const emptyStd = buildDeflateZip([{ path: "empty.txt", data: Buffer.alloc(0) }]);
  const stdRes = await discoverZip({ ownerId: "u1", batchId: "b1", sourceId: "s1", originalPath: "e.zip", archiveLineage: [], filename: "e.zip", extension: ".zip", declaredMimeType: "application/zip", archiveItemId: "arc-e", bytes: emptyStd, limits: LIMITS });
  assert.equal(stdRes.children.length, 1); assert.equal(stdRes.reviews.length, 0);

  const emptyStream = buildDeflateZip([{ path: "empty.txt", data: Buffer.alloc(0) }], { streaming: true });
  const streamRes = await postWorkerZip(emptyStream);
  assert.equal(streamRes.status, 204); assert.equal(streamRes.persisted.length, 1); assert.equal(streamRes.completed.reviews.length, 0);
});

test("reconcileArchiveBytesOnce charges deltas atomically, rejects overflow, and is idempotent on retries", async () => {
  const doc = { archiveBudget: { reservedBytes: 0, maxBytes: 100, reservations: {} } };
  const fakeDb = {
    collection: () => ({ doc: () => ({ collection: () => ({ doc: () => ({}) }) }) }),
    async runTransaction(fn) {
      return fn({
        async get() { return { exists: true, data: () => doc }; },
        update(_ref, patch) { if (patch.archiveBudget) doc.archiveBudget = patch.archiveBudget; },
      });
    },
  };
  const first = await reconcileArchiveBytesOnce(fakeDb, { ownerId: "u", batchId: "b", reservationId: "r1", bytes: 60, maxBytes: 100 });
  assert.equal(first.kind, "reserved"); assert.equal(doc.archiveBudget.reservedBytes, 60);
  const retry = await reconcileArchiveBytesOnce(fakeDb, { ownerId: "u", batchId: "b", reservationId: "r1", bytes: 60, maxBytes: 100 });
  assert.equal(retry.kind, "exists"); assert.equal(doc.archiveBudget.reservedBytes, 60);
  const grow = await reconcileArchiveBytesOnce(fakeDb, { ownerId: "u", batchId: "b", reservationId: "r1", bytes: 90, maxBytes: 100 });
  assert.equal(grow.kind, "reserved"); assert.equal(doc.archiveBudget.reservedBytes, 90);
  const overflow = await reconcileArchiveBytesOnce(fakeDb, { ownerId: "u", batchId: "b", reservationId: "r2", bytes: 20, maxBytes: 100 });
  assert.equal(overflow.kind, "exceeded"); assert.equal(doc.archiveBudget.reservedBytes, 90);
  assert.equal(typeof handleArchive, "function");
});
