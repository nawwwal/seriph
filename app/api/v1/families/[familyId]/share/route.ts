import { NextRequest } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { getUidFromRequest } from '@/lib/server/auth';
import { readJsonObject } from '@/lib/server/apiRequest';
import { fail, ok, unauthorized } from '@/lib/server/apiResponse';
import { updateOwnedFamilyShare, type ShareAction } from '@/lib/server/familyShare';

export const runtime = 'nodejs';

type RouteContext = {
  params: Promise<{
    familyId: string;
  }>;
};

const VALID_ACTIONS = new Set<ShareAction>(['enable', 'disable', 'rotate']);

export async function POST(request: NextRequest, context: RouteContext) {
  const uid = await getUidFromRequest(request);
  if (!uid) return unauthorized();
  const { familyId } = await context.params;

  try {
    const body = await readJsonObject(request);
    if (!body.ok) return fail('bad_request', body.message, 400);
    const rawAction = body.value.action;
    if (typeof rawAction !== 'string' || !VALID_ACTIONS.has(rawAction as ShareAction)) {
      return fail('bad_request', 'action must be one of enable, disable, or rotate', 400);
    }

    const share = await updateOwnedFamilyShare({
      db: getAdminDb(),
      uid,
      familyId,
      action: rawAction as ShareAction,
    });
    if (!share) return fail('not_found', 'Family not found', 404);
    return ok({ share }, { headers: { 'Cache-Control': 'private, no-store', Vary: 'Authorization' } });
  } catch (error) {
    console.error(`POST /api/v1/families/${familyId}/share failed`, error);
    return fail('internal_error', 'Failed to update family sharing', 500);
  }
}
