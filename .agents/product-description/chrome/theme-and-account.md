# Theme switcher, profile menu, and status strip

## Summary

The [theme switcher](../glossary.md#theme-press), [profile menu](../glossary.md#profile-menu), and [status strip](../glossary.md#status-strip) form Seriph's persistent utility chrome. Inside signed-in routes (`/`, `/search`, `/family/[familyId]`), `AppStatusStrip` sits along the bottom edge of the workspace [shell](../glossary.md#shell), pairing left-aligned route metrics with right-aligned controls separated by uniform full-height ink dividers for the [import tray](../glossary.md#import-tray), `Import`, `ThemeSwitcher`, and `ProfileMenu`. On public routes (logged-out `/`, `/login`, and signed-out route gates), the sticky top [nav bar](../glossary.md#nav-bar) (`NavBar`) hosts `ThemeSwitcher` on the right (`side="bottom"`) while the status strip is absent. Active state is signaled by a `14px` split swatch and theme label on `ThemeSwitcherTrigger` (collapsing to swatch-only below `640px`), a `28×28px` circular `UserAvatar` for the signed-in account, and live route metrics on the left of the strip. The theme switcher works both signed out and signed in; the profile menu and status strip appear only when signed in.

## The simple case

A visitor or signed-in owner clicks the theme pill (`Ink`, with its half-paper/half-ink `14px` swatch) at the bottom right of the status strip (or top right of the public nav bar). The trigger wiggles slightly and opens a floating `@ui-sdk/react` popover (`ThemeSwitcherPanel` built with `Popover` + `Listbox`) above the trigger in the status strip (`side="top"`) or below the trigger in the nav bar (`side="bottom"`), listing all 21 [theme presses](../glossary.md#theme-press) with each option's own pinned `14px` swatch.

Hovering over options or pressing `ArrowUp` / `ArrowDown` highlights rows and cross-fades the entire app live over `200ms` (`data-theme-preview="true"`) without saving. Pressing `Escape` or clicking outside closes the popover and reverts cleanly back to the committed theme. Clicking a theme option—or pressing `Enter` on the highlighted item—commits the selection to `localStorage` (`seriph-theme:v1`), triggers a `10ms` haptic pulse on supported devices, and closes the popover.

To sign out, a signed-in owner clicks their `UserAvatar` button at the far right of the status strip, sees their display name or email above a single `Sign out` button, and clicks `Sign out`. All per-account memory and IndexedDB caches clear immediately and the workspace returns to the public landing page or signed-out gate.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> idle : page painted with stored or default theme
    idle --> themeOpen : click theme trigger (preview initialized)
    idle --> profileOpen : click avatar trigger (signed in)
    themeOpen --> themePreviewing : hover option or ArrowUp / ArrowDown
    themePreviewing --> themeOpen : pointer moves off or settles on option
    themePreviewing --> idle : Escape or click outside (reverts to committed theme)
    themeOpen --> idle : Escape or click outside (reverts to committed theme)
    themePreviewing --> idle : click option or press Enter (commits to localStorage)
    themeOpen --> idle : click option or press Enter (commits to localStorage)
    profileOpen --> idle : Escape, click outside, or click trigger
    profileOpen --> signingOut : click Sign out
    signingOut --> [*] : clears per-user caches and leaves signed-in workspace
```

### Arrive

Before first paint, an inline script in `app/layout.tsx` reads `localStorage` key `seriph-theme:v1` (falling back to legacy `theme`, then `ink`) and sets `data-theme` on `<html>` so the chosen press appears without a flash of default `Ink`. Inside signed-in routes, `AppStatusStrip` renders along the bottom of the shell (`min-h-12` / `48px` on mobile, `40px` on `sm+`) with a horizontal scroll wrapper (`data-status-metrics`) on the left and full-height ink-divided utility cells on the right:

- On `/` ([shelf](../glossary.md#shelf)): left metrics show `Families`, `Styles`, and—on `sm+` screens—`Recent` (or `-` while loading).
- On `/family/[familyId]`: left metrics show `Styles`, `Kind` (`Variable` or `Static`), and—on `sm+` screens—`Class`, `Foundry`, `Glyphs`, and `Mood`.
- On `/search`: the left metric area is blank.

On the right side of the status strip sit `UploadTray` (when active), `Import` (collapsing to icon-only below `640px`), `ThemeSwitcher` (collapsing to swatch-only below `640px`), and `ProfileMenu`. `UserAvatar` displays the user's `photoURL` or, when absent or broken, a single uppercase initial from `user.displayName || user.email || 'U'`.

### Leave untouched

Leaving a route without opening either menu preserves the active `data-theme` in `localStorage` and leaves the user session intact. Scrolling the shelf or family canvas never scrolls the status strip out of view because the signed-in shell locks to `100dvh` with internal scroll regions.

### Begin acting

- **Theme switcher:** Clicking `ThemeSwitcherTrigger` (or pressing `Enter`/`Space` while focused on it) opens `ThemeSwitcherPanel` (`w-56` / `224px` wide, `max-h-72` scrollable `Listbox`, `align="end"`, `sideOffset={10}`), defaulting to `side="top"` in `AppStatusStrip` and `side="bottom"` in `NavBar`, and enters preview mode (`data-theme-preview="true"`).
- **Profile menu:** Clicking the `28×28px` (`w-7 h-7`) `UserAvatar` trigger (`aria-label="Account menu for <label>"`) opens a `192px`-wide (`w-48`) `@ui-sdk/react/menu` popup (`side="top"`, `align="end"`, `sideOffset={10}`, `modal={false}`) displaying a muted header (`user.displayName || user.email || 'Account'`) and the `Sign out` menu item.

### While acting

- **Navigating options in `ThemeSwitcherPanel`:**
  - `Listbox` runs with `activation="manual"` and `virtualFocus`.
  - Hovering an item or moving highlight with `ArrowUp` / `ArrowDown` fires `onHighlight`, calling `previewTheme(next)` so `<html>` updates `data-theme` and cross-fades tokens over `200ms` (`0ms` under `prefers-reduced-motion: reduce`) without touching `localStorage`.
  - Each `ListboxItem` displays its own pinned `ThemeSwatch` (`size="chip"`, `14px` split circle), uppercase theme label, and a `Check` indicator on the committed theme.
  - Highlighted rows invert cleanly via `data-[highlighted]:bg-[var(--ink)] data-[highlighted]:text-[var(--paper)]`.
- **Profile menu:** Only `Sign out` is interactive inside the popup; hovering or highlighting uses `.hover:ink-bg`.

### Finish

- **Committing a theme:** Clicking a `ListboxItem` or pressing `Enter` fires `onValueChange`, calls `setTheme(next)` (painting `data-theme` with `data-theme-preview="false"`, writing `localStorage` key `seriph-theme:v1`, removing any legacy `theme` key, and dispatching `seriph-theme-change`), vibrates `10ms` if supported, and closes the popover.
- **Cancelling a theme preview:** Pressing `Escape`, clicking outside the popover, or clicking the trigger again calls `onOpenChange(false)` and `clearPreviewTheme(theme)`, immediately reverting `<html>` back to the committed `theme` without changing `localStorage`.
- **Signing out:** Clicking `Sign out` closes the menu, synchronously clears all per-user in-memory caches (`familyDetailNegativeCache`, `familyCache`, `familyPreviewCache`, `searchIndexCache`, `shelfFamilyCache`) and asynchronously clears per-user IndexedDB snapshots (`clearAccountSnapshots`), and calls Firebase `signOut()`. The route immediately exits the signed-in shell to the landing page or signed-out route gate.

## Modifiers

| Modifier | Set at arrival | Changed while acting |
| --- | --- | --- |
| Account state (signed out / signed in) | Signed out renders `ThemeSwitcher` (`side="bottom"`) in top `NavBar` and hides `ProfileMenu` and `AppStatusStrip`; signed in renders `AppStatusStrip` with `ThemeSwitcher` (`side="top"`) and `ProfileMenu` at the bottom. | Signing out closes `ProfileMenu` and unmounts `AppStatusStrip` immediately. |
| Stored theme (`seriph-theme:v1`) | Reads `seriph-theme:v1` (or legacy `theme`, fallback `ink`) before first paint. | Committing writes `seriph-theme:v1` and clears legacy `theme`. Previews never write to `localStorage`. |
| Reduced motion (`prefers-reduced-motion`) | Disables trigger hover/tap/wiggle springs and sets `--theme-duration: 0ms` and `transition: none` on popovers/menus. | Theme previews and commits swap colors instantaneously without interpolation. |
| Viewport & placement | Below `640px` (`< sm`) in `AppStatusStrip`, `Import` collapses to icon-only, `ThemeSwitcherTrigger` collapses to swatch-only, and `Recent` (on `/`) or items 3–6 (on `/family/[familyId]`) hide so remaining metrics fit cleanly beside uniform full-height ink dividers. | Resizing across `640px` toggles text labels cleanly; `NavBar` uses `side="bottom"` and `AppStatusStrip` uses `side="top"`. |
| Keyboard shortcuts | `Tab` reaches `ThemeSwitcherTrigger` and `ProfileMenu` trigger (both styled with `.theme-focus-ring`). | Inside `ThemeSwitcherPanel`: `ArrowUp` / `ArrowDown` preview options; `Enter` commits; `Escape` closes and reverts preview. Inside `ProfileMenu`: `ArrowUp` / `ArrowDown` / `Enter` / `Escape` navigate and close without signing out. |

## Cancel and interrupt

| Event | Before acting | While acting |
| --- | --- | --- |
| Escape | No effect. | Closes `ProfileMenu` cleanly without signing out. Closes `ThemeSwitcher` popover and **reverts `<html>` back to the committed theme**. |
| Browser back or forward | Navigates while preserving active theme in `localStorage` and session state. | Navigates away cleanly; unmounts public/workspace popovers if switching shells or closes/leaves non-modal menus across route changes. |
| Reload | Reloads page with stored `data-theme` painted before hydration. | Discards open menu/popover; because previews never write to `localStorage`, the committed theme reloads. |
| Tab or window closed | Closes cleanly. | Closes cleanly; un-committed theme preview is discarded. |
| Navigation away via in-app link | Preserves stored theme; status strip left metrics update to the destination route. | Clicking outside a popover/menu closes it cleanly and reverts any active theme preview. |
| Network lost mid-request | No effect on theme switching (purely local). | Theme switching still succeeds offline. Clicking `Sign out` clears local caches immediately; Firebase `signOut()` clears local auth state without requiring network confirmation. |
| Request fails or times out | No effect. | `localStorage` errors during `setTheme` are caught silently so DOM `data-theme` still updates for the current session. IndexedDB snapshot cleanup failures during `signOut` log to console and still complete Firebase sign-out. |
| Session expires | If auth state drops, `AppFrame` exits the signed-in shell and hides `ProfileMenu` and `AppStatusStrip`. | An open `ProfileMenu` unmounts immediately when `user` becomes `null`. |
| Same library changed in another tab | Theme changes saved in another tab sync live via the `storage` event and repaint `data-theme`. Sign-out in another tab signs this tab out too. | External theme changes update `ThemeProvider` via `storage` event (`committedValue` updates live). |
| Window loses focus | No effect. | Non-modal (`modal={false}`) menus/popovers remain open until dismissed by outside click or `Escape` (reverting theme preview on close). |

## Interactions with other systems

**Permissions and auth.** Theme selection is client-only and available identically to logged-out visitors and signed-in owners. `ProfileMenu` and `AppStatusStrip` are strictly gated on an authenticated Firebase user, and `Sign out` is the sole auth-clearing trigger in the app (see [Authentication and gates](../foundations/auth-and-gates.md)).

**URL and navigation state.** Neither the active theme press nor menu open states are stored in the URL. Status strip left-side metrics derive solely from the active route (`/`, `/search`, `/family/[familyId]`) and loaded family/shelf state.

**Cache and offline.** Theme preference persists in `localStorage` (`seriph-theme:v1`) across reloads and offline sessions. Signing out via `ProfileMenu` purges all per-user family, preview, search-index, and shelf-page caches (memory and IndexedDB) before clearing Firebase Auth.

**Undo and destructive actions.** Signing out is immediately reversible by signing back in at `/login`, though it clears local cached library snapshots (rebuilt from the server on next sign-in). Theme switching has explicit cancel via `Escape` or outside click before commit.

**Notifications and status.** No toast or alert banners are emitted by theme changes or sign-out. `AppStatusStrip` itself acts as the global metric and status footer (`aria-label="App status"`), hosting `UploadTray` beside the right-aligned utility buttons.

**Theming and visual tokens.** `ThemeProvider` drives all 21 presses (`Ink`, `Noir`, `Sunset`, `Ocean`, `Moss`, `Volt`, `Lilac`, `Copper`, `Rose`, `Shake`, `Bodega`, `Sanctuary`, `Baguette`, `Cathedral`, `Phosphor`, `Slate`, `Flare`, `Abyss`, `Grove`, `Acid`, `Orchid`) via `[data-theme]` CSS variable blocks in `styles/themes*.css` and `@property` transitions in `styles/theme-transitions.css`. Each `ThemeSwatch` pins its own local `data-theme` so chips display their true paper/ink split regardless of the active page theme.

**Accessibility and keyboard.** `ThemeSwitcher` uses `@ui-sdk/react/popover` + `@ui-sdk/react/listbox` (`activation="manual"`, `virtualFocus`, `aria-label="Theme"`, `aria-label="Theme <label>"` on the trigger, and `.theme-focus-ring` focus indicators). `ProfileMenu` uses `@ui-sdk/react/menu` + `@ui-sdk/react/avatar` (`UserAvatar` with `name || email || 'U'` initial fallback and `aria-label="Account menu for <label>"`).

**Performance and responsiveness.** Theme transitions animate CSS custom properties on `<html>` (`--paper`, `--ink`, `--surface`, `--surface-muted`, `--on-surface`, `--muted`, `--shadow`, `--overlay`, `--focus`, `--success`, `--danger`, `--warning`, `--info`) rather than per-node properties, and `paintTheme` deduplicates repeated DOM writes during rapid hover/arrow scrubbing.

## Edge cases

- **Fallback initial when both `displayName` and `email` are empty:** `UserAvatar` falls back from `name` to `email` and only uses `'U'` if neither string is populated.
- **Narrow mobile status strip compaction:** Below `640px`, `AppStatusStrip` keeps `Families`/`Styles` (on `/`) and `Styles`/`Kind` (on `/family/[familyId]`) readable by hiding secondary labels (`Import` → icon-only, `ThemeSwitcher` → swatch-only) and placing metrics inside a horizontal `overflow-x-auto` container (`data-status-metrics`) with uniform full-height ink dividers on the right utility cells.
- **Zero-match / transient `/login` frame while signed in:** `NavBar` mounts `ProfileMenu` (whose `MenuContent` specifies `side="top"`), though signed-in users on `/login` immediately redirect back to `/`.

## Open questions and verification

- Confirm live `Sign out` end-to-end (clearing per-user caches and returning to `/` landing page) in a disposable browser session without disrupting the active test account.
- Confirm `ThemeSwitcher` (`side="bottom"`) opening below `NavBar` on signed-out `/` and `/login`.

Verified against seriph branch `fix/seriph-audit-overhaul` (base `d58ff3e`).
