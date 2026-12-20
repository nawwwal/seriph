import { redactImportDisplayText } from './importBatchActions';

const REASON_COPY: Record<string, string> = {
  unparseable_font: 'Could not read this font file',
  eot_unsupported: 'EOT format is not supported',
  source_too_large: 'File exceeds the size limit',
  cross_family_duplicate: 'Matches another font already in this upload',
  same_format_version_conflict: 'Conflicting files for this style',
  destination_collision: 'File name conflicts with another font',
  invalid_sha256: 'Could not verify this font file',
  invalid_plan: 'Could not verify this family',
  family_missing: 'Family details were incomplete',
  family_requires_review: 'Needs a closer look before adding',
  expected_version_missing: 'Updated while adding',
  asset_claim_identity_conflict: 'Matches another font in your library',
  version_conflict: 'Updated while adding',
  stale_batch: 'Timed out while adding',
  timed_out: 'Timed out while adding',
  source_object_missing: 'Upload could not be found',
  upload_failed: 'Upload did not finish',
  apply_failed: 'Could not be added',
  needs_review: 'Could not be added automatically',
};

export function importReasonCopy(reasonCode: unknown, fallback = 'Could not be added'): string {
  if (typeof reasonCode !== 'string' || !reasonCode.trim()) return fallback;
  const key = reasonCode.trim().toLowerCase();
  if (key in REASON_COPY) return REASON_COPY[key]!;
  if (/^[a-z0-9_:-]+$/.test(key)) return fallback;
  return redactImportDisplayText(reasonCode, fallback);
}
