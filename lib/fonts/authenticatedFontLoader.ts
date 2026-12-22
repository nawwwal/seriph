import {
  bufferCache,
  clearAuthenticatedFontCache,
  faceCache,
  facesByUid,
  generationFor,
  inFlightBuffers,
  inFlightFaces,
  isTrustedFontAuthUrl,
  trackFace,
} from './authenticatedFontCache';
import { createAbortError, fontFetchQueue, runSharedAbortable } from './fontFetchQueue';

export { clearAuthenticatedFontCache, isTrustedFontAuthUrl };

export interface AuthenticatedFontFaceDescriptor {
  familyName: string;
  url: string;
  weight: string;
  style: 'normal' | 'italic';
  display?: FontDisplay;
}

export type IdTokenGetter = (forceRefresh?: boolean) => Promise<string>;

async function runFontBufferFetch({
  uid, url, gen, getIdToken, signal,
}: {
  uid: string;
  url: string;
  gen: number;
  getIdToken: IdTokenGetter;
  signal: AbortSignal;
}): Promise<{ buffer: ArrayBuffer | null; cacheable: boolean }> {
  const attachAuth = isTrustedFontAuthUrl(url);
  const requestOnce = async (forceRefresh: boolean) => {
    if (signal.aborted) throw createAbortError();
    if (!attachAuth) return fetch(url, { signal });
    const token = await getIdToken(forceRefresh);
    if (signal.aborted) throw createAbortError();
    return fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal });
  };
  let res = await requestOnce(false);
  if (attachAuth && res.status === 401 && generationFor(uid) === gen && !signal.aborted) {
    res = await requestOnce(true);
  }
  if (!res.ok) return { buffer: null, cacheable: res.status < 500 };
  const buffer = await res.arrayBuffer();
  if (signal.aborted) return { buffer: null, cacheable: false };
  return { buffer, cacheable: true };
}

export function fetchAuthenticatedFontBuffer({
  uid, url, getIdToken, signal,
}: {
  uid: string;
  url: string;
  getIdToken: IdTokenGetter;
  signal?: AbortSignal;
}): Promise<ArrayBuffer | null> {
  if (signal?.aborted) return Promise.resolve(null);
  const key = `${uid}::${url}`;
  const cached = bufferCache.get(key);
  if (cached !== undefined) return Promise.resolve(cached);

  const gen = generationFor(uid);
  return runSharedAbortable(
    inFlightBuffers,
    key,
    (controller) =>
      fontFetchQueue
        .enqueue((fetchSignal) => runFontBufferFetch({ uid, url, gen, getIdToken, signal: fetchSignal }), controller.signal)
        .then(({ buffer, cacheable }) => {
          if (!controller.signal.aborted && generationFor(uid) === gen && cacheable) {
            bufferCache.set(key, buffer);
          }
          return controller.signal.aborted ? null : buffer;
        })
        .catch(() => null),
    signal,
  );
}

export function loadAuthenticatedFontFace({
  uid, getIdToken, descriptor, signal,
}: {
  uid: string;
  getIdToken: IdTokenGetter;
  descriptor: AuthenticatedFontFaceDescriptor;
  signal?: AbortSignal;
}): Promise<FontFace | null> {
  if (typeof document === 'undefined' || !document.fonts || typeof FontFace === 'undefined' || signal?.aborted) {
    return Promise.resolve(null);
  }
  const key = `${uid}::${descriptor.familyName}::${descriptor.url}::${descriptor.weight}::${descriptor.style}`;
  const cachedFace = faceCache.get(key);
  if (cachedFace) return Promise.resolve(cachedFace);

  const gen = generationFor(uid);
  return runSharedAbortable(
    inFlightFaces,
    key,
    async (controller) => {
      const buffer = await fetchAuthenticatedFontBuffer({ uid, url: descriptor.url, getIdToken, signal: controller.signal });
      if (!buffer || controller.signal.aborted || generationFor(uid) !== gen) return null;
      const face = new FontFace(descriptor.familyName, buffer.slice(0), {
        weight: descriptor.weight,
        style: descriptor.style,
        display: descriptor.display ?? 'swap',
      });
      document.fonts.add(face);
      trackFace(uid, face);
      try {
        await face.load();
        if (controller.signal.aborted || generationFor(uid) !== gen) {
          document.fonts.delete(face);
          facesByUid.get(uid)?.delete(face);
          return null;
        }
        faceCache.set(key, face);
        return face;
      } catch {
        document.fonts.delete(face);
        facesByUid.get(uid)?.delete(face);
        return null;
      }
    },
    signal,
  );
}
