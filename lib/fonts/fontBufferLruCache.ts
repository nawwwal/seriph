export const DEFAULT_MAX_BUFFER_ENTRIES = 64;
export const DEFAULT_MAX_BUFFER_BYTES = 16 * 1024 * 1024;

interface BufferLruEntry {
  value: ArrayBuffer | null;
  bytes: number;
}

export interface FontBufferLruCache {
  get(key: string): ArrayBuffer | null | undefined;
  has(key: string): boolean;
  set(key: string, value: ArrayBuffer | null): void;
  delete(key: string): boolean;
  deleteByPrefix(prefix: string): void;
  clear(): void;
  readonly size: number;
  readonly totalBytes: number;
  readonly maxEntries: number;
  readonly maxBytes: number;
}

export function createFontBufferLruCache(options?: {
  maxEntries?: number;
  maxBytes?: number;
}): FontBufferLruCache {
  const maxEntries = options?.maxEntries ?? DEFAULT_MAX_BUFFER_ENTRIES;
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BUFFER_BYTES;
  const entries = new Map<string, BufferLruEntry>();
  let totalBytes = 0;

  const remove = (key: string): boolean => {
    const existing = entries.get(key);
    if (!existing) return false;
    totalBytes -= existing.bytes;
    entries.delete(key);
    return true;
  };

  return {
    get(key: string): ArrayBuffer | null | undefined {
      const existing = entries.get(key);
      if (!existing) return undefined;
      entries.delete(key);
      entries.set(key, existing);
      return existing.value;
    },
    has(key: string): boolean {
      return entries.has(key);
    },
    set(key: string, value: ArrayBuffer | null): void {
      const bytes = value ? value.byteLength : 0;
      remove(key);
      if (maxEntries <= 0 || bytes > maxBytes) return;
      entries.set(key, { value, bytes });
      totalBytes += bytes;
      while (entries.size > maxEntries || totalBytes > maxBytes) {
        const oldestKey = entries.keys().next().value;
        if (oldestKey === undefined) break;
        remove(oldestKey);
      }
    },
    delete(key: string): boolean {
      return remove(key);
    },
    deleteByPrefix(prefix: string): void {
      for (const key of Array.from(entries.keys())) {
        if (key.startsWith(prefix)) remove(key);
      }
    },
    clear(): void {
      entries.clear();
      totalBytes = 0;
    },
    get size(): number {
      return entries.size;
    },
    get totalBytes(): number {
      return totalBytes;
    },
    get maxEntries(): number {
      return maxEntries;
    },
    get maxBytes(): number {
      return maxBytes;
    },
  };
}
