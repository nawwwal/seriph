# Navigation and shell

How routes, layout chrome, headers, status strips, and scroll position work across Seriph.

## Frame and shell structure

`AppFrame` switches between three layout modes:
1. **Auth loading (`h-dvh`):** Neutral full-viewport paper background hosting `LoadingSplash`.
2. **Public (`min-h-dvh`):** Standard document scroll with the sticky `NavBar` at the top (`/` logged out, `/login`).
3. **Signed-in workspace (`h-dvh`, `overflow-hidden`):** Single framed `AppShell` (`rounded-[10px] sm:rounded-[13px]` bordered box inside viewport padding) with bounded internal scroll regions so the outer window never scrolls.

Inside `AppShell`:
- **Header (`AppShellHeader`):** Default density (`/` shelf: `96px`/`112px` tall) hosts the `SeriphLogo` link back to `/` and the borderless `HomeHeaderSearch` (`SearchTypeahead` in `header` variant, placeholder `WHAT'S YOUR TYPE?`) whose autocomplete popup opens flush to the full search bar width (`869px` on desktop). Compact density (`/family/[familyId]`: `48px` tall) hosts a smaller logo and non-wrapping `32px` `headerActions` (`Add Style`, `Download`, `Copy CSS`, `Share`, `Delete`). On `/search`, the header shows the logo on the left and a `← Shelf` link on the right.
- **Optional sidebar (`ShellFilterRail`):** Shown on `/` (alphabet rail + label-free shelf filters) and `/search` (search filter facets). Collapses horizontally/slides in cleanly; on mobile/tablet (`< lg`), sits as a toggleable/stacked rail above or beside the canvas.
- **Main canvas (`MotionCanvas`):** Opaque `--paper` scrollable workspace (`data-shelf-scroll-root="true"` on `/`).
- **Bottom status strip (`AppStatusStrip`):** `40px` tall (`48px` min on mobile), bordered at top (`--ink`) with uniform full-height ink dividers. Left side displays route-specific `<dl>` metrics (`Families`, `Styles`, `Recent` on `/`; family stats on `/family/[familyId]`). Right side always hosts `UploadTray`, `Import` (collapsing to icon-only below `640px`), `ThemeSwitcher` (swatch-only below `640px`), and `ProfileMenu`. Notifications appear via `SeriphToastRegion`.

## Navigation and scroll restoration

- **Shelf → Family detail:** Hovering, focusing, or clicking a family card prefetches `/family/[familyId]` and `loadFamilyDetail()`, and seeds a lightweight preview cache so the family header and `UseFontPanel` appear immediately while lower sections skeletonize.
- **Returning to Shelf (`/`):** `useShelfScrollRestoration` persists a v2 `sessionStorage` snapshot (`seriphShelfScroll_v2_<uid>`) containing `top`, `anchorFamilyId`, `anchorOffset`, and `updatedAt`. On return, both URL shelf state (`?letter=`, `?class=`, `?variable=`, `?mood=`, `?sort=`) and the anchor scroll position restore together.

## Open questions and verification

- Confirm `AppFrame` behavior when navigating directly to `/search` or `/family/[familyId]` while signed out in production (`NavBar` renders without `AppShell` sidebar).

Verified against seriph branch `fix/seriph-audit-overhaul` (base `d58ff3e`).
