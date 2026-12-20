# Frontend UX & Surfaces

How the web app is structured, themed, and gated. Read this before touching any
front-end surface. The existing editorial feel is the fixed point.

## Surface map

| Route | File | Purpose |
| --- | --- | --- |
| `/` (logged out) | `components/home/LandingPage.tsx` | Marketing landing: hero wordmark, tagline, live specimen showcase, value props, email/password sign-in CTA. No catalogue, no Firestore reads. |
| `/login` | `app/login/page.tsx` | Email/password auth form with sign-in, create-account, and password-reset modes. Redirects signed-in users home. |
| `/` (logged in) | `app/page.tsx` → `WelcomeState` / `ShelfState` | The shelf/catalogue. `WelcomeState` when empty, `ShelfState` grid otherwise. |
| `/search` | `app/(main)/search/page.tsx` → `SearchWorkspace` | Full search workspace. Auth-gated. Reads committed `?q=` plus facet/sort URL params and owns result refinement. |
| `/family/[familyId]` | `app/(main)/family/[familyId]/page.tsx` | Family detail: specimen hero, insights, use-font panel, styles, type playground, glyph map, pairing links, delete. Auth-gated. |

## App frame and detail parity

- Signed-in workspaces share `AppShell` (logo, header search, optional
  sidebar, canvas, status strip with uploads/theme/profile) and `AppFrame`
  (`h-screen` viewport lock for signed-in routes; document scroll and `NavBar`
  on public/logged-out routes). Do not reintroduce a second nav shell.
- Detail routes keep `NavBar` / shell chrome mounted during loading and seed
  owner-scoped preview caches from catalog/search entries so the family hero and
  use-font panel paint immediately without swapping chrome for skeletons.
- Family Insights renders above styles/playground and exposes only validated
  user-facing enrichment (summary, voice, mood, best-for tags, pairing hints,
  classification, confidence, analysis date) — never model IDs, prompt
  versions, or vector metadata. Pairing hints render as bordered uppercase chips
  with `ArrowUpRight`, visually distinct from quiet borderless family tags.
- `ImportOverlay` stays mounted at the root, owning app-wide file/folder/ZIP
  drops, `ImportOptionsModal`, and `UploadTray`.

## Shelf loading, filters, and sort

- Catalog cards represent canonical font families (`preferredFamily` /
  `preferredSubfamily` in `face.meta` first, legacy family names as fallback).
- Logged-in shelf combines URL-synced filter/letter/sort state (`shelfUrlState.ts`),
  `useInfiniteFamilies()`, eager `useSearchIndex()` (so A–Z rail initials
  stay accurate beyond the first loaded page), and `GET /api/v1/families/stats`
  fetched in parallel with a shared Firebase ID-token promise.
- Both Shelf and Search share `CatalogSortSelect` (`A–Z`, `Z–A`,
  `Recently added`, `Most styles`, plus `Relevance` on Search) persisted via
  `?sort=`. Alphabet group headings appear when sorted alphabetically (`A–Z` /
  `Z–A`).
- Power-user minimalism: omit redundant visible secondary headings (`Sort`,
  `Voice`, `Build`, `Mood`) in favor of `aria-label` / `sr-only` accessibility.
- Selection surfaces use `.seriph-card-hover` (`translateY(-4px)` + `0 4px 0 var(--ink)`). Search result cards wrap `FamilyCover` so the entire card area is clickable.
- Infinite scroll uses a 1px sentinel with eager root margin and card-shaped
  skeletons only when the user outruns loading. Scroll snapshots persist in
  `sessionStorage` (v2 anchor-family + pixel fallback) on the inner shelf
  scroller.
- In-app font previews load `/s/**` via authenticated `fetch` (`Authorization: Bearer`)
  into the `FontFace` API with a session-level buffer/face cache that stays warm
  across card unmounts and clears on sign-out.

## Auth gate model (catalogue is private)

The catalogue and everything behind it require Firebase email/password sign-in.

- `app/page.tsx`: renders `LoadingSplash` while `authLoading`; returns `<LandingPage />` when signed out without reading Firestore.
- `/login`: handles sign-in, account creation, and password reset; redirects signed-in users home.
- `/search` and `/family/[familyId]`: render a sign-in gate when signed out and skip fetches.
- Serving routes (`/s/**`, `/css2`) are private by default and require either a verified owner Firebase ID token (`Authorization: Bearer`) or an explicit, revocable, per-family opt-in share token (`?token=`); original downloads (`/d/**`) and `/api/v1/**` require Firebase owner authentication.

