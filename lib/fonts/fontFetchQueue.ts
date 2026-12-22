export const DEFAULT_FONT_FETCH_CONCURRENCY = 6;

export function createAbortError(): Error {
  const err = new Error('Font fetch aborted');
  err.name = 'AbortError';
  return err;
}

interface QueuedFetchEntry<T> {
  task: (signal: AbortSignal) => Promise<T>;
  signal: AbortSignal;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
  onAbort?: () => void;
}

export function createFontFetchQueue(limit = DEFAULT_FONT_FETCH_CONCURRENCY) {
  const queued: Array<QueuedFetchEntry<unknown>> = [];
  let active = 0;

  const drain = () => {
    while (active < limit && queued.length > 0) {
      const next = queued.shift()!;
      if (next.onAbort) next.signal.removeEventListener('abort', next.onAbort);
      if (next.signal.aborted) {
        next.reject(createAbortError());
        continue;
      }
      active += 1;
      Promise.resolve()
        .then(() => next.task(next.signal))
        .then(next.resolve, next.reject)
        .finally(() => {
          active -= 1;
          drain();
        });
    }
  };

  return {
    enqueue<T>(task: (signal: AbortSignal) => Promise<T>, signal: AbortSignal): Promise<T> {
      if (signal.aborted) return Promise.reject(createAbortError());
      return new Promise<T>((resolve, reject) => {
        const entry: QueuedFetchEntry<T> = { task, signal, resolve, reject };
        const onAbort = () => {
          const idx = queued.indexOf(entry as QueuedFetchEntry<unknown>);
          if (idx !== -1) {
            queued.splice(idx, 1);
            signal.removeEventListener('abort', onAbort);
            reject(createAbortError());
          }
        };
        entry.onAbort = onAbort;
        signal.addEventListener('abort', onAbort, { once: true });
        queued.push(entry as QueuedFetchEntry<unknown>);
        drain();
      });
    },
    get activeCount(): number {
      return active;
    },
    get queuedCount(): number {
      return queued.length;
    },
  };
}

export interface SharedAbortableTask<T> {
  controller: AbortController;
  promise: Promise<T | null>;
  activeConsumers: number;
  settled: boolean;
  onAllAborted: () => void;
}

export function attachAbortConsumer<T>(
  entry: SharedAbortableTask<T>,
  signal?: AbortSignal,
): Promise<T | null> {
  if (signal?.aborted) return Promise.resolve(null);
  entry.activeConsumers += 1;
  if (!signal) return entry.promise;

  return new Promise<T | null>((resolve) => {
    let done = false;
    const onAbort = () => {
      if (done) return;
      done = true;
      entry.activeConsumers -= 1;
      if (!entry.settled && entry.activeConsumers <= 0) {
        entry.onAllAborted();
        entry.controller.abort();
      }
      resolve(null);
    };
    signal.addEventListener('abort', onAbort, { once: true });
    entry.promise.then(
      (value) => {
        if (done) return;
        done = true;
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      () => {
        if (done) return;
        done = true;
        signal.removeEventListener('abort', onAbort);
        resolve(null);
      },
    );
  });
}

export function runSharedAbortable<T>(
  inFlight: Map<string, SharedAbortableTask<T>>,
  key: string,
  start: (controller: AbortController) => Promise<T | null>,
  signal?: AbortSignal,
): Promise<T | null> {
  const existing = inFlight.get(key);
  if (existing) return attachAbortConsumer(existing, signal);

  const controller = new AbortController();
  const entry: SharedAbortableTask<T> = {
    controller,
    promise: Promise.resolve(null),
    activeConsumers: 0,
    settled: false,
    onAllAborted: () => {
      if (inFlight.get(key) === entry) inFlight.delete(key);
    },
  };
  entry.promise = start(controller).finally(() => {
    entry.settled = true;
    if (inFlight.get(key) === entry) inFlight.delete(key);
  });
  inFlight.set(key, entry);
  return attachAbortConsumer(entry, signal);
}

export const fontFetchQueue = createFontFetchQueue(DEFAULT_FONT_FETCH_CONCURRENCY);
