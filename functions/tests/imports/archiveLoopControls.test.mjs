import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { Readable } from "node:stream";
import { crc32 } from "node:zlib";

const require = createRequire(import.meta.url);
const { createChunkedBudgetReserver, createThrottledCancelCheck, createThrottledLeaseRenewer } =
  require("../../lib/imports/discovery/archiveLoopControls.js");
const { handleArchive } = require("../../lib/imports/archiveWorker/handleArchive.js");
const { discoverZip } = require("../../lib/imports/discovery/discoverZip.js");

const LIMITS = { maxDepth: 2, maxEntries: 1000, maxExpandedBatchBytes: 500_000, maxEntryBytes: 100_000, maxCompressionRatio: 100, maxPathBytes: 512 };
const delay = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

function buildStoreZip(entries) {
  const locals = []; const centrals = []; let offset = 0;
  for (const { path, data } of entries) {
    const name = Buffer.from(path, "utf8"); const crc = crc32(data) >>> 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
    locals.push(local, name, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28); central.writeUInt32LE(offset, 42);
    centrals.push(central, name); offset += 30 + name.length + data.length;
  }
  const cdSize = centrals.reduce((s, b) => s + b.length, 0); const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdSize, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, eocd]);
}

function createBudgetStore(maxBytes, preUsed = 0, rpcDelayMs = 0) {
  let reservedBytes = preUsed; const reservations = new Map(); let calls = 0;
  return {
    get calls() { return calls; }, get reservedBytes() { return reservedBytes; }, get ids() { return [...reservations.keys()]; },
    async reserve(id, bytes) {
      calls += 1; await delay(rpcDelayMs);
      if (reservations.has(id)) return { kind: "exists", remainingBytes: Math.max(0, maxBytes - reservedBytes), reservationBytes: reservations.get(id) };
      if (reservedBytes + bytes > maxBytes) return { kind: "exceeded", remainingBytes: Math.max(0, maxBytes - reservedBytes), reservationBytes: 0 };
      reservedBytes += bytes; reservations.set(id, bytes);
      return { kind: "reserved", remainingBytes: maxBytes - reservedBytes, reservationBytes: bytes };
    },
  };
}

function makeArchiveFixture(count, entrySize = 16, opts = {}) {
  const payload = Buffer.alloc(entrySize, 0x41);
  const rawZip = Buffer.concat([Buffer.from("PK\x03\x04", "binary"), Buffer.alloc(196, 0x20)]);
  const counts = { cancel: 0, reserve: 0, renew: 0, persisted: 0 }; const completed = [];
  const budget = opts.budget ?? createBudgetStore(opts.maxExpandedBatchBytes ?? LIMITS.maxExpandedBatchBytes, opts.preUsed ?? 0, opts.rpcDelayMs ?? 0);
  const entries = Array.from({ length: count }, (_, i) => ({
    path: `fonts/f-${String(i).padStart(4, "0")}.otf`, type: "File", flags: 0, compressionMethod: 0,
    compressedSize: entrySize, uncompressedSize: entrySize, stream: async function* () { yield Buffer.from(payload); },
  }));
  const deps = {
    limits: { ...LIMITS, maxExpandedBatchBytes: opts.maxExpandedBatchBytes ?? LIMITS.maxExpandedBatchBytes },
    oversizedMinBytes: 100, oversizedMaxBytes: 1024, queueName: "seriph-import",
    source: { get: async () => ({ ownerId: "u1", batchId: "b1", sourceId: "s1", originalPath: "big.zip", filename: "big.zip", declaredSize: rawZip.length, uploadedSize: rawZip.length, declaredMimeType: "application/zip", storagePath: "imports/big.zip", state: "uploaded", createReadStream: () => Readable.from([rawZip]) }) },
    parser: async function* (stream) { for await (const _ of stream) { /* drain */ } for (const e of entries) yield e; },
    isCanceled: async () => { counts.cancel += 1; await delay(opts.rpcDelayMs ?? 0); return opts.cancelAfter ? counts.cancel >= opts.cancelAfter : false; },
    lease: { claim: async () => ({ kind: "claimed", attempt: 1 }), renew: async () => { counts.renew += 1; await delay(opts.rpcDelayMs ?? 0); }, fail: async () => {}, complete: async () => {} },
    persistence: { createArchive: async () => {}, reserve: async ({ reservationId, bytes }) => { counts.reserve += 1; return budget.reserve(reservationId, bytes); }, persistChild: async () => { counts.persisted += 1; }, completeArchive: async (data) => { completed.push(data); }, transitionSource: async () => {}, updateArchiveMetadata: async () => {} },
  };
  const request = { headers: { "x-cloudtasks-taskname": "task-1", "x-cloudtasks-queuename": "seriph-import" }, body: { kind: "discover_source", ownerId: "u1", batchId: "b1", resourceId: "s1", planVersion: 1 } };
  return { deps, request, counts, completed, budget };
}

