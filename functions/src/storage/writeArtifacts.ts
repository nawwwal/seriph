import { getStorage } from "firebase-admin/storage";
import { logger } from "firebase-functions";
import { toWoff2, FontFormat } from "./transcode";
import { servedPath, originalPath, publicBucketName } from "../config/catalogConfig";

const PRIVATE_CACHE = "private, no-store";

export interface WrittenArtifacts {
  origStoragePath: string;
  servedStoragePath: string;
  servedFilename: string;
}

/** Write the original (download) artifact and the web artifact (woff2, or the
 *  original under s/ when transcode is unavailable) to the private catalog bucket. */
export async function writeArtifacts(params: {
  ownerId: string;
  slug: string;
  version: string;
  fileBuffer: Buffer;
  format: FontFormat;
  origExt: string;
  origFilename: string;
  woff2Filename: string;
  contentType?: string;
  logLabel: string;
}): Promise<WrittenArtifacts> {
  const { ownerId, slug, version, fileBuffer, format, origExt, origFilename, woff2Filename, contentType, logLabel } = params;
  const bucket = getStorage().bucket(publicBucketName());

  const origStoragePath = originalPath(ownerId, slug, version, origFilename);
  const [, woff2] = await Promise.all([
    bucket.file(origStoragePath).save(fileBuffer, {
      resumable: false,
      contentType: contentType || `font/${origExt}`,
      metadata: { cacheControl: PRIVATE_CACHE },
    }),
    toWoff2(fileBuffer, format),
  ]);
  let servedFilename = woff2Filename;
  let servedStoragePath = servedPath(ownerId, slug, version, woff2Filename);
  if (woff2) {
    await bucket.file(servedStoragePath).save(Buffer.from(woff2), {
      resumable: false,
      contentType: "font/woff2",
      metadata: { cacheControl: PRIVATE_CACHE },
    });
  } else {
    logger.warn(`[${logLabel}] woff2 transcode unavailable (${format}); serving original.`);
    servedFilename = origFilename;
    servedStoragePath = servedPath(ownerId, slug, version, origFilename);
    await bucket.file(servedStoragePath).save(fileBuffer, {
      resumable: false,
      contentType: contentType || `font/${origExt}`,
      metadata: { cacheControl: PRIVATE_CACHE },
    });
  }

  return { origStoragePath, servedStoragePath, servedFilename };
}
