import { createFontBufferLruCache } from './fontBufferLruCache';
import type { SharedAbortableTask } from './fontFetchQueue';

export const DEFAULT_TRUSTED_ORIGINS = ['https://seriph.web.app', 'https://seriph.firebaseapp.com'];
const TRUSTED_PATH_RE = /\/(?:s|d)\//;

export const bufferCache = createFontBufferLruCache();
export const inFlightBuffers = new Map<string, SharedAbortableTask<ArrayBuffer | null>>();
export const faceCache = new Map<string, FontFace>();
export const inFlightFaces = new Map<string, SharedAbortableTask<FontFace | null>>();
export const facesByUid = new Map<string, Set<FontFace>>();
const uidGenerations = new Map<string, number>();

export function generationFor(uid: string): number {
  return uidGenerations.get(uid) ?? 0;
}

function trustedOrigins(): Set<string> {
  const origins = new Set(DEFAULT_TRUSTED_ORIGINS);
  const configured = process.env.NEXT_PUBLIC_CDN_BASE_URL;
  if (configured) {
    try {
      origins.add(new URL(configured).origin);
    } catch { /* ignore invalid configured origin */ }
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    origins.add(window.location.origin);
  }
  return origins;
}

export function isTrustedFontAuthUrl(rawUrl: string): boolean {
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://seriph.web.app';
    const parsed = new URL(rawUrl, base);
    const sameOrigin = typeof window !== 'undefined' && parsed.origin === window.location.origin;
    if (parsed.protocol !== 'https:' && !(sameOrigin && parsed.protocol === 'http:')) return false;
    return trustedOrigins().has(parsed.origin) && TRUSTED_PATH_RE.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function trackFace(uid: string, face: FontFace): void {
  let set = facesByUid.get(uid);
  if (!set) {
    set = new Set();
    facesByUid.set(uid, set);
  }
  set.add(face);
}

export function removeTrackedFaces(uid: string): void {
  const faces = facesByUid.get(uid);
  if (!faces) return;
  if (typeof document !== 'undefined' && document.fonts) {
    for (const face of faces) document.fonts.delete(face);
  }
  facesByUid.delete(uid);
}

function deleteByUidPrefix(map: Map<string, unknown>, uid: string): void {
  const prefix = `${uid}::`;
  for (const key of map.keys()) {
    if (key.startsWith(prefix)) map.delete(key);
  }
}

function abortInFlight<T>(map: Map<string, SharedAbortableTask<T>>, prefix?: string): void {
  for (const [key, entry] of Array.from(map.entries())) {
    if (prefix && !key.startsWith(prefix)) continue;
    map.delete(key);
    entry.controller.abort();
  }
}

export function clearAuthenticatedFontCache(uid?: string): void {
  if (uid) {
    const prefix = `${uid}::`;
    uidGenerations.set(uid, generationFor(uid) + 1);
    abortInFlight(inFlightBuffers, prefix);
    abortInFlight(inFlightFaces, prefix);
    bufferCache.deleteByPrefix(prefix);
    deleteByUidPrefix(faceCache, uid);
    removeTrackedFaces(uid);
    return;
  }
  for (const trackedUid of new Set([...facesByUid.keys(), ...uidGenerations.keys()])) {
    uidGenerations.set(trackedUid, generationFor(trackedUid) + 1);
    removeTrackedFaces(trackedUid);
  }
  abortInFlight(inFlightBuffers);
  abortInFlight(inFlightFaces);
  bufferCache.clear();
  faceCache.clear();
}
