# Data model

How Seriph represents fonts, families, enrichment, merges, and deletion in user-visible terms.

## Core objects

### Family (`FontFamily` / `ShelfFamily`)

A **family** is the primary unit of organization in Seriph. Every card on the [shelf](../shelf/browsing-and-filtering.md), every result in the [search workspace](../search/search-workspace.md), and every `/family/[familyId]` route represents one canonical family owned by a single user account.

A family has:
- **Identity:** A display name (`name`), URL slug (`id`), and normalized lookup key (`normalizedName`).
- **Typography summary:** Canonical coarse `classification` (`Serif`, `Sans Serif`, `Monospace`, `Display`, `Handwriting`, `Symbol & Other`), total `styleCount`, `isVariable` boolean (true when at least one face has non-empty OpenType variation axes), and an optional `coverFace` used to render previews.
- **Faces (`fonts[]`):** The individual font files belonging to the family.
- **Timestamps:** `updatedAt` / `uploadDate`.

### Face (`Font`)

A **face** is one uploaded font cut inside a family (for example `Regular`, `Display Medium`, or a variable master). A face carries:
- **Style properties:** `subfamily`, numeric `weight` (100–1000, default 400), italic indicator, `isVariable`, and `axes[]` (`tag`, `name`, `min`, `default`, `max`).
- **Serving & download:** Immutable WOFF2 CDN URL (`metadata.cdnUrl`) for live browser rendering and CSS `@font-face` snippets, plus original binary download URL (`metadata.downloadUrl`).
- **Deterministic metadata:** Glyph count, character set coverage (Unicode characters / ranges), OpenType features, foundry, version, and OpenType `preferredFamily`/`preferredSubfamily` names.

### Enrichment (`FamilyEnrichment`)

Enrichment is added asynchronously after a font is already stored and viewable:
- Editorial `description` / summary
- `moods[]`, `useCases[]`, `voice`
- `pairingFamilies[]` (links to complementary families in the user's library)
- Historical context (`period`, `cultural_influence`) and `people[]`

> Technical note: Vector fields (`text_vec`, `mood_vec`, `use_case_vec`, and pure visual `image_vec` from a multi-style Regular/Bold/Italic specimen sheet) live on Firestore family records (`2048`-dim flat indexes, quantized to `512`-dim `Int8Array` MRL vectors in warm search memory) and `catalogSummaries/{ownerId}.libraryRevision` invalidates search caches on mutations. None of these vector fields are exposed in UI components.

## Merges, aliases, and deletion

- **Manual merge:** Combining two or more families moves all faces into the target family, hides the source family documents as **merge aliases**, clears stale enrichment so the merged family can be re-analyzed, and opens a temporary undo window (`undoExpiresAt`). Visiting an old merged slug resolves cleanly to the surviving canonical family.
- **Permanent deletion:** Deleting one or more families (from the [shelf](../shelf/selecting-merging-deleting.md) or directly from [family detail](../family/family-detail-and-use.md)) removes the family records and deletes their referenced WOFF2 and original font assets. Deletion cannot be undone.

## Open questions and verification

- Confirm live post-merge undo cache eviction behavior on old-slug aliases in production.

Verified against seriph branch `fix/seriph-audit-overhaul` (base `d58ff3e`).
