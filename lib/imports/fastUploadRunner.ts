import type { UploadTask } from 'firebase/storage';
import { v4 as uuid } from 'uuid';
import { getFirebaseStorage } from '@/lib/firebase/config';
import type { DurableUploadResult, FastIngestFailure, FastIngestFamilyResult } from '@/models/import-batch.models';
import type { WalkedFile } from '@/utils/walkDirectoryEntries';
import { fastIngestUrl } from './fastIngestEndpoint';

const safeName = (name: string) =>
  name.split('/').pop()!.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+$/, '') || 'font';

async function pooled<T, R>(items: readonly T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      out[idx] = await fn(items[idx]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return out;
}

export async function runFastIngestUpload(opts: {
  ownerId: string;
  getIdToken: () => Promise<string>;
  walked: WalkedFile[];
  tasks: Set<UploadTask>;
  isCancelled: () => boolean;
  onProgress: (sourceId: string, percent: number | null) => void;
}): Promise<DurableUploadResult | null> {
  const endpoint = fastIngestUrl({ NEXT_PUBLIC_FAST_INGEST_URL: process.env.NEXT_PUBLIC_FAST_INGEST_URL });
  if (!endpoint) return null;

  const batchId = `fast-${uuid()}`;
  const items = opts.walked.map((entry) => {
    const sourceId = uuid();
    return {
      sourceId,
      file: entry.file,
      storagePath: `intake/${opts.ownerId}/fast/${batchId}/${sourceId}/${safeName(entry.file.name)}`,
    };
  });

  try {
    const [storage, { ref, uploadBytesResumable }] = await Promise.all([
      getFirebaseStorage(),
      import('firebase/storage'),
    ]);
    await pooled(items, 8, (item) => new Promise<void>((resolve, reject) => {
      if (opts.isCancelled()) {
        reject(new Error('Upload canceled'));
        return;
      }
      const task = uploadBytesResumable(ref(storage, item.storagePath), item.file);
      opts.tasks.add(task);
      const cleanup = () => opts.tasks.delete(task);
      task.on(
        'state_changed',
        (snap) => opts.onProgress(item.sourceId, snap.totalBytes ? Math.round((snap.bytesTransferred / snap.totalBytes) * 100) : 0),
        (err) => { cleanup(); reject(err); },
        () => { cleanup(); opts.onProgress(item.sourceId, 100); resolve(); },
      );
    }));
    const token = await opts.getIdToken();
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        batchId,
        files: items.map((item) => ({
          storagePath: item.storagePath,
          filename: item.file.name,
          contentType: item.file.type || undefined,
        })),
      }),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Fast ingest failed (${res.status})`);
    const payload = await res.json().catch(() => ({})) as { families?: FastIngestFamilyResult[]; failed?: FastIngestFailure[] };
    const families = Array.isArray(payload.families) ? payload.families : [];
    const failed = Array.isArray(payload.failed) ? payload.failed : [];
    return { ok: true, batchId, phase: 'completed', families, failed };
  } catch (error) {
    if (opts.isCancelled()) return { ok: false, phase: 'uploading', mutationStarted: false, error };
    return null;
  } finally {
    for (const item of items) opts.onProgress(item.sourceId, null);
  }
}
