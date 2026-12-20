import type { Firestore } from 'firebase-admin/firestore';
import type { Storage } from 'firebase-admin/storage';
import { FAMILIES_COLLECTION, PUBLIC_BUCKET, type CatalogFamily } from '@/lib/server/familyMutationTypes';
import { faceList, isRecord } from '@/lib/server/familyMutationUtils';

function isValidOwnerSegment(uid: string): boolean {
  return (
    uid.length > 0 &&
    uid === uid.trim() &&
    !uid.includes('/') &&
    !uid.includes('\\') &&
    !uid.includes('..') &&
    uid !== '.'
  );
}

function hasUnsafePathSegments(storagePath: string): boolean {
  const parts = storagePath.split('/');
  return parts.length === 0 || parts.some((part) => !part || part === '.' || part === '..');
}

export function isTenantScopedStoragePath(storagePath: string, uid: string): boolean {
  if (!isValidOwnerSegment(uid) || hasUnsafePathSegments(storagePath)) return false;
  return storagePath.startsWith(`s/${uid}/`) || storagePath.startsWith(`d/${uid}/`);
}

export function isOtherTenantScopedStoragePath(storagePath: string, uid: string): boolean {
  if (hasUnsafePathSegments(storagePath)) return false;
  const parts = storagePath.split('/');
  if (parts.length !== 5 || (parts[0] !== 's' && parts[0] !== 'd')) return false;
  return parts[1] !== uid;
}

function collectReferencedPathsFromFamily(data: CatalogFamily, targets: Set<string>, found: Set<string>): void {
  for (const face of faceList(data)) {
    if (typeof face.woff2?.storagePath === 'string' && targets.has(face.woff2.storagePath)) {
      found.add(face.woff2.storagePath);
    }
    if (typeof face.original?.storagePath === 'string' && targets.has(face.original.storagePath)) {
      found.add(face.original.storagePath);
    }
    if (Array.isArray(face.assets)) {
      for (const asset of face.assets) {
        if (!isRecord(asset)) continue;
        const served = isRecord(asset.served) ? asset.served.storagePath : undefined;
        const original = isRecord(asset.original) ? asset.original.storagePath : undefined;
        if (typeof served === 'string' && targets.has(served)) found.add(served);
        if (typeof original === 'string' && targets.has(original)) found.add(original);
      }
    }
  }
}

export async function findReferencedStoragePaths(
  db: Firestore,
  candidatePaths: string[],
  excludedDocIds: ReadonlySet<string> = new Set()
): Promise<Set<string>> {
  const targets = new Set(candidatePaths);
  const found = new Set<string>();
  if (targets.size === 0) return found;

  const collection = db.collection(FAMILIES_COLLECTION);
  const snap = typeof collection.select === 'function'
    ? await collection.select('faces').get()
    : await collection.get();

  for (const doc of snap.docs) {
    if (excludedDocIds.has(doc.id)) continue;
    const data = doc.data() as CatalogFamily | undefined;
    if (data) collectReferencedPathsFromFamily(data, targets, found);
    if (found.size === targets.size) break;
  }
  return found;
}

export async function resolveDeletableStoragePaths(
  db: Firestore,
  uid: string,
  paths: string[],
  excludedDocIds: ReadonlySet<string> = new Set()
): Promise<string[]> {
  const ownedPaths: string[] = [];
  const legacyPaths: string[] = [];

  for (const storagePath of paths) {
    if (!storagePath || hasUnsafePathSegments(storagePath)) continue;
    if (isTenantScopedStoragePath(storagePath, uid)) {
      ownedPaths.push(storagePath);
    } else if (!isOtherTenantScopedStoragePath(storagePath, uid)) {
      legacyPaths.push(storagePath);
    }
  }

  if (legacyPaths.length === 0) return ownedPaths;

  try {
    const referenced = await findReferencedStoragePaths(db, legacyPaths, excludedDocIds);
    const unreferencedLegacy = legacyPaths.filter((path) => !referenced.has(path));
    return [...ownedPaths, ...unreferencedLegacy];
  } catch (error) {
    console.warn('Skipping legacy storage cleanup because reference check failed', { error });
    return ownedPaths;
  }
}

async function deleteStoragePath(storage: Storage, storagePath: string): Promise<void> {
  try {
    await storage.bucket(PUBLIC_BUCKET).file(storagePath).delete();
  } catch (error) {
    if (isRecord(error) && (error.code === 404 || error.code === '404')) return;
    throw error;
  }
}

export async function cleanupStorage(storage: Storage, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const results = await Promise.allSettled(paths.map((path) => deleteStoragePath(storage, path)));
  const failed = results.filter((result) => result.status === 'rejected');
  if (failed.length > 0) console.warn('Family hard-delete storage cleanup failed', { failedCount: failed.length });
}
