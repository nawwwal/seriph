import type { Request } from 'express';
import { getAuth, type Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import type { FontShareDoc } from '../models/catalog.models';

export const FONT_SHARES_COLLECTION = 'fontShares';

export type BearerAuthResult =
  | { status: 'missing' }
  | { status: 'invalid' }
  | { status: 'ok'; uid: string };

export async function verifyBearerUid(
  req: Request,
  auth: Pick<Auth, 'verifyIdToken'> = getAuth(),
): Promise<BearerAuthResult> {
  const raw = req.headers?.authorization;
  const header = Array.isArray(raw) ? raw[0] || '' : raw || '';
  if (!header) return { status: 'missing' };
  if (!header.startsWith('Bearer ')) return { status: 'invalid' };
  const token = header.slice('Bearer '.length).trim();
  if (!token) return { status: 'invalid' };
  try {
    const decoded = await auth.verifyIdToken(token);
    return decoded?.uid ? { status: 'ok', uid: decoded.uid } : { status: 'invalid' };
  } catch {
    return { status: 'invalid' };
  }
}

export function isValidShareToken(token: string): boolean {
  return Boolean(
    token &&
    token.length >= 8 &&
    token.length <= 128 &&
    !token.includes('/') &&
    !token.includes('..') &&
    /^[A-Za-z0-9_-]+$/.test(token),
  );
}

export async function resolveShareToken(
  db: Firestore,
  rawToken: string,
): Promise<FontShareDoc | null> {
  const token = rawToken.trim();
  if (!isValidShareToken(token)) return null;
  const snap = await db.collection(FONT_SHARES_COLLECTION).doc(token).get();
  if (!snap.exists) return null;
  const data = snap.data();
  if (!data || data.enabled !== true) return null;
  if (typeof data.ownerId !== 'string' || !data.ownerId.trim()) return null;
  if (typeof data.familyId !== 'string' || !data.familyId.trim()) return null;
  if (typeof data.slug !== 'string' || !data.slug.trim()) return null;
  return {
    token,
    ownerId: data.ownerId.trim(),
    familyId: data.familyId.trim(),
    slug: data.slug.trim(),
    enabled: true,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

/** Rewrite a stored served URL into a public share URL without exposing raw ownerId. */
export function toPublicSharedFontUrl(rawUrl: string, ownerId: string, token: string): string {
  try {
    const parsed = new URL(rawUrl);
    const ownerPrefix = `/s/${encodeURIComponent(ownerId)}/`;
    const rawPrefix = `/s/${ownerId}/`;
    if (parsed.pathname.startsWith(ownerPrefix)) {
      parsed.pathname = `/s/${parsed.pathname.slice(ownerPrefix.length)}`;
    } else if (parsed.pathname.startsWith(rawPrefix)) {
      parsed.pathname = `/s/${parsed.pathname.slice(rawPrefix.length)}`;
    }
    parsed.searchParams.set('token', token);
    return parsed.toString();
  } catch {
    const sep = rawUrl.includes('?') ? '&' : '?';
    return `${rawUrl}${sep}token=${encodeURIComponent(token)}`;
  }
}
