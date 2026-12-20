export interface BudgetReservationResult {
  kind: "reserved" | "exists" | "exceeded";
  remainingBytes: number;
  reservationBytes: number;
}
export const DEFAULT_CANCEL_POLL_INTERVAL_MS = 2_000;
export const DEFAULT_LEASE_RENEW_INTERVAL_MS = 30_000;
export const DEFAULT_BUDGET_CHUNK_BYTES = 16 * 1024 * 1024;
export interface ThrottledCancelCheck { isCanceled(): Promise<boolean>; checkNow(): Promise<boolean>; }
export interface ChunkedBudgetReserver {
  reserve(entryPath: string, bytes: number): Promise<BudgetReservationResult>;
  commitActual(entryPath: string, declaredBytes: number, actualBytes: number): Promise<BudgetReservationResult>;
  reconcileActual(declaredBytes: number, actualBytes: number): void;
}

export function createThrottledCancelCheck(
  check?: () => Promise<boolean>,
  options?: { intervalMs?: number; now?: () => number },
): ThrottledCancelCheck {
  const intervalMs = options?.intervalMs ?? DEFAULT_CANCEL_POLL_INTERVAL_MS;
  const now = options?.now ?? Date.now;
  let canceled = false;
  let lastCheckedAt = -Infinity;
  let inFlight: Promise<boolean> | undefined;
  const run = async (force: boolean): Promise<boolean> => {
    if (!check) return false;
    if (canceled) return true;
    if (!force && now() - lastCheckedAt < intervalMs) return false;
    if (!inFlight) {
      inFlight = check().then((result) => {
        lastCheckedAt = now();
        if (result) canceled = true;
        return result;
      }).finally(() => { inFlight = undefined; });
    }
    return inFlight;
  };
  return { isCanceled: () => run(false), checkNow: () => run(true) };
}

export function defaultLeaseRenewIntervalMs(): number {
  const raw = process.env.IMPORT_TASK_LEASE_SECONDS ?? "300";
  const seconds = /^\d+$/.test(raw) ? Number(raw) : 300;
  const leaseMs = Number.isSafeInteger(seconds) && seconds >= 1 ? seconds * 1000 : 300_000;
  return Math.max(1_000, Math.min(DEFAULT_LEASE_RENEW_INTERVAL_MS, Math.floor(leaseMs / 3)));
}

export function createThrottledLeaseRenewer(
  renew: () => Promise<void>,
  options?: { intervalMs?: number; now?: () => number },
): { maybeRenew(): Promise<void> } {
  const intervalMs = options?.intervalMs ?? defaultLeaseRenewIntervalMs();
  const now = options?.now ?? Date.now;
  let lastRenewedAt = now();
  let inFlight: Promise<void> | undefined;
  return {
    async maybeRenew(): Promise<void> {
      if (now() - lastRenewedAt < intervalMs) return;
      if (!inFlight) inFlight = renew().then(() => { lastRenewedAt = now(); }).finally(() => { inFlight = undefined; });
      await inFlight;
    },
  };
}

export function createChunkedBudgetReserver(options: {
  itemId: string;
  maxBytes: number;
  reserve: (reservationId: string, bytes: number) => Promise<BudgetReservationResult>;
  reconcile?: (reservationId: string, bytes: number) => Promise<BudgetReservationResult>;
  chunkBytes?: number;
}): ChunkedBudgetReserver {
  const targetChunk = Math.min(Math.max(1, options.chunkBytes ?? DEFAULT_BUDGET_CHUNK_BYTES), options.maxBytes);
  let availableBytes = 0;
  let chunkIndex = 0;
  let lastKnownRemainingBytes = options.maxBytes;
  let chunksExhausted = false;
  let initialized = false;
  const consume = (kind: "reserved" | "exists", bytes: number): BudgetReservationResult => {
    availableBytes -= bytes;
    return { kind, remainingBytes: availableBytes + lastKnownRemainingBytes, reservationBytes: bytes };
  };
  return {
    async reserve(entryPath: string, bytes: number): Promise<BudgetReservationResult> {
      if (bytes === 0 && !initialized) {
        const probe = await options.reserve(`${options.itemId}:probe`, 0);
        initialized = true; lastKnownRemainingBytes = probe.remainingBytes;
        return { kind: probe.kind, remainingBytes: availableBytes + lastKnownRemainingBytes, reservationBytes: 0 };
      }
      if (bytes <= availableBytes) return consume("reserved", bytes);
      let lastKind: "reserved" | "exists" = "reserved";
      while (bytes > availableBytes && !chunksExhausted) {
        const result = await options.reserve(`${options.itemId}:chunk:${chunkIndex}`, Math.max(targetChunk, bytes - availableBytes));
        initialized = true; lastKnownRemainingBytes = result.remainingBytes;
        if (result.kind === "exceeded") { chunksExhausted = true; break; }
        chunkIndex += 1; availableBytes += result.reservationBytes; lastKind = result.kind;
      }
      if (bytes <= availableBytes) return consume(lastKind, bytes);
      const fallback = await options.reserve(`${options.itemId}:${entryPath}`, bytes - availableBytes);
      initialized = true; lastKnownRemainingBytes = fallback.remainingBytes;
      if (fallback.kind === "exceeded") return { kind: "exceeded", remainingBytes: availableBytes + fallback.remainingBytes, reservationBytes: 0 };
      availableBytes += fallback.reservationBytes;
      if (bytes > availableBytes) return { kind: "exceeded", remainingBytes: availableBytes + fallback.remainingBytes, reservationBytes: 0 };
      return consume(fallback.kind, bytes);
    },
    async commitActual(entryPath: string, declaredBytes: number, actualBytes: number): Promise<BudgetReservationResult> {
      const delta = actualBytes - declaredBytes;
      if (delta <= 0) return { kind: "reserved", remainingBytes: availableBytes + lastKnownRemainingBytes, reservationBytes: 0 };
      if (delta <= availableBytes) return consume("reserved", delta);
      const needed = delta - availableBytes;
      const commit = options.reconcile ?? options.reserve;
      const res = await commit(`${options.itemId}:actual:${entryPath}`, needed);
      initialized = true; lastKnownRemainingBytes = res.remainingBytes;
      if (res.kind === "exceeded" || res.reservationBytes < needed) {
        return { kind: "exceeded", remainingBytes: availableBytes + lastKnownRemainingBytes, reservationBytes: 0 };
      }
      availableBytes = Math.max(0, availableBytes + res.reservationBytes - delta);
      return { kind: res.kind, remainingBytes: availableBytes + lastKnownRemainingBytes, reservationBytes: res.reservationBytes };
    },
    reconcileActual(declaredBytes: number, actualBytes: number): void {
      if (actualBytes > declaredBytes) availableBytes = Math.max(0, availableBytes - (actualBytes - declaredBytes));
    },
  };
}
