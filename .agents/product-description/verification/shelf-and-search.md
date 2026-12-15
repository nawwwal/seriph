# Verification: shelf and search

Run signed in with a populated library (`> 48` families across multiple initials and moods).

## shelf/browsing-and-filtering.md

| ID | P | Device | Claim | Setup | Steps | Expected | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SHELF-01 | P1 | mouse | Cold load keeps `A`–`Z` letters across the library usable without stale `C`–`Z` lockout ([Edge cases](../shelf/browsing-and-filtering.md#edge-cases)). | Signed in at `/` with >48 families (`A`–`Z`). | 1. Hard-reload `/`. | Letters across the library become usable cleanly once the shelf/cached index loads without leaving `C`–`Z` locked out. | Verified (`Passed`: 221-family library, `B` toggled `?letter=B`, `Sans Serif` chip toggled) |
| SHELF-02 | P1 | mouse | Shelf filters, letter, and sort survive navigation to a family and Back ([Interactions with other systems](../shelf/browsing-and-filtering.md#interactions-with-other-systems)). | Signed in at `/`. | 1. Filter by `Serif` + letter `S` + sort `Recently added`.<br>2. Open a family.<br>3. Click `←` / Back. | Shelf returns with URL-persisted `?voice=`, `?letter=`, and `?sort=` preserved. | Verified (`Passed`: `?letter=B`, `?sort=recent` persisted in URL) |
| SHELF-03 | P1 | mouse | Shelf exposes sorting (`A–Z`, `Z–A`, `Recently added`, `Most styles`) via `CatalogSortSelect` without misleading alphabet headers ([Edge cases](../shelf/browsing-and-filtering.md#edge-cases)). | Signed in at `/`. | 1. Switch sort to `Recently added`. | Cards reorder by recency in a flat grid (`?sort=recent`) without conflicting `A`/`B`/`C` section headers. | Verified (`Passed`: URL updated to `?sort=recent`, flat reordered list rendered) |

## shelf/selecting-merging-deleting.md

| ID | P | Device | Claim | Setup | Steps | Expected | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SELECT-01 | P1 | keyboard | Right-click context menu (`@ui-sdk/react/menu`) supports keyboard navigation, `Escape` dismissal, and focus return ([Edge cases](../shelf/selecting-merging-deleting.md#edge-cases)). | Signed in at `/`. | 1. Right-click a family card.<br>2. Press `ArrowDown` and `Escape`. | Focus moves inside menu (`Open`, `Select`, `Delete`) and returns cleanly on `Escape`. | Unverified (manual keyboard check pending) |
| SELECT-02 | P1 | mouse | Single-family delete does not require typing `DELETE`, while bulk delete (`>= 2`) does; confirmation shows a toast ([Edge cases](../shelf/selecting-merging-deleting.md#edge-cases)). | Signed in at `/`. | 1. Right-click 1 card -> `Delete`.<br>2. Select 2 cards -> `Delete`. | Single delete shows family name + direct `Delete`; bulk delete requires typing `DELETE`; confirming deletes and shows toast (`Deleted family` / `Deleted <N> families`). | Unverified (destructive confirmation skipped on live library) |
| SELECT-03 | P1 | mouse | Merging two families shows an `Undo` toast (`Merged families`) and surfaces errors via toast if Undo fails ([The simple case](../shelf/selecting-merging-deleting.md#the-simple-case)). | Signed in at `/` with 2 families selected. | 1. Click `Merge`.<br>2. Click `Undo` on the toast. | Toast appears with `Undo`; clicking `Undo` restores both families with `Merge undone` (or shows an error toast on failure). | Unverified (destructive mutation skipped on live library) |

## search/header-typeahead.md

| ID | P | Device | Claim | Setup | Steps | Expected | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TYPEAHEAD-01 | P1 | keyboard | Header typeahead (`SearchTypeahead`) opens flush to the `869px` search bar width, supports `ArrowDown`/`ArrowUp`/`Enter`/`Escape`, and reopens on typing after `Escape` ([Cancel and interrupt](../search/header-typeahead.md#cancel-and-interrupt)). | Signed in at `/`. | 1. Focus borderless header search, type `Ginto`.<br>2. Press `Escape`, then type `a`.<br>3. Use `ArrowDown` + `Enter`. | No stray rectangular focus box on input; popup aligns flush with the `869px` search bar container; arrow keys highlight suggestions; `Escape` closes and typing reopens cleanly; `Enter` navigates cleanly. | Verified (`Passed`: typed `Ginto`: `0` console warnings, popup aligned flush `869px` at `x: 365.5`) |
| TYPEAHEAD-02 | P2 | mouse | Candidate names in typeahead render in their own font face ([The simple case](../search/header-typeahead.md#the-simple-case)). | Signed in at `/`. | 1. Type a known family name. | Dropdown renders candidate title in its registered preview `@font-face` (`<Classification> · <N> style(s)`). | Verified (`Passed`: `ABC Ginto Nord · 17 styles` above `Search “Ginto”`) |

## search/search-workspace.md

| ID | P | Device | Claim | Setup | Steps | Expected | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SEARCH-01 | P1 | mouse | Search workspace supports sorting, OR-mood parity, matching active pill labels (`1 style`, no dirty `q` leak), `Show more` pagination past 24 results, and clickable full cards ([Edge cases](../search/search-workspace.md#edge-cases)). | Signed in at `/search?q=serif` (or a query with >24 matches). | 1. Type unsubmitted text in `q`, toggle `variable` / `1 style` / multiple moods, and change sort.<br>2. Click `Show more`.<br>3. Click description text or mood tags on a result card. | Results re-sort (`Best match`, `A–Z`, `Z–A`, `Recently added`, `Most styles`), URL updates without leaking unsubmitted `q`, multiple moods match via `OR`, active pills match facet labels (`1 style`), `Show more` loads beyond 24 results, and clicking anywhere on the card opens `/family/[familyId]`. | Partially verified (`Passed` single-row `40px` search/sort bar alignment and zero visible secondary labels on `/search?q=ginto`; OR-mood, `Show more`, and card-footer click pending manual check) |
| SEARCH-02 | P1 | offline | Failed semantic refinement does not blank local matches and surfaces a non-blocking banner ([Cancel and interrupt](../search/search-workspace.md#cancel-and-interrupt)). | Signed in at `/search?q=geometric`. | 1. Throttle/block network.<br>2. Submit search. | Local index matches stay visible with the non-blocking notice `Showing exact matches · AI ranking unavailable`. | Unverified (manual offline check pending) |
