'use client';

import { notifyFontFamilyLoaded } from '@/components/font/fontLoadRegistry';
import { quoteCssFontFamily } from '@/lib/utils/cssFont';

export interface AuthenticatedFontDescriptor {
  family: string;
  url: string;
  weight: string;
  style: 'normal' | 'italic';
}

export type FontTokenProvider = (forceRefresh?: boolean) => Promise<string>;

let activeOwnerUid: string | null = null;
let cacheGeneration = 0;
const bufferPromises = new Map<string, Promise<ArrayBuffer | null>>();
const facePromises = new Map<string, Promise<FontFace | null>>();
const registeredFaces = new Set<FontFace>();

function needsBearerAuth(url: string): boolean {
  return !url.startsWith('blob:') && !url.startsWith('data:');
}

function syncOwnerCache(ownerUid: string): void {
  if (activeOwnerUid !== null && activeOwnerUid !== ownerUid) {
    clearAuthenticatedFontCache();
  }
  activeOwnerUid = ownerUid;
}

async function fetchFontBuffer(
  url: string,
  getIdToken: FontTokenProvider,
): Promise<ArrayBuffer | null> {
  if (!needsBearerAuth(url)) {
    const res = await fetch(url);
    return res.ok ? res.arrayBuffer() : null;
  }
  const token = await getIdToken(false);
  let res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) {
    const refreshed = await getIdToken(true);
    res = await fetch(url, { headers: { Authorization: `Bearer ${refreshed}` } });
  }
  return res.ok ? res.arrayBuffer() : null;
}

function getOrFetchBuffer(
  ownerUid: string,
  url: string,
  getIdToken: FontTokenProvider,
): Promise<ArrayBuffer | null> {
  const key = `${ownerUid}::${url}`;
  const existing = bufferPromises.get(key);
  if (existing) return existing;
  const generation = cacheGeneration;
  const promise = fetchFontBuffer(url, getIdToken)
    .then((buffer) => {
      if (!buffer && generation === cacheGeneration) bufferPromises.delete(key);
      return buffer;
    })
    .catch(() => {
      if (generation === cacheGeneration) bufferPromises.delete(key);
      return null;
    });
  bufferPromises.set(key, promise);
  return promise;
}

export function loadAuthenticatedFontFace(params: {
  ownerUid: string;
  getIdToken: FontTokenProvider;
  descriptor: AuthenticatedFontDescriptor;
}): Promise<FontFace | null> {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined' || !document.fonts) {
    return Promise.resolve(null);
  }
  const { ownerUid, getIdToken, descriptor } = params;
  if (!ownerUid || !descriptor.url || !descriptor.family) return Promise.resolve(null);
  syncOwnerCache(ownerUid);

  const key = `${ownerUid}::${descriptor.family}::${descriptor.url}::${descriptor.weight}::${descriptor.style}`;
  const existing = facePromises.get(key);
  if (existing) return existing;

  const generation = cacheGeneration;
  const promise = getOrFetchBuffer(ownerUid, descriptor.url, getIdToken)
    .then(async (buffer) => {
      if (!buffer || generation !== cacheGeneration) return null;
      const face = new FontFace(quoteCssFontFamily(descriptor.family), buffer, {
        weight: descriptor.weight,
        style: descriptor.style,
        display: 'swap',
      });
      const loaded = await face.load();
      if (generation !== cacheGeneration) return null;
      document.fonts.add(loaded);
      registeredFaces.add(loaded);
      notifyFontFamilyLoaded(descriptor.family);
      return loaded;
    })
    .catch(() => {
      if (generation === cacheGeneration) facePromises.delete(key);
      return null;
    })
    .then((loaded) => {
      if (!loaded && generation === cacheGeneration) facePromises.delete(key);
      return loaded;
    });

  facePromises.set(key, promise);
  return promise;
}

export function loadAuthenticatedFontFaces(
  ownerUid: string,
  getIdToken: FontTokenProvider,
  descriptors: readonly AuthenticatedFontDescriptor[],
): Promise<Array<FontFace | null>> {
  return Promise.all(
    descriptors.map((descriptor) => loadAuthenticatedFontFace({ ownerUid, getIdToken, descriptor })),
  );
}

export function clearAuthenticatedFontCache(): void {
  cacheGeneration += 1;
  activeOwnerUid = null;
  bufferPromises.clear();
  facePromises.clear();
  if (typeof document !== 'undefined' && document.fonts?.delete) {
    for (const face of registeredFaces) {
      try {
        document.fonts.delete(face);
      } catch {
        /* Ignore already-removed FontFace entries */
      }
    }
  }
  registeredFaces.clear();
}
