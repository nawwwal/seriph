# Header typeahead

## Summary

Header typeahead gives a signed-in library owner an instant, inline preview of matching font families while typing in the top search bar, before committing to the full [search workspace](../glossary.md#search-workspace). Its primary surface is the shared `SearchTypeahead` control (`HeaderSearchTypeahead`, `header` variant) in the [shell](../glossary.md#shell) header on the [shelf](../glossary.md#shelf) (`/`), displaying the oversized uppercase prompt `WHAT’S YOUR TYPE?`. A compact `nav` variant (`NavSearchTypeahead`) shares the same `TypeaheadBase` implementation inside the [nav bar](../glossary.md#nav-bar), though `AppFrame` switches away from `NavBar` on signed-in routes (rendering it only on public routes—where search is hidden—or transiently if a signed-in user visits `/login` before redirecting). Typeahead is active when a floating dropdown of up to six family rows and a `Search “<query>”` row opens beneath the search bar, and is not available while logged out.

## The simple case

A signed-in user on the shelf clicks into `WHAT’S YOUR TYPE?` in the header. The borderless input takes focus cleanly without rendering a stray rectangular focus box. As the user types `grotesk`, Seriph loads or validates their local search index and opens a full-bar-width bordered dropdown (`869px` wide on desktop) directly beneath the search bar container, showing up to six matching [families](../glossary.md#family) rendered in their own typefaces along with their [classification](../glossary.md#classification) and style count, followed by a `Search “grotesk”` action row.

Using `ArrowDown` / `ArrowUp` highlights options in the listbox (`Enter` navigates to the highlighted family or submits the query when none is highlighted), and clicking any family row opens that family's detail page (`/family/<slug>`). Clicking `Search “grotesk”`—or pressing `Enter` without a highlighted suggestion—closes the dropdown and opens `/search?q=grotesk` for the full local and semantic search experience.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> idle : shelf header ready
    idle --> focused_empty : focus input
    focused_empty --> idle : blur or Escape
    focused_empty --> dropdown_open : type non-whitespace text (index warms)
    dropdown_open --> focused_empty : clear text (Backspace or Clear button)
    dropdown_open --> dropdown_dismissed : press Escape
    dropdown_open --> idle : blur outside combobox
    dropdown_dismissed --> dropdown_open : type further characters or edit query
    dropdown_dismissed --> idle : blur outside combobox
    dropdown_open --> [*] : click or Enter on highlighted suggestion (/family/[id])
    dropdown_open --> [*] : Enter or click Search row (/search?q=...)
    dropdown_dismissed --> [*] : Enter (/search?q=...)
```

### Arrive

On `/`, the shelf header displays a magnifying glass icon, a single-line borderless uppercase input (`type="search"`), an overlay prompt reading `WHAT’S YOUR TYPE?` when empty, and a clear (`×`) button. While the input is closed and empty, no search index request runs.

### Leave untouched

Leaving `/` via a family card, import action, or browser navigation without opening typeahead or typing non-whitespace text performs zero search index reads or writes and leaves no search history.

### Begin acting

Typing non-whitespace text (or opening the popup with an existing non-empty query) enables the local search index for the signed-in account. If the browser has a cached index in memory or `localStorage` (up to 1 hour old, or seeded from the cached shelf family list), or in IndexedDB (up to 7 days old), cached entries become searchable immediately while a background request checks whether the library revision has changed. Focusing an empty input does **not** open an empty dropdown; `SearchTypeahead` cancels non-input opens whenever the trimmed query is empty.

### While acting

As soon as the trimmed query is non-empty and the popup is open, an `AutocompleteContent` dropdown opens `8px` below and flush with the full search bar container (`w-[var(--anchor-width)]`, `869px` wide on desktop):

- **Match rows (up to 6):** Ranked locally from the search index with zero remote semantic vector calls. Each `SearchTypeaheadItem` displays the family name rendered in that family's own registered preview `@font-face` (when a cover CDN URL exists), plus a secondary line reading `<Classification> · <N> style` or `<N> styles`.
- **Empty / loading / error fallback (`AutocompleteEmpty`):** When zero families match the trimmed query, a single muted status row reads `Searching…` while the index is loading, `Search index unavailable` if the index request failed, or `No instant font matches` once loaded.
- **Footer submit row:** A full-width action button at the bottom of the dropdown reads `Search “<trimmed query>”` with an `Enter` hint on the right.
- **Clear button:** Clicking `AutocompleteClear` (`aria-label="Clear search"`) clears the query and closes the dropdown.

Hovering, focusing, or clicking a match row prefetches the target `/family/<id>` route, seeds the [preview cache](../glossary.md#preview-cache), and queues background fetching of that family's full details.

> Technical note: Built on `@ui-sdk/react/autocomplete` (`Autocomplete`, `AutocompleteInput`, `AutocompleteClear`, `AutocompleteContent`, `AutocompleteEmpty`, `AutocompleteList`, `AutocompleteItem`). Local ranking normalizes accents and punctuation, expands six built-in mood synonyms (`happy`, `cheerful`, `joyful`, `fun`, `luxurious`, `luxury`), suppresses `Sans Serif` results when the query contains `serif` without `sans`, scores exact/prefix/substring name and slug matches plus primary/secondary token hits, and falls back to trigram similarity (`>= 0.58` token overlap, overall score `>= 0.25`) if fewer than 6 direct matches are found and at least one query token is 3+ characters.

### Finish

- **Select a suggestion:** Clicking a family row—or pressing `Enter` while it is highlighted—closes the popup, prefetches the family, and navigates to `/family/<slug or id>`, switching to the compact family detail header and unmounting the header search input.
- **Submit the query:** Pressing `Enter` without a highlighted suggestion—or clicking `Search “<trimmed query>”`—navigates to `/search?q=<encoded trimmed query>`, emits `seriph-search-query-change`, and closes the dropdown. Submitting an empty or whitespace-only query does nothing.

## Modifiers

| Modifier | Set at arrival | Changed while acting |
| --- | --- | --- |
| Account state (signed out / signed in) | Signed-out visitors never see header typeahead (`/` shows the [landing page](../glossary.md#landing-page)). Signed-in owners see `HeaderSearchTypeahead` on `/`. | Signing out clears cached search indexes and returns to the landing page. |
| Route & header density | Shown on `/` (`header` variant inside `AppShellHeader`). Hidden on `/search` (replaced by `← Shelf`) and on `/family/[familyId]` (compact header omits search). | Navigating to `/search` or `/family/[familyId]` unmounts the header input; returning to `/` mounts a fresh blank input. (`NavSearchTypeahead` syncs with `/search?q=` via `popstate` and `seriph-search-query-change`.) |
| Theme & viewport | Uses active `--paper`, `--ink`, `--radius`, and `--ui-shadow`. Header input font scales `text-xl` → `text-3xl` → `text-4xl`; dropdown spans the full `869px` desktop bar width (`w-[var(--anchor-width)]`, `max-h-72` list scroll). | Changing theme via the [theme switcher](../glossary.md#theme-press) repaints input text, border rules, and highlighted rows (`bg-[var(--ink)] text-[var(--paper)]`) immediately. |
| Keyboard shortcuts | `Tab` focuses the borderless input (clean focus without a stray rectangular box). | `ArrowDown`/`ArrowUp` move highlight across suggestions; `Enter` opens the highlighted suggestion or submits `/search?q=...`; `Escape` dismisses the dropdown while keeping cursor focus and text; typing again reopens the dropdown. |

## Cancel and interrupt

| Event | Before acting | While acting |
| --- | --- | --- |
| Escape | No effect (dropdown stays closed on empty input). | Dismisses the dropdown while keeping cursor focus and typed text inside the input. Typing additional characters or editing the non-empty query immediately reopens the dropdown. |
| Browser back or forward | Returns to previous page. | Navigates away immediately; unmounts the header input and aborts any in-flight index request. |
| Reload | Reloads `/` with an empty, unfocused input. | Discards typed text and dropdown state; reloads `/` with a fresh blank input. |
| Tab or window closed | Closes cleanly; nothing saved. | Closes cleanly; typed query is not persisted. |
| Navigation away via in-app link | Clicking the `Seriph` logo or any shelf card navigates away. | Clicking outside closes the dropdown; clicking a suggestion row navigates directly to `/family/[id]`. |
| Network lost mid-request | No effect until non-empty input triggers index load. | If a warm cache exists, suggestions continue ranking from cached data; otherwise `Search index unavailable` appears inside the empty dropdown, while `Enter` / `Search “<query>”` still navigates to `/search`. |
| Request fails or times out | No effect. | Displays `Search index unavailable` in `AutocompleteEmpty` when no cached entries exist; submitting `Enter` still navigates to `/search`. |
| Session expires | No effect until index fetch runs. | Index fetch fails on `/api/v1/search-index` and shows `Search index unavailable` if no cache is available. |
| Same library changed in another tab | Cache validates `libraryRevision` on next index load. | Existing suggestions remain from the current in-memory index until reload or a revision check refreshes it. |
| Window loses focus | No effect. | Moving focus outside the combobox closes the dropdown while preserving typed text in the input. |

## Interactions with other systems

**Permissions and auth.** Typeahead only loads index data for the signed-in Firebase owner using a Bearer ID token against `/api/v1/search-index`.

**URL and navigation state.** Typeahead never writes typed text to the URL until submitted. On commit, it emits `seriph-search-query-change` and pushes `/search?q=<query>`. `HeaderSearchTypeahead` (`initialUrlSync={false}`) always starts empty on `/`, whereas `NavSearchTypeahead` (`initialUrlSync={true}`) syncs with `/search?q=` on `popstate` and query-change events.

**Cache and offline.** Shares the same three-tier local index cache (`seriphSearchIndex_v2_<uid>` and `seriphShelfFamilies_v2_<uid>` in `localStorage` with a 1-hour TTL, plus `search-index` in IndexedDB with a 7-day TTL) as the [search workspace](../glossary.md#search-workspace). Hovering, focusing, or clicking a suggestion primes the family route and [preview cache](../glossary.md#preview-cache).

**Undo and destructive actions.** No destructive actions can be triggered from typeahead.

**Notifications and status.** Shows `Searching…`, `Search index unavailable`, or `No instant font matches` inline inside `AutocompleteEmpty` when zero suggestions match.

**Theming and visual tokens.** Uses `@ui-sdk/react/autocomplete` styled via `styles/ui-sdk-theme.css` (`--paper`, `--ink`, `--radius`, `--ui-shadow`), `data-[highlighted]:bg-[var(--ink)] data-[highlighted]:text-[var(--paper)]` on option rows, and `hover:bg-[var(--ink)] hover:text-[var(--paper)]` on the footer submit button. Candidate family names render in their own registered preview `@font-face` (`useRegisterShelfFace`).

**Accessibility and keyboard.** Built on `@ui-sdk/react/autocomplete` providing `role="combobox"` on `AutocompleteInput`, `role="listbox"` on `AutocompleteList`, `role="option"` on `AutocompleteItem`, `aria-label="Search your type library"`, `aria-label="Clear search"` on `AutocompleteClear`, and full `ArrowUp` / `ArrowDown` / `Enter` / `Escape` keyboard support. The borderless `.header-search-input` suppresses stray focus rectangles inside the shelf header while `AutocompleteClear` uses `.theme-focus-ring`.

**Performance and responsiveness.** Index loading is deferred until the popup opens or the query is non-empty, query ranking uses `useDeferredValue` with a `WeakMap` cache of prepared tokens and trigrams, and hovering/focusing a suggestion preloads the target family.

## Edge cases

- **Empty query suppression:** Focusing or clicking into an empty input never opens an empty `No instant font matches` dropdown; the popup only opens once non-whitespace characters are present.
- **Footer submit row vs. list items:** `Search “<trimmed query>”` is a `<button>` outside `AutocompleteList` (`button` inside `AutocompleteContent`), so pressing `ArrowDown` cycles through the up to 6 `AutocompleteItem` family rows while pressing `Enter` with no highlighted item (or clicking the footer button) submits `/search?q=...`.
- **Unavailable on family detail pages:** Moving from `/` to `/family/[familyId]` switches the shell header to compact density and hides `HeaderSearchTypeahead`, requiring users to return to `/` (or navigate to `/search`) to search again.
- **`NavSearchTypeahead` visibility:** Because `AppFrame` renders `NavBar` only on public routes (and `NavBar` hides search on `/search`), signed-in users normally interact with `HeaderSearchTypeahead` on `/` rather than `NavSearchTypeahead`.

## Open questions and verification

- Confirm on cold first-login load (empty `localStorage` and IndexedDB) whether `Searching…` transitions smoothly into ranked suggestions once `/api/v1/search-index` returns.
- Confirm across desktop and mobile viewports that `NavSearchTypeahead` aligns cleanly if encountered during transient `/login` redirects while signed in.

Verified against seriph branch `fix/seriph-audit-overhaul` (base `d58ff3e`).
