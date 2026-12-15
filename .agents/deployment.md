# Deployment Guide

## Quick Start

The pipeline is **store-first**: upload → parse → canonicalize → woff2 → public
CDN bucket → family doc (`status: ready`); multimodal enrichment and embeddings
run async via event-driven Cloud Tasks. Fonts are served via Firebase Hosting
(`/s/**`, `/d/**`, `/css2`) and searched with `searchFontsHttpUs` (512-dim Int8
MRL in-memory index + Weighted RRF, with `2048`-dim Firestore vector index fallback).

Run commands from the repo root unless a step explicitly changes directories.

```bash
# 1. Provision the public, CDN-served font bucket (gs://seriph-fonts, CORS, SA write access).
bash scripts/setup-catalog.sh seriph

# 2. Build + deploy functions and Hosting CDN rewrites (/s, /d, /css2).
cd functions && npm install && npm run build && cd ..
firebase deploy --only functions,hosting

# 3. Deploy Firestore rules & composite/vector indexes (2048-dim flat).
firebase deploy --only firestore:rules,firestore:indexes

# 4. Point Vercel / .env.local at deployed HTTP functions:
#    SEARCH_FUNCTION_URL = https://us-central1-seriph.cloudfunctions.net/searchFontsHttpUs
#    NEXT_PUBLIC_FAST_INGEST_URL = https://asia-southeast1-seriph.cloudfunctions.net/ingestFontsFastHttp

# 5. Enable AI enrichment via Remote Config when ready (defaults to OFF):
#    is_vertex_enabled = true
#    catalog_cdn_base_url = https://seriph.web.app  (or custom domain)
```

---

## Prerequisites

- Firebase CLI (`firebase-tools`) authenticated to project `seriph`
- Node.js `24.x` (`package.json` and `functions/package.json` specify Node 24)
- Vertex AI API enabled in GCP project `seriph`
- `CLOUD_TASKS` queue `seriph-import` provisioned in `asia-southeast1` (`infra/import-pipeline/setup.sh`)

---

## Configuration

### Remote Config

All AI flags, model names, vector settings, archive limits, and search weights live
in `functions/src/config/rcKeyNames.ts` and `functions/src/config/rcDefaults.ts`.
Never hardcode model IDs or rollout flags.

Key parameters (defaults baked in; Remote Config overrides immediately without redeploy):

| Parameter | Default | Purpose |
| --- | --- | --- |
| `is_vertex_enabled` | `false` | Master AI enrichment kill switch |
| `jev_enrichment_enabled` | `false` | JEV verify/label/pairing switch |
| `vertex_location_id` | `asia-southeast1` | Gemini generation region |
| `analysis_model_name` | `gemini-3.5-flash-lite` | Structured multimodal analysis model |
| `embedding_model_name` | `gemini-embedding-2` | Multimodal text/image embedding model |
| `embedding_dimensions` | `2048` | Must match `firestore.indexes.json` vector dimensions |
| `embedding_location_id` | `global` | Embedding API location |
| `catalog_public_bucket` | `seriph-fonts` | Public CDN GCS bucket |
| `catalog_cdn_base_url` | `""` | Custom CDN base URL (defaults to Hosting `/s`) |
| `durable_import_enabled` | `true` | Enables durable Cloud Tasks pipeline |
| `intake_bucket_path` | `intake` | Storage prefix for client uploads |
| `import_inline_zip_bytes` | `157286400` | `150 MiB` inline zip cap |
| `search_top_k` | `24` | Candidate pool size |
| `search_image_weight` | `0.35` | Image vector weight in search |

Manage via `node scripts/setup-remote-config.js <PROJECT_ID>` or Firebase Console → Remote Config.

### Environment Variables

**Root `.env.local` (Next.js) / Vercel Dashboard:**
```bash
NEXT_PUBLIC_FIREBASE_API_KEY="..."
NEXT_PUBLIC_FIREBASE_APP_ID="..."
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="..."
NEXT_PUBLIC_FIREBASE_PROJECT_ID="..."
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="..."
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="..."
FIREBASE_ADMIN_PROJECT_ID="..."
FIREBASE_ADMIN_CLIENT_EMAIL="..."
FIREBASE_ADMIN_PRIVATE_KEY="..."
SEARCH_FUNCTION_URL="https://us-central1-seriph.cloudfunctions.net/searchFontsHttpUs"
NEXT_PUBLIC_FAST_INGEST_URL="https://asia-southeast1-seriph.cloudfunctions.net/ingestFontsFastHttp"
```

**Cloud Functions:** Do NOT set `GOOGLE_CLOUD_PROJECT` or `GOOGLE_APPLICATION_CREDENTIALS` in production (use Remote Config and default runtime service account IAM).

---

## IAM & Infrastructure Setup

Grant the Functions runtime service account (`<PROJECT_NUMBER>-compute@developer.gserviceaccount.com`):
- `roles/aiplatform.user` for Vertex AI / Gemini
- `roles/storage.objectAdmin` on the intake/catalog buckets (`./scripts/fix-storage-permissions.sh <PROJECT_ID>`)
- Enable APIs: `aiplatform.googleapis.com`, `cloudfunctions.googleapis.com`, `firestore.googleapis.com`, `storage.googleapis.com`, `cloudtasks.googleapis.com`
- Run `bash infra/import-pipeline/setup.sh --project seriph --dry-run` before provisioning Cloud Tasks or storage lifecycle rules (`infra/import-pipeline/storage-lifecycle.json`).

---

## Deploy & Verify

```bash
# Local gates
npm run lint
npm run typecheck
npm run build
npm test
npm test --prefix functions

# Deploy backend + CDN
firebase deploy --only functions,hosting,firestore:rules,firestore:indexes --project seriph

# Check function logs
firebase functions:log --only ingestFontsFastHttp,confirmFinalizedImportSource,importTaskWorker,searchFontsHttpUs
```

For behavioral verification, test with an isolated account or canary upload and remove temporary canary Firestore docs / Cloud Tasks afterward.
