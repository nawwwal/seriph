import type { Firestore } from "firebase-admin/firestore";
import type { FontFamilyDoc } from "../models/catalog.models";
import { FAMILIES_COLLECTION } from "../storage/familyStore";
import { SEARCH_RESULT_FIELDS } from "./searchLanes";
import { isSearchableStatus } from "./searchFilters";
import { computeFamilyLexicalMetadata, type FamilyLexicalMetadata } from "./lexicalMetadata";
import { asNumberVector } from "./vectorValue";
import { quantizeMrlVector } from "./vectorMath";

export interface IndexedFamilyEntry {
  id: string;
  family: FontFamilyDoc;
  textVec?: Int8Array;
  imageVec?: Int8Array;
  moodVec?: Int8Array;
  useCaseVec?: Int8Array;
  normalizedName?: string;
  tokenSet?: ReadonlySet<string>;
  hasSansToken?: boolean;
  canonicalClass?: string | null;
  normalizedClass?: string;
  filterClass?: string;
}

export function ensureEntryLexicalMetadata(entry: IndexedFamilyEntry): FamilyLexicalMetadata {
  if (
    entry.normalizedName !== undefined &&
    entry.tokenSet !== undefined &&
    entry.hasSansToken !== undefined &&
    entry.canonicalClass !== undefined &&
    entry.normalizedClass !== undefined &&
    entry.filterClass !== undefined
  ) {
    return entry as FamilyLexicalMetadata;
  }
  const meta = computeFamilyLexicalMetadata(entry.family);
  if (Object.isExtensible(entry)) {
    entry.normalizedName = meta.normalizedName;
    entry.tokenSet = meta.tokenSet;
    entry.hasSansToken = meta.hasSansToken;
    entry.canonicalClass = meta.canonicalClass;
    entry.normalizedClass = meta.normalizedClass;
    entry.filterClass = meta.filterClass;
  }
  return meta;
}

interface OwnerCatalogCache {
  libraryRevision: number;
  loadedAt: number;
  entries: IndexedFamilyEntry[];
}

const MAX_IN_MEMORY_FAMILIES = 2500;
const MAX_CACHED_OWNERS = 32;
const CACHE_TTL_MS = 15 * 60 * 1000;
const ownerCaches = new Map<string, OwnerCatalogCache>();
const inFlight = new Map<string, Promise<IndexedFamilyEntry[] | null>>();

function toEntry(id: string, data: Record<string, unknown>): IndexedFamilyEntry {
  const { text_vec, image_vec, mood_vec, use_case_vec, ...rest } = data;
  const family = { ...rest, id } as FontFamilyDoc;
  return {
    id,
    family,
    textVec: quantizeMrlVector(asNumberVector(text_vec)),
    imageVec: quantizeMrlVector(asNumberVector(image_vec)),
    moodVec: quantizeMrlVector(asNumberVector(mood_vec)),
    useCaseVec: quantizeMrlVector(asNumberVector(use_case_vec)),
    ...computeFamilyLexicalMetadata(family),
  };
}

function saveCache(ownerId: string, cache: OwnerCatalogCache): void {
  if (ownerCaches.has(ownerId)) ownerCaches.delete(ownerId);
  ownerCaches.set(ownerId, cache);
  if (ownerCaches.size > MAX_CACHED_OWNERS) {
    const oldest = ownerCaches.keys().next().value;
    if (oldest) ownerCaches.delete(oldest);
  }
}

export function invalidateOwnerVectorCatalog(ownerId: string): void {
  ownerCaches.delete(ownerId);
}

async function fetchOwnerVectorCatalog(db: Firestore, ownerId: string): Promise<IndexedFamilyEntry[] | null> {
  const summarySnap = await db.collection("catalogSummaries").doc(ownerId).get();
  const summary = summarySnap.data() as { libraryRevision?: unknown; familyCount?: unknown } | undefined;
  const revision = typeof summary?.libraryRevision === "number" ? summary.libraryRevision : -1;
  const familyCount = typeof summary?.familyCount === "number" ? summary.familyCount : 0;

  if (familyCount > MAX_IN_MEMORY_FAMILIES) return null;

  const cached = ownerCaches.get(ownerId);
  const now = Date.now();
  if (cached && revision >= 0 && cached.libraryRevision === revision && now - cached.loadedAt < CACHE_TTL_MS) {
    saveCache(ownerId, cached);
    return cached.entries;
  }

  const snap = await db
    .collection(FAMILIES_COLLECTION)
    .where("ownerId", "==", ownerId)
    .where("hidden", "==", false)
    .select(...SEARCH_RESULT_FIELDS, "text_vec", "image_vec", "mood_vec", "use_case_vec")
    .get();

  if (snap.docs.length > MAX_IN_MEMORY_FAMILIES) return null;

  const entries: IndexedFamilyEntry[] = [];
  for (const doc of snap.docs) {
    const entry = toEntry(doc.id, doc.data() as Record<string, unknown>);
    if (isSearchableStatus(entry.family)) entries.push(entry);
  }

  saveCache(ownerId, { libraryRevision: revision, loadedAt: Date.now(), entries });
  return entries;
}

export async function loadOwnerVectorCatalog(
  db: Firestore,
  ownerId: string | undefined,
): Promise<IndexedFamilyEntry[] | null> {
  if (!ownerId) return null;
  const pending = inFlight.get(ownerId);
  if (pending) return pending;
  const work = fetchOwnerVectorCatalog(db, ownerId)
    .catch(() => null)
    .finally(() => inFlight.delete(ownerId));
  inFlight.set(ownerId, work);
  return work;
}
