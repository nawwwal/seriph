# Seriph product description

A written description of the user experience of Seriph: what the user sees, what they can do, and exactly what happens when they do it.

## Purpose

Seriph is, from the user's point of view, a large state chart. The user moves through it with pointer clicks, right-clicks, drag-and-drop, keyboard input, URL navigation, and slider drags. Most of that behavior is defined implicitly across hooks, route components, local caches, and API routes. There is no single place that says, in plain language, "when the user does X, this is what happens, and this is what happens if they do Y halfway through."

This directory is that place. It describes the full experience a user has on the Seriph Next.js web application (`http://localhost:3000` / `https://seriph.naw.al`) for both logged-out visitors and signed-in library owners, in the default configuration with nothing customized.

The documents are for people who need to understand, audit, simplify, or change the product: designers, engineers, writers, and testers. They are written from the outside in. They describe the experience, not the implementation.

### What this is not

- Not API documentation. Route schemas live at [`../openapi/seriph-api.yaml`](../openapi/seriph-api.yaml).
- Not organized by package. Modules, hooks, and contexts are not described separately; a single behavior is described once, wherever the user encounters it.
- Not a technical design document. Where a technical detail is critical to understanding the experience, it appears in a block quote labeled `Technical note:` and nowhere else.

## Conventions

- Describe the experience, not the code. "The form stays disabled until the server answers", not "the mutation sets `pending`".
- Technical detail goes in block quotes, prefixed with `Technical note:`. Use it only when the mechanism changes what the user would expect.
- Use sentence case for headings.
- Name the vocabulary consistently. The [glossary](glossary.md) is the source of truth for terms like *family*, *face*, *shelf*, *search workspace*, *typeahead*, *import batch*, and *theme press*.
- Every document ends with open verification questions and the branch/commit it was verified against (`fix/seriph-audit-overhaul`, base `d58ff3e`).
- When a behavior is surprising or looks defective, say so plainly in the body and in "Open questions and verification".

## The work to be done

Each document describes one feature in full, including its edge cases and its interactions with other features.

### Document template

Every feature document follows the same eight-section skeleton:

1. **Summary.** One paragraph describing the feature abstractly, followed by where it lives, how it is reached, what signals it is active, and whether it is available while logged out.
2. **The simple case.** The common path in prose.
3. **The interaction, event by event.** The five phases of a page or interaction lifecycle: **Arrive**; **Leave untouched**; **Begin acting**; **While acting**; **Finish**. Includes a Mermaid `stateDiagram-v2` of the states the user passes through.
4. **Modifiers.** A table of the variant axis (account state, filter and URL state, viewport and theme, keyboard shortcuts), split into "Set at arrival" and "Changed while acting".
5. **Cancel and interrupt.** The same fixed checklist in every document, split into "Before acting" and "While acting":
   - Escape
   - Browser back or forward
   - Reload
   - Tab or window closed
   - Navigation away via in-app link
   - Network lost mid-request
   - Request fails or times out
   - Session expires
   - Same library changed in another tab
   - Window loses focus
6. **Interactions with other systems.** Cross-cutting concerns in fixed order: Permissions and auth; URL and navigation state; Cache and offline; Undo and destructive actions; Notifications and status; Theming and visual tokens; Accessibility and keyboard; Performance and responsiveness.
7. **Edge cases.** Anything a user could notice that is not covered above.
8. **Open questions and verification.** Items not confirmed in the running product, suspected defects, and the source commit footer.

### Method

1. Read the relevant route, hooks, state helpers, and UI components in Seriph.
2. Draft the feature document from the outside in.
3. Verify ambiguous behaviors against the running product (`http://localhost:3000`) and record checklists in `verification/`.
4. Track any open edge cases or manual verification checks cleanly in `bug-triage.md` and `verification/`.

### Verification

Drafting reads the code; verification watches the product. The `verification/` directory holds one checklist per cluster of documents, each item a single observable claim with setup, steps, expected result, a priority (`P1`/`P2`/`P3`), and the device it needs. `bug-triage.md` collects every suspected defect raised across the documents, deduplicated by root cause.

### Order of work

