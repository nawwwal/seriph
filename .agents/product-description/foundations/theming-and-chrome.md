# Theming and chrome

How Seriph applies color themes, focus rings, card hover states, and custom scrollbars.

## Theme presses and tokens

Seriph ships 21 named **theme presses** defined in `styles/themes*.css` as `[data-theme="<name>"]` blocks (`ink` default, `noir`, `sunset`, `ocean`, `moss`, `volt`, `lilac`, `copper`, `rose`, `shake`, `bodega`, `sanctuary`, `baguette`, `cathedral`, `phosphor`, `slate`, `flare`, `abyss`, `grove`, `acid`, `orchid`).

Every theme defines:
- **Core surface & ink:** `--paper`, `--ink`, `--accent`, `--surface`, `--on-surface`, `--surface-muted`, `--shadow`.
- **Muted / track token:** `--muted` is always `color-mix(in srgb, var(--ink) 16%, transparent)`, aliased by `--control-track` for slider tracks, progress tracks, skeleton fills, and subtle hover fills.
- **Focus token:** `--focus` always resolves to `var(--ink)` so `.theme-focus-ring` outlines stay crisp in the active foreground ink across every theme.
- **Semantic status:** `--success`, `--danger`, `--warning`, `--info`.
- **Geometry:** `--radius` (`0` or sharp press corners depending on theme) and `.rule` (`1px solid var(--ink)`).

## Startup, storage, and `@ui-sdk/react` chrome

- UI primitives are built exclusively on `@ui-sdk/react` (`0.1.0-beta.25`), styled via `styles/ui-sdk-theme.css` so surfaces inherit active `--paper`, `--ink`, `--surface`, `--muted`, and `--radius` tokens.
- Pre-hydration inline script in `app/layout.tsx` reads `localStorage.getItem('seriph-theme:v1') || localStorage.getItem('theme') || 'ink'` and sets `data-theme` on `<html>` before first paint to prevent flash of default theme.
- Hovering or navigating `ThemeSwitcher` (`Popover` + `Listbox`) previews themes live on `<html>` (`data-theme-preview="true"`) while keeping swatches pinned to their own per-option `data-theme`, and reverts cleanly to the committed theme on `Escape` or outside click.
- Borderless search inputs keep focus rings clean/suppressed instead of rendering a stray rectangular box inside header containers.

## Shared visual contracts

- **Card hover (`.seriph-card-hover`):** Lifts `translateY(-4px)` with a hard `0 4px 0 var(--ink)` drop shadow. Used consistently on shelf cards, search cards, and family style cards.
- **Scrollbars (`.seriph-scrollbar`):** Styled globally in `styles/utilities-scrollbar.css` with paper tracks, ink border rules, and block thumbs.
- **Font preview rule:** Candidate family names on shelf cards, search cards, and typeahead suggestions render in that family's own registered preview `@font-face` whenever a cover CDN URL exists.

## Open questions and verification

- Confirm contrast ratios across all 21 themes for `--danger`, `--success`, and `--muted` opacity states.

Verified against seriph branch `fix/seriph-audit-overhaul` (base `d58ff3e`).
