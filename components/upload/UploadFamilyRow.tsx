'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowUpRight, Check, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  canRetryImportTarget,
  createIdempotencyKey,
  publicImportActionError,
  redactImportDisplayText,
  type ImportBatchActionClient,
} from '@/lib/imports/importBatchActions';
import { importReasonCopy } from '@/lib/imports/importCopy';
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
  const catalogueState = strValue(data, ['catalogueState', 'catalogState']) ?? '';
  const applied = data.applied === true || catalogueState === 'applied';
  const isIssue = ['review', 'failed', 'replan_required'].includes(catalogueState) || ['review', 'failed'].includes(String(data.state ?? ''));
  const familyHref = applied && familySlug ? `/family/${encodeURIComponent(familySlug)}` : null;
  const stylesTotal = count(data, 'styleCount', 'faces');
  const styleLabel = `${stylesTotal} ${stylesTotal === 1 ? 'style' : 'styles'}`;
  const stateLabel = applied
    ? 'Added'
    : isIssue
      ? importReasonCopy(data.reasonCode, catalogueState === 'review' ? 'Could not be added automatically' : 'Could not be added')
      : 'Adding…';
  const canRetry = Boolean(actions && retryTarget && !batchId.startsWith('fast-') && canRetryImportTarget(data));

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
      className="flex items-center gap-3 rounded-[var(--radius)] px-2.5 py-2 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] transition-colors"
      data-upload-family-row={retryTarget?.kind === 'family' ? retryTarget.familyPlanId : undefined}
    >
      {applied ? (
        <Check size={14} className="shrink-0 text-[var(--success)]" aria-hidden="true" />
      ) : isIssue ? (
        <AlertTriangle size={14} className={`shrink-0 ${catalogueState === 'review' ? 'text-[var(--warning)]' : 'text-[var(--danger)]'}`} aria-hidden="true" />
      ) : (
        <LoaderCircle size={14} className="shrink-0 animate-spin motion-reduce:animate-none opacity-65" aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1">
        {familyHref ? (
          <Link href={familyHref} className="group inline-flex max-w-full items-center gap-1 truncate text-sm font-bold theme-focus-ring">
            <span className="truncate group-hover:underline underline-offset-2">{familyName}</span>
            <ArrowUpRight size={12} className="shrink-0 opacity-50 group-hover:opacity-100" aria-hidden="true" />
          </Link>
        ) : (
          <h4 className="truncate text-sm font-bold">{familyName}</h4>
        )}
        <p className={`truncate text-xs tabular-nums ${isIssue ? 'text-[var(--danger)]' : 'opacity-65'}`}>
          {styleLabel} · {stateLabel}
        </p>
        {error && <p className="mt-0.5 text-xs text-[var(--danger)]" role="alert">{error}</p>}
      </div>
      {canRetry && (
        <Button type="button" size="sm" tone="warning" disabled={pending} onClick={() => void retry()}>
          {pending ? 'Retrying…' : 'Retry'}
        </Button>
      )}
    </article>
  );
}
