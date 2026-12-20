/**
 * HTTP handlers for the Google-Fonts-style serving layer, fronted by Firebase
 * Hosting rewrites:
 *   /css2?family=...  -> css2Handler   (@font-face CSS, requires auth or share token)
 *   /s/**             -> serveFontHandler (woff2/web artifact, requires auth or share token)
 *   /d/**             -> serveFontHandler (original download, requires owner auth)
 */
import type { Request, Response } from 'express';
import type { Auth } from 'firebase-admin/auth';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { Bucket } from '@google-cloud/storage';
import { parseCss2Query, buildCss2 } from './css2';
import { loadCssFamiliesBySlug } from './css2Lookup';
import { resolveShareToken, toPublicSharedFontUrl, verifyBearerUid } from './auth';

export { serveFontHandler } from './serveFontHandler';

export interface ServeHandlerDeps {
  db?: Firestore;
  auth?: Pick<Auth, 'verifyIdToken'>;
  bucket?: Pick<Bucket, 'file'>;
}

function queryString(req: Request): URLSearchParams {
  const qs = (req.url || '').split('?')[1] || '';
  return new URLSearchParams(qs);
}

export async function css2Handler(req: Request, res: Response, deps: ServeHandlerDeps = {}): Promise<void> {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Headers', 'Authorization');
  res.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.set('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  const params = queryString(req);
  const { families, display } = parseCss2Query(params);
  const cappedFamilies = families.slice(0, 20);
  const slugs = [...new Set(cappedFamilies.map((f) => f.slug))];
  if (slugs.length === 0) {
    res.status(400).set('Content-Type', 'text/plain').set('Cache-Control', 'no-store').send('/* missing family= */');
    return;
  }

  const db = deps.db ?? getFirestore();
  const bearer = await verifyBearerUid(req, deps.auth ?? getAuth());
  const shareToken = (params.get('token') || '').trim();

  if (bearer.status === 'invalid') {
    res.status(401).set('Content-Type', 'text/plain').set('Cache-Control', 'private, no-store').send('/* unauthorized */');
    return;
  }

  if (bearer.status === 'ok') {
    const bySlug = await loadCssFamiliesBySlug(db, slugs, { ownerId: bearer.uid });
    const css = buildCss2(cappedFamilies, display, (slug) => bySlug.get(slug));
    res
      .status(200)
      .set('Content-Type', 'text/css; charset=utf-8')
      .set('Cache-Control', 'private, no-store')
      .set('Vary', 'Authorization')
      .send(css);
    return;
  }

  if (!shareToken) {
    res.status(401).set('Content-Type', 'text/plain').set('Cache-Control', 'private, no-store').send('/* unauthorized */');
    return;
  }

  const share = await resolveShareToken(db, shareToken);
  if (!share) {
    res.status(404).set('Content-Type', 'text/plain').set('Cache-Control', 'no-store').send('/* not found */');
    return;
  }

  const bySlug = await loadCssFamiliesBySlug(db, slugs, {
    ownerId: share.ownerId,
    allowedFamilyId: share.familyId,
    shareToken: share.token,
  });
  if (bySlug.size === 0) {
    res.status(404).set('Content-Type', 'text/plain').set('Cache-Control', 'no-store').send('/* not found */');
    return;
  }

  const css = buildCss2(
    cappedFamilies,
    display,
    (slug) => bySlug.get(slug),
    (url) => toPublicSharedFontUrl(url, share.ownerId, share.token),
  );
  res
    .status(200)
    .set('Content-Type', 'text/css; charset=utf-8')
    .set('Cache-Control', 'no-cache')
    .send(css);
}
