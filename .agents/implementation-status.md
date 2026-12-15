# Seriph — Implementation Status

> Current live and branch state on `fix/seriph-audit-overhaul`.
> Target architecture and stack details live in [architecture.md](./architecture.md),
> [models-and-stack.md](./models-and-stack.md), and [search-and-agents.md](./search-and-agents.md).

## Deployment Status

| Area | Production (`main` / GCP) | Current Branch (`fix/seriph-audit-overhaul`) |
| --- | --- | --- |
| **Web app & UI** | Live at `https://seriph.naw.al` (prior Base UI build; `NEXT_PUBLIC_FAST_INGEST_URL` set in Vercel env) | Migrated exclusively to `@ui-sdk/react@0.1.0-beta.25`; full UX/craft overhaul, URL-synced shelf + sort, unified typeahead, simplified tray, Modern Web Guidance updates |
| **Fast ingest** | `ingestFontsFastHttp` deployed live (`asia-southeast1`) | `fastUploadRunner` wired (`<= 25 MB` / `<= 25` plain font files) + parallel durable stages (`concurrency: 8–12`) |
| **Enrichment** | Deployed live (`asia-southeast1` gen2 workers) | Multi-style `Regular` + `Bold` + `Italic` specimen sheet, pure visual `image_vec`, parallel JEV verify/label + pairing |
| **Semantic search** | Deployed live (`searchFontsHttpUs` in `us-central1`) | In-memory 512-dim `Int8Array` MRL index keyed on `libraryRevision`, Weighted RRF (`K=40`), soft class boosts, OR-mood parity, `500`-entry query cache |
| **CDN & Hosting** | Live at `https://seriph.web.app` (`/s/**`, `/d/**`, `/css2`) | Unchanged contract; served from Firebase Hosting + Cloud Storage |

**Remaining to ship web UI changes:**
- Deploy the `fix/seriph-audit-overhaul` web build to Vercel (Cloud Functions and `NEXT_PUBLIC_FAST_INGEST_URL` env vars are already live).

---

## Web App & UI System

- **Design system:** `@ui-sdk/core@0.1.0-beta.25` and `@ui-sdk/react@0.1.0-beta.25` are the sole primitive behavior layer (`@base-ui/react` removed). Seriph tokens map via `styles/ui-sdk-theme.css` (`@import '@ui-sdk/core/layer.css'` first in `app/globals.css`).
- **Shelf (`/`):** URL-synced `?letter=`, `?class=`, `?variable=`, `?mood=`, `?sort=` via `CatalogSortSelect`; eager search-index loading for accurate A–Z availability; point-anchored `Menu` context menu; single-family direct confirm delete (`DELETE` typing reserved for `>= 2` families); `Escape` exits multi-select; Undo merges surfaced through global `SeriphToastRegion`.
- **Search (`/search` & header typeahead):** Shared `SearchTypeahead` (`@ui-sdk/react/autocomplete`) in `header` (flush bar-width popup) and `nav` variants; `/search` supports `CatalogSortSelect`, OR-mood parity, `showMore` pagination beyond 24 cards, semantic backend error banners, clickable full-area `SearchResultCard`s, `0ms` committed fetch, and `140ms` live debounce.
- **Import (`ImportOverlay` & `UploadTray`):** `@ui-sdk/react/popover` tray showing live file upload counts, clickable added family links, cancel, and plain-English retryable failures without backend attempt/lineage telemetry.
- **Family Detail (`/family/[familyId]`):** Non-wrapping header actions (`Add Style` accepting `.zip` + font files, `Download`, `Copy CSS`, `Share`, `Delete family`), quiet borderless family tags distinct from bordered pairing links, clickable `StyleCard` previews and glyph copy, and `TypePlayground` built on `@ui-sdk/react/slider` + `@ui-sdk/react/number-input` + CSS grid auto-grow editor.
- **Chrome:** `ThemeSwitcher` (`Popover` + `Listbox` hover preview that reverts on `Escape`/outside click, compact swatch below `640px`), `ProfileMenu` (`Avatar` email initial), uniform full-height status-strip dividers.

