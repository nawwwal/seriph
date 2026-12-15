# Uploading and import tray

## Summary

Uploading and the [import tray](../glossary.md#import-tray) let a signed-in library owner bring font files, folders, and ZIP archives into Seriph from anywhere in the app and track uploads from transfer through cataloguing and background AI [enrichment](../glossary.md#enrichment). The upload entry points live across the signed-in workspace: the `Import` button in the bottom [status strip](../glossary.md#status-strip) (and top `NavBar` when mounted), the `Import fonts` button on the empty [shelf](../glossary.md#shelf) welcome card, `Add style` in the [family detail](../glossary.md#family) compact header overflow menu, and a window-wide drag-and-drop surface (`Drop to add fonts`). Seriph routes drops automatically across two ingest tiers: direct drops of up to 24 plain font files (`.ttf`, `.otf`, `.woff`, `.woff2`) use fast single-pass ingest when `NEXT_PUBLIC_FAST_INGEST_URL` is configured, while `.zip` archives, folders, larger drops, or fast-path fallbacks run through durable Cloud Tasks batches. Active, failing, or recently completed durable batches surface as a compact pill (`Uploading`, `Adding fonts`, `Added`, or `Import issue`) in the status strip, expanding into a `@ui-sdk/react/popover` panel. None of these surfaces are available while signed out: drag-and-drop is disabled, the import modal cannot be opened from public routes, and the import tray renders nothing.

## The simple case

A signed-in user drags font files or a folder onto the browser window (or clicks `Import` in the status strip to open the [import modal](../glossary.md#import-modal) titled `Add fonts` and clicks `Choose font files` or `Choose folder`). Dropping files onto the window while idle immediately closes any open import modal and starts uploading; the full-viewport `Drop to add fonts` overlay disappears on drop. If the user drops another file while a client upload is already running, Seriph intercepts the drop safely and shows an info [toast](../glossary.md#toast) (`Upload already in progress`) without interrupting the in-flight upload.

For small plain-font drops (`<= 24` `.ttf`/`.otf`/`.woff`/`.woff2` files) when fast ingest is configured, files upload directly to Storage and commit in a single `ingestFontsFastHttp` round-trip while async AI enrichment queues in the background, refreshing the shelf immediately on completion. Otherwise—for `.zip` archives, folders, `> 24` files, or when fast ingest falls back—the status strip shows the import tray pill (`Uploading` with percentage, then `Adding fonts`). Clicking the pill opens a popover above the status strip showing file progress, clickable added family links (`<N> styles`) once catalogued, a `Cancel` button while active, and plain-English retryable failure cards if an item needs attention. Once finished, the pill reads `Added` with a green checkmark and remains visible until dismissed.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> idle : signed in (tray hidden)
    idle --> modalOpen : click Import or Import fonts
    idle --> dragging : drag files over window
    dragging --> idle : drag leaves window
    dragging --> uploading : drop files or folders
    modalOpen --> idle : cancel modal (Escape / X / backdrop)
    modalOpen --> uploading : choose font files or folder
    idle --> uploading : pick files via Add style on family detail
    uploading --> addingFonts : all bytes transferred (durable batch)
    uploading --> idle : fast ingest completes (shelf refreshes)
    uploading --> idle : click Cancel (client transfer aborted)
    uploading --> attention : registration or transfer fails
    addingFonts --> done : batch succeeds
    addingFonts --> attention : server error, partial outcome, or review items
    addingFonts --> idle : click Cancel and batch cancels
    done --> idle : click Dismiss
    attention --> addingFonts : click Retry on a retryable family
    attention --> idle : click Dismiss
```

### Arrive

While signed in with no active or session-tracked import batches, the import tray occupies zero space in the status strip, and no modal or drop overlay is visible. If the user reloads or navigates into the app while an active batch is still running on the server, the tray pill appears immediately on arrival and tracks that batch through completion.

> Technical note: The tray subscribes to up to 100 active batches and up to 100 terminal batches from the last 30 days in Firestore, falling back to polling every 8 seconds if real-time listeners fail. Only batches observed as `active` in the current tab session remain visible after completion until explicitly dismissed.

### Leave untouched

Leaving the page or ignoring the `Import` button leaves no draft or server record. Opening the `Add fonts` modal and closing it via `Escape`, the close `X` button, or clicking the backdrop leaves the library and status strip untouched. Dragging files onto the window and moving the pointer back out removes the `Drop to add fonts` overlay with no side effects.

### Begin acting

The user begins an import in one of four ways:

- **Import modal (`Choose font files`):** Clicking `Import` in the status strip (or `Import fonts` on the empty shelf card) opens a centered `@ui-sdk/react/dialog` titled `Add fonts` containing a dashed `@ui-sdk/react/file-input` dropzone (`Drop fonts or ZIPs` — `TTF, OTF, WOFF, WOFF2, or ZIP`) and a `Choose font files` button accepting `.ttf`, `.otf`, `.woff`, `.woff2`, and `.zip`. Dropping unsupported files inside the modal triggers an error toast (`Only TTF, OTF, WOFF, WOFF2, or ZIP files are supported.`). Selecting valid files closes the modal immediately and starts uploading.
- **Import modal (`Choose folder`):** Opens the OS directory picker with no extension filter, recursively collects every file in the chosen folder while preserving relative paths, closes the modal, and starts uploading.
- **Global drag-and-drop:** Dragging files or folders over the browser window displays a full-viewport translucent overlay (`Drop to add fonts — Files, folders, and ZIPs are welcome.`). Dropping anywhere on the window closes the import modal if open, walks dropped directories recursively, and starts uploading. Dropping while an upload is already running triggers an info toast (`Upload already in progress`) instead of starting a parallel transfer or letting the browser navigate to the file.
- **Family detail `Add style`:** Selecting `Add style` inside the `Family actions` overflow menu on `/family/[familyId]` opens a native file picker accepting `.ttf`, `.otf`, `.woff`, `.woff2`, and `.zip` and immediately starts the same two-tier upload pipeline without opening the import modal.

> Technical note: Selecting files via `Add style` on a family page triggers the same upload pipeline as `Import`; it does not force-attach uploaded files to the currently viewed family.

### While acting

1. **Tier selection (`canUseFastIngest`):**
   - If `NEXT_PUBLIC_FAST_INGEST_URL` is set, the selection has `1`–`24` files, and every file ends in `.ttf`, `.otf`, `.woff`, or `.woff2` (no `.zip` archives), `runFastIngestUpload` uploads up to 8 files concurrently to `intake/{ownerId}/fast/{batchId}/{sourceId}/...` and posts the manifest to `ingestFontsFastHttp`. If that endpoint is unconfigured, returns `404`, or errors (other than user cancellation), the runner transparently falls back to a durable batch.
   - For `.zip` archives, folders, `> 24` files, or fast-path fallback, `runDurableUpload` creates a server batch, registers sources in chunks of 100 (up to 4 parallel requests), seals registration, persists a `sessionStorage` recovery manifest, and uploads up to 8 files concurrently to Firebase Storage.
2. **Client transfer (`Uploading`):**
   - The tray pill displays a spinner, `Uploading` (hidden below `sm`), and the average transfer percentage across active sources.
   - Expanding the popover shows the title (source filenames or `Preparing upload`), `Uploading N file(s)` with percentage, a `@ui-sdk/react/progress` bar, per-file transfer rows (`<N>%` or `Adding…`), and a `Cancel` button.
   - While client transfer is active, the `Add fonts` modal disables its file dropzone (`Upload in progress`) and `Choose folder` button, and global drops show the `Upload already in progress` info toast.
3. **Server processing (`Adding fonts`):**
   - Once all tracked bytes reach `100%` transfer (or server discovery begins on a durable batch), the pill switches to `Adding fonts`, displaying `Adding N font(s)` or `Adding fonts to your library` with a determinate or indeterminate progress bar.
   - As families are catalogued, the popover lists each family row (`UploadFamilyRow`) with its redacted display name—rendered as a clickable link to `/family/[familyId]` once applied—and `<N> style(s)`.
4. **In-flight controls:**
   - During `Uploading` and `Adding fonts`, the expanded popover header shows a red `Cancel` button and a collapse chevron (`Collapse upload details`) while hiding the dismiss `X` button.
   - Opening the popover fetches up to 50 family plans and 50 review items (debounced at 80 ms on live child updates).

### Finish

- **Fast ingest success:** `runFastIngestUpload` clears `sourcePreviews`, notifies completion listeners (clearing negative family caches and refreshing the shelf or family detail), and leaves the status strip clean with no lingering tray pill.
- **Durable batch success (`Added`):** When the batch reaches `succeeded` (or families are applied after client upload completes), the pill shows a green checkmark and `Added`, and the shelf automatically refreshes to show the new families. Expanding the popover displays `Added N family · M styles` and clickable links to every added family. The pill remains visible until the user clicks `Dismiss` (`X`).
- **Failure, partial success, or review (`Import issue`):** When a batch fails, ends partially, requires review, or fails pre-batch setup (`Import could not start: ...`), the pill turns red (`Import issue`) with a warning triangle. Expanding the popover displays any applied family links alongside retryable family rows (`Retry` button with plain-English error alerts when eligible) or a clean fallback prompt (`Dismiss this status and re-upload any missing font files.`) without exposing backend attempt counters, archive lineage depths, or internal pipeline states.
- **Cancellation:** Clicking `Cancel` during client transfer aborts active Storage uploads, requests server batch cancellation when a durable batch ID exists, and clears the local recovery session. Clicking `Cancel` during `Adding fonts` calls `/api/v1/import-batches/[batchId]/actions/cancel`, displaying any returned error in an inline `role="alert"` message inside the popover.

## Modifiers

| Modifier | Set at arrival | Changed while acting |
| --- | --- | --- |
| Account state (signed out / signed in) | Signed out disables drop overlay and hides tray; signed in enables both and loads recent batch feed. | Signing out clears feed and hides tray immediately; active client transfers are aborted or lose auth context. |
| Remote Config (`durable_import_enabled`) | Defaults to enabled (`true`) until Remote Config resolves per user ID. | If Remote Config disables durable import for that user, `upload()` fails immediately without starting a batch. |
| Fast ingest config (`NEXT_PUBLIC_FAST_INGEST_URL`) | Determines whether small (`<= 24`) plain font drops use `ingestFontsFastHttp`. | Unset, `404`, or fast-path error falls back automatically to durable Cloud Tasks ingestion for that drop. |
| Viewport & shell density | Tray pill sits inside the bottom [status strip](../glossary.md#status-strip); on `< sm` (`< 640px`), the text label (`Uploading`, `Added`, etc.) hides, leaving only the icon and percentage; popover spans `min(92vw, 30rem)`. | Resizing between mobile and desktop toggles the pill text label and popover width without losing expansion state. |
| Active client upload lock | Idle by default (`isClientUploading = false`). | While a client transfer is active, `ImportOptionsModal` controls disable (`Upload in progress`), `Add style` / programmatic `upload()` reject with an in-progress error, and global window drops show an `Upload already in progress` toast. |

## Cancel and interrupt

| Event | Before acting | While acting |
| --- | --- | --- |
| Escape | Closes `ImportOptionsModal` if open. No effect on drag overlay or hidden tray. | Closes `ImportOptionsModal` if reopened mid-upload, and closes an expanded `UploadTray` popover (`@ui-sdk/react/popover`) returning focus to the tray trigger without canceling uploads. |
| Browser back or forward | Navigates away cleanly; `ImportOverlay` lives in the root layout so an unclosed modal persists across client route changes unless closed manually. | Client transfer continues as long as the page stays in the same SPA session (`UploadProvider` lives in the root layout); server-side processing continues independently. |
| Reload | Discards open modal state and resets drag state. | Aborts all active browser-to-Storage file transfers immediately. Any created durable server batch remains active until source expiry; `sessionStorage` key `seriph:durable-import:v1` retains durable batch/source IDs so re-dropping the exact same files in that tab resumes into the batch. |
| Tab or window closed | Closes cleanly; nothing saved. | Aborts in-flight browser uploads and discards `sessionStorage` recovery data. Already-uploaded sources continue processing on the server. |
| Navigation away via in-app link | Modal remains open across client-side link navigation unless closed; hidden tray remains hidden. | Client uploads and `UploadTray` continue uninterrupted across `/`, `/search`, and `/family/[familyId]`. Clicking an added family link inside the tray navigates to `/family/[familyId]`. |
| Network lost mid-request | No effect until files are submitted. | Fast ingest falls back or fails; durable batch creation/registration shows `Import could not start` in the tray; mid-transfer Storage uploads stall or fail per file, marking failed sources on the server when reachable and moving the batch to `Import issue`. |
| Request fails or times out | No effect. | Pre-batch failure clears source previews and shows `Import could not start: <message>` in the tray. Registration/seal failures show the error in the tray. `Cancel` / `Retry` errors appear in an inline `role="alert"` line inside the popover. |
| Session expires | Signed-out state disables drag-and-drop and hides tray. | Refreshing ID token fails on `/api/v1/import-batches/**` or Firestore listeners reject; batch feed falls back to 8-second polling (which also fails while unauthenticated), and client upload tasks fail. |
| Same library changed in another tab | Active batches started in another tab appear in this tab's tray via Firestore real-time listeners (and trigger shelf refresh on completion). | Concurrent batches from another tab appear alongside or replace the headline batch in the tray feed, sorted by most recent update. |
| Window loses focus | Cancels an active OS drag if the pointer leaves the window without dropping. | Client uploads and server polling/listeners continue in the background (subject to browser background tab throttling). |

## Interactions with other systems

**Permissions and auth.** Every durable batch and child subcollection is scoped to the signed-in `uid` and requires a Firebase ID token Bearer header on `/api/v1/import-batches/**`, and `ingestFontsFastHttp` requires the same Bearer token. Public CDN font URLs generated after processing remain publicly readable, while upload intake and batch inspection remain private.

**URL and navigation state.** Neither the import modal open state nor tray expansion state is reflected in the URL. Because `UploadProvider` and `ImportOverlay` live in the root layout, an active upload persists across in-app navigation between `/`, `/search`, and `/family/[familyId]`.

**Cache and offline.** When either fast ingest or a durable batch completes, `UploadContext` clears the negative family-detail cache for the user, and the shelf hook clears the search index cache and shelf page cache and reloads the shelf grid, search index, and merge suggestions. `sessionStorage` (`seriph:durable-import:v1`) caches durable batch IDs and source manifests until transfers succeed or the user cancels.

**Undo and destructive actions.** There is no undo for an import once families are written; families must be deleted from the shelf, family detail header menu, or merged afterward (see [Selecting, merging, and deleting](../shelf/selecting-merging-deleting.md)). Cancelling an in-progress batch stops remaining work, though sources already finalized may remain partially recorded on the cancelled batch.

**Notifications and status.** The tray pill and `@ui-sdk/react/popover` in `AppStatusStrip` communicate durable upload and batch state, while `SeriphToastRegion` (`@ui-sdk/react/toast`) handles mid-flight drop guards (`Upload already in progress`) and unsupported-file rejections inside `ImportOptionsModal`. Inline `role="alert"` messages inside the popover report `Cancel` and `Retry` failures.

**Theming and visual tokens.** Uses `--paper`, `--ink`, `--control-track`, `--danger`, `--success`, `--radius`, `.rule`, `.theme-focus-ring`, and `.theme-shadow-lg` across `ImportOptionsModal`, `UploadSurface`, `UploadTray`, and `Progress`.

**Accessibility and keyboard.** `ImportOptionsModal` uses `@ui-sdk/react/dialog` (`Dialog.Root` / `Dialog.Panel`) and `@ui-sdk/react/file-input` with accessible title, focus management, and `Escape` dismissal. `UploadTray` uses `@ui-sdk/react/popover` (`Popover`, `PopoverTrigger`, `PopoverContent`, `PopoverTitle`, `PopoverDescription`) with `Escape` and outside-click dismissal, focus restoration to the trigger, `.theme-focus-ring` on the trigger and family links, and `@ui-sdk/react/progress` with `aria-label="Upload progress"`. On `< sm` viewports, the tray pill hides its text label and relies on `aria-label`.

**Performance and responsiveness.** Fast ingest uploads up to 24 plain font files concurrently (8 at a time) and commits them in one HTTP round-trip. Durable source registration batches 100 files at a time (4 parallel requests), Storage uploads cap at 8 concurrent files, and tray child updates debounce at 80 ms with a 50-row cap per subcollection. When Firestore listeners fail, feed polling runs every 8 seconds.

## Edge cases

- **No UI for `sessionStorage` recovery without re-picking files:** `durableUploadRunner` saves a `RecoverySession` to `sessionStorage` (`seriph:durable-import:v1`), but no banner or resume button surfaces it directly; the user benefits only if they re-pick or re-drop the exact same files (identical names, relative paths, and byte sizes) in the same tab.
- **Extension filtering differences across entry points:** `ImportOptionsModal`'s `Choose font files` and `FamilyHeaderActions`'s `Add style` both filter `.ttf,.otf,.woff,.woff2,.zip`, whereas `Choose folder` and global drag-and-drop apply no client-side extension filter—passing non-font files such as `.DS_Store` until server filtering or fast-path fallback handles them.
- **Fast-path limit and fallback:** Dropping `<= 24` plain font files when one of them is a `.zip` or when a folder contains non-font metadata files bypasses `canUseFastIngest` and routes the whole drop through durable Cloud Tasks batches; similarly, any non-cancel error or `404` from `ingestFontsFastHttp` falls back silently to durable upload.
- **Multiple batches and headline selection:** The tray shows one `headline` batch at a time—prioritizing the most recently updated `active` batch, then session-tracked terminal batches not yet dismissed. Older batches have no history browser in the tray UI even though the feed controller exposes `loadOlder`.
- **Modal remains open on programmatic navigation:** Because `ImportOverlay` wraps the root layout rather than a single route, navigating via Back/Forward while `Add fonts` is open keeps the dialog open over the new route until dismissed.

## Open questions and verification

- Verify in the running app that dropping a second `.ttf` or `.zip` onto the window while an upload is active shows the `Upload already in progress` toast without navigating away or breaking the first upload.
- Verify in the running app that expanding `UploadTray` during and after a durable batch displays only plain-English progress, clickable family links, `Cancel`, and retryable errors—with no internal pipeline jargon—and closes cleanly on `Escape` or outside click.
- Confirm whether `Add style` on `/family/[familyId]` should hint or merge into the active family rather than running an unlinked global import.

Verified against seriph branch `fix/seriph-audit-overhaul` (base `d58ff3e`).
