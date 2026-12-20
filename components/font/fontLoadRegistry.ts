'use client';

type FontLoadListener = () => void;

interface FontFaceLike {
  family?: string;
}

interface FontFaceSetLoadEventLike {
  fontfaces?: Iterable<FontFaceLike> | null;
}

export interface FontFaceSetLike {
  addEventListener?: (type: string, listener: (event: FontFaceSetLoadEventLike) => void) => void;
  removeEventListener?: (type: string, listener: (event: FontFaceSetLoadEventLike) => void) => void;
  ready?: Promise<unknown>;
}

export interface FontLoadRegistry {
  subscribe: (family: string, listener: FontLoadListener) => () => void;
  notifyLoaded: (family: string) => void;
}

/** Normalize a CSS/FontFace family name for case- and quote-insensitive matching. */
export function normalizeFontFamilyName(family: string): string {
  let value = family.trim();
  const quoted = (value.startsWith("'") && value.endsWith("'")) ||
    (value.startsWith('"') && value.endsWith('"'));
  if (value.length >= 2 && quoted) value = value.slice(1, -1);
  return value.replace(/\\(['"\\])/g, '$1').trim().toLowerCase();
}

function isIterable<T>(value: unknown): value is Iterable<T> {
  return value != null && typeof (value as Iterable<T>)[Symbol.iterator] === 'function';
}

/** Create a shared font-load registry scoped by loaded FontFace family names. */
export function createFontLoadRegistry(fontSet: FontFaceSetLike | null | undefined): FontLoadRegistry {
  const listenersByFamily = new Map<string, Set<FontLoadListener>>();
  let attached = false;
  let fallbackReadyPending = false;

  const notifyAll = () => {
    for (const listeners of listenersByFamily.values()) {
      for (const listener of [...listeners]) listener();
    }
  };

  const handleLoadingDone = (event: FontFaceSetLoadEventLike) => {
    const fontfaces = event?.fontfaces;
    if (!isIterable<FontFaceLike>(fontfaces)) {
      if (fontSet?.ready && typeof fontSet.ready.then === 'function') {
        if (!fallbackReadyPending) {
          fallbackReadyPending = true;
          void fontSet.ready.then(() => {
            fallbackReadyPending = false;
            notifyAll();
          });
        }
      } else {
        notifyAll();
      }
      return;
    }

    const loadedFamilies = new Set<string>();
    for (const face of fontfaces) {
      if (typeof face?.family === 'string') {
        const normalized = normalizeFontFamilyName(face.family);
        if (normalized) loadedFamilies.add(normalized);
      }
    }
    for (const family of loadedFamilies) {
      const listeners = listenersByFamily.get(family);
      if (!listeners) continue;
      for (const listener of [...listeners]) listener();
    }
  };

  const subscribe = (family: string, listener: FontLoadListener): (() => void) => {
    const key = normalizeFontFamilyName(family);
    if (!key || !fontSet) return () => {};
    let disposed = false;
    let listeners = listenersByFamily.get(key);
    if (!listeners) {
      listeners = new Set();
      listenersByFamily.set(key, listeners);
    }
    listeners.add(listener);

    if (typeof fontSet.addEventListener === 'function') {
      if (!attached) {
        fontSet.addEventListener('loadingdone', handleLoadingDone);
        attached = true;
      }
    } else if (fontSet.ready && typeof fontSet.ready.then === 'function') {
      void fontSet.ready.then(() => { if (!disposed) listener(); });
    }

    return () => {
      if (disposed) return;
      disposed = true;
      const bucket = listenersByFamily.get(key);
      if (bucket) {
        bucket.delete(listener);
        if (bucket.size === 0) listenersByFamily.delete(key);
      }
      if (listenersByFamily.size === 0 && attached && typeof fontSet.removeEventListener === 'function') {
        fontSet.removeEventListener('loadingdone', handleLoadingDone);
        attached = false;
      }
    };
  };

  const notifyLoaded = (family: string) => {
    const key = normalizeFontFamilyName(family);
    if (!key) return;
    const listeners = listenersByFamily.get(key);
    if (!listeners) return;
    for (const listener of [...listeners]) listener();
  };

  return { subscribe, notifyLoaded };
}

let defaultRegistry: FontLoadRegistry | null = null;

/** Subscribe to matching FontFace load completions via one shared document.fonts listener. */
export function subscribeToFontFamilyLoad(family: string, listener: FontLoadListener): () => void {
  if (typeof document === 'undefined' || !document.fonts) return () => {};
  if (!defaultRegistry) {
    defaultRegistry = createFontLoadRegistry(document.fonts as unknown as FontFaceSetLike);
  }
  return defaultRegistry.subscribe(family, listener);
}

/** Notify subscribers that a FontFace for a family was programmatically added to document.fonts. */
export function notifyFontFamilyLoaded(family: string): void {
  defaultRegistry?.notifyLoaded(family);
}
