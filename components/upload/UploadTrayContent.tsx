'use client';

import { AlertTriangle, Check, ChevronUp, LoaderCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PopoverDescription, PopoverTitle } from '@/components/ui/Popover';
import { Progress } from '@/components/ui/Progress';
import type { UploadSourcePreview } from '@/lib/contexts/UploadContext';
import type { ImportBatchActionClient } from '@/lib/imports/importBatchActions';
import type { ImportStatus } from '@/lib/imports/importStatus';
import type { ImportBatchChild, ImportBatchSummary } from '@/lib/imports/mapImportBatch';
import UploadFamilyRow from './UploadFamilyRow';
import type { UploadTrayPresentation } from './uploadTrayPresentation';

export function TrayStatusIcon({ status, size }: { status: ImportStatus | null; size: number }) {
  if (status === 'Added') return <Check size={size} className="shrink-0 text-[var(--success)]" aria-hidden="true" />;
  if (status === 'Import issue') return <AlertTriangle size={size} className="shrink-0 text-[var(--danger)]" aria-hidden="true" />;
  return <LoaderCircle size={size} className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />;
}

interface UploadTrayBodyProps {
  status: ImportStatus | null;
  presentation: UploadTrayPresentation;
  active: boolean;
  error: string | null;
  headline?: ImportBatchSummary;
  families: ImportBatchChild[];
  sourcePreviews: UploadSourcePreview[];
  sourceProgress: Record<string, number>;
  batchActions?: ImportBatchActionClient;
  onCancel: () => void;
  onDismiss: () => void;
  onCollapse: () => void;
}

export function UploadTrayBody({
  status,
  presentation,
  active,
  error,
  headline,
  families,
  sourcePreviews,
  sourceProgress,
  batchActions,
  onCancel,
  onDismiss,
  onCollapse,
}: UploadTrayBodyProps) {
  return (
    <>
      <div className="flex items-center gap-3 px-4 py-3">
        <TrayStatusIcon status={status} size={17} />
        <div className="min-w-0 flex-1">
          <PopoverTitle className="truncate text-sm font-bold">{presentation.title}</PopoverTitle>
          <PopoverDescription className="truncate text-xs tabular-nums opacity-70" aria-live="polite">
            {presentation.detail}{presentation.progress === undefined || status !== 'Uploading' ? '' : ` · ${presentation.progress}%`}
          </PopoverDescription>
        </div>
        {active ? (
          <Button type="button" size="sm" tone="danger" onClick={onCancel}>Cancel</Button>
        ) : (
          <Button type="button" size="icon" aria-label="Dismiss upload status" onClick={onDismiss}><X size={15} aria-hidden="true" /></Button>
        )}
        <Button type="button" size="icon" aria-label="Collapse upload details" onClick={onCollapse}><ChevronUp size={15} aria-hidden="true" /></Button>
      </div>
      {(active || presentation.progress !== undefined) && status !== 'Added' && status !== 'Import issue' && (
        <Progress label="Upload progress" value={presentation.progress ?? null} className="border-t border-[var(--ink)]" />
      )}
      {error && <p className="border-t border-[var(--ink)] px-4 py-2 text-xs text-[var(--danger)]" role="alert">{error}</p>}
      {(families.length > 0 || sourcePreviews.length > 0) && (
        <div className="max-h-72 space-y-0.5 overflow-auto border-t border-[var(--ink)] p-2">
          {headline && families.map((family) => (
            <UploadFamilyRow key={String(family.id)} family={family} batchId={headline.batchId} actions={batchActions} />
          ))}
          {families.length === 0 && sourcePreviews.map((source) => {
            const pct = sourceProgress[source.sourceId];
            return (
              <div key={source.sourceId} className="flex items-center justify-between gap-3 rounded-[var(--radius)] px-2.5 py-2 text-xs">
                <span className="truncate font-medium">{source.name}</span>
                <span className="shrink-0 tabular-nums opacity-65">{pct !== undefined ? (pct >= 100 ? 'Uploaded' : `${pct}%`) : 'Queued'}</span>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
