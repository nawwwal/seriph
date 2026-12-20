import { randomBytes } from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { isCatalogAliasDoc, mergedInto } from '@/lib/db/catalogAdapter';
import type { FontFamilyShare } from '@/models/font-family.models';
import { findOwnedTopLevelFamily } from '@/lib/server/catalogFamilyShared';

export const FONT_SHARES_COLLECTION = 'fontShares';

export type ShareAction = 'enable' | 'disable' | 'rotate';

export function generateShareToken(): string {
  return randomBytes(24).toString('base64url');
}

function readExistingShare(raw: unknown): { enabled: boolean; token?: string } {
  if (!raw || typeof raw !== 'object') return { enabled: false };
  const record = raw as Record<string, unknown>;
  return {
    enabled: record.enabled === true,
    token: typeof record.token === 'string' && record.token.trim() ? record.token.trim() : undefined,
  };
}

export async function updateOwnedFamilyShare({
  db,
  uid,
  familyId,
  action,
  visited = new Set<string>(),
}: {
  db: Firestore;
  uid: string;
  familyId: string;
  action: ShareAction;
  visited?: Set<string>;
}): Promise<FontFamilyShare | null> {
  if (!familyId || visited.has(familyId) || visited.size >= 8) return null;
  visited.add(familyId);

  const snap = await findOwnedTopLevelFamily(db, uid, familyId);
  const current = snap?.data();
  if (!snap?.exists || !current || current.ownerId !== uid) return null;
  const targetId = mergedInto(current);
  if (targetId) return updateOwnedFamilyShare({ db, uid, familyId: targetId, action, visited });
  if (isCatalogAliasDoc(current)) return null;

  const slug = typeof current.slug === 'string' && current.slug ? current.slug : snap.id;
  const existing = readExistingShare(current.share);
  const now = FieldValue.serverTimestamp();
  const updatedAt = new Date().toISOString();
  const batch = db.batch();

  if (action === 'disable') {
    if (existing.token) {
      batch.set(
        db.collection(FONT_SHARES_COLLECTION).doc(existing.token),
        { enabled: false, updatedAt: now },
        { merge: true },
      );
    }
    batch.set(
      snap.ref,
      { share: { enabled: false, token: FieldValue.delete(), updatedAt: now }, updatedAt: now },
      { merge: true },
    );
    await batch.commit();
    return { enabled: false, updatedAt };
  }

  if (action === 'enable' && existing.enabled && existing.token) {
    batch.set(
      db.collection(FONT_SHARES_COLLECTION).doc(existing.token),
      { token: existing.token, ownerId: uid, familyId: snap.id, slug, enabled: true, updatedAt: now },
      { merge: true },
    );
    await batch.commit();
    return { enabled: true, token: existing.token, updatedAt };
  }

  const nextToken = generateShareToken();
  if (existing.token) {
    batch.set(
      db.collection(FONT_SHARES_COLLECTION).doc(existing.token),
      { enabled: false, updatedAt: now },
      { merge: true },
    );
  }
  batch.set(db.collection(FONT_SHARES_COLLECTION).doc(nextToken), {
    token: nextToken,
    ownerId: uid,
    familyId: snap.id,
    slug,
    enabled: true,
    createdAt: now,
    updatedAt: now,
  });
  batch.set(
    snap.ref,
    { share: { enabled: true, token: nextToken, updatedAt: now }, updatedAt: now },
    { merge: true },
  );
  await batch.commit();
  return { enabled: true, token: nextToken, updatedAt };
}
