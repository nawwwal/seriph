# Fast & Durable Ingestion + Upload Status

How Seriph ingests fonts (loose files, folders, and zips) cleanly without
blocking UI visibility on AI enrichment.

## Two-tier ingestion path

Seriph picks the fastest safe upload lane per drop:

1. **Fast direct ingest (`ingestFontsFastHttp`, when `NEXT_PUBLIC_FAST_INGEST_URL` is configured):**
   - Used for direct drops of plain font files (`.ttf`, `.otf`, `.woff`, `.woff2`, no archives) up to `25` files and `25 MB` total.
   - Client (`lib/imports/fastUploadRunner.ts`) uploads fonts directly to `intake/{ownerId}/fast/...` (concurrency `4`), calls `ingestFontsFastHttp` (`ingestBatchFast.ts`), commits canonical families in one HTTP round-trip, and enqueues async `enrichmentJobs`.
   - Falls back transparently to durable ingestion if `NEXT_PUBLIC_FAST_INGEST_URL` is unset, unreachable, or returns `404`.
2. **Durable Cloud Tasks pipeline (`confirmFinalizedImportSource` → `importTaskWorker`):**
   - Handles `.zip` archives, nested folders, large drops (`> 25` files / `> 25 MB`), and fast-path fallback.
   - Client walks dropped folders/zips (`utils/walkDirectoryEntries.ts`), creates one sealed import batch via `/api/v1/import-batches/**`, and uploads sources to `intake/{ownerId}/{batchId}/{sourceId}/{filename}`.
   - Storage `onObjectFinalized` (`confirmFinalizedImportSource`) validates finalized intake objects and enqueues Cloud Tasks for `importTaskWorker`.
   - Parallel stage workers: `claimPlanAssets` (`finalizePlan.ts`, concurrency `12`), `applyFamilyTask` (concurrency `12`), `writePlannedAssets` (concurrency `8` with parallel original + WOFF2 writes), and `writeArtifacts`.
   - `queueSourceExpiry`, `queueBatchRecovery`, and `queueEnrichmentJob` schedule idempotent delayed Cloud Tasks without Cloud Scheduler.

## Upload/analysis state machine

- **Upload:** `pending → uploading → uploaded` (`failed` / `canceled`), driven by `lib/contexts/UploadContext.tsx` and `lib/hooks/useImportBatchFeed.ts`.
- **Analysis:** `not_started → queued → analyzing → enriching → complete` (`error` / `quarantined`). Enrichment runs asynchronously and never delays family cards on the shelf.

## User-facing import surface

- `ImportOverlay` (`UploadSurface`, `ImportOptionsModal`, and `UploadTray`) owns app-wide file/folder/zip drag-and-drop and upload feedback.
- Active uploads guard against accidental mid-flight double drops with a clean info toast (`lib/ui/toast.ts`).
- `UploadTray` uses `@ui-sdk/react/popover` (`Escape` and outside-click dismissal) + `@ui-sdk/react/progress` and renders only user-meaningful information: file upload counts, clickable added family links, cancel, and plain-English retryable failure messages (no backend attempt counts, lineage levels, or internal pipeline labels).

## Operational notes

- Cloud Functions runtime: gen2, `nodejs24`, `asia-southeast1` (`seriph-import` Cloud Tasks queue).
- Required Storage rules: authenticated users may write under `intake/**`.
- Relevant Remote Config keys (`functions/src/config/rcKeyNames.ts`): `durable_import_enabled`, `intake_bucket_path`, `import_max_source_bytes`, `import_archive_max_*`, and `enrichment_retry_seconds`.
- Current size ceiling for inline archive expansion is governed by `import_inline_zip_bytes` (default `150 MiB`); oversized entries are skipped cleanly with an understandable failure status.