---

## Ingestion & Enrichment

- **Fast path (`ingestFontsFastHttp` + `fastUploadRunner`):** Plain `.ttf`, `.otf`, `.woff`, `.woff2` batches up to `25` files / `25 MB` upload directly to `intake/{ownerId}/fast/...` (4 concurrent uploads) and commit families in one HTTP pass, then enqueue async `enrichmentJobs`.
- **Durable path (`confirmFinalizedImportSource` + `importTaskWorker`):** Handles archives (`.zip`), folders, and large batches via Cloud Tasks (`claimPlanAssets` concurrency 12, `applyFamilyTask` concurrency 12, `writePlannedAssets` concurrency 8 with parallel original + WOFF2 writes). Event triggers (`queueSourceExpiry`, `queueBatchRecovery`, `queueEnrichmentJob`) handle retries without Cloud Scheduler.
- **Multimodal enrichment:** `renderFamilySpecimenSheet` renders Regular + Bold + Italic into a 3-column specimen, `embedImage` embeds the pure visual specimen (`image_vec`), `text_vec`/`mood_vec`/`use_case_vec` embed enriched copy, and JEV verify/label/pairing run in parallel behind Remote Config kill switches (`is_vertex_enabled`, `jev_enrichment_enabled`).

---

## Semantic Search

- **Warm in-memory MRL index (`<= 2,500` families):** `memoryVectorIndex.ts` caches 512-dim quantized `Int8Array` MRL vectors (`vectorMath.ts`) per owner keyed on `catalogSummaries/{ownerId}.libraryRevision`.
- **Scoring (`rrfScoring.ts`):** Weighted Reciprocal Rank Fusion (`RRF_K = 40`) combining `text`, `mood`, `use_case`, and `image` lanes, exact name anchoring (`>= 0.85`), soft classification boost/penalty (`+15%` match / `-20%` mismatch, strict `"serif"` excluding `"Sans Serif"`), in-memory `similarTo`, and skip LLM rerank on exact score `>= 0.9` (`750ms` rerank timeout). Catalogs `> 2,500` families fall back seamlessly to Firestore `findNearest` (`2048`-dim flat vector indexes).
- **Query cache:** `queryEmbeddingCache.ts` caches up to 500 query embeddings in memory per function instance.

---

## Quality Gates & Verification

Latest verified local checks on `fix/seriph-audit-overhaul`:
- `npm run lint:lines` — passed (`<= 150` non-empty lines per source file)
- `npm run lint:secrets` — passed
- `npm run typecheck` & `npm run lint:web` & `npm run build` — passed (`0` errors, `0` warnings)
- `npm run lint:functions` & `npm run build --prefix functions` — passed
- `npm test` — `2/2` passed (`scripts/tests/webContracts.test.mjs`)
- `npm test --prefix functions` — `13/13` passed across imports, fast ingest/specimens, search/merge, MRL/RRF vectors, and CSS2/glyphs
- Live browser check (`http://localhost:3000`, `1280×800` & `375×812`) — `0` console errors, `0` page errors, `0` Next.js Dev Overlay issues

---

## Open Items

- **Deploy updated Next.js build to Vercel:** Cloud Functions and `NEXT_PUBLIC_FAST_INGEST_URL` are deployed/configured; merge and deploy web changes when ready.
- **`/vercel-optimize` Observability Plus choice:** Vercel CLI `69.2.0` is installed, but route-level metrics require Observability Plus on team `whimsies` unless running scanner-only mode.
- **Manual live edge checks:** Verify signed-out `/login` account creation / password reset and multi-tab live library changes against deployed production (see [verification checklists](./product-description/verification/README.md)).
- **Future Phase 5:** Read-only MCP tool server over the search & CDN layer ([search-and-agents.md](./search-and-agents.md)).
