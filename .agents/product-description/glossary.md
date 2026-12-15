# Glossary

The vocabulary used across these documents. When a document uses one of these words, it means exactly this.

## Surfaces and shell

### Landing page
The public screen rendered at `/` when no user is signed in. Displays the Seriph wordmark, tagline, four static specimen showcase cards, three value-proposition cards, and sign-in links to `/login`.

### App frame
The root layout wrapper that switches between a centered splash screen while authentication loads, the signed-in workspace viewport (`100dvh` locked shell with internal scrollers), and the public document-scroll layout with the top *nav bar*.

### Shell
The bordered, rounded workspace container (`AppShell`) used by signed-in routes (`/` shelf, `/search`, `/family/[familyId]`). Contains a header, an optional left filter rail, a scrolling main canvas, and a bottom *status strip*.

### Nav bar
The sticky top navigation bar shown on public routes (`/` logged out, `/login`) and as a fallback on signed-out gated routes. Holds the Seriph wordmark or Shelf/Import links, an optional *typeahead* input, sign-in link or *profile menu*, and the *theme switcher*.

### Status strip
The 40px–48px bottom bar inside the *shell* with uniform full-height ink dividers showing route metrics on the left and global controls on the right (*import tray*, Import button, *theme switcher*, *profile menu*). On viewports under `640px`, labels collapse cleanly to icons/swatches to keep metrics readable.

### Profile menu
The avatar button (`UserAvatar`, showing the user's email initial) and dropdown menu in the *status strip* and *nav bar* with `Sign out`.

### Theme switcher
The bottom-right or top-right control (`Popover` + `Listbox`) that opens the list of *theme presses*, previews on hover/focus without changing persisted selection until clicked, and reverts cleanly on `Escape`.

### Toast
A temporary non-blocking status message rendered in the shared `SeriphToastRegion` for clipboard copies, share links, downloads, drop guards, undoable merges, and action errors.

## Objects and data

### Family
A canonical typographic family owned by one account (such as `Aeonik Pro` or `Letters Home`), identified by a URL slug and document ID. Groups one or more *faces* under shared metadata, *classification*, and optional AI *enrichment*.

### Face
An individual font file or style cut inside a *family* (for example, `Regular`, `Display Medium`, or a variable master). Carries weight, italic flag, *variable font* axes, OpenType features, glyph count, WOFF2 CDN URL, and original download URL.

### Variable font
A *face* whose OpenType `fvar` table defines one or more variation axes (such as `wght`, `opsz`, `wdth`, `ital`). Marked with a `Var` or `Variable` badge and controllable via live axis sliders in the *type playground*.

### Classification
The coarse typographic voice bucket shown in UI filters and cards (`Serif`, `Sans Serif`, `Monospace`, `Display`, `Handwriting`, `Symbol & Other`), normalized from raw enrichment phrases.

### Enrichment
Asynchronous AI-generated metadata added after a font is already stored and viewable: editorial description, voice, mood tags, best-for use cases, pairing family links (styled distinctly with an `ArrowUpRight` arrow), and vector embeddings for semantic search.

### Merge alias
A hidden record left behind when two or more *families* are merged into one target *family*, so old slugs or bookmarked URLs continue resolving to the surviving canonical *family*.

### Shelf family
The lightweight summary representation of a *family* used on the *shelf* grid (ID, name, normalized name, classification, style count, variable flag, updated timestamp, and cover face).

## Views and interaction modes

### Shelf
The signed-in home catalog at `/`, displaying *families* as interactive specimen cards grouped into alphabetical sections (or sorted order) alongside an *alphabet rail*, filter chips, and *sort selector*.

### Cover
The square specimen card (`FamilyCover`) representing one *family* on the *shelf* or in *search workspace* results, rendering deterministic cover artwork or a live specimen preview in the *family*'s own font face.

### Alphabet rail
The left sidebar on the *shelf* containing clickable `A`–`Z` letter cells and label-free filter chips (classification, variable build, mood).

### Sort selector
The shared `@ui-sdk/react` select control (`CatalogSortSelect`) on *shelf* and *search workspace* synced with `?sort=` (`A–Z`, `Z–A`, `Recently added`, `Most styles`, plus `Relevance` on Search).

### Typeahead
The shared `SearchTypeahead` control (`@ui-sdk/react/autocomplete`) mounted inside the *shelf* header (`header` variant, bar-width aligned dropdown) or *nav bar* (`nav` variant). Ranks local index entries while typing without changing the current page until the user commits or selects a suggestion.

### Search workspace
The dedicated `/search` route storing query, facet, and sort parameters in the URL (`q`, `classification`, `mood`, `styles`, `variable`, `sort`), showing instant local matches followed by in-memory MRL + Weighted RRF semantic refinement.

### Type playground
The interactive specimen editor and control panel on the *family detail* page where the user picks a *face*, edits live auto-growing sample text, and adjusts font size, tracking, line height, and *variable font* axes.

### Selection mode
A temporary mode on the *shelf* entered from a card's *context menu* or a duplicate suggestion's `Review` button. Displays checkboxes on cards and a sticky action bar to merge or permanently delete selected *families*, exiting automatically when `0` cards remain selected or when `Escape` is pressed.

### Context menu
The point-anchored `@ui-sdk/react` floating menu opened by right-clicking a *cover* on the *shelf*, offering `Open`, `Select`, and `Delete`.

### Import modal
The dialog opened by clicking `Import` (or `Add Fonts`), offering file selection (`.ttf`, `.otf`, `.woff`, `.woff2`, `.zip`) and folder selection.

### Import tray
The compact indicator and `@ui-sdk/react` popover anchored in the *status strip* displaying live upload counts, clickable added family links, cancel, and plain-English retryable failure reasons without exposing backend ops details.

### Theme press
One of Seriph's named color themes (such as `Ink`, `Noir`, `Sunset`, `Ocean`, `Phosphor`, `Cloister`), switched via the *theme switcher* and persisted in `localStorage`.

## Events that end or interrupt

### Cancel
An explicit user action that aborts an in-progress interaction without committing (pressing `Escape`, clicking `Cancel`, dismissing a dialog or menu).

### Complete
An action or boundary that ends an interaction normally and commits its result or navigation (submitting a form, pressing `Enter` in search, selecting a theme, confirming delete).

### Interrupt
An external or competing event during an interaction: browser back/forward, page reload, closing the tab, navigating via a link, losing network connectivity, server timeout/error, Firebase session expiry, another tab modifying the same library, or window focus loss.

### Preview cache
An ephemeral in-memory family summary seeded from a *shelf* or *search workspace* card when hovering, focusing, or clicking, allowing the *family detail* header and use panel to render immediately while the full payload loads.
