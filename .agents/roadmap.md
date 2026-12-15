# Seriph — Roadmap (orientation only)

> Short orientation of product phases. See [implementation-status.md](./implementation-status.md)
> for exact current live vs. branch build status.

## Phase sequence

1. **Foundation & design system.** ✅ Complete on branch — `@ui-sdk/react` migration, URL-synced shelf/search/sort, 15 wired behavioral/security tests, and line-count/lint gates green.
2. **Fast & durable store-first ingestion.** ✅ Implemented (`ingestFontsFastHttp` fast path + parallel Cloud Tasks workers) — pending `firebase deploy --only functions` + `NEXT_PUBLIC_FAST_INGEST_URL` in production.
3. **Multi-style multimodal enrichment.** ✅ Implemented (Regular/Bold/Italic 3-style specimen sheet, pure visual `image_vec`, parallel JEV verify/label/pairing) — pending `firebase deploy --only functions`.
4. **Quantized MRL + RRF semantic search.** ✅ Implemented (`512`-dim `Int8Array` in-memory index keyed on `libraryRevision`, Weighted RRF `K=40`, Firestore `2048`-dim KNN fallback) — pending `firebase deploy --only functions`.
5. **Agent access (MCP).** ⏳ Next phase — read-only MCP tool layer over the retrieval & CDN API ([search-and-agents.md](./search-and-agents.md)).

## Planning notes

- Re-migrating any legacy pre-schema fonts remains an explicit operator script (`npm run migrate:old-schema-fonts --prefix functions`).
- Keep roadmap status lightweight; use `.agents/implementation-status.md` as the current build record.
