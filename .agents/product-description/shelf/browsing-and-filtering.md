# Browsing and filtering the shelf

## Summary

The [shelf](../glossary.md#shelf) is the primary signed-in catalog at `/`, displaying the owner's font [families](../glossary.md#family) as a grid of live specimen [covers](../glossary.md#cover) alongside a left [alphabet rail](../glossary.md#alphabet-rail), a [sort selector](../glossary.md#sort-selector), and label-free facet filters (classification, variable build, and mood). Users reach it immediately upon signing in, clicking the `Seriph` wordmark in the [shell](../glossary.md#shell) header, or following `← Shelf` from the [search workspace](../glossary.md#search-workspace). Active state syncs directly to the URL (`?letter=`, `?voice=`, `?build=`, `?mood=`, `?sort=`) and surfaces as pressed ink-filled cells or chips, an active count badge with a single `Clear filters` (`×`) button above the chips, and narrowed card sections; an empty library shows a `Drop your fonts` welcome card instead. The shelf is private to the signed-in account and is unavailable while logged out, when `/` renders the public [landing page](../glossary.md#landing-page) instead (see [auth and gates](../foundations/auth-and-gates.md)).

## The simple case

A signed-in user opens `/` and waits briefly while the shelf loads (or immediately sees cached cards pulsing lightly while the library checks for updates). Families appear in a responsive grid (1 to 4 columns depending on workspace width) sorted `A–Z` by default, with each card rendering `Aa` and `ABCDEFGHIJKLM` / `abcdefghijklm` in that family's own font face alongside its name, style count, `Variable` or `Static` badge, and classification. The bottom [status strip](../glossary.md#status-strip) shows total `Families`, `Styles`, and the `Recent` family name.

To reorder or narrow the catalog, the user picks `A–Z`, `Z–A`, `Recently added`, or `Most styles` from the sort selector (`CatalogSortSelect`), clicks a letter in the `A`–`Z` / `#` rail (for example, `S`), or toggles one or more filter chips across classification (`Sans Serif`, `Serif`, `Display/Decorative`, `Script/Handwriting`, `Monospace`, `Symbol/Icon`), build (`variable` or `static`), and mood (up to the 10 most common moods in their library). The URL and grid update immediately. Scrolling down on the default `A–Z` unfiltered shelf loads additional pages of 48 families automatically as the user approaches the bottom. Clicking any card opens that family's detail page at `/family/[familyId]`, and returning via the browser Back button preserves both the active URL filters/sort and the previous scroll position.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading : open / while signed in
    loading --> welcome : 0 families returned
    loading --> error_blocking : initial fetch fails with no cache
    loading --> browsing : families loaded (or cache hit)
    welcome --> browsing : import completes
    error_blocking --> loading : click Try Again
    browsing --> browsing : scroll (load next 48), change sort, or toggle letter/chip
    browsing --> empty_filtered : filters match 0 families
    empty_filtered --> browsing : click Reset or toggle filter off
    browsing --> [*] : open family cover or navigate away
```

### Arrive

While Firebase resolves authentication, `/` displays the centered `Loading Seriph...` splash. Once signed in, the workspace opens inside the locked `AppShell` (see [navigation and shell](../foundations/navigation-and-shell.md)):

- **First cold visit (no cache):** The canvas renders 12 pulsing skeleton cards (`260px` minimum height, `Aa` placeholders), `ShelfStats` in the status strip displays `-` for `Families`, `Styles`, and `Recent`, and all 27 cells in the alphabet rail (`A`–`Z`, `#`) are disabled at 35% opacity until the eager search index or first shelf page arrives.
- **Warm visit (cached):** The shelf immediately renders the previously cached families (from `localStorage`, 1-hour TTL, then IndexedDB, 30-day TTL) with a `.shimmer` refresh pulse while revalidating the library revision in the background, and loads the cached search index immediately so full-library A–Z initials and mood chips are available right away.
- **Empty library:** If the account owns 0 families, the canvas shows the `Drop your fonts` welcome card (`Files, folders, or ZIPs.` and an `Import fonts` button). The alphabet rail remains visible with all letters disabled, and the status strip shows `-`.
- **Error with no cache:** If the initial request fails before any families load, the canvas shows the error message and a `Try Again` button.
- **Arriving with URL query parameters:** If the URL already carries `?letter=`, `?voice=`, `?build=`, `?mood=`, or `?sort=` (for example, via Back navigation or a bookmark), those filters and sort mode apply immediately against the shelf and eager search index.

### Leave untouched

Leaving `/` before changing sort, letters, or chips leaves the URL clean with no query parameters. When returning from `/family/[familyId]` later, scroll restoration applies only if the user scrolled or interacted inside the canvas before leaving.

### Begin acting

The user begins browsing, sorting, or filtering in any of five ways:

- **Scrolling the canvas:** On the default `A–Z` unfiltered shelf, as the bottom of the grid comes within `2800px` of the viewport, the shelf automatically fetches the next page of 48 families while showing 8 skeleton cards at the end of the last alphabetical group. As each card comes within `1800px` of the viewport, its preview font face loads and replaces the fallback font on `Aa` and the alphabet lines.
- **Hovering, focusing, or pressing a card:** Preloads the `/family/[familyId]` route, seeds the ephemeral [preview cache](../glossary.md#preview-cache) with the card's summary data, and queues the full family payload in the background.
- **Choosing a sort order:** Opening the `CatalogSortSelect` dropdown at the top of the rail lets the user switch between `A–Z`, `Z–A`, `Recently added`, and `Most styles`, updating `?sort=` in the URL.
- **Clicking an enabled initial (`A`–`Z`, `#`):** Pressing an active-bold cell highlights it in inverted ink (`--ink` background, `--paper` text), writes `?letter=` to the URL, and filters the grid to names starting with that letter (or non-`A`–`Z` characters under `#`).
- **Clicking a filter chip:** Pressing a label-free chip (classification, build, or mood) fills it with inverted ink, shows the active filter count badge and `Clear filters` (`×`) button above the chips, writes `?voice=`, `?build=`, or `?mood=` to the URL, and narrows the grid immediately. On screens narrower than `1024px`, the user first expands the `Filters` disclosure bar above the grid.

### While acting

- **Combining filters:** Within each chip group (classification, build, mood), multiple selected chips match with logical OR (e.g., `Serif` OR `Monospace`). Across classification, build, mood, and the selected alphabet letter, filters combine with logical AND.
- **Swapping data pool under filters or non-default sorts:** On an unfiltered `A–Z` shelf, pages load 48 families at a time as the user scrolls. As soon as any letter filter, chip filter, or non-default sort (`Z–A`, `Recently added`, `Most styles`) is active—and the search index has loaded—cursor pagination pauses and the shelf operates over the combined pool of loaded shelf pages plus the full client search index.
- **Eager full-library A–Z availability:** `useSearchIndex` loads eagerly when signed in (seeded from `localStorage` and IndexedDB caches and refreshed in the background), so all initials present anywhere in the owner's library (`A`–`Z`, `#`) are enabled accurately beyond the first 48-family page.
- **Label-free filter controls:** Neither the sort selector nor the three chip groups print visible section headings (`Sort`, `Voice`, `Build`, `Mood`) on screen; the groups separate cleanly with hairline rules and expose accessible labels via `sr-only` / `aria-label`.
- **Alphabetical sections vs. flat sorted grid:** Alphabetical sorts (`A–Z` and `Z–A`) group families in DOM `<section>` blocks by first letter with a `24px` vertical gap between groups and no printed `A`, `B`, `C` heading on screen. Non-alphabetical sorts (`Recently added` and `Most styles`) switch to a single flat grid (`flatGrid`) so cards do not split into misleading single-card alphabetical breaks.
- **Clearing filters:** Clicking a pressed letter cell toggles it back to all letters; clicking a pressed chip toggles it off. Clicking `Clear filters` (`×`) above the chips clears the active chip filters (`voice`, `build`, `mood`) while leaving the selected alphabet letter and sort active. Clicking `Reset` on a `No matches` empty state resets letter, chips, and sort back to the default shelf URL state.

> Technical note: `ShelfFamilySections` renders consecutive groups from `groupShelfFamilies` with `aria-label` on `<section>` for alphabetical sorts and a single `Sorted families` section when `flatGrid` is active. In `useHomeShelfView`, `presentInitials` reflects the full library rather than the currently selected chips, so an enabled letter can still lead to `No matches` under restrictive chips.

### Finish

- **Opening a family:** Clicking a cover card navigates to `/family/[familyId]` and saves the current scroll position and topmost visible anchor card to `sessionStorage`.
- **Reaching the end:** Once all pages load on an unfiltered `A–Z` shelf, the trailing 8 skeleton cards disappear.
- **Resetting to full shelf:** Deselecting the active letter and chips (or clicking `Reset` from `No matches`) restores the full paginated catalog.

## Modifiers

| Modifier | Set at arrival | Changed while acting |
| --- | --- | --- |
| Account state (signed out / signed in) | Signed out renders `LandingPage`; signed in renders `HomePageContent` (`WelcomeState` if 0 families, `ShelfState` otherwise). | Signing out clears caches and switches `/` to `LandingPage`; completing an import refreshes the shelf and exits `WelcomeState`. |
| Filter, sort & URL state | Reads `?letter=`, `?voice=`, `?build=`, `?mood=`, and `?sort=` from `window.location.search` (defaulting to `ALL`, no chips, `name-asc`), and restores scroll position from `sessionStorage` (`seriphShelfScroll_v2_<uid>`). | Changing letters, chips, or sort updates the URL immediately via `history.replaceState` and dispatches a sync event; pagination pauses whenever any filter or non-`A–Z` sort is active. |
| Theme & viewport | Uses active `data-theme` from `localStorage`. Desktop (`>= 1024px`) pins a scrollable left rail; mobile/tablet collapses controls into a `Filters` toggle bar (`max-h-[40dvh]`). Grid scales 1 to 4 columns by container width (`34rem`, `54rem`, `74rem`). | Switching [theme press](../glossary.md#theme-press) repaints cards, rules, shadows, and inverted active chips immediately. Resizing reflows grid columns and moves the filter rail. |
| Keyboard shortcuts | `Tab` moves through header search, `Filters` toggle (mobile) or sort select, alphabet rail cells, filter chips, family cards, and status strip controls. | `Enter` or `Space` opens `CatalogSortSelect` or toggles a focused letter or chip button; arrow keys navigate sort options; `Enter` on a focused family card opens `/family/[familyId]`. |

## Cancel and interrupt

| Event | Before acting | While acting |
| --- | --- | --- |
| Escape | No effect (unless a [typeahead](../glossary.md#typeahead), sort menu, or [import modal](../glossary.md#import-modal) is open). | Closes an open `CatalogSortSelect` popup without changing sort; does not clear active alphabet letters or filter chips. |
| Browser back or forward | Navigates to prior browser history entry. | Navigates away or syncs via `popstate`; returning from `/family/[familyId]` restores the URL's `?letter=`, `?voice=`, `?build=`, `?mood=`, and `?sort=` alongside the saved scroll snapshot. |
| Reload | Reloads `/` cleanly, reading warm `localStorage`/IndexedDB caches if valid; overlapping or superseded fetch aborts (`AbortError`) are ignored silently. | Preserves active URL query parameters (`?letter=`, `?voice=`, `?build=`, `?mood=`, `?sort=`) across reload and restores scroll position from `sessionStorage`. |
| Tab or window closed | Saves scroll snapshot on `pagehide` if scrolled. | Same: cached pages and search index remain in `localStorage`/IndexedDB. |
| Navigation away via in-app link | Clicking a card or `Seriph` logo navigates immediately; saves scroll snapshot. | Navigating to `/family/[familyId]` or `/search` leaves the shelf's URL filters in history for Back navigation (clicking `Seriph` resets to `/`). |
| Network lost mid-request | Cold arrival fails with blocking error and `Try Again`; warm arrival keeps cached cards visible. | Pagination (`loadMore`) shows an inline `role="alert"` banner below the grid with `Retry`; active client-side filtering and sorting keep working on cached/indexed items. |
| Request fails or times out | Displays error message with `Try Again` when 0 families exist (`AbortError` from cancelled reloads never triggers an error banner). | Pagination error displays inline `Retry` banner while preserving loaded cards; if the search index fails on cold load, filters remain limited to loaded shelf pages. |
| Session expires | Next API request fails with `401` / auth error; blocking or inline error appears depending on cache. | Same: `loadMore` or refresh displays an error banner; cards already in memory remain readable until reload. |
| Same library changed in another tab | Not reflected automatically unless the shelf cache expires or the user reloads / finishes a local import. | Same: no cross-tab sync listener updates the open shelf grid live. |
| Window loses focus | Saves current shelf scroll snapshot on `visibilitychange` (`hidden`). | Same: preserves active URL filters, sort, loaded pages, and scroll position. |

## Interactions with other systems

**Permissions and auth.** All shelf pages (`GET /api/v1/families`), stats (`GET /api/v1/families/stats`), and search index entries belong strictly to the authenticated Firebase user via Bearer token. Public CDN font files load without auth so specimen cards render directly.

**URL and navigation state.** Shelf filter state and sort order sync to query parameters (`?letter=`, `?voice=`, `?build=`, `?mood=`, `?sort=`) via `history.replaceState` (`shelfUrlState.ts`). Navigating into a family and pressing Back restores both the active URL query parameters and the prior scroll offset (`useShelfScrollRestoration`, `32px` tolerance).

**Cache and offline.** Shelf page 1 and merged pages persist in `localStorage` (`seriphShelfFamilies_v2_<uid>`, 1-hour TTL) and IndexedDB (30-day TTL). The search index persists separately (`seriphSearchIndex_v2_<uid>`, 1-hour TTL, plus IndexedDB). On warm start, `fetchShelfStats` compares `libraryRevision` to skip re-fetching families when unchanged. Sign-out clears all per-user caches.

**Undo and destructive actions.** Handled by [selecting, merging, and deleting](selecting-merging-deleting.md). If families are deleted or merged while a letter filter is active and that letter becomes empty, the shelf falls back to displaying all letters (`activeInitial` resolves to `'ALL'`).

**Notifications and status.** The status strip displays `Families`, `Styles`, and `Recent` on the left (`Recent` hides below `640px`) and the [import tray](../glossary.md#import-tray) on the right. Completing an import batch triggers an automatic shelf, search index, and stats reload.

**Theming and visual tokens.** Cards use `--paper`, `--ink`, `.rule`, `--radius`, and `.seriph-card-hover` (`4px` lift + `4px` hard `--ink` shadow). Active letters and chips invert via `.ink-bg`; disabled alphabet cells dim to `opacity-35`.

**Accessibility and keyboard.** `CatalogSortSelect` uses `@ui-sdk/react/select` with an `sr-only` `Sort` label. Alphabet cells use `@ui-sdk/react/toggle` (`aria-pressed`), filter chips use `ToggleChip` (`aria-pressed`), and each label-free `FilterBar.Group` exposes `aria-label` (`Voice`, `Build`, `Mood`). The clear icon button sets `aria-label="Clear filters"`, the alphabet rail wraps in `<nav aria-label="Filter families by initial">`, the mobile toggle uses `aria-expanded` and `aria-controls`, pagination errors use `role="alert"`, and card specimen `Aa` lines set `aria-hidden="true"`.

**Performance and responsiveness.** Initial render fetches 48 families alongside the eager search index, triggers infinite scroll `2800px` before the bottom, and defers `@font-face` registration and cap-height normalization (`cap-height 0.7`, bounded to `0.8`–`1.25` width scale) until each card enters a `1800px` viewport margin. Filter, letter, and sort updates run inside React `startTransition` to keep interactions responsive, and overlapping `reload` / `loadMore` / search-index requests abort cleanly without surfacing `AbortError`.

## Edge cases

- **No visible `A`–`Z` group headers:** On `A–Z` and `Z–A`, alphabetical sections render as separate CSS grids separated by `24px`, so the last row of one letter may leave empty trailing slots before the next letter starts on a new row with no printed letter heading.
- **`Clear filters` leaves letter and sort active:** Clicking `×` (`aria-label="Clear filters"`) clears `voice`, `build`, and `mood` chips while keeping any active `?letter=` or `?sort=` intact; `Reset` on `No matches` clears everything back to default.
- **Disabled letters ignore active chips:** Letters in the alphabet rail stay enabled if *any* family in the library starts with that letter, even if current classification/build/mood chips eliminate all matches for that letter.
- **Classification label mismatch:** Shelf filter chips use `Display/Decorative`, `Script/Handwriting`, and `Symbol/Icon` (mapping `Display & Decorative`, `Script & Handwriting`, `Symbol & Icon` in the data model), which differ from the shorter names in the glossary (`Display`, `Handwriting`, `Symbol & Other`).
- **Missing mood chips on small or un-enriched libraries:** The mood filter group hides completely until at least one family has a recognized taxonomy mood in the search index (at most the top 10 moods display).
- **Empty mood filter against non-indexed families:** Newly uploaded families present in `shelf.families` before the search index refreshes lack mood entries locally and will be excluded whenever a mood chip is active.
- **Sticky mobile filter toggle state:** Collapsing the `Filters` panel on mobile (`< 1024px`) hides the controls visually without clearing active filters; there is no active-filter count badge on the collapsed `Filters` button itself.

## Open questions and verification

- Confirm classification string normalization between `models/font-types.models.ts` (`Display & Decorative`, `Script & Handwriting`, `Symbol & Icon`) and `glossary.md` / `data-model.md`.
- Verify scroll restoration accuracy across `/family/[familyId]` round-trips when the target anchor card sits beyond page 1 (more than 48 families down).

Verified against seriph branch `fix/seriph-audit-overhaul` (base `d58ff3e`).
