import type { Request, Response } from 'express';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import type { Bucket } from '@google-cloud/storage';
import { logger } from 'firebase-functions';
import { publicBucketName } from '../config/catalogConfig';
import { verifyBearerUid } from './auth';
import { authorizeOwnerAssetAccess, authorizeSharedServedAccess, type AssetKind } from './serveFontAuth';
import type { ServeHandlerDeps } from './handlers';

const CONTENT_TYPES: Record<string, string> = {
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  otf: 'font/otf',
  eot: 'application/vnd.ms-fontobject',
};

function queryString(req: Request): URLSearchParams {
  const qs = (req.url || '').split('?')[1] || '';
  return new URLSearchParams(qs);
}

function parseAssetRequestPath(rawPath: string): { kind: AssetKind; segments: string[] } | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPath || '');
  } catch {
    return null;
  }
  const match = decoded.match(/\/(s|d)\/(.+)$/);
  if (!match || decoded.includes('..') || decoded.includes('\\')) return null;
  const segments = match[2]!.split('/').filter(Boolean);
  if (segments.length < 3 || segments.length > 4 || segments.some((seg) => seg === '.' || seg === '..')) return null;
  return { kind: match[1] as AssetKind, segments };
}

export async function serveFontHandler(req: Request, res: Response, deps: ServeHandlerDeps = {}): Promise<void> {
  const parsed = parseAssetRequestPath(req.path || '');
  const isDownload = parsed?.kind === 'd' || /^\/d\//.test(req.path || '');
  if (!isDownload) {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Headers', 'Authorization');
    res.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.set('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  if (!parsed) {
    res.status(400).set('Cache-Control', 'no-store').json({ error: 'Invalid path' });
    return;
  }

  const db = deps.db ?? getFirestore();
  const bearer = await verifyBearerUid(req, deps.auth ?? getAuth());
  const shareToken = (queryString(req).get('token') || '').trim();
  let authz: Awaited<ReturnType<typeof authorizeOwnerAssetAccess>>;
  let authenticated = false;

  if (parsed.kind === 'd') {
    if (bearer.status !== 'ok') {
      res.status(401).set('Cache-Control', 'private, no-store').json({ error: 'Unauthorized' });
      return;
    }
    authenticated = true;
    authz = await authorizeOwnerAssetAccess(db, bearer.uid, 'd', parsed.segments);
  } else if (bearer.status === 'invalid') {
    res.status(401).set('Cache-Control', 'private, no-store').json({ error: 'Unauthorized' });
    return;
  } else if (bearer.status === 'ok') {
    authenticated = true;
    authz = await authorizeOwnerAssetAccess(db, bearer.uid, 's', parsed.segments);
  } else if (shareToken) {
    authz = await authorizeSharedServedAccess(db, shareToken, parsed.segments);
  } else {
    res.status(401).set('Cache-Control', 'private, no-store').json({ error: 'Unauthorized' });
    return;
  }

  if (!authz.ok) {
    res.status(authz.status).set('Cache-Control', 'private, no-store').json({ error: authz.status === 403 ? 'Forbidden' : 'Invalid path' });
    return;
  }

  const bucket = deps.bucket ?? getStorage().bucket(publicBucketName());
  let resolvedPath: string | null = null;
  let file: ReturnType<Pick<Bucket, 'file'>['file']> | null = null;
  for (const candidate of authz.candidatePaths) {
    const f = bucket.file(candidate);
    const [exists] = await f.exists();
    if (exists) {
      resolvedPath = candidate;
      file = f;
      break;
    }
  }
  if (!file || !resolvedPath) {
    res.status(404).set('Cache-Control', 'no-store').json({ error: 'Not found' });
    return;
  }

  const ext = (resolvedPath.split('.').pop() || '').toLowerCase();
  res.set('Content-Type', CONTENT_TYPES[ext] || 'application/octet-stream');
  if (authenticated) {
    res.set('Cache-Control', 'private, no-store');
    res.set('Vary', 'Authorization');
  } else {
    res.set('Cache-Control', 'public, max-age=60, must-revalidate');
  }
  if (parsed.kind === 'd') {
    const safeFilename = (resolvedPath.split('/').pop() || 'font').replace(/[\u0000-\u001f\u007f"\r\n;\\]/g, '_');
    res.set('Content-Disposition', `attachment; filename="${safeFilename}"`);
  }

  file
    .createReadStream()
    .on('error', (err) => {
      logger.error('serveFont stream error', { storagePath: resolvedPath, message: err.message });
      if (!res.headersSent) res.status(500).json({ error: 'Stream error' });
      else res.end();
    })
    .pipe(res);
}
