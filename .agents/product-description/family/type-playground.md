# Type playground

## Summary

The type playground is the live interactive specimen editor and typography control panel for testing a [family](../glossary.md#family)'s styles, spacing, leading, and [variable font](../glossary.md#variable-font) axes. It lives inside [family detail and use](family-detail-and-use.md) at `/family/[familyId]` immediately below `FamilyHeader` (replaced by a static `ABC` placeholder and skeleton controls while only the [preview cache](../glossary.md#preview-cache) is loaded) and is reached directly on page load, jumped to via `Test in text` in the compact header, or activated by clicking any `StyleCard` below. The active workspace displays a top toolbar (`Font style` `@ui-sdk/react/select` dropdown with face count, `Reset`, and `Copy CSS`), a full-width CSS-grid auto-growing editable specimen box over a striped tint panel, and a bordered two-column slider grid (`Font size`, `Letter spacing` with `em`/`px` segmented toggle, `Line height` with `%`/`px` segmented toggle, plus one slider per variable axis on variable faces). It is not available while logged out, as `/family/[familyId]` requires an authenticated owner.

## The simple case

When a family loads, the playground automatically picks the default [face](../glossary.md#face)—preferring variable faces over static faces, non-italic over italic, and the weight closest to `400` (`Regular`)—and fills the specimen box with `Type here to test <Family Name>. The quick brown fox jumps over the lazy dog.` at `80px`, `0em` letter spacing, `100%` line height, and default axis values.

The user clicks inside the specimen box and edits the text directly; the CSS grid container grows and shrinks vertically as lines wrap. To compare weights or masters, they open the `Font style` dropdown (or click a `StyleCard` lower on the page) to swap faces, which also updates `UseFontPanel`'s WOFF2 and `Download original` target below. They drag any `@ui-sdk/react/slider` thumb or edit its `@ui-sdk/react/number-input` readout, flip `em`/`px` or `%`/`px` `@ui-sdk/react/segmented-control` unit toggles (keeping spacing or leading visually equivalent), click `Copy CSS` to copy the active declarations with a confirmation [toast](../glossary.md#toast) in `SeriphToastRegion`, or click `Reset` to return the active face to its defaults.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading : /family/[familyId] in preview or loading
    loading --> ready : full family detail loads (default face selected)
    ready --> editingText : type or edit in specimen box
    editingText --> ready : blur or idle
    ready --> draggingSlider : pointer down on slider thumb or track
    draggingSlider --> ready : pointer up or cancel
    ready --> editingNumber : focus NumberInputControl
    editingNumber --> ready : Enter, blur (commits bounded value), or clear (preserves valid state)
    ready --> switchingFace : pick face in Font style select or click StyleCard
    switchingFace --> ready : face swaps (restores that face's saved state)
    ready --> ready : click Copy CSS (copies declarations and shows toast)
    ready --> [*] : navigate away or reload
```

### Arrive

- While `/family/[familyId]` is loading or showing only preview data, the playground is not mounted (`SkeletonTester` holds its space).
- Once full `family.fonts` arrive, duplicate face IDs are removed and `selectDefaultFace` chooses the initial face: variable faces take precedence over static faces, non-italic faces beat italic ones (`+10,000` penalty), and proximity to weight `400` decides ties (with a `-1` tiebreaker if `subfamily` matches `/regular/i`).
- Each face initializes with `Type here to test <Family Name>. The quick brown fox jumps over the lazy dog.`, `80px` size, `0em` tracking, `100%` line height, and every variable axis set to `axis.defaultValue`.

> Technical note: Variable faces register a dedicated `@font-face` named `VFPlayground_<Family>_<Subfamily>_<Id>` with `font-weight: 1 1000` (and both `normal` and `italic` styles when `ital` or `slnt` axes exist), while static faces register `SeriphPlayground_<Family>_<Id>` pinned to that face's CDN URL, weight, and posture so weights never cross-match another cut in the family.

### Leave untouched

Leaving `/family/[familyId]` or reloading discards nothing on the server and modifies no library records. Nothing is persisted across page loads.

### Begin acting

- Clicking `Test in text` in the compact header (or clicking a `StyleCard`) smoothly scrolls `#type-playground` into view and focuses the `<textarea>`.
- Clicking or tabbing into the specimen `<textarea>` begins live text editing (`spellCheck={false}`, `dir="ltr"`, `unicodeBidi="plaintext"`).
- Opening the `Font style` `@ui-sdk/react/select` trigger (`aria-label="Font style"`, showing the active face label and total face count) reveals a scrollable popup listing variable faces first, then static faces sorted by ascending weight and subfamily name.
- Pressing a pointer down on a `@ui-sdk/react/slider` track or thumb (`Slider`), focusing a slider thumb and pressing arrow/`PageUp`/`PageDown`/`Home`/`End` keys, clicking a `@ui-sdk/react/segmented-control` unit toggle (`em`/`px` or `%`/`px`), or focusing a `@ui-sdk/react/number-input` field (`NumberInputControl`) begins live typography adjustment.

### While acting

- **Specimen editing (`TypePlaygroundEditor`):** A CSS Grid (`grid`) layers an invisible mirror `<div>` (`aria-hidden="true"`, `whitespace-pre-wrap break-words`) and the `<textarea>` in the same cell (`col-start-1 row-start-1`) with identical typography rules (`min-h-[12rem] md:min-h-[16rem]`). The box auto-grows and shrinks purely in CSS as text wraps or `fontSize` / `lineHeight` changes, without a JavaScript height effect overriding manual vertical resizing (`resize-y`).
- **Sliders & numeric inputs (`components/ui/Slider.tsx`):**
  - Each control pairs `@ui-sdk/react/slider` (`thumbAlignment="edge"`, wrapped in `@ui-sdk/react/field`) with `@ui-sdk/react/number-input`. Dragging the thumb sets `data-dragging` (inverting the thumb fill from `--paper` to `--ink`) and updates the specimen continuously.
  - `NumberInput` formats decimals according to `step`: `fractionDigits = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3` with `useGrouping: false`. As a result, `0.005em` letter-spacing renders at exact 3-decimal precision (`0.005`) matching `aria-valuetext` and `Copy CSS`.
  - Both `onValueChange` and `onValueCommit` update state only when `next !== null && Number.isFinite(next)`, so clearing the field does not snap the slider to `0` or `min`; on blur, `@ui-sdk/react/number-input` clamps/restores valid bounded values cleanly.
- **Slider bounds and steps:**
  - `Font size`: `12`–`200` `px`, step `1` (clamped via `clampFontSize`).
  - `Letter spacing`: `-0.2`–`0.5` `em` (step `0.005`) or `-20`–`40` `px` (step `0.5`). Switching units via `TypePlaygroundUnitToggle` (`SegmentedControl`, `size="xs"`) converts `value * fontSize` (`em → px`) or `value / fontSize` (`px → em`), snapped to step and clamped.
  - `Line height`: `80`–`300` `%` (step `1`) or `12`–`200` `px` (step `1`). Switching units converts `(value / 100) * fontSize` (`% → px`) or `(value / fontSize) * 100` (`px → %`), snapped to step and clamped.
  - Variable axes: `Slider` labeled `<Axis name> (<tag>)`, spanning `axis.minValue` to `axis.maxValue` with step `1` when `tag === 'wght'` or `(max - min) > 100`, otherwise `(max - min) / 100`.
- **Dynamic weight and italic posture:** For variable faces, `font-weight` on the specimen uses `Math.round(axisValues.wght ?? face.weight)`, and `font-style` switches to `italic` whenever an `ital` axis is `>= 0.5` or the face itself is italic.
- **Per-face state memory:** Switching to another face in `Font style` (or clicking a `StyleCard`) preserves the previous face's text, sliders, unit modes, and axis values in memory for the current visit; switching back restores them.

### Finish

- **Commit numeric input:** Blurring or pressing `Enter` in a slider's `NumberInputControl` commits finite values clamped to `[min, max]` and updates the specimen. Clearing or entering non-numeric text preserves the last valid committed state rather than snapping to `0`.
- **Reset:** Clicking `Reset` restores **only the currently active face** to default text (`Type here to test <Family Name>...`), `80px`, `0em`, `100%`, and default axis values.
- **Copy CSS:** Clicking `Copy CSS` writes `font-family` (quoted family name), `font-weight`, `font-style`, `font-size`, `letter-spacing`, `line-height`, and `font-variation-settings` (if variable axes exist) via `copyTextWithFallback` (`navigator.clipboard.writeText` with a hidden `<textarea>` + `document.execCommand('copy')` fallback) and fires `toast.success('Copied CSS')` or `toast.error('Could not copy CSS')` in `SeriphToastRegion`.

## Modifiers

| Modifier | Set at arrival | Changed while acting |
| --- | --- | --- |
| Family faces (static vs. variable) | Variable faces sort first in `Font style` and mount extra `<Axis name> (<tag>)` sliders; static faces show no axis sliders. | Switching between a variable and static face dynamically adds or removes axis sliders and swaps the `@font-face` registration mode. |
| Active face selection | Initialized by `selectDefaultFace`; synced with `UseFontPanel` and `StyleCard` via `FamilyDetailContext`. | Picking a face in `Font style` or clicking a `StyleCard` updates the specimen, restores that face's per-session state, and updates `UseFontPanel`'s WOFF2/download face. |
| Unit modes (`em`/`px`, `%`/`px`) | Starts in `em` (`0em`) for letter spacing and `%` (`100%`) for line height. | Toggling converts the current value using active `fontSize` and snaps/clamps to the target unit's range. |
| Theme & viewport | Control grid is 1 column on mobile, 2 columns at `md+`; dropdown trigger spans full row on narrow screens (`sm:max-w-md`). | Changing theme repaints slider tracks, thumbs, focus rings, segmented indicator, and striped backdrop immediately. |
| Keyboard shortcuts | `Tab` moves through `Font style` trigger, `Reset`, `Copy CSS`, specimen `<textarea>`, unit segmented controls, numeric inputs, and slider thumbs. | `@ui-sdk/react/slider` thumbs support arrow keys, `PageUp`/`PageDown`, `Home`, and `End`; `@ui-sdk/react/segmented-control` supports arrow keys; `@ui-sdk/react/select` supports arrow keys, typeahead, `Enter`, and `Escape`. |

## Cancel and interrupt

| Event | Before acting | While acting |
| --- | --- | --- |
| Escape | Closes the `Font style` select popup if open (keeping current face). | Does not reset slider values, specimen edits, or toast notifications; inside `Font style` popup, closes the menu and restores focus to the trigger. |
| Browser back or forward | Navigates away cleanly. | Discards all unsaved specimen text, slider tweaks, and per-face playground state. |
| Reload | Reloads `/family/[familyId]` and re-selects the default face. | Loses all typed text, active face selection, unit modes, and axis values (ephemeral React state). |
| Tab or window closed | Closes cleanly. | Discards all playground edits cleanly with no `beforeunload` prompt. |
| Navigation away via in-app link | Clicking `Seriph` logo or a pairing chip navigates cleanly. | Unmounts playground, removes its injected `@font-face` `<style>` tags, and drops all per-face edits. |
| Network lost mid-request | If the selected face's WOFF2 has not yet been fetched from `seriph.web.app`, specimen renders in fallback font until reachable. | Controls, text editing, and `Copy CSS` continue working offline for already-loaded faces; switching to an uncached face falls back to system font. |
| Request fails or times out | Not applicable once full family has loaded (playground does not make API calls). | If `navigator.clipboard` and `execCommand` both fail on `Copy CSS`, `SeriphToastRegion` displays `Could not copy CSS`. |
| Session expires | Already-loaded playground keeps running because `seriph.web.app` WOFF2 URLs are public. | No effect until leaving `/family/[familyId]` or triggering an API reload (`Add style`). |
| Same library changed in another tab | No live sync; playground continues using loaded `family.fonts`. | If an import completes in the same tab via `Add style`, `reconcilePlaygroundState` preserves existing per-face edits for surviving face IDs while adding defaults for new faces. |
| Window loses focus | Closes `Font style` popup if open; active pointer capture releases on `pointercancel`. | Mid-drag pointer capture continues until pointer release or cancel; `Copy CSS` falls back to temporary textarea if Clipboard API requires focus. |

## Interactions with other systems

**Permissions and auth.** Rendered only inside authenticated `/family/[familyId]`. No playground edits are saved to Firestore or sent to `/api/v1/**`.

**URL and navigation state.** Selected face, specimen text, unit modes, and slider values are stored strictly in component state—never in URL query parameters or `localStorage`/`sessionStorage`.

**Cache and offline.** Uses the family detail already loaded by [Family detail and use](family-detail-and-use.md) and dynamically injects/cleans up per-face `<style>` tags in `<head>` while mounted.

**Undo and destructive actions.** `Reset` immediately resets the active face's text and sliders with no confirmation or undo step; other faces' saved session edits remain intact.

**Notifications and status.** `Copy CSS` reports success (`Copied CSS`) or failure (`Could not copy CSS`) through `@ui-sdk/react/toast` in `SeriphToastRegion`.

**Theming and visual tokens.** Styled with `--paper`, `--ink`, `--radius`, `.rule`, `.theme-focus-ring`, `.cover-stripe`, `@ui-sdk/react/select`, `@ui-sdk/react/segmented-control` (`SegmentedControl`), `@ui-sdk/react/slider`, and `@ui-sdk/react/number-input`.

**Accessibility and keyboard.** `TypePlaygroundStyleSelect` uses `@ui-sdk/react/select` with `aria-label="Font style"`. `TypePlaygroundUnitToggle` uses `@ui-sdk/react/segmented-control` with `.theme-focus-ring` and keyboard navigation. `Slider` pairs `@ui-sdk/react/field` (`FieldLabel` `sr-only`), `@ui-sdk/react/slider` (`SliderThumb` with `aria-label` and `format` for `aria-valuetext`), and `@ui-sdk/react/number-input` (`<label htmlFor>` + `aria-label="<label> value"`). `TypePlaygroundActions` renders `Button` (`size="compact"`) controls and delegates copy feedback to `SeriphToastRegion`'s accessible toast live region.

**Performance and responsiveness.** Registers only the active face's dedicated `@font-face` (`useVariableFontFace` or `buildPlaygroundFaceRegistration`) alongside the family's base rules, and cleans up `<style>` elements via ref-counting on face switch or unmount. Specimen auto-growth runs purely in CSS Grid without JS layout thrashing on keystrokes.

## Edge cases

- **Unit toggle conversion clamps high line-height:** Switching `Line height` from `300%` (at `80px` font size = `240px`) to `px` mode clamps to the `200px` maximum, losing `40px` when toggling back to `%`.
- **Copy CSS outputs raw `familyName` and no `@font-face`:** `Copy CSS` emits `font-family: "<Family Name>";` and declarations without an `@font-face` block or `<link>` tag (unlike `UseFontPanel`).
- **Duplicate face label disambiguation:** When multiple faces share subfamily and weight, `Font style` appends PostScript name (or filename stem) and, if still tied, the internal face ID.
- **Line-height decimal precision vs. `step: 1`:** Both `%` and `px` line-height ranges use `step: 1`, so values remain integers across unit conversions.

## Open questions and verification

- Verify in the running browser that clearing a slider's `NumberInput` and blurring restores a valid bounded value without snapping to `0` or `min`, and that `0.005em` letter-spacing renders with 3 decimal places in both the input and `Copy CSS`.
- Confirm in the running browser whether switching between static faces produces any brief flash of fallback glyphs before `SeriphPlayground_*` WOFF2 caching completes.

Verified against seriph branch `fix/seriph-audit-overhaul` (base `d58ff3e`).