## Header search, NavBar & `/search`

- **Unified `SearchTypeahead`** (`@ui-sdk/react/autocomplete`) powers both the
  borderless `HomeHeaderSearch` (`header` variant, dropdown anchored to the
  full `869px` desktop bar width) and the inline `NavSearch` (`nav` variant).
  Input focus outlines stay clean/suppressed on the borderless search field;
  keyboard `ArrowUp`/`ArrowDown`/`Enter`/`Escape` follow combobox/listbox ARIA.
- `NavBar` reads URL `q` via `window.location.search` instead of `useSearchParams`
  so pages mounting `NavBar` do not force top-level Suspense boundaries.
- `/search` wraps `SearchWorkspace` in a workspace-shaped Suspense fallback. It
  syncs `q`, `classification`, `mood`, `styles`, `variable`, and `sort` URL
  params, uses OR-mood filtering (matching Shelf), shows local matches first,
  dispatches committed URL queries at `0ms` and live typing at `140ms`, paginates
  beyond 24 results (`showMore`), and surfaces a non-blocking banner if semantic
  refinement fails.
- Disjunctive filter counts compute locally from the prepared search index with
  coarse canonical classification buckets (`Serif`, `Sans Serif`, `Monospace`,
  etc.).

## `@ui-sdk/react` design system & theming

- `@ui-sdk/react` (`0.1.0-beta.25`) is the exclusive UI behavior layer (`@base-ui/react` removed). Token bridge lives in `styles/ui-sdk-theme.css` (`@import '@ui-sdk/core/layer.css'` first in `app/globals.css`), with local primitives under `components/ui/`.
- Shared primitives: `Button`, `TextInput`, `PasswordField`, `Dialog`, `AlertDialog`, `Menu`, `Select`, `Popover`, `SegmentedControl`, `ToggleChip`, `Progress`, `Slider` (with `NumberInput`), `UserAvatar`, `FileInput`, and global `SeriphToastRegion` (`lib/ui/toast.ts`).
- `ThemeSwitcher` (`Popover` + `Listbox`) previews themes live on `<html>` hover/focus and reverts on `Escape` or outside click without committing; opens `side="top"` in the status strip (`swatch`-only below `640px`) and `side="bottom"` in `NavBar`.
- `ProfileMenu` renders `UserAvatar` using the signed-in user's email initial.
- Theme tokens live in `styles/themes.css` (`[data-theme="..."]`) and `lib/theme/themes.ts` (`ink`, `noir`, `sunset`, `ocean`, and extended archive presses). Core tokens: `--paper`, `--ink`, `--accent`, `--muted` (`16%` ink mix, `--control-track` alias), `--surface`, `--shadow`, `--focus` (`var(--ink)`), plus semantic `--success`, `--danger`, `--warning`, `--info`, `--surface-muted`, `--on-surface`. Scrollbars use themed block thumbs in `styles/utilities-scrollbar.css`.
- **Rule:** never hardcode Tailwind palette colors; use Seriph CSS variable tokens. Adding a theme takes one `[data-theme="name"]` block in `styles/themes.css` and an entry in `lib/theme/themes.ts`.

## Motion and splash

- `LoadingSplash` composes `SplashWordmark` using CSS-only `translate3d`
  per-letter wave motion in `--ink` with full `prefers-reduced-motion` support.

## Variable-font detection & detail actions

- `functions/src/parser/fontParser.ts` requires `Object.keys(font.variationAxes).length > 0` (client worker checks `fvar.axes`); UI shows `Variable` on `StyleCard` and `Var` on `FamilyCover` only when true.
- Family Detail header actions render cleanly on a single non-wrapping row (`32px` height): `Add Style` (accepts `.zip` + font files with active family context), `Download` (lazy-loads `jszip`), `Copy CSS`, `Share`, and `Delete family` (with toast feedback on actions). `StyleCard` previews and glyph cells are directly clickable/copyable; `TypePlayground` auto-grows cleanly via CSS grid without fighting manual textarea resizing.
- Shelf context menu (`Menu`) offers `Open`, `Select`, and `Delete` (single-family delete confirms by family name; `>= 2` families require typing `DELETE`). Right-clicking preserves an existing multi-selection when targeting another card; merges trigger an `Undo` toast via `SeriphToastRegion`.

## Font preview rule

- Always render candidate family names in the font's own preview face whenever
  a preview face URL is available across shelf cards, search results, and
  typeahead suggestions.
