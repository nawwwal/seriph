'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  canRetryImportTarget,
  createIdempotencyKey,
  publicImportActionError,
  redactImportDisplayText,
  type ImportBatchActionClient,
} from '@/lib/imports/importBatchActions';
import type { ImportBatchChild } from '@/lib/imports/mapImportBatch';
import type { RetryTarget } from '@/models/import-batch.models';

type Data = Record<string, unknown>;
const record = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};
const strValue = (data: Data, keys: string[]) => keys.map((key) => data[key]).find((item): item is string => typeof item === 'string' && Boolean(item.trim()));
const text = (data: Data, keys: string[], fallback: string) => redactImportDisplayText(strValue(data, keys), fallback);
const count = (data: Data, key: string, nested: string) => typeof data[key] === 'number' ? data[key] as number : Array.isArray(data[nested]) ? data[nested].length : 0;

export interface UploadFamilyRowProps {
  family: ImportBatchChild;
  batchId: string;
  actions?: ImportBatchActionClient;
}

const target = (data: Data): RetryTarget | null => {
  const id = strValue(data, ['familyPlanId', 'id', 'familyId']);
  return id ? { kind: 'family', familyPlanId: id } : null;
};

export default function UploadFamilyRow({ family, batchId, actions }: UploadFamilyRowProps) {
  const data = record(family);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const retryTarget = target(data);
  const familyName = text(data, ['familyName', 'intendedFamily', 'name'], 'Unnamed family');
  const familySlug = strValue(data, ['familySlug', 'familyPlanId', 'id', 'familyId']);
  const catalogueApplied = data.applied === true || strValue(data, ['catalogueState', 'catalogState']) === 'applied';
  const familyHref = catalogueApplied && familySlug ? `/family/${encodeURIComponent(familySlug)}` : null;
  const stylesTotal = count(data, 'styleCount', 'faces');
  const canRetry = Boolean(actions && retryTarget && canRetryImportTarget(data));

  const retry = async () => {
    if (!actions || !retryTarget || !canRetryImportTarget(data)) return;
    setPending(true);
    setError(null);
    try {
      await actions.retry({ batchId, idempotencyKey: createIdempotencyKey('retry'), target: retryTarget });
    } catch (cause) {
      setError(publicImportActionError(cause));
    } finally {
      setPending(false);
    }
  };

  return (
    <article
      className="rule flex items-center justify-between gap-3 rounded-[var(--radius)] px-3 py-2"
      data-upload-family-row={retryTarget?.kind === 'family' ? retryTarget.familyPlanId : undefined}
    >
      <div className="min-w-0">
        {familyHref ? (
          <Link href={familyHref} className="block truncate text-sm font-bold underline decoration-1 underline-offset-2 theme-focus-ring">
            {familyName}
          </Link>
        ) : (
          <h4 className="truncate text-sm font-bold">{familyName}</h4>
        )}
        <p className="text-xs opacity-65">
          {stylesTotal} {stylesTotal === 1 ? 'style' : 'styles'}
        </p>
        {error && <p className="mt-1 text-xs text-[var(--danger)]" role="alert">{error}</p>}
      </div>
      {canRetry && (
        <Button type="button" size="sm" tone="warning" disabled={pending} onClick={() => void retry()}>
          {pending ? 'Retrying…' : 'Retry'}
        </Button>
      )}
    </article>
  );
}
