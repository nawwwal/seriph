import type { ImportBatchChildren, ImportBatchSummary } from '@/lib/imports/mapImportBatch';
import type { DurableUploadResult, RecoverySession } from '@/models/import-batch.models';
import type { WalkedFile } from '@/utils/walkDirectoryEntries';

export interface UploadSourcePreview { sourceId: string; name: string; }

export interface UploadContextState {
  batches: ImportBatchSummary[];
  childrenByBatch: Record<string, ImportBatchChildren>;
  notice: string | null;
  isImportOpen: boolean;
  isTrayOpen: boolean;
  isClientUploading: boolean;
  sourceProgress: Record<string, number>;
  sourcePreviews: UploadSourcePreview[];
  recovery: RecoverySession | null;
}

export interface UploadContextActions {
  setNotice: (notice: string | null) => void;
  openImport: () => void;
  closeImport: () => void;
  setTrayOpen: (open: boolean) => void;
  upload: (files: WalkedFile[]) => Promise<DurableUploadResult>;
  registerClientUpload: (cancel: () => void) => () => void;
  cancelClientUpload: () => void;
  setSourceProgress: (sourceId: string, percent: number | null) => void;
  setSourcePreviews: (previews: UploadSourcePreview[]) => void;
  loadChildren: (batchId: string) => Promise<ImportBatchChildren>;
  refreshChildren: (batchId: string) => Promise<ImportBatchChildren>;
  collapseChildren: (batchId: string) => void;
  onCompleted: (cb: () => void) => () => void;
}

export interface UploadContextMeta { uploadEnabled: boolean; }

export interface UploadContextValue {
  state: UploadContextState;
  actions: UploadContextActions;
  meta: UploadContextMeta;
}

export interface UploadRuntimeSnapshot {
  batches: ImportBatchSummary[];
  childrenByBatch: Record<string, ImportBatchChildren>;
  isUploading: boolean;
  recovery: RecoverySession | null;
  uploadEnabled: boolean;
}

export interface UploadRuntimeHandles {
  upload: (files: WalkedFile[]) => Promise<DurableUploadResult>;
  cancel: () => void;
  loadChildren: (batchId: string) => Promise<ImportBatchChildren>;
  refreshChildren: (batchId: string) => Promise<ImportBatchChildren>;
  collapseChildren: (batchId: string) => void;
}

export const RECOVERY_STORAGE_KEY = 'seriph:durable-import:v1';
export const ACTIVE_IMPORT_STORAGE_KEY = 'seriph:active-import:v1';

export const EMPTY_CHILDREN: ImportBatchChildren = {
  batch: null,
  familyPlans: [],
  reviewItems: [],
  familyPlansCursor: null,
  reviewItemsCursor: null,
};

export const EMPTY_SNAPSHOT: UploadRuntimeSnapshot = {
  batches: [],
  childrenByBatch: {},
  isUploading: false,
  recovery: null,
  uploadEnabled: true,
};

function matchesOwner(key: string, ownerId: string): boolean {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(key) ?? 'null') as { ownerId?: unknown } | null;
    return parsed?.ownerId === ownerId;
  } catch {
    return false;
  }
}

export function hasSavedRecoverySession(ownerId?: string): boolean {
  if (!ownerId || typeof window === 'undefined') return false;
  return matchesOwner(RECOVERY_STORAGE_KEY, ownerId) || matchesOwner(ACTIVE_IMPORT_STORAGE_KEY, ownerId);
}
