import {
  bufferCache,
  clearAuthenticatedFontCache,
  faceCache,
  facesByUid,
  generationFor,
  isTrustedFontAuthUrl,
  trackFace,
} from './authenticatedFontCache';

export { clearAuthenticatedFontCache, isTrustedFontAuthUrl };

export interface AuthenticatedFontFaceDescriptor {
  familyName: string;
  url: string;
  weight: string;
  style: 'normal' | 'italic';
  display?: FontDisplay;
}

export type IdTokenGetter = (forceRefresh?: boolean) => Promise<string>;

export function fetchAuthenticatedFontBuffer({
  uid,
  url,
  getIdToken,
}: {
  uid: string;
  url: string;
  getIdToken: IdTokenGetter;
}): Promise<ArrayBuffer | null> {
  const key = `${uid}::${url}`;
  const existing = bufferCache.get(key);
  if (existing) return existing;

  const gen = generationFor(uid);
  const attachAuth = isTrustedFontAuthUrl(url);
  const promise = (async (): Promise<ArrayBuffer | null> => {
    try {
      const requestOnce = async (forceRefresh: boolean) => {
        if (!attachAuth) return fetch(url);
        const token = await getIdToken(forceRefresh);
        return fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      };
      let res = await requestOnce(false);
      if (attachAuth && res.status === 401 && generationFor(uid) === gen) {
        res = await requestOnce(true);
      }
      if (!res.ok) {
        if (res.status >= 500 && generationFor(uid) === gen) bufferCache.delete(key);
        return null;
      }
      return await res.arrayBuffer();
    } catch {
      if (generationFor(uid) === gen) bufferCache.delete(key);
      return null;
    }
  })();

  bufferCache.set(key, promise);
  return promise;
}

export function loadAuthenticatedFontFace({
  uid,
  getIdToken,
  descriptor,
}: {
  uid: string;
  getIdToken: IdTokenGetter;
  descriptor: AuthenticatedFontFaceDescriptor;
}): Promise<FontFace | null> {
  if (typeof document === 'undefined' || !document.fonts || typeof FontFace === 'undefined') {
    return Promise.resolve(null);
  }
  const key = `${uid}::${descriptor.familyName}::${descriptor.url}::${descriptor.weight}::${descriptor.style}`;
  const existing = faceCache.get(key);
  if (existing) return existing;

  const gen = generationFor(uid);
  const promise = (async (): Promise<FontFace | null> => {
    const buffer = await fetchAuthenticatedFontBuffer({ uid, url: descriptor.url, getIdToken });
    if (!buffer || generationFor(uid) !== gen) return null;
    const face = new FontFace(descriptor.familyName, buffer.slice(0), {
      weight: descriptor.weight,
      style: descriptor.style,
      display: descriptor.display ?? 'swap',
    });
    document.fonts.add(face);
    trackFace(uid, face);
    try {
      await face.load();
      if (generationFor(uid) !== gen) {
        document.fonts.delete(face);
        facesByUid.get(uid)?.delete(face);
        return null;
      }
      return face;
    } catch {
      document.fonts.delete(face);
      facesByUid.get(uid)?.delete(face);
      if (generationFor(uid) === gen) faceCache.delete(key);
      return null;
    }
  })();

  faceCache.set(key, promise);
  return promise;
}
