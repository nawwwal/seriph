export type CatalogViewMode = 'covers' | 'list';

export interface CatalogPreviewState {
  previewText: string;
  previewSize: number;
  viewMode: CatalogViewMode;
}

export const CATALOG_PREVIEW_STORAGE_KEY = 'seriph-catalog-preview:v1';
export const PREVIEW_SIZE_MIN = 20;
export const PREVIEW_SIZE_MAX = 72;
export const DEFAULT_PREVIEW_SIZE = 36;
export const MAX_PREVIEW_TEXT_LENGTH = 240;

export const DEFAULT_CATALOG_PREVIEW_STATE: CatalogPreviewState = {
  previewText: '',
  previewSize: DEFAULT_PREVIEW_SIZE,
  viewMode: 'covers',
};

export function clampPreviewSize(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_PREVIEW_SIZE;
  return Math.min(PREVIEW_SIZE_MAX, Math.max(PREVIEW_SIZE_MIN, Math.round(value)));
}

export function isCatalogViewMode(value: unknown): value is CatalogViewMode {
  return value === 'covers' || value === 'list';
}

export function normalizePreviewText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.slice(0, MAX_PREVIEW_TEXT_LENGTH);
}

export function parseCatalogPreviewState(raw: string | null): CatalogPreviewState {
  if (!raw) return DEFAULT_CATALOG_PREVIEW_STATE;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_CATALOG_PREVIEW_STATE;
    return {
      previewText: normalizePreviewText(parsed.previewText),
      previewSize: clampPreviewSize(Number(parsed.previewSize)),
      viewMode: isCatalogViewMode(parsed.viewMode) ? parsed.viewMode : 'covers',
    };
  } catch {
    return DEFAULT_CATALOG_PREVIEW_STATE;
  }
}

export function serializeCatalogPreviewState(state: CatalogPreviewState): string {
  return JSON.stringify({
    previewText: normalizePreviewText(state.previewText),
    previewSize: clampPreviewSize(state.previewSize),
    viewMode: isCatalogViewMode(state.viewMode) ? state.viewMode : 'covers',
  });
}

export interface KeyboardEventLike {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  defaultPrevented?: boolean;
  target?: {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
  } | null;
}

export function isEditableKeyboardTarget(target: KeyboardEventLike['target']): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.getAttribute?.('contenteditable') === 'true';
}

export function shouldFocusPreviewOnKey(event: KeyboardEventLike): boolean {
  if (event.defaultPrevented) return false;
  if (event.metaKey || event.ctrlKey || event.altKey) return false;
  if (event.key.toLowerCase() !== 'p') return false;
  return !isEditableKeyboardTarget(event.target);
}