test("archiveLoopControls throttle cancellation, gate lease renewal, and chunk budget with fallback", async () => {
  let now = 10_000; let cancelCalls = 0; let canceled = false;
  const cancel = createThrottledCancelCheck(async () => { cancelCalls += 1; return canceled; }, { intervalMs: 2_000, now: () => now });
  assert.equal(await cancel.isCanceled(), false); assert.equal(await cancel.isCanceled(), false); assert.equal(cancelCalls, 1);
  now += 2_000; canceled = true;
  assert.equal(await cancel.isCanceled(), true); assert.equal(await cancel.checkNow(), true); assert.equal(cancelCalls, 2);

  let renewCalls = 0;
  const renewer = createThrottledLeaseRenewer(async () => { renewCalls += 1; }, { intervalMs: 30_000, now: () => now });
  await renewer.maybeRenew(); assert.equal(renewCalls, 0);
  now += 30_000; await renewer.maybeRenew(); assert.equal(renewCalls, 1);

  const store = createBudgetStore(100, 45);
  const reserver = createChunkedBudgetReserver({ itemId: "arc", maxBytes: 100, chunkBytes: 40, reserve: (id, b) => store.reserve(id, b) });
  assert.equal((await reserver.reserve("a.otf", 30)).kind, "reserved");
  assert.equal((await reserver.reserve("b.otf", 20)).kind, "reserved");
  assert.equal((await reserver.reserve("c.otf", 10)).kind, "exceeded");
  assert.equal((await reserver.reserve("d.otf", 5)).kind, "reserved");
  assert.deepEqual(store.ids, ["arc:chunk:0", "arc:b.otf", "arc:d.otf"]);
});

test("handleArchive handles 500 entries with exact expanded_size, idempotent retries, and immediate cancel", async () => {
  const maxBytes = 500 * 16;
  const budget = createBudgetStore(maxBytes, 100 * 16);
  const run1 = makeArchiveFixture(500, 16, { maxExpandedBatchBytes: maxBytes, budget });
  assert.equal((await handleArchive(run1.request, run1.deps)).status, 204);
  assert.equal(run1.completed[0].expectedChildren, 400);
  assert.equal(run1.completed[0].reviews.filter((r) => r.reasonCode === "expanded_size").length, 100);

  const run2 = makeArchiveFixture(500, 16, { maxExpandedBatchBytes: maxBytes, budget });
  assert.equal((await handleArchive(run2.request, run2.deps)).status, 204);
  assert.equal(run2.completed[0].expectedChildren, 400);
  assert.equal(run2.completed[0].reviews.filter((r) => r.reasonCode === "expanded_size").length, 100);

  const canceledRun = makeArchiveFixture(500, 16, { cancelAfter: 4 });
  assert.equal((await handleArchive(canceledRun.request, canceledRun.deps)).status, 204);
  assert.equal(canceledRun.counts.persisted, 0);
  assert.equal(canceledRun.counts.cancel, 4);
});

test("discoverZip batches 500 entries, enforces exact fallback budget, retries idempotently, and checks final cancel", async () => {
  const entries = Array.from({ length: 500 }, (_, i) => ({ path: `f-${String(i).padStart(4, "0")}.otf`, data: Buffer.alloc(16, 0x42) }));
  const zipBytes = buildStoreZip(entries);
  const fullBudget = createBudgetStore(500 * 16);
  let cancelChecks = 0;
  const base = { ownerId: "u1", batchId: "b1", sourceId: "s1", originalPath: "a.zip", archiveLineage: [], filename: "a.zip", extension: ".zip", declaredMimeType: "application/zip", archiveItemId: "arc-1", bytes: zipBytes, limits: { ...LIMITS, maxExpandedBatchBytes: 500 * 16 } };
  const full = await discoverZip({ ...base, reserve: (id, b) => fullBudget.reserve(id, b), isCanceled: async () => { cancelChecks += 1; return false; } });
  assert.equal(full.children.length, 500);
  assert.equal(fullBudget.calls, 1);
  assert.deepEqual(fullBudget.ids, ["arc-1:archive"]);
  assert.equal(cancelChecks, 2);

  const tightBudget = createBudgetStore(500 * 16, 100 * 16);
  const r1 = await discoverZip({ ...base, reserve: (id, b) => tightBudget.reserve(id, b) });
  const r2 = await discoverZip({ ...base, reserve: (id, b) => tightBudget.reserve(id, b) });
  assert.equal(r1.children.length, 400); assert.equal(r2.children.length, 400);
  assert.equal(r1.reviews.filter((r) => r.reasonCode === "expanded_size").length, 100);
  assert.equal(r2.reviews.filter((r) => r.reasonCode === "expanded_size").length, 100);

  let finalCalls = 0;
  const canceled = await discoverZip({ ...base, isCanceled: async () => { finalCalls += 1; return finalCalls >= 2; } });
  assert.equal(canceled.canceled, true);
  assert.equal(finalCalls, 2);
});

test("benchmark: 500-entry archive reduces Firestore RPCs and elapsed time vs per-entry unthrottled I/O", async () => {
  const rpcDelayMs = 1;
  const t0 = performance.now();
  for (let i = 0; i < 500; i += 1) { for (let j = 0; j < 5; j += 1) await delay(rpcDelayMs); }
  const beforeMs = performance.now() - t0;

  const after = makeArchiveFixture(500, 16, { rpcDelayMs });
  const t1 = performance.now();
  assert.equal((await handleArchive(after.request, after.deps)).status, 204);
  const afterMs = performance.now() - t1;
  const afterCalls = after.counts.cancel + after.counts.reserve + after.counts.renew;
  assert.equal(after.completed[0].expectedChildren, 500);
  assert.ok(afterCalls <= 12, `expected O(1) calls, got ${afterCalls}`);
  assert.ok(afterMs < beforeMs / 5, `expected major speedup: before=${beforeMs.toFixed(1)}ms after=${afterMs.toFixed(1)}ms`);
  console.log(`[benchmark 500 entries] before: 2500 RPCs in ${beforeMs.toFixed(1)}ms | after: ${afterCalls} RPCs (cancel=${after.counts.cancel}, reserve=${after.counts.reserve}, renew=${after.counts.renew}) in ${afterMs.toFixed(1)}ms`);
});
