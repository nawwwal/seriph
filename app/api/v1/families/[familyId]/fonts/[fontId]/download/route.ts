import { NextRequest, NextResponse } from 'next/server';
import type { Firestore } from 'firebase-admin/firestore';
import { getAdminDb, getAdminStorage } from '@/lib/firebase/admin';
import { isCatalogAliasDoc, mergedInto } from '@/lib/db/catalogAdapter';
import { asRecord } from '@/lib/db/catalogValues';
import { getUidFromRequest } from '@/lib/server/auth';
import { fail, unauthorized } from '@/lib/server/apiResponse';
import { findOwnedTopLevelFamily } from '@/lib/server/catalogFamilyShared';
import { isOtherTenantScopedStoragePath } from '@/lib/server/familyDeleteStorage';

export const runtime = 'nodejs';

type RouteContext = {
  params: Promise<{
    familyId: string;
    fontId: string;
  }>;
};

const CONTENT_TYPES: Record<string, string> = {
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  otf: 'font/otf',
  eot: 'application/vnd.ms-fontobject',
};

function catalogBucketName(): string {
  return (
    process.env.CATALOG_PUBLIC_BUCKET ||
    process.env.FIREBASE_CATALOG_BUCKET ||
    'seriph-fonts'
  );
}

function isAllowedDownloadPath(storagePath: string): boolean {
  if (!/^(d|s)\//.test(storagePath) || storagePath.includes('\\')) return false;
  const parts = storagePath.split('/');
  if (parts.length < 4 || parts.length > 5) return false;
  return parts.every((part) => Boolean(part) && part !== '.' && part !== '..');
}

function storagePathFromAsset(asset: unknown): string | null {
  const rec = asRecord(asset);
  if (!rec) return null;
  if (typeof rec.storagePath === 'string' && rec.storagePath.trim()) return rec.storagePath.trim();
  if (typeof rec.url === 'string' && rec.url.trim()) {
    try {
      const pathname = decodeURIComponent(new URL(rec.url).pathname);
      const match = pathname.match(/\/((?:d|s)\/.+)$/);
      return match ? match[1]! : null;
    } catch {
      return null;
    }
  }
  return null;
}

async function resolveOwnedFamilyDoc(
  db: Firestore,
  uid: string,
  familyId: string,
  visited = new Set<string>(),
): Promise<Record<string, unknown> | null> {
  if (!familyId || visited.has(familyId) || visited.size >= 8) return null;
  visited.add(familyId);
  const snap = await findOwnedTopLevelFamily(db, uid, familyId);
  const data = snap?.data();
  if (!snap?.exists || !data || data.ownerId !== uid) return null;
  const targetId = mergedInto(data);
  if (targetId) return resolveOwnedFamilyDoc(db, uid, targetId, visited);
  if (isCatalogAliasDoc(data)) return null;
  return data;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const uid = await getUidFromRequest(request);
  if (!uid) return unauthorized();
  const { familyId, fontId } = await context.params;

  try {
    const family = await resolveOwnedFamilyDoc(getAdminDb(), uid, familyId);
    if (!family) return fail('not_found', 'Family not found', 404);
    const faces = Array.isArray(family.faces) ? family.faces : [];
    const face = faces.map(asRecord).find((item) => item?.id === fontId);
    if (!face) return fail('not_found', 'Font face not found', 404);

    const storagePath = storagePathFromAsset(face.original) ?? storagePathFromAsset(face.woff2);
    if (!storagePath || !isAllowedDownloadPath(storagePath)) {
      return fail('not_found', 'Font asset not found', 404);
    }
    if (isOtherTenantScopedStoragePath(storagePath, uid)) {
      return fail('forbidden', 'Forbidden', 403);
    }

    const file = getAdminStorage().bucket(catalogBucketName()).file(storagePath);
    const [exists] = await file.exists();
    if (!exists) return fail('not_found', 'Font asset not found', 404);

    const [bytes] = await file.download();
    const rawName = storagePath.split('/').pop() || (typeof face.filename === 'string' ? face.filename : 'font');
    const safeFilename = rawName.replace(/[\u0000-\u001f\u007f"\r\n;\\]/g, '_');
    const ext = (safeFilename.split('.').pop() || '').toLowerCase();

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'Content-Type': CONTENT_TYPES[ext] || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${safeFilename}"`,
        'Cache-Control': 'private, no-store',
        Vary: 'Authorization',
      },
    });
  } catch (error) {
    console.error(`GET /api/v1/families/${familyId}/fonts/${fontId}/download failed`, error);
    return fail('internal_error', 'Failed to download font', 500);
  }
}
