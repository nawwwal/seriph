# Selecting, merging, and deleting families

## Summary

Selecting, merging, and deleting lets a library owner organize duplicate or unwanted font [families](../glossary.md#family) directly from the [shelf](../glossary.md#shelf) at `/`. It is reached in three ways: right-clicking any family [cover](../glossary.md#cover) to open its point-anchored `@ui-sdk/react/menu` [context menu](../glossary.md#context-menu) (`Open`, `Select`/`Deselect`, `Delete`), clicking `Review` on a server-generated `Possible duplicates` suggestion banner above the grid, or toggling cards while in [selection mode](../glossary.md#selection-mode). Active selection displays a `32px` checkbox badge on every card and a sticky action bar (`<N> selected`, `Merge`, `Delete`, `Cancel`), exiting automatically when `0` cards remain selected or when `Escape` is pressed. Merging shows a `Merged families` toast with an `Undo` action through `SeriphToastRegion` (`@ui-sdk/react/toast`), single-family deletion confirms directly by family name in an `@ui-sdk/react/alert-dialog`, and bulk deletion (`>= 2` families) requires typing `DELETE`. These actions are available only to the signed-in owner on `/` (not while logged out, and not on `/search`).

## The simple case

To clean up a split family (for example `Aeonik` and `Aeonik Pro`), the user either clicks `Review` on a `Possible duplicates` card at the top of the shelf or right-clicks the primary card and chooses `Select`. Selection mode turns on: the sticky action bar appears at the top of the canvas (`1 selected`), and clicking additional cards toggles their top-right checkmarks without opening their detail pages.

With 2 or more families selected, the user clicks `Merge`. The action bar buttons disable briefly while the server combines all [faces](../glossary.md#face) into the first selected family, hides the others as [merge aliases](../glossary.md#merge-alias), clears stale AI [enrichment](../glossary.md#enrichment) for re-analysis, and refreshes the shelf. Selection mode closes and a `Merged families` toast (`You can undo this merge briefly.`) appears at bottom-center with an `Undo` button and a dismiss `×` button.

To remove a single unwanted family, the user right-clicks its card and chooses `Delete`. An alert dialog asks `Delete “<Family Name>”?` with a direct `Delete` button—no confirmation phrase required. To delete 2 or more families from the selection bar (or from a right-click on a selected card in a multi-selection), the dialog asks `Delete <N> families?` and requires typing `DELETE` before clicking `Delete` (or pressing `Enter`). Confirming deletes the family records and font files, closes the dialog, exits selection mode, shows a confirmation toast, and refreshes the shelf.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> idle : browsing shelf
    idle --> context_menu : right-click card
    context_menu --> [*] : click Open (navigate)
    context_menu --> idle : Escape / click outside
    context_menu --> selecting : click Select
    context_menu --> delete_dialog : click Delete
    idle --> selecting : click Review on duplicate suggestion
    selecting --> selecting : click cards or right-click Select/Deselect (1+ left)
    selecting --> idle : click Cancel, press Escape, or deselect last card (0 left)
    selecting --> merging : click Merge (2+ selected)
    merging --> merged_toast : merge succeeds
    merging --> selecting : merge fails (error in bar + toast)
    merged_toast --> idle : click Undo or Dismiss (×)
    selecting --> delete_dialog : click Delete (1+ selected)
    delete_dialog --> idle : click Cancel / Close (×) / Escape (if from menu)
    delete_dialog --> selecting : click Cancel / Close (×) / Escape (if from bar)
    delete_dialog --> deleting : confirm single delete, or type DELETE for 2+
    deleting --> idle : delete succeeds (success toast)
    deleting --> delete_dialog : delete fails (error in dialog)
```

### Arrive

On initial load of `/`, selection mode is off (`idle`) and no context menu, selection bar, delete dialog, or merge toast is rendered. In the background, the shelf checks for duplicate family pairs (`GET /api/v1/family-merge-suggestions`, up to 20 active pairs). If any exist—and once the initial skeleton/welcome state resolves—a `Possible duplicates` panel appears above the grid listing each pair (`<Family A> and <Family B> look like the same family.` or `related`) with `Dismiss` and `Review` buttons.

### Leave untouched

Leaving `/` without right-clicking a card, clicking `Review`, or dismissing a suggestion leaves the library and suggestion queue unchanged.

### Begin acting

- **Right-click a card:** Opens a point-anchored `@ui-sdk/react/menu` (`min-w-44 p-1`) at the pointer coordinates with `Open`, `Select` (or `Deselect` if already selected in selection mode), and `Delete` (or `Delete (<N>)` in `--danger` color when right-clicking a selected card in a multi-selection). Clicking `Select` while idle enters selection mode with that card checked and recorded as the merge anchor; clicking `Delete` opens `DeleteFamiliesDialog` directly.
- **Click `Review` on a duplicate suggestion:** Enters selection mode immediately with the suggested pair's families pre-selected (`2 selected`) and the first suggested family recorded as the merge anchor.
- **Click `Dismiss` on a duplicate suggestion:** Immediately removes that suggestion row from screen and persists dismissal to the server.

### While acting

- **In selection mode:**
  - Every card suppresses link navigation and hover prefetching, displaying a `32px × 32px` checkbox in its top-right corner (`Check` icon and inverted ink ring when selected).
  - The sticky `ShelfSelectionBar` stays pinned near the top of the scrolling canvas (`<N> selected`, `Merge`, `Delete`, `Cancel`).
  - Clicking any card adds or removes it from the selection. Deselecting the last remaining selected card (`0` left) **exits selection mode automatically** back to `idle`.
  - Pressing `Escape` while in selection mode (with no context menu open) **exits selection mode automatically**.
  - **Implicit merge target:** The first family selected (`anchorFamilyId`) stays the surviving target family unless deselected, in which case the first remaining selected ID becomes the target.
  - **Right-clicking while selecting:** Right-clicking another card while already in selection mode opens the context menu and lets the user toggle (`Select` / `Deselect`) that card **while preserving the rest of the active selection** instead of wiping it.
- **During `Merge` or `Undo`:** All three buttons in `ShelfSelectionBar` (`Merge`, `Delete`, `Cancel`) disable while a mutation runs. Clicking `Undo` inside `SeriphToastRegion` calls `undoMergeById`; any undo or merge error is surfaced via `toast.error(...)` (and `ShelfSelectionBar` for merge errors) rather than failing silently.
- **In `DeleteFamiliesDialog` (`@ui-sdk/react/alert-dialog`):**
  - **Single-family delete (`count === 1`):** Displays `Delete “<Family Name>”?` (or `Delete this family?` if the name is unavailable) and `This permanently removes the family and its uploaded font files.` with `Cancel` and `Delete` buttons—no `DELETE` text input is shown.
  - **Bulk delete (`count >= 2`):** Displays `Delete <N> families?` and `This permanently removes all selected families and their uploaded font files. Type DELETE to confirm.` Initial focus lands in the `Field` input (`Type DELETE to confirm`). The `Delete` button stays disabled (at 45% opacity) until the input matches `DELETE` (case-insensitive after trimming). Pressing `Enter` inside the input confirms deletion once valid.
  - **While deleting:** `Delete` switches label to `Deleting…`, and `Delete`, `Cancel`, and the dialog close button disable; `dismissible={!isDeleting}` prevents backdrop click or `Escape` from closing the dialog mid-request.

### Finish

- **Merge succeeds:** Selection mode exits, local shelf/search caches clear and reload (updating cards, stats, search index, and removing affected duplicate suggestions), and `SeriphToastRegion` displays `Merged families` (`You can undo this merge briefly.`) with an `Undo` button.
- **Undo succeeds:** `SeriphToastRegion` displays `Merge undone`, caches clear, and the shelf reloads with the original separate families restored.
- **Delete succeeds:** The dialog closes, selection mode exits (if active), `SeriphToastRegion` displays `Deleted family` or `Deleted <N> families`, caches clear, and the shelf, stats, search index, and merge suggestions reload without the deleted families.
- **Merge, Undo, or Delete fails:** Merge failures display both inline `--danger` text inside `ShelfSelectionBar` and an error toast in `SeriphToastRegion`. Undo failures display an error toast in `SeriphToastRegion`. Delete failures stay inside the open `DeleteFamiliesDialog` with `--danger` error text (`FieldError` for bulk delete, `role="alert"` banner for single delete).

## Modifiers

| Modifier | Set at arrival | Changed while acting |
| --- | --- | --- |
| Account state (signed out / signed in) | Signed-out visitors never see the shelf, context menu, suggestions, or mutation controls. | Signing out clears caches and leaves `/`; auth errors during mutations surface inline and/or via toast. |
| Filter & URL state | Selection mode, suggestion dismissals, delete dialog, and merge state are local React state (not in the URL). | Entering selection mode does not change active shelf filters; clicking `Review` on suggestions whose families are filtered out or on later unloaded pages still selects their IDs even if those cards are not currently visible in the grid. |
| Theme & viewport | Context menu, selection bar, suggestion box, delete dialog, and toast follow active `--paper`, `--ink`, `--danger`, `--radius`, `.theme-overlay`, and `.theme-shadow-*` tokens. | Switching theme repaints open overlays immediately. Note: touch-only viewports without right-click have no card `...` button to open the context menu. |
| Keyboard shortcuts | Cards are links (`Enter` opens family detail). | Inside `FamilyContextMenu`: `ArrowUp` / `ArrowDown` moves between `Open`, `Select`/`Deselect`, and `Delete`; `Enter` activates; `Escape` closes and returns focus. While in selection mode (with menu closed): `Escape` exits selection mode. Inside `DeleteFamiliesDialog`: `Escape` closes when not deleting; `Enter` inside the bulk `DELETE` input confirms deletion once `DELETE` is entered. |

## Cancel and interrupt

| Event | Before acting | While acting |
| --- | --- | --- |
| Escape | Closes an open context menu without entering selection mode or deleting. | Exits selection mode when no context menu is open; closes `DeleteFamiliesDialog` unless a delete request is in flight. |
| Browser back or forward | Navigates to prior page cleanly. | Navigates away immediately; exits selection mode and closes any open dialog/menu. Any submitted merge or delete still completes on the server, and an already-rendered toast in root `SeriphToastRegion` stays visible until dismissed or expired. |
| Reload | Reloads `/` cleanly; dismissed suggestions stay dismissed on the server. | Exits selection mode, closes dialogs, and clears toasts. If a merge or delete already committed on the server, the reloaded shelf reflects the new state. |
| Tab or window closed | Closes cleanly. | Closes cleanly; any submitted merge or delete continues server-side, while unconfirmed dialogs or selection state are discarded. |
| Navigation away via in-app link | Clicking `Open` in the context menu or a card opens `/family/[familyId]`. | While in selection mode, clicking cards toggles selection instead of navigating; clicking header search results or `Import` navigates/opens modals normally. |
| Network lost mid-request | Suggestion dismiss fails silently and reloads suggestions so the dismissed row reappears. | Merge fails with error in `ShelfSelectionBar` + error toast; Delete fails with error in `DeleteFamiliesDialog`; Undo fails with an error toast in `SeriphToastRegion`. |
| Request fails or times out | Duplicate suggestion fetch failure hides `Possible duplicates` silently (`[]`). | Merge shows error in `ShelfSelectionBar` + toast; Delete keeps dialog open with error text; Undo surfaces error toast in `SeriphToastRegion`. |
| Session expires | Duplicate suggestions fail silently; next action fails with `401` / auth error. | Merge, Undo, or Delete displays the server/auth error inline or via toast. |
| Same library changed in another tab | No live cross-tab updates; stale duplicate suggestions remain visible until reload. | Merging or deleting families already changed in another tab returns an error from `/api/v1/family-merges` or bulk-delete, leaving selection/dialog open or surfacing an error toast. |
| Window loses focus | Dismisses open context menu if clicking outside. | Selection mode, `DeleteFamiliesDialog`, and `SeriphToastRegion` toasts remain intact. |

## Interactions with other systems

**Permissions and auth.** Every action (`/api/v1/family-merge-suggestions`, `POST /api/v1/family-merges`, `POST /api/v1/family-merges/:id/undo`, `POST /api/v1/families/bulk-delete`) verifies the Firebase user's Bearer token and checks family ownership on the server.

**URL and navigation state.** Selection, context menu, and delete confirmation states live strictly in component memory on `/`, while `SeriphToastRegion` mounts at the root layout (`app/layout.tsx`). Visiting an old merged family's URL slug still resolves cleanly to the surviving target family via its hidden merge alias (see [data model](../foundations/data-model.md)).

**Cache and offline.** Successful merges, merge undos, and deletions invalidate the user's negative detail cache, search index cache, and shelf page cache (`localStorage` and IndexedDB), then reload the shelf, search index, stats, and merge suggestions from the network.

**Undo and destructive actions.** Manual merges preserve snapshots for `5` minutes (`UNDO_WINDOW_MS`) and trigger background re-enrichment on the merged target family. Hard deletion (`bulk-delete`) permanently deletes both Firestore family documents and their referenced Storage font assets with no undo.

**Notifications and status.** Merge, merge-undo, merge/undo error, and delete confirmations render through the global `@ui-sdk/react/toast` `SeriphToastRegion` (`side="bottom"`, `align="center"`, `aria-label="Notifications"`). `ShelfStats` (`Families`, `Styles`, `Recent`) updates after `refreshShelf` completes.

**Theming and visual tokens.** Cards gain `ring-2 ring-[var(--ink)]` when checked. `ShelfSelectionBar` uses `theme-shadow-lg`; `MenuContent`, `AlertDialog`, and `Toast` inherit `--paper`, `--ink`, `--danger`, `--radius`, `.theme-overlay`, and `.theme-shadow-*` via `styles/ui-sdk-theme.css`.

**Accessibility and keyboard.** `FamilyContextMenu` uses `@ui-sdk/react/menu` (`Menu` / `MenuContent` / `MenuItem`) with point anchoring (`anchor={{ x, y }}`), keyboard arrow navigation, and `Escape` dismissal. `DeleteFamiliesDialog` uses `@ui-sdk/react/alert-dialog` (`AlertDialog.Root` / `Panel` / `Title` / `Description` / `Close`) and `@ui-sdk/react/field` (`Field` / `FieldLabel` / `FieldError`) for bulk delete, trapping focus and returning focus cleanly on close. `FamilyCover` exposes `aria-pressed` in selection mode.

**Performance and responsiveness.** Because `refreshShelf` clears local caches and re-fetches page 1, stats, search index, and merge suggestions after every merge, undo, or delete, large libraries briefly pulse with `.shimmer` while the refreshed grid settles.

## Edge cases

- **Hidden/unloaded cards in duplicate `Review`:** Clicking `Review` pre-selects both suggested slugs regardless of whether both families appear in the first loaded page of 48 or match active shelf filters, so `ShelfSelectionBar` can display `2 selected` while fewer than 2 checked cards are visible on screen.
- **Opaque merge target:** Users cannot choose which selected family keeps its name/slug when merging; it is silently fixed to the first-selected (`anchorFamilyId`) family (or the first remaining selected ID if the anchor is deselected).
- **No touch or keyboard trigger on cards for context menu:** Without a visible `...` menu button on cards or a `Select` toolbar toggle on the shelf, touch-only devices and keyboard-only users cannot open `FamilyContextMenu` (except entering selection mode via a `Possible duplicates` `Review` button when present).
- **Suggestions fetched only on mount/refresh:** `MergeSuggestionsBar` caps at 20 pairs and swallows fetch errors silently as an empty list.

## Open questions and verification

- Run a live manual verification pass for `FamilyContextMenu` keyboard traversal (`ArrowDown` / `Escape`), single vs. bulk `DeleteFamiliesDialog` confirmation, and `Merge` + `Undo` toast flow against an isolated test library (skipped during live read-only inspection on the populated library).
- Verify whether all `suggestion.slugs` values always match `ShelfFamily.id` across legacy/migrated families (since `useMergeSuggestions` passes `suggestion.slugs` to `selectFamilies`).

Verified against seriph branch `fix/seriph-audit-overhaul` (base `d58ff3e`).
