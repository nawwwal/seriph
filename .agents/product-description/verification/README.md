# Hand verification

These feature documents describe the current codebase on branch `fix/seriph-audit-overhaul` (base `d58ff3e`), including the `@ui-sdk/react` UI overhaul, URL-synced shelf filtering and sorting, unified `SearchTypeahead`, simplified `UploadTray`, and `SeriphToastRegion` feedback. This directory holds the protocol and observable checklists for verifying behavior against the running product (`http://localhost:3000`).

## What is here

| File | Covers |
| --- | --- |
| [auth-and-chrome.md](auth-and-chrome.md) | `auth/sign-in.md`, `chrome/theme-and-account.md` |
| [shelf-and-search.md](shelf-and-search.md) | `shelf/browsing-and-filtering.md`, `shelf/selecting-merging-deleting.md`, `search/header-typeahead.md`, `search/search-workspace.md` |
| [import-and-family.md](import-and-family.md) | `import/uploading-and-tray.md`, `family/family-detail-and-use.md`, `family/type-playground.md` |

Priorities: **P1** is a core flow or key interaction contract; **P2** is an ordinary behavioral claim; **P3** is a visual, copy, or timing detail.

## How to run a pass

1. Start the local server with `npm run dev` and open `http://localhost:3000`.
2. Confirm the active branch and commit with `git rev-parse --abbrev-ref HEAD && git rev-parse --short HEAD`.
3. Work through P1 items first, then P2, then P3.
4. Record `Verified live` or `Unverified manual check` (or `Failed` with exact reproduction steps) in the Result column.
5. Track any remaining open operational or manual verification items in [`bug-triage.md`](../bug-triage.md).

## Devices and conditions

- **desktop / mouse / keyboard:** Chromium desktop viewport (`>= 1280px`), testing pointer clicks, right-clicks, drag-and-drop, and `Tab` / `Escape` / `Enter` / arrow navigation.
- **mobile:** Narrow viewport (`390x844` or `375x812`) checking responsive shell, collapsible filter rail, and status-strip icon compaction below `640px`.
- **offline:** Browser devtools offline toggle during active form submit, search, or upload.

## Automated gates and verification status

- **Automated tests:** `npm test` (`2/2` passed in `scripts/tests/webContracts.test.mjs`) and `npm test --prefix functions` (`13/13` passed across `tests/*/*.test.mjs`).
- **Static & build gates:** `npm run lint` (`lint:lines`, `lint:secrets`, `lint:web`, `lint:functions`), `npm run typecheck`, `npm run build`, and `npm run build --prefix functions`.
- **Live local browser checks:** Verified at `http://localhost:3000` across desktop and mobile viewports; remaining destructive or signed-out-only manual checks are noted in each checklist and [`bug-triage.md`](../bug-triage.md).
