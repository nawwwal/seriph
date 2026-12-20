import type { Request, Response } from "express";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { logger } from "firebase-functions";
import { v4 as uuid } from "uuid";
import { currentEnrichmentVersions } from "../../ai/enrich/parse";
import { initializeRemoteConfig } from "../../config/remoteConfig";
import { ensureQueuedEnrichmentJob } from "../../enrichment/jobs/jobStore";
import { mapWithConcurrency } from "../planning/limitedMap";
import { resolveImportTriggerBucket } from "../config/sourceTriggerConfig";
import { catalogFamilyDocId } from "../../storage/catalogIdentity";
import { rebuildCatalogSummary } from "../../storage/catalogSummary";
import { FAMILIES_COLLECTION } from "../../storage/familyStore";
import { ingestFont } from "../../storage/ingest";

interface FastFileInput {
  storagePath: string;
  filename: string;
  contentType?: string;
}

const MAX_FAST_FILES = 24;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validFastPath(ownerId: string, storagePath: string): boolean {
  const prefix = `intake/${ownerId}/fast/`;
  if (!storagePath.startsWith(prefix)) return false;
  return !storagePath.split("/").some((part) => part === ".." || part === ".");
}

function parseFiles(ownerId: string, raw: unknown): FastFileInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_FAST_FILES) return null;
  const files: FastFileInput[] = [];
  for (const item of raw) {
    if (!isRecord(item)) return null;
    const storagePath = typeof item.storagePath === "string" ? item.storagePath.trim() : "";
    const filename = typeof item.filename === "string" ? item.filename.trim() : "";
    if (!storagePath || !filename || !validFastPath(ownerId, storagePath)) return null;
    files.push({
      storagePath,
      filename,
      ...(typeof item.contentType === "string" ? { contentType: item.contentType } : {}),
    });
  }
  return files;
}

export async function handleFastIngestRequest(req: Request, res: Response): Promise<void> {
  if (req.method === "OPTIONS") {
    res.status(204).send("");
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  const authHeader = req.headers.authorization;
  const bearer = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!bearer) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const [, decoded] = await Promise.all([
    initializeRemoteConfig().catch(() => undefined),
    getAuth().verifyIdToken(bearer).catch(() => null),
  ]);
  if (!decoded?.uid) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const ownerId = decoded.uid;
  const body = isRecord(req.body) ? req.body : {};
  const files = parseFiles(ownerId, body.files);
  if (!files) {
    res.status(400).json({ error: "Invalid fast ingest files" });
    return;
  }

  const db = getFirestore();
  const intakeBucket = getStorage().bucket(resolveImportTriggerBucket(process.env));
  const touched = new Map<string, { slug: string; name: string; styleCount: number; version: number }>();
  const failed: Array<{ filename: string; error: string }> = [];

  await mapWithConcurrency(files, 6, async (file) => {
    try {
      const [buffer] = await intakeBucket.file(file.storagePath).download();
      const result = await ingestFont({
        fileBuffer: buffer,
        originalFilename: file.filename,
        ownerId,
        contentType: file.contentType,
        skipSummaryRebuild: true,
      });
      if (!result) {
        failed.push({ filename: file.filename, error: "Unsupported or corrupted font file" });
        return;
      }
      touched.set(result.family.slug, {
        slug: result.family.slug,
        name: result.family.name,
        styleCount: result.family.styleCount ?? result.family.faces?.length ?? 1,
        version: Number(result.family.version ?? 1),
      });
    } catch (error) {
      failed.push({ filename: file.filename, error: error instanceof Error ? error.message : "Ingest failed" });
    } finally {
      void intakeBucket.file(file.storagePath).delete({ ignoreNotFound: true }).catch(() => undefined);
    }
  });

  if (touched.size > 0) {
    const batchId = typeof body.batchId === "string" && body.batchId ? body.batchId : `fast-${uuid()}`;
    const versions = currentEnrichmentVersions();
    const nowIso = new Date().toISOString();
    await Promise.all([
      rebuildCatalogSummary(db, ownerId, batchId),
      ...[...touched.values()].map(async (fam) => {
        const queued = await ensureQueuedEnrichmentJob(
          db,
          {
            ownerId,
            batchId,
            familyId: fam.slug,
            familyVersion: fam.version,
            planVersion: 1,
            promptVersion: versions.promptVersion,
            analysisModel: versions.analysisModel,
            embeddingVersion: versions.embedVersion,
          },
          {
            kind: "backfill",
            source: "fast_ingest",
            reason: "fast_ingest",
            familyVersion: fam.version,
            requestedAt: nowIso,
          },
        );
        await db.collection(FAMILIES_COLLECTION).doc(catalogFamilyDocId(ownerId, fam.slug)).set(
          { enrichmentJobId: queued.job.jobId, enrichmentJobVersion: fam.version },
          { merge: true },
        );
      }),
    ]).catch((error) => logger.warn("fast ingest post-commit follow-up failed", { message: String(error) }));
  }

  res.status(200).json({
    families: [...touched.values()].map((f) => ({ familyId: f.slug, slug: f.slug, name: f.name, styleCount: f.styleCount })),
    failed,
  });
}
