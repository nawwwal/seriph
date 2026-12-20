import type { Firestore } from 'firebase-admin/firestore';
import type { FontFace, FontFamilyDoc } from '../models/catalog.models';
import { catalogFamilyDocId } from '../storage/catalogIdentity';
import { FAMILIES_COLLECTION } from '../storage/familyStore';
import { resolveShareToken } from './auth';

export type AssetKind = 's' | 'd';

export type AssetAuthResult =
  | { ok: true; candidatePaths: string[] }
  | { ok: false; status: 400 | 401 | 403 };

function faceStoragePaths(faces: readonly FontFace[] | undefined, kind: AssetKind): Set<string> {
  const paths = new Set<string>();
  for (const face of faces ?? []) {
    const direct = kind === 'd' ? face.original?.storagePath : face.woff2?.storagePath;
    if (typeof direct === 'string' && direct) paths.add(direct);
    for (const asset of face.assets ?? []) {
      const nested = kind === 'd' ? asset.original?.storagePath : asset.served?.storagePath;
      if (typeof nested === 'string' && nested) paths.add(nested);
    }
  }
  return paths;
}

const MAX_ALIAS_HOPS = 6;

function toOwnedFamily(
  id: string,
  ownerId: string,
  data: FirebaseFirestore.DocumentData | undefined,
): FontFamilyDoc | null {
  return data && data.ownerId === ownerId ? ({ ...data, id } as FontFamilyDoc) : null;
}

function isVisibleCanonical(doc: FontFamilyDoc): boolean {
  return doc.hidden !== true && doc.status !== 'merged' && !doc.mergedInto && !doc.aliasOf;
}

async function loadOwnedFamilyNode(
  db: Firestore,
  ownerId: string,
  key: string,
): Promise<FontFamilyDoc | null> {
  const collection = db.collection(FAMILIES_COLLECTION);
  if (key && !key.includes('/')) {
    const direct = await collection.doc(catalogFamilyDocId(ownerId, key)).get();
    if (direct.exists) {
      const owned = toOwnedFamily(direct.id, ownerId, direct.data());
      if (owned) return owned;
    }
    if (key.includes('__')) {
      const byId = await collection.doc(key).get();
      if (byId.exists) {
        const owned = toOwnedFamily(byId.id, ownerId, byId.data());
        if (owned) return owned;
      }
    }
  }
  const snap = await collection
    .where('ownerId', '==', ownerId)
    .where('slug', '==', key)
    .limit(5)
    .get();
  const ownedDocs = snap.docs
    .map((doc) => toOwnedFamily(doc.id, ownerId, doc.data()))
    .filter((doc): doc is FontFamilyDoc => doc !== null);
  return ownedDocs.find(isVisibleCanonical) ?? ownedDocs[0] ?? null;
}

async function loadOwnedFamilyBySlug(
  db: Firestore,
  ownerId: string,
  slug: string,
): Promise<FontFamilyDoc | null> {
  const visited = new Set<string>();
  let currentKey = slug;
  for (let depth = 0; depth <= MAX_ALIAS_HOPS; depth += 1) {
    if (!currentKey || visited.has(currentKey)) return null;
    visited.add(currentKey);
    const family = await loadOwnedFamilyNode(db, ownerId, currentKey);
    if (!family || family.ownerId !== ownerId) return null;
    const target = family.mergedInto ?? family.aliasOf;
    if (!target) {
      return family.status === 'merged' ? null : family;
    }
    currentKey = target;
  }
  return null;
}

export async function authorizeOwnerAssetAccess(
  db: Firestore,
  uid: string,
  kind: AssetKind,
  segments: string[],
): Promise<AssetAuthResult> {
  if (segments.length === 4) {
    if (segments[0] !== uid) return { ok: false, status: 403 };
    return { ok: true, candidatePaths: [`${kind}/${segments.join('/')}`] };
  }
  if (segments.length === 3) {
    const storagePath = `${kind}/${segments.join('/')}`;
    const family = await loadOwnedFamilyBySlug(db, uid, segments[0]!);
    if (!family || family.ownerId !== uid) return { ok: false, status: 403 };
    if (!faceStoragePaths(family.faces, kind).has(storagePath)) return { ok: false, status: 403 };
    return { ok: true, candidatePaths: [storagePath] };
  }
  return { ok: false, status: 400 };
}

export async function authorizeSharedServedAccess(
  db: Firestore,
  token: string,
  segments: string[],
): Promise<AssetAuthResult> {
  const share = await resolveShareToken(db, token);
  if (!share) return { ok: false, status: 403 };

  const familySnap = await db.collection(FAMILIES_COLLECTION).doc(share.familyId).get();
  if (!familySnap.exists) return { ok: false, status: 403 };
  const family = { ...familySnap.data(), id: familySnap.id } as FontFamilyDoc;
  if (family.ownerId !== share.ownerId || family.hidden === true || family.status === 'merged') {
    return { ok: false, status: 403 };
  }
  if (family.share && (family.share.enabled !== true || (family.share.token && family.share.token !== token))) {
    return { ok: false, status: 403 };
  }

  const allowedPaths = faceStoragePaths(family.faces, 's');
  if (segments.length === 3) {
    const ownerScoped = `s/${share.ownerId}/${segments.join('/')}`;
    const legacyPath = `s/${segments.join('/')}`;
    const candidates: string[] = [];
    if (segments[0] === share.slug || allowedPaths.has(ownerScoped)) candidates.push(ownerScoped);
    if (allowedPaths.has(legacyPath)) candidates.push(legacyPath);
    return candidates.length > 0 ? { ok: true, candidatePaths: candidates } : { ok: false, status: 403 };
  }
  if (segments.length === 4) {
    if (segments[0] !== share.ownerId) return { ok: false, status: 403 };
    const fullPath = `s/${segments.join('/')}`;
    if (segments[1] !== share.slug && !allowedPaths.has(fullPath)) return { ok: false, status: 403 };
    return { ok: true, candidatePaths: [fullPath] };
  }
  return { ok: false, status: 400 };
}
