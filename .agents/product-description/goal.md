# Goal: complete the Seriph product description

Read `README.md`, `glossary.md`, `foundations/data-model.md`, and `auth/sign-in.md` first. The README defines the purpose, document template, method, structure, and coverage table. Match the pilot's depth, tone, and structure in every feature document.

## Source of truth

Seriph is checked out at `/Users/adi/projects/seriph` on branch `fix/seriph-audit-overhaul` (base `d58ff3e`). Describe the current experience on the Next.js web surface (`app/`, `components/`, `lib/`, `models/`, `styles/`). Backend Cloud Functions internals and CLI repair scripts are out of scope unless their behavior surfaces directly in web UI states.

For each document, inspect:

1. Page entry point and route components under `app/`.
2. State hooks, contexts, and caches under `lib/contexts/`, `lib/hooks/`, `lib/cache/`, `lib/shelf/`, `lib/search/`, `lib/imports/`.
3. UI components under `components/`.
4. Types and thresholds under `models/` and `styles/`.

Do not describe code. Describe what the user sees and does. Technical detail goes only in `> Technical note:` block quotes, and only when the mechanism changes what the user would expect.

## Writing rules

- Follow the eight-section template in `README.md` for every feature document. Foundations may drop phases/tables that do not apply, but must state load-bearing rules and defaults clearly.
- Modifiers and cancel/interrupt go in tables, split by phase (`Before acting` / `While acting`). The ten interrupt rows and eight cross-cutting concerns are fixed in `README.md`; never add, drop, or reorder them.
- Use the glossary's words. Add any missing term to `glossary.md` before using it.
- Sentence case for all headings. Direct, concrete language.
- State surprising behavior or suspected bugs plainly in the body and in "Open questions and verification".
- Cross-reference foundations with relative links instead of repeating thresholds or rules.
- Every document ends with `## Open questions and verification` and `Verified against seriph branch \`fix/seriph-audit-overhaul\` (base \`d58ff3e\`)`.
- Include one Mermaid `stateDiagram-v2` per feature document limited to user-visible states.

## Things already established (do not re-derive, do not contradict)

- **Auth model (`foundations/auth-and-gates.md`):** Firebase email/password only; private catalogue (`/` shelf, `/search`, `/family/[familyId]`) requires signed-in owner + Bearer token to `/api/v1/**`; public CDN (`/s/**`, `/d/**`, `/css2` on `seriph.web.app`) stays public; sign-out clears all per-user memory and IndexedDB caches.
- **Canonical data (`foundations/data-model.md`):** Families hold `faces[]`, coarse `classification` (`Serif`, `Sans Serif`, `Monospace`, `Display`, `Handwriting`, `Symbol & Other`), `styleCount`, `isVariable` (non-empty axes), optional `enrichment`, and `coverFace`. Merges create hidden aliases and have a timed undo window; hard deletion permanently removes family docs and storage assets.
- **Shell & scroll (`foundations/navigation-and-shell.md`):** Signed-in routes use `h-dvh` `AppShell` with internal scrollers (`data-shelf-scroll-root` on `/`). Shelf scroll restoration uses `sessionStorage` key `seriphShelfScroll_v2_<uid>` (anchor family + offset, 32px tolerance). Both Shelf (`?letter=`, `?class=`, `?variable=`, `?mood=`, `?sort=`) and Search (`?q=`, `?classification=`, `?mood=`, `?styles=`, `?variable=`, `?sort=`) persist browsing state in URL query parameters.
- **Design system & theming (`foundations/theming-and-chrome.md`):** `@ui-sdk/react` (`0.1.0-beta.25`) is the sole UI primitive layer, styled via `styles/ui-sdk-theme.css` and 21 Seriph themes in `localStorage` under `seriph-theme:v1` (fallback `theme`); `--muted` and `--control-track` are 16% `--ink`; `--focus` is `var(--ink)`; cards use `.seriph-card-hover`; candidate font names render in their own face when a preview CDN URL exists; global notifications use `ToastRegion`.
- **Auth pilot (`auth/sign-in.md`):** `/login` starts in `sign-in`, supports `create-account` and `reset-password` (8+ char password), clears errors on mode switch, and replaces history with `/` on sign-in.
