# Family detail and use

## Summary

Family detail and use is the inspection, embedding, and asset-export workspace for a single typographic [family](../glossary.md#family). It lives at `/family/[familyId]` inside the compact [shell](../glossary.md#shell) (`48px` header with the Seriph wordmark on the left and a single-row `32px` non-wrapping `FamilyHeaderActions` bar on the right—`Test in text`, `Download`, and a `Family actions` overflow menu holding `Add style`, `Download ZIP`, `Copy link`, and `Delete family`—an internal scrolling canvas, and a bottom [status strip](../glossary.md#status-strip) listing `Styles`, `Kind`, `Class`, `Foundry`, `Glyphs`, and `Mood`). It is reached by clicking any family card on the [shelf](../glossary.md#shelf), selecting a match in [typeahead](../glossary.md#typeahead) or the [search workspace](../glossary.md#search-workspace), clicking a pairing chip in another family's header, or opening `/family/[familyId]` directly (including older [merge alias](../glossary.md#merge-alias) slugs). The active page displays the family hero heading, optional AI [enrichment](../glossary.md#enrichment) tags and pairing links, the [type playground](type-playground.md), a CSS/WOFF2/download panel (`UseFontPanel`), a filterable interactive `Styles` card grid, a clickable `Character Set` glyph grid, and a metadata/export footer (`Download` and `Copy link`). It is not available while logged out: signed-out visitors see a centered gate card (`Sign in to view this family.`) with a `Sign in` link to `/login`.

## The simple case

A signed-in user clicks a family card on the shelf and lands immediately on `/family/[familyId]`. Because hovering, focusing, or clicking the card seeded the [preview cache](../glossary.md#preview-cache), the family's display heading, an `ABC` specimen placeholder, and skeleton blocks appear without waiting for the network. Moments later, once the full family payload arrives, the [type playground](type-playground.md), `UseFontPanel`, `Styles` grid, `Character Set` grids, and footer settle into view.

To use the font in a project, the user clicks `Copy` next to the CSS `<link>` snippet or the active [face](../glossary.md#face)'s WOFF2 CDN URL—confirming with a [toast](../glossary.md#toast) in `SeriphToastRegion`—or clicks `Download original` to fetch that face's raw uploaded binary. Lower down, they filter style cards (`All`, `Regular`, `Bold`, `Italic`), click any `StyleCard` to select that face in the playground and jump into live previewing, click any glyph cell in `Character Set` to copy that character (with toast confirmation), click `Download` in the header or footer to bundle every face into `<Family Name>.zip`, or open the `Family actions` menu to `Add style` (`.ttf`, `.otf`, `.woff`, `.woff2`, or `.zip`), `Copy link`, or `Delete family` via a confirmation dialog.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading : navigate to /family/[familyId]
    loading --> signedOut : auth resolves signed out
    loading --> preview : preview cache hit (waiting on full detail)
    loading --> loaded : memory, snapshot, or network resolves
    loading --> errorOrMissing : 404 or network failure with no cache
    preview --> loaded : full detail resolves
    preview --> previewError : background fetch fails (Retry banner shown)
    previewError --> preview : click Retry
    loaded --> acting : copy CSS/WOFF2/link/glyph, select style card, filter styles, expand glyphs, add style, or download ZIP
    acting --> loaded : toast fires, playground focuses, or ZIP finishes
    acting --> loading : Add style upload completes and reloads detail
    loaded --> confirmingDelete : click Delete family in header menu
    confirmingDelete --> loaded : click Cancel or press Escape
    confirmingDelete --> [*] : confirm Delete (redirects to /)
    loaded --> [*] : navigate to Shelf or pairing family
    signedOut --> [*] : click Sign in
    errorOrMissing --> [*] : click Back to Shelf
```

### Arrive

- **Auth resolving:** Renders skeleton blocks (`FontDetailLoader`) inside the compact shell.
- **Signed out:** Replaces the canvas with a centered bordered card reading `Sign in to view this family.` and a `Sign in` link to `/login`. No API request runs.
- **Signed in with memory or snapshot cache:** Renders the full family immediately. Unless the memory entry already came from the network in this session, a background refresh runs silently.
- **Signed in with preview cache only:** Renders `FamilyHeader`, a static `ABC` specimen card (`FamilyDetailSampleMorph`), `UseFontPanel` (if the preview carries a cover CDN URL), and skeleton placeholders for the playground, styles grid, and footer while the full record loads.
- **Cold load (no cache or preview):** Displays `FontDetailLoader` until IndexedDB or `/api/v1/families/[familyId]` responds.
- **Not found or cold failure:** Displays a centered card reading `Font family not found.` (or the API error message) alongside a `← Back to Shelf` link.

> Technical note: On cold arrival, `useRegisterFamilyFonts` registers every face's `@font-face` rule in `<head>` so headings, style cards, and glyph cells render in the family's own outlines as soon as `seriph.web.app` WOFF2 files arrive.

### Leave untouched

Leaving immediately via the `Seriph` wordmark, browser Back, or a pairing link writes no user preferences and leaves no pending state on the server. Returning to `/` restores the user's prior shelf scroll position (see [Navigation and shell](../foundations/navigation-and-shell.md)).

### Begin acting

- Clicking `Test in text` in the compact header smoothly scrolls `#type-playground` into view and focuses its specimen editor on the next animation frame.
- Clicking `Download` in the compact header or footer (or `Download ZIP` in `Family actions`) starts bundling every face into `<Family Name>.zip`.
- Opening the `Family actions` overflow menu (`MoreHorizontal` icon) offers `Add style` (native file picker filtered to `.ttf,.otf,.woff,.woff2,.zip`), `Download ZIP`, `Copy link`, and `Delete family`.
- Clicking `Copy` on the `CSS` or `WOFF2` row in `UseFontPanel` copies that string to the clipboard; clicking `Download original` downloads the active face's uploaded binary.
- Clicking `All`, `Regular`, `Bold`, or `Italic` in the `Styles` `@ui-sdk/react/segmented-control` filters the visible subfamily cards.
- Clicking any `StyleCard` selects its primary face in `FamilyDetailContext` and scrolls/focuses `#type-playground`.
- Clicking `Show all <N>` in any `Character Set` category expands that bucket beyond `192` characters; clicking any glyph cell copies that character to the clipboard.
- Clicking `Copy link` in the header overflow menu or footer copies `window.location.href`.

### While acting

- **Family insights (`FamilyHeader`):** Displays the uppercase display title, optional `description`, optional deduplicated quiet/borderless chips combining `moods` and `useCases` (underscores formatted as spaces, without redundant visible secondary labels), optional `pairingFamilies` rendered as bordered uppercase links with `ArrowUpRight` (`btn-ink`), and optional designer/creator names (`peopleNames`) joined by ` · `.
- **Clipboard feedback (`UseFontPanel`, `CharacterSetSection`, `FamilyHeaderActions`, `FamilyFooter`):** All copy actions use `copyTextWithFallback` and announce success or failure via `@ui-sdk/react/toast` (`SeriphToastRegion`): `Copied CSS link`, `Copied WOFF2 URL`, `Copied <glyph>`, `Copied family link`, or `Could not copy ...`. Changing the active face in either `TypePlayground` or `StyleCard` dynamically updates `UseFontPanel`'s `WOFF2` URL and `Download original` link target.
- **Styles filter & selection (`FamilyStyles` & `StyleCard`):** Filters grouped subfamilies (`All` is selected initially). A subfamily matches `Italic` when any variant is italic or its subfamily name matches `/italic|oblique/i`; `Bold` when any variant has weight `>= 600` or its name matches `/bold|black|heavy|semibold|demibold/i`; `Regular` when any variant has weight `400` non-italic or its name matches `/regular|book|normal|roman/i`. If zero subfamilies match, `No styles match <filter>.` replaces the grid. Each `StyleCard` renders as a `<button>` with `aria-pressed` showing the active face ring (`ring-2 ring-[var(--ink)]`), the subfamily name, a `Variable` badge or numeric weight, `Aa`, and `ABCDEFGHIJKLM` / `abcdefghijklm`.
- **Character set (`CharacterSetSection`):** Unions printable Unicode code points (`>= 0x20` plus `0x09` Tab) across all faces' coverage metadata into up to seven buckets: `Uppercase`, `Lowercase`, `Numbers`, `Punctuation`, `Spacing`, `Symbols`, and `Other`. Named spacing characters render text labels (`Tab`, `Space`, `NBSP`, `En space`, `Em space`, `Thin`, `Hair`) in the UI sans font; all other glyphs render in the family font at `font-style: normal`. Buckets exceeding `192` glyphs truncate and show `Show all <N>` in their header bar.
- **Add style (`FamilyHeaderActions`):** Choosing `.ttf`, `.otf`, `.woff`, `.woff2`, or `.zip` files clears the hidden `<input>` and starts an upload in the global upload pipeline; progress appears in the [import tray](../glossary.md#import-tray) in the bottom status strip.
- **ZIP download (`FamilyHeaderActions` & `FamilyFooter`):** Disables the `Download` button and switches its label to `Preparing…` while dynamically importing `jszip`, fetching every face's `downloadUrl` (falling back to `cdnUrl`), deduplicating filenames (`name (2).ext`), and generating `<familyName>.zip`. Any individual face whose fetch fails or returns non-OK is skipped; if zero faces can be packaged or an error occurs, `toast.error('Could not download ZIP')` fires.
- **Delete family (`DeleteFamiliesDialog`):** Clicking `Delete family` in `Family actions` opens a `@ui-sdk/react/alert-dialog` titled `Delete “<Family Name>”?` with `Cancel` and destructive `Delete` (`Deleting…` while in-flight), naming the family to confirm permanent removal of the family and its uploaded font files.
- **Preview refresh error:** When only preview data is visible and the full detail request fails, a bordered `role="alert"` banner appears beneath `FamilyHeader` with a `Retry` button.

### Finish

- **Copy / glyph / link:** Fires a unified `@ui-sdk/react/toast` notification in `SeriphToastRegion` (`Copied CSS link`, `Copied WOFF2 URL`, `Copied <glyph>`, `Copied family link`, or error variant on failure).
- **ZIP download:** Triggers `<familyName>.zip` download (revoking the object URL after `10_000ms`) and restores `Download`; fires `toast.error('Could not download ZIP')` if zero faces succeed or packaging throws.
- **Character expansion:** Clicking `Show all <N>` renders all glyphs in that category and removes the button; there is no collapse control.
- **Add style completion:** Any completed import (fast ingest or durable batch) while `/family/[familyId]` is mounted clears the user's family and negative caches and re-fetches `/family/[familyId]` so newly added faces appear.
- **Delete completion:** Calls `hardDeleteFamilies`, clears `familyCache`, `familyDetailNegativeCache`, `searchIndexCache`, and `shelfFamilyCache`, fires `toast.success('Deleted “<Family Name>”')`, and replaces history with `/`.

## Modifiers

| Modifier | Set at arrival | Changed while acting |
| --- | --- | --- |
| Account state (signed out / signed in) | Signed out shows `Sign in to view this family.` gate; signed in loads detail. | Signing out in the [profile menu](../glossary.md#profile-menu) clears family caches and drops to the signed-out gate. |
| Cache tier (cold / preview / snapshot / memory) | Preview renders `FamilyDetailSampleMorph` + skeletons; snapshot/memory renders full page immediately. | Background refresh promotes preview to full detail or displays `Retry` banner if preview refresh fails. |
| Merge alias slug | Old merged `familyId` in URL resolves server-side to the surviving canonical family. | Re-fetching after 404 evicts cached aliases and remembers negative 404 entries for the session. |
| Enrichment state (pending / complete) | Missing `description`, `moods`, `useCases`, `pairingFamilies`, `people`, `historical_context`, or `Mood` metric are simply omitted. | Reloading after an active import batch finishes populates newly arrived enrichment fields. |
| Active face selection | Defaults to the playground's default face (preferring variable, non-italic, nearest weight `400`). | Selecting a face in `TypePlayground` or clicking any `StyleCard` updates `UseFontPanel`'s `WOFF2` URL and `Download original` link and highlights the matching `StyleCard`. |
| Theme & viewport | Status strip hides metrics 3–6 (`Class`, `Foundry`, `Glyphs`, `Mood`) below `sm` width; header actions stay on one `32px` row; styles grid scales `1` → `2` (`md`) → `4` (`lg`) columns. | Switching [theme press](../glossary.md#theme-press) repaints borders, paper, ink, and card shadows immediately. |
| Keyboard shortcuts | `Tab` reaches `Test in text`, `Download`, `Family actions` menu, pairing links, `Copy`, `Download original`, style filter segments, `StyleCard` buttons, `Show all`, glyph buttons, and footer actions. | `Enter` or `Space` activates buttons and links; `Escape` closes the `Family actions` menu or `Delete family` alert dialog (unless deletion is in flight). |

## Cancel and interrupt

| Event | Before acting | While acting |
| --- | --- | --- |
| Escape | Closes the `Family actions` menu if open. | Closes `DeleteFamiliesDialog` (`@ui-sdk/react/alert-dialog`) when not actively deleting, or closes `Family actions`. Does not cancel ZIP creation or an in-flight detail fetch. |
| Browser back or forward | Returns to previous route (such as `/` with scroll restoration, `/search`, or a prior family). | Cancels pending UI updates on unmount; an already-started `Add style` upload continues in the global [import tray](../glossary.md#import-tray). |
| Reload | Re-runs auth and detail fetch from IndexedDB snapshot / network. | Resets style filter, glyph expansion, selected face, and aborts any in-progress ZIP assembly. |
| Tab or window closed | Closes cleanly. | Aborts in-flight detail fetch or ZIP generation; server-side import batches continue asynchronously. |
| Navigation away via in-app link | Clicking `Seriph` logo or a pairing chip navigates cleanly. | Unmounts page; aborts local ZIP download if not yet triggered; global upload tray survives across app routes. |
| Network lost mid-request | Cold load fails to error card; preview shows `Retry` alert banner. | `Download` ZIP skips failing face fetches; if all fail, `toast.error('Could not download ZIP')` fires. Delete failures render `role="alert"` inside `DeleteFamiliesDialog` without closing it. |
| Request fails or times out | HTTP 404 shows `Font family not found.` and caches negative aliases; other errors show generic retry/back card. | Preview `Retry` re-runs the request; cached full family hides background refresh errors silently. |
| Session expires | 401 triggers one forced Firebase ID token refresh; if still invalid, shows load error card. | Subsequent `Add style` or `Delete family` calls fail auth; public `seriph.web.app` WOFF2/download URLs continue working. |
| Same library changed in another tab | May show stale cached or IndexedDB family until refreshed or reloaded. | No live cross-tab Firestore listener; if the family was deleted elsewhere, background refresh returns 404, evicts cache, and shows not-found. |
| Window loses focus | No effect. | `copyTextWithFallback` falls back to a hidden `<textarea>` + `execCommand('copy')` if `navigator.clipboard.writeText` rejects without focus; if both fail, an error toast renders. |

## Interactions with other systems

**Permissions and auth.** All `/api/v1/families/[familyId]` reads and `/api/v1/families` deletes require a signed-in owner's Bearer token (with one automatic forced token refresh on 401). Font binaries and CSS endpoints on `seriph.web.app` remain public so copied `<link>` and WOFF2 snippets work externally.

**URL and navigation state.** Only `familyId` lives in the URL (`/family/[familyId]`). Active style filter (`All`–`Italic`), expanded `Character Set` buckets, and selected face live in component state and reset on reload or navigation. Pairing links navigate to `/family/[pair.slug]`. Deleting the family redirects via `router.replace('/')`.

**Cache and offline.** Uses a four-tier read path: negative 404 cache → per-user in-memory family cache → per-user IndexedDB snapshot → network, plus the ephemeral [preview cache](../glossary.md#preview-cache) from shelf/search hover. Completing any upload or deleting the family clears the relevant user caches so shelf and detail views stay current. Signing out clears all user caches.

**Undo and destructive actions.** `Delete family` in the `Family actions` menu permanently deletes the family and its uploaded font files after confirmation in `DeleteFamiliesDialog` (`@ui-sdk/react/alert-dialog`), matching single-family deletion on the [shelf](../shelf/selecting-merging-deleting.md). There is no undo after confirming delete, and no inline rename or merge action on `/family/[familyId]`.

**Notifications and status.** All copy (`CSS`, `WOFF2`, `Copy link`, glyph cells), ZIP errors, and delete confirmations report through `@ui-sdk/react/toast` in `SeriphToastRegion`, while `FamilyStatusStats` updates the bottom status strip (`Styles`, `Kind`, and optional `Class`, `Foundry`, `Glyphs`, `Mood`).

**Theming and visual tokens.** Uses `--paper`, `--ink`, `--danger`, `--radius`, `.rule`, `.btn-ink`, `.seriph-card-hover`, `.theme-focus-ring`, and `.detail-settle-item` entrance staggers. Header controls use `Button` (`size="nav"` / `size="icon"`) and `@ui-sdk/react/menu` (`Menu`, `MenuTrigger`, `MenuContent`, `MenuItem`).

**Accessibility and keyboard.** Uses semantic `<header>`, `<section>`, `<footer>`, and `<dl>` landmarks, `role="alert"` on the preview error banner and delete error state, `@ui-sdk/react/menu` and `@ui-sdk/react/alert-dialog` for header actions and delete confirmation, `@ui-sdk/react/segmented-control` for style filters, focusable `<button>` elements with `.theme-focus-ring` and `aria-pressed` on `StyleCard`, and `aria-label="Copy <glyph>"` on glyph cells.

**Performance and responsiveness.** Registers `@font-face` rules directly in `<head>` and lazily imports `jszip` only when `Download` is clicked. On large character sets, expanding `Show all <N>` renders every glyph `<button>` at once without virtualization.

## Edge cases

- **Style grouping uses first variant per subfamily:** `FamilyStyles` groups by `font.subfamily || 'Unknown Subfamily'`; `StyleCard` displays the first variant's `weight` and posture (showing `Variable` if *any* variant in that group is variable) and selects `variants[0]` when clicked.
- **Character set glyph cap and posture:** Each category truncates at `192` glyphs with a one-way `Show all <N>` button (no collapse toggle), and glyph cells always render with `font-style: normal` rather than inheriting italic posture from the selected face.
- **Partial ZIP downloads:** `downloadFamilyZip` skips individual faces whose binary fetch fails when at least one other face succeeds, only firing `toast.error('Could not download ZIP')` if zero faces were packaged or an exception is thrown.
- **Suppressed background refresh error on full cache:** If full cached family data is present when a background refresh fails, the error banner stays hidden (`isPreview` only), leaving stale data with no visible warning.
- **`Add style` triggers a global import:** Uploading files via `Add style` in `Family actions` accepts `.ttf,.otf,.woff,.woff2,.zip` and feeds the global two-tier upload pipeline without forcing attachment to the open family; completion refreshes the open family if new faces landed there.
- **Duplicate/inconsistent foundry display:** Foundry can appear in both `FamilyStatusStats` and `FamilyFooter` (with slightly different fallback rules), while `FamilyHeader` renders `people` names without roles.
- **Single-face missing URLs hide `UseFontPanel`:** When neither `cdnUrl` nor `cssHref` can be derived (for instance, on an unenriched or URL-less preview), `UseFontPanel` renders nothing.

## Open questions and verification

- Confirm in the running browser that `Copy` on `CSS` and `WOFF2` in `UseFontPanel`, `Copy link` in `Family actions` / `FamilyFooter`, and `Delete family` confirmation end-to-end all fire the expected `SeriphToastRegion` toasts and redirect cleanly.
- Confirm in the running app whether `UseFontPanel` renders during the `preview` phase when preview metadata carries `coverFace.cdnUrl`, and whether `css2` URLs generated with `encodeURIComponent(family.name).replace(/%20/g, '+')` resolve cleanly for families containing `&` or punctuation.

Verified against seriph branch `fix/seriph-audit-overhaul` (base `d58ff3e`).