1. **Pilot:** `auth/sign-in.md`.
2. **Foundations:** `foundations/data-model.md`, `foundations/auth-and-gates.md`, `foundations/navigation-and-shell.md`, `foundations/theming-and-chrome.md`.
3. **Feature areas:** `shelf/`, `search/`, `import/`, `family/`, `chrome/`.
4. **Consistency, verification checklists, bug triage, and persona/JTBD/flow synthesis.**

Progress is tracked in the [coverage table](#coverage) below.

### Scope decisions

- **Cloud Functions internals and CLI migration scripts.** Out of scope except where their behavior directly surfaces in web UI states (import batch phases, enrichment results, semantic search refinement, CDN asset URLs).
- **Experimental dev overlays.** `agentation`, `dialkit`, and `react-grab` dev overlays are excluded from the default user-facing surface.
- **Interaction shape.** The unit of interaction is a page or control lifecycle with five phases: **Arrive**, **Leave untouched**, **Begin acting**, **While acting**, **Finish**. The interrupt list and cross-cutting concern order are fixed above.
- **Numbered rules.** Prose documents with stable heading anchors; no numbered requirements.

## Structure

```
README.md                                this file
goal.md                                  standing drafting instructions and established facts
glossary.md                              shared vocabulary
bug-triage.md                            current open issues and manual verification status

verification/
  README.md                              hand-verification protocol
  auth-and-chrome.md                     checklists for auth and global chrome
  shelf-and-search.md                    checklists for shelf browsing, actions, typeahead, and search
  import-and-family.md                   checklists for import/tray, family detail, and type playground

foundations/
  data-model.md                          families, faces, variable axes, enrichment, aliases, deletion
  auth-and-gates.md                      email/password authentication and private route gating
  navigation-and-shell.md                frame, shell layout, header, status strip, scroll restoration
  theming-and-chrome.md                  theme presses, CSS variables, focus rings, scrollbars

auth/
  sign-in.md                             landing CTA, sign-in, account creation, and password reset

shelf/
  browsing-and-filtering.md              catalog grid, alphabet rail, shelf filters, sort, pagination
  selecting-merging-deleting.md          context menu, multi-select bar, duplicate suggestions, merge, delete

search/
  header-typeahead.md                    inline header and navbar search preview dropdowns
  search-workspace.md                    full /search workspace, facets, sort, local + semantic refinement

import/
  uploading-and-tray.md                  global drag-drop, import modal, fast + durable upload tray

family/
  family-detail-and-use.md               family hero, insights, CSS/WOFF2 copy, styles grid, glyph map, delete
  type-playground.md                     live specimen editor, style picker, sliders, unit toggles, CSS copy

chrome/
  theme-and-account.md                   theme switcher popover, profile menu, and status strip
```

## Coverage

Status is one of `not started`, `drafted`, or `current`.

| Document | Status |
| --- | --- |
| glossary.md | current |
| bug-triage.md | current |
| verification/ (3 checklists) | current |
| foundations/data-model.md | current |
| foundations/auth-and-gates.md | current |
| foundations/navigation-and-shell.md | current |
| foundations/theming-and-chrome.md | current |
| auth/sign-in.md | current |
| shelf/browsing-and-filtering.md | current |
| shelf/selecting-merging-deleting.md | current |
| search/header-typeahead.md | current |
| search/search-workspace.md | current |
| import/uploading-and-tray.md | current |
| family/family-detail-and-use.md | current |
| family/type-playground.md | current |
| chrome/theme-and-account.md | current |

## Reference

The source of truth is `/Users/adi/projects/seriph` on branch `fix/seriph-audit-overhaul` (base `d58ff3e`). Relevant locations:

- `app/`: Next.js App Router pages (`/`, `/login`, `/search`, `/family/[familyId]`) and `/api/v1/**` handlers.
- `components/`: Surface UI built exclusively on `@ui-sdk/react` under `components/ui/`, grouped by `auth/`, `filters/`, `font/`, `home/`, `import/`, `layout/`, `motion/`, `search/`, `theme/`, `upload/`.
- `lib/`: Contexts (`AuthContext`, `UploadContext`), hooks, local caches (`PersistentSnapshots`, `familyDetailClient`, `familyPageCache`), search ranking, and fast/durable import controllers.
- `models/`: Canonical TypeScript types for families, faces, search items, shelf summaries, and import batches.
- `styles/`: Theme press definitions (`themes*.css`), `@ui-sdk/react` token bridge (`ui-sdk-theme.css`), and utilities (`utilities*.css`).
