import { type Firestore } from 'firebase-admin/firestore';
import { catalogFamilyDocId } from '../storage/catalogIdentity';
import { FAMILIES_COLLECTION } from '../storage/familyStore';
import type { FontFamilyDoc } from '../models/catalog.models';

export const CSS2_FAMILY_FIELDS = [
  'slug',
  'name',
  'faces',
  'status',
  'hidden',
  'mergedInto',
  'aliasOf',
  'ownerId',
  'share',
] as const;
const SLUG_BATCH_LIMIT = 30;
const MAX_ALIAS_HOPS = 6;

export interface Css2LookupOptions {
  ownerId?: string;
  allowedFamilyId?: string;
  shareToken?: string;
}

interface PendingAlias {
  sourceSlug: string;
  targetSlug: string;
  visited: Set<string>;
}

function toFamilyDoc(id: string, data: FirebaseFirestore.DocumentData | undefined): FontFamilyDoc | null {
  return data ? ({ ...data, id, slug: data.slug ?? id } as FontFamilyDoc) : null;
}

function isVisibleCanonical(doc: FontFamilyDoc): boolean {
  return doc.hidden !== true && doc.status !== 'merged' && !doc.mergedInto && !doc.aliasOf;
}

function pickPreferredFamily(docs: FontFamilyDoc[]): FontFamilyDoc {
  return docs.find(isVisibleCanonical) ?? docs[0]!;
}

function isAllowedResolvedFamily(
  doc: FontFamilyDoc,
  ownerId: string,
  allowedFamilyId?: string,
  shareToken?: string,
): boolean {
  if (doc.ownerId !== ownerId || doc.status === 'merged' || doc.hidden === true) return false;
  if (!allowedFamilyId) return true;
  if (doc.id !== allowedFamilyId) return false;
  if (!doc.share) return true;
  if (doc.share.enabled !== true) return false;
  return !doc.share.token || doc.share.token === shareToken;
}

async function fetchFamiliesBatch(
  db: Firestore,
  ownerId: string,
  slugs: string[],
  cache: Map<string, FontFamilyDoc | null>,
): Promise<void> {
  const uniqueSlugs = [...new Set(slugs)].filter((slug) => !cache.has(slug));
  if (uniqueSlugs.length === 0) return;

  const collection = db.collection(FAMILIES_COLLECTION);
  const chunks: string[][] = [];
  for (let i = 0; i < uniqueSlugs.length; i += SLUG_BATCH_LIMIT) {
    chunks.push(uniqueSlugs.slice(i, i + SLUG_BATCH_LIMIT));
  }

  const snaps = await Promise.all(
    chunks.map((batchSlugs) =>
      collection
        .where('ownerId', '==', ownerId)
        .where('slug', 'in', batchSlugs)
        .select(...CSS2_FAMILY_FIELDS)
        .get(),
    ),
  );

  const grouped = new Map<string, FontFamilyDoc[]>();
  for (const snap of snaps) {
    for (const snapDoc of snap.docs) {
      const family = toFamilyDoc(snapDoc.id, snapDoc.data());
      if (!family || family.ownerId !== ownerId) continue;
      const list = grouped.get(family.slug);
      if (list) list.push(family);
      else grouped.set(family.slug, [family]);
    }
  }

  const missingSlugs: string[] = [];
  for (const slug of uniqueSlugs) {
    const docs = grouped.get(slug);
    if (docs && docs.length > 0) {
      cache.set(slug, pickPreferredFamily(docs));
    } else if (slug.length > 0 && !slug.includes('/')) {
      missingSlugs.push(slug);
    } else {
      cache.set(slug, null);
    }
  }

  if (missingSlugs.length === 0) return;
  const refs = missingSlugs.map((slug) => collection.doc(catalogFamilyDocId(ownerId, slug)));
  const directSnaps = await db.getAll(...refs, { fieldMask: [...CSS2_FAMILY_FIELDS] });
  for (let i = 0; i < missingSlugs.length; i += 1) {
    const snap = directSnaps[i];
    const family = snap?.exists ? toFamilyDoc(snap.id, snap.data()) : null;
    cache.set(missingSlugs[i]!, family && family.ownerId === ownerId ? family : null);
  }
}

export async function loadCssFamiliesBySlug(
  db: Firestore,
  slugs: string[],
  options: Css2LookupOptions = {},
): Promise<Map<string, FontFamilyDoc>> {
  const bySlug = new Map<string, FontFamilyDoc>();
  const ownerId = options.ownerId?.trim();
  const uniqueSlugs = [...new Set(slugs)];
  if (!ownerId || uniqueSlugs.length === 0) return bySlug;

  const cache = new Map<string, FontFamilyDoc | null>();
  await fetchFamiliesBatch(db, ownerId, uniqueSlugs, cache);

  let pending: PendingAlias[] = [];
  for (const slug of uniqueSlugs) {
    const family = cache.get(slug);
    if (!family || family.ownerId !== ownerId) continue;
    const targetSlug = family.mergedInto ?? family.aliasOf;
    if (targetSlug) pending.push({ sourceSlug: slug, targetSlug, visited: new Set<string>() });
    else if (isAllowedResolvedFamily(family, ownerId, options.allowedFamilyId, options.shareToken)) bySlug.set(slug, family);
  }

  for (let depth = 0; depth < MAX_ALIAS_HOPS && pending.length > 0; depth += 1) {
    const active = pending.filter((alias) => !alias.visited.has(alias.targetSlug));
    if (active.length === 0) break;

    const toFetch = active
      .map((alias) => alias.targetSlug)
      .filter((slug) => !bySlug.has(slug) && !cache.has(slug));
    if (toFetch.length > 0) await fetchFamiliesBatch(db, ownerId, toFetch, cache);

    const nextPending: PendingAlias[] = [];
    for (const alias of active) {
      alias.visited.add(alias.targetSlug);
      const next = bySlug.get(alias.targetSlug) ?? cache.get(alias.targetSlug) ?? null;
      if (!next || next.ownerId !== ownerId) continue;
      const hop = next.mergedInto ?? next.aliasOf;
      if (hop) {
        if (!alias.visited.has(hop)) nextPending.push({ sourceSlug: alias.sourceSlug, targetSlug: hop, visited: alias.visited });
        continue;
      }
      if (isAllowedResolvedFamily(next, ownerId, options.allowedFamilyId, options.shareToken)) bySlug.set(alias.sourceSlug, next);
    }
    pending = nextPending;
  }

  return bySlug;
}
