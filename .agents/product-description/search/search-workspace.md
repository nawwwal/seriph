# Search workspace

## Summary

The search workspace lets a signed-in library owner search and facet-filter their entire type catalog by name, mood, intent, voice [classification](../glossary.md#classification), build (`variable` or `static`), and style count, combining instant local matching with asynchronous semantic vector refinement. It lives at `/search` inside the signed-in [shell](../glossary.md#shell) and is reached by submitting a query from [header typeahead](header-typeahead.md) or navigating directly to `/search` with URL parameters (`q`, `classification`, `mood`, `styles`, `variable`, `sort`). The workspace is active whenever `/search` loads for a signed-in account, showing a search input, [sort selector](../glossary.md#sort-selector), filter rail, active filter pills, result count (or `Related`), a grid of result cards, and `Show more` pagination when more than 24 results match. It is not available while logged out: visitors see a centered sign-in gate (`Sign in to search your type library.`).

## The simple case

A signed-in user submits `warm editorial` from the shelf header and lands on `/search?q=warm+editorial`. The shell header shows the Seriph logo on the left and a `← Shelf` link on the right. Inside the main canvas, the search box is prefilled with `warm editorial` alongside a `Search` button and a `CatalogSortSelect` dropdown (`Best match`, `A–Z`, `Z–A`, `Recently added`, `Most styles`). Local matches from the cached search index paint immediately in a 1-to-4 column card grid while facet counts populate the left rail.

Because the query matches the committed URL (`0ms` dispatch on arrival), semantic refinement runs right away: the `Search` button reads `Refining` and the count line reads `<N> · refining` while the remote search backend scores 512-dim Int8 MRL vectors and Weighted RRF (`K=40`)—or falls back to Firestore KNN when needed. When semantic results arrive, they merge ahead of local matches, the button returns to `Search`, and each `SearchResultCard` shows the family specimen [cover](../glossary.md#cover) plus an optional two-line editorial summary and up to three mood tags inside one unified clickable card. Clicking anywhere on the card opens `/family/<slug>`.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading_auth : navigate to /search
    loading_auth --> signed_out_gate : not signed in
    signed_out_gate --> [*] : click Sign in (/login)
    loading_auth --> workspace_ready : signed in (URL params parsed)
    workspace_ready --> local_filtering : type query, toggle filter, or change sort
    local_filtering --> semantic_refining : trimmed query >= 3 chars (0ms if URL-committed, 140ms live typing)
    local_filtering --> workspace_ready : query < 3 chars or submit empty
    semantic_refining --> workspace_ready : semantic results merged (or non-blocking fallback banner on error)
    workspace_ready --> workspace_ready : click Show more (+24)
    workspace_ready --> [*] : click card (/family/[id]) or ← Shelf (/)
```

### Arrive

While Firebase resolves authentication, `/search` renders `Loading Seriph...` inside an empty `AppShell`. If signed out, the user sees a centered card (`Sign in to search your type library.` and a `Sign in` button to `/login`) under the public [nav bar](../glossary.md#nav-bar), with zero search requests sent.

When signed in, `/search` parses `q`, `classification`, `mood`, `styles`, `variable`, and `sort` from the URL, starts loading the owner's local search index (using cached `localStorage` or IndexedDB entries immediately if available), and displays either local matches for `q` + filters or, when `q` is empty, the catalog filtered by active facets and sorted by `A–Z` (or the URL `sort`), showing up to 24 cards at a time. While initial URL parameters suspend, `SearchWorkspaceFallback` renders a workspace-shaped skeleton (left filter rail skeleton, search bar + button + sort skeleton, count bar, and 8 card skeletons).

### Leave untouched

Clicking `← Shelf` or pressing Back leaves `/search` cleanly with no server writes.

### Begin acting

The user can start by typing into `Search by mood, intent, or name…`, switching the sort order via `CatalogSortSelect`, toggling any filter chip in the left rail, removing an active pill beneath the search bar, or submitting the form.

### While acting

- **Typing (`q`):** Updates local draft state and local matches immediately on every keystroke, without changing the browser URL until the form is submitted (and emits `seriph-search-query-change` on the next animation frame). Once the deferred, trimmed query reaches **3+ characters**, semantic search dispatches after a **140 ms** debounce for live typing (or **0 ms** immediately when the query matches the committed URL `q`). Typing again cancels and restarts the timer and aborts any earlier in-flight semantic request.
- **Refining indicator:** While the remote semantic request is active, the submit button stays clickable and switches its label from `Search` to `Refining`, and the count label appends ` · refining`. (During initial index load with zero results, the submit button disables and displays `…`.)
- **Toggling filters and sort:** Clicking a chip in `SearchFilterPanel`, removing a pill, clicking `Clear filters` / `Clear all`, or changing `CatalogSortSelect` updates local results immediately and calls `router.replace` using the *committed* `urlQuery`—so toggling filters never pushes dirty unsubmitted `q` text into the URL. Filter groups (`Voice`, `Build`, `Styles`, `Mood`) use `aria-label` section containers with no visible group heading labels and no visible `Sort` label:
  - **Voice (`classification`):** Multi-select (`OR` within Voice), showing up to 8 coarse buckets present in the current query's candidate set (sorted selected-first, then count descending, then alphabetically), with ` & ` displayed as `/` (for example `Display/Decorative`). Hidden if 0 buckets exist.
  - **Build (`variable`):** Always shown as a 3-way single-select toggle: `any` (no count), `variable` (with count), and `static` (with count).
  - **Styles (`styles`):** Always shown with four ranges matching active pill labels verbatim: `1 style` (`1`), `2-4 styles` (`2-4`), `5-8 styles` (`5-8`), and `9+ styles` (`9+`). Multi-select (`OR` within Styles).
  - **Mood (`mood`):** Multi-select (**`OR`** within Mood—families match **any** selected mood, matching the [shelf](../shelf/browsing-and-filtering.md) behavior), showing up to 12 taxonomy moods present in the current candidate set. Hidden if 0 moods exist.
  - **Cross-filtering:** Each facet group counts matching families using all *other* active filter groups plus the current query.
- **Active filter pills:** Whenever any filter is active, removable pills appear below the search form (`<label> ×`, matching the sidebar facet labels such as `1 style`), each with `aria-label="Remove <label> filter"`, followed by `Clear all` when two or more filters are active.
- **Sort selector (`CatalogSortSelect`):** Shows `Best match` (`relevance`, only when `q` is non-empty), `A–Z` (`name-asc`), `Z–A` (`name-desc`), `Recently added` (`recent`), and `Most styles` (`styles-desc`).

> Technical note: Semantic refinement checks IndexedDB (`semantic-search`, 15-minute TTL, up to 20 entries keyed by `libraryRevision`, normalized query, and filters) before `POST`ing `{ q, filters, idToken }` as `text/plain;charset=UTF-8` to `searchFontsHttpUs`. On the backend, `retrieveSearchDocs` prefers a warm per-owner in-memory catalog of 512-dim Int8 MRL vectors fused with Weighted RRF (`RRF_K = 40`) across text, mood, use-case, image, and exact lanes, falling back to Firestore vector KNN (`runVectorLane`) when the in-memory catalog is unavailable or exceeds 2,500 families. Responses flagged `degraded: true` are displayed for the current view without writing to IndexedDB.

### Finish

- **Results appear:** Up to **24** cards render initially (`SEARCH_PAGE_STEP = 24`) in the responsive grid. If semantic results arrive after local results, they are client-side filtered against active facets and merged *ahead* of local matches (deduplicated by `slug || id`), then re-sorted if a non-`relevance` sort is selected.
  - If local matches existed, the count line reads `<resultCount>` (or `<visible> of <totalCount>` when `totalCount` exceeds the current page limit).
  - If local matches numbered `0` but semantic search returned items, the header reads `Related` instead of a count.
  - If `results.length < totalCount`, a `Show more (<remaining> left)` button renders below the grid; clicking it increments the page limit by `24`.
  - If semantic search fails while local results remain visible, a non-blocking status banner reads `Showing exact matches · AI ranking unavailable`.
  - If neither local nor semantic search returns items after loading and refining finish, `No matches` appears below the grid.
- **Submit (`Enter` or `Search`):** Trims `q` and pushes `/search?...` (preserving active `filters` and `sort`) onto browser history.
- **Open a family:** Clicking anywhere on a `SearchResultCard` (including the specimen cover, editorial summary, or mood tags) navigates via its enclosing `FamilyCover` link to `/family/<slug or id>` using seeded [preview cache](../glossary.md#preview-cache) metadata.

## Modifiers

| Modifier | Set at arrival | Changed while acting |
| --- | --- | --- |
| Account state (signed out / signed in) | Signed out renders the centered gate card; signed in renders the full workspace. | Signing out clears search caches and switches to the gate card. |
| URL query, facets, & sort (`q`, `classification`, `mood`, `styles`, `variable`, `sort`) | Parsed from URL query params (comma-separated or repeated keys). Invalid `styles`, `variable`, or `sort` values fall back (`any`, `relevance` when `q` is non-empty, or `name-asc` when `q` is empty). | Typing updates draft `q` locally until form submit (`router.push`); changing filters or sort updates draft and URL immediately via `router.replace` against the committed `urlQuery` without leaking dirty `q` text. |
| Query length (`0` / `1–2` / `3+` chars) | `0` chars shows filtered catalog sorted by `name-asc` (or URL `sort`, `Best match` hidden); `1–2` chars runs local ranking only; `3+` chars runs local + semantic search. | Crossing below 3 characters cancels semantic refinement and clears semantic results immediately. |
| Theme & viewport | Uses active `data-theme`. On `< lg` screens, the filter rail starts collapsed behind a `Filters` toggle (`max-h-[40dvh]` when open); on `lg+`, it sits permanently in the left rail. Grid scales 1 / 2 / 3 / 4 columns via container queries (`34rem`, `54rem`, `74rem`). | Toggling `Filters` on mobile opens/closes the rail; changing theme repaints cards, chips, sort select, and borders immediately. |
| Keyboard shortcuts | `Tab` traverses `← Shelf`, search input, `Search` button, `CatalogSortSelect`, active pills, sidebar chips, card links, and `Show more`. | `Enter` in the search input submits and pushes the URL; `ArrowUp`/`ArrowDown`/`Enter`/`Escape` operate `CatalogSortSelect`. |

## Cancel and interrupt

| Event | Before acting | While acting |
| --- | --- | --- |
| Escape | No effect (unless closing `CatalogSortSelect` or an open popover in the shell). | Closes an open `CatalogSortSelect` dropdown; otherwise no effect on the search input, active filters, or in-flight semantic request. |
| Browser back or forward | Returns to previous route (such as `/`). | Syncs `q`, filters, and `sort` from the restored URL (because filter/sort changes used `router.replace`, Back steps to the previous submitted query or route rather than undoing individual chip clicks). |
| Reload | Reloads `/search` from the URL params. | Discards any unsubmitted typed `q` edits and `Show more` expansion; reloads using the last URL query/filter/sort state and re-runs local + semantic search. |
| Tab or window closed | Closes cleanly. | Aborts any in-flight semantic request; previously completed non-degraded semantic results remain cached in IndexedDB for 15 minutes. |
| Navigation away via in-app link | `← Shelf` or card click navigates away. | Aborts any in-flight index or semantic request on unmount. |
| Network lost mid-request | Cached local index (if present) still loads and searches offline. | Semantic refinement fails non-blockingly and falls back to local matches with `Showing exact matches · AI ranking unavailable` (when local matches exist); if the initial index fetch fails with zero cached items, the index error message displays in red (`--danger`). |
| Request fails or times out | No effect until index or semantic request runs. | Failed semantic search surfaces `Showing exact matches · AI ranking unavailable` alongside local matches; an initial search-index failure with zero local results displays the error text in `--danger`. |
| Session expires | Initial index request fails if token refresh fails. | Remote semantic search or index fetch fails; semantic errors show the non-blocking fallback notice when local results exist, and index failures with zero results surface the error text. |
| Same library changed in another tab | Next index load detects changed `libraryRevision` and invalidates stale semantic cache keys. | Current tab keeps its active `libraryRevision` until reload or index refresh updates it. |
| Window loses focus | No effect. | No effect; typing draft, filters, sort, and in-flight semantic search continue uninterrupted. |

## Interactions with other systems

**Permissions and auth.** `/search` gates all data fetching behind Firebase Auth and scopes both `/api/v1/search-index` and `searchFontsHttpUs` to the signed-in user's Bearer/ID token.

**URL and navigation state.** Unlike earlier unpersisted filter drafts, both the [shelf](../glossary.md#shelf) and `/search` now persist active facets and `sort` in URL query parameters (`classification`, `mood`, `styles`, `variable`, `sort`, plus `q` on `/search`). Hovering, focusing, or clicking any `SearchResultCard` prefetches `/family/[familyId]` and seeds the [preview cache](../glossary.md#preview-cache) with `summary` and `moods` in addition to cover metadata.

**Cache and offline.** Uses the shared search index cache (`localStorage` 1-hour TTL, IndexedDB 7-day TTL) plus a dedicated IndexedDB semantic query cache (`semantic-search`, 15-minute TTL, max 20 entries, keyed by `libraryRevision`). Offline searches still work against cached local results and cached semantic queries.

**Undo and destructive actions.** No destructive or edit actions exist on `/search` (no context menu or selection mode).

**Notifications and status.** Communicates state inline via the submit button (`…`, `Refining`, `Search`), the non-blocking semantic fallback notice (`Showing exact matches · AI ranking unavailable`), the count/status line (`<N>`, `<visible> of <total>`, `Related`, ` · refining`), `Show more (<remaining> left)`, and `No matches`. Uses the global [status strip](../glossary.md#status-strip) at the bottom of the shell without search-specific counters on the left.

**Theming and visual tokens.** Cards reuse `FamilyCover` (`.seriph-card-hover`, registered preview `@font-face` fonts) with an attached `--paper` rule-bordered footer inside the same rounded card frame; filter chips use `FilterBar` (`btn-ink`, `data-[pressed]:bg-[var(--ink)] data-[pressed]:text-[var(--paper)]`); sort uses `@ui-sdk/react/select`; errors use `--danger`.

**Accessibility and keyboard.** The main search input sets `aria-label="Search fonts by mood, intent, or name"`; `CatalogSortSelect` provides an `sr-only` `Sort` label; filter chips expose `aria-pressed`; the mobile rail toggle exposes `aria-expanded` and `aria-controls`; the sidebar wraps `<nav aria-label="Search filters">` with labeled `<section aria-label={title}>` groups; active pills wrap `aria-label="Active filters"` with `aria-label="Remove <label> filter"` on each pill button.

**Performance and responsiveness.** Local ranking runs synchronously via memoized `WeakMap` index preparation while remote semantic calls are deferred (`useDeferredValue`) and debounced (`0ms` on URL-committed queries, `140ms` while typing). Initial grids render `24` cards and expand in steps of `24` via `Show more`.

## Edge cases

- **Non-taxonomy moods on cards vs. filter rail:** Filter facets filter out non-taxonomy mood strings via `isTaxonomyMood`, whereas `SearchResultCard` footers render the first 3 `r.moods` verbatim as non-clickable tags.
- **Semantic failure with zero local matches:** When `semanticError` occurs and `results.length === 0`, the fallback banner (`Showing exact matches · AI ranking unavailable`) is suppressed and `No matches` renders instead.
- **Unused `similarTo` parameter:** The search client (`searchFontsWithMeta`) supports an optional `similarTo` parameter that is not exposed in the `/search` workspace UI.
- **Count during `Show more`:** When both local and semantic results merge above `24`, `totalCount` reflects `Math.max(localView.resultCount, ordered.length)`, and `Show more (<remaining> left)` remains visible until all merged matches are displayed.

## Open questions and verification

- Manually verify offline / failed `searchFontsHttpUs` behavior in a running browser to observe `Showing exact matches · AI ranking unavailable` alongside local matches and verify `Show more` pagination on a `> 24`-match query.
- Manually verify OR-mood multi-select and clicking the bottom description/mood footer of `SearchResultCard` in the live browser.

Verified against seriph branch `fix/seriph-audit-overhaul` (base `d58ff3e`).
