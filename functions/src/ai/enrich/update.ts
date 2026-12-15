import { getStorage } from "firebase-admin/storage";
import { FieldValue } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { renderFamilySpecimenSheet, selectSpecimenFaces } from "../../render/specimen";
import { embedImage, embedTexts, embeddingModelId, embeddingDims } from "../embeddings";
import { publicBucketName } from "../../config/catalogConfig";
import type { FontEnrichment, FontFamilyDoc } from "../../models/catalog.models";
import { PROMPT_VERSION, buildEmbeddingText, buildMoodEmbeddingText, buildUseCaseEmbeddingText } from "./schema";
import { buildSearchDocument } from "../../search/searchDocument";

export function buildManualMergeDisplayNameUpdate(
  family: FontFamilyDoc,
  enrichment: FontEnrichment
): Record<string, unknown> {
  if (family.manualMerge?.displayNamePending !== true || !enrichment.suggestedDisplayName?.trim()) return {};
  return {
    name: enrichment.suggestedDisplayName.trim(),
    manualMerge: { displayNamePending: false },
  };
}

export async function renderFamilySpecimen(family: FontFamilyDoc): Promise<Buffer | null> {
  const faces = selectSpecimenFaces(family.faces, family.coverFaceId);
  if (faces.length === 0) return null;
  try {
    const bucket = getStorage().bucket(publicBucketName());
    const downloads = await Promise.all(
      faces.map(async (face) => {
        try {
          const [buf] = await bucket.file(face.original.storagePath).download();
          return { label: face.styleName || 'Regular', buffer: buf };
        } catch {
          return null;
        }
      }),
    );
    const valid = downloads.filter((item): item is { label: string; buffer: Buffer } => item !== null);
    return renderFamilySpecimenSheet(valid)?.png ?? null;
  } catch (e: any) {
    logger.warn(`[enrich ${family.slug}] specimen render failed`, { message: e?.message });
    return null;
  }
}

export async function buildEnrichmentUpdate(
  family: FontFamilyDoc,
  enrichment: FontEnrichment,
  specimen?: Buffer | null
): Promise<Record<string, unknown>> {
  const embeddingText = buildEmbeddingText(family, enrichment);
  const resolvedSpecimen = specimen === undefined ? await renderFamilySpecimen(family) : specimen;
  const [[textVec, moodVec, useCaseVec], imageVec] = await Promise.all([
    embedTexts([
      embeddingText,
      buildMoodEmbeddingText(family, enrichment),
      buildUseCaseEmbeddingText(family, enrichment),
    ], "RETRIEVAL_DOCUMENT"),
    embedImage(resolvedSpecimen),
  ]);
  const embeddingModel = embeddingModelId();
  const embeddingVersion = `${embeddingModel}:${embeddingDims()}`;
  if (!textVec || !moodVec || !useCaseVec) {
    return {
      enrichment: { ...enrichment, embeddingModel, embeddingVersion, enrichedAt: FieldValue.serverTimestamp() },
      searchText: FieldValue.delete(),
      searchTokens: FieldValue.delete(),
      searchMeta: FieldValue.delete(),
      text_vec: FieldValue.delete(),
      mood_vec: FieldValue.delete(),
      use_case_vec: FieldValue.delete(),
      searchIndexState: "retry",
      searchIndexError: "missing_vector_lane",
      status: "ready",
      updatedAt: FieldValue.serverTimestamp(),
    };
  }
  const searchDoc = buildSearchDocument(
    { ...family, enrichment },
    { embeddingModel, embeddingVersion, promptVersion: enrichment.promptVersion ?? PROMPT_VERSION }
  );
  const update: Record<string, unknown> = {
    enrichment: {
      ...enrichment,
      embeddingModel,
      embeddingVersion,
      enrichedAt: FieldValue.serverTimestamp(),
    },
    ...searchDoc,
    ...(searchDoc.searchMeta
      ? {
          searchMeta: {
            ...searchDoc.searchMeta,
            generatedAt: FieldValue.serverTimestamp(),
          },
        }
      : {}),
    searchIndexState: "ready",
    searchIndexError: FieldValue.delete(),
    status: "enriched",
    updatedAt: FieldValue.serverTimestamp(),
    ...buildManualMergeDisplayNameUpdate(family, enrichment),
  };
  update.text_vec = FieldValue.vector(textVec);
  update.mood_vec = FieldValue.vector(moodVec);
  update.use_case_vec = FieldValue.vector(useCaseVec);
  if (imageVec) update.image_vec = FieldValue.vector(imageVec);
  return update;
}
