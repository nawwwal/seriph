# Open issues and verification status

All previously audited UI, accessibility, search, and ingestion defects on `fix/seriph-audit-overhaul` have been resolved. This file tracks only currently open operational/deployment items and remaining manual edge-case checks.

## Open items

| Item | Area | Status | Notes |
| --- | --- | --- | --- |
| Vercel web deployment | web / release | pending deploy | Cloud Functions (`ingestFontsFastHttp`, enrichment, `searchFontsHttpUs`) and `NEXT_PUBLIC_FAST_INGEST_URL` env are live; deploy web branch to Vercel to activate client changes in production. |
| Observability Plus for route metrics | tooling / vercel | blocked | Team `whimsies` lacks Observability Plus route-level probes needed for full metric-backed `/vercel-optimize` ranking. |
| Signed-out `/login` & password reset live pass | auth | unverified live | Account creation, password reset email, and gated redirects match code inspection; run live manual check after deploy. |
| Cross-tab concurrent shelf mutation & offline drop | shelf / import | unverified live | Requires two-tab / offline manual browser testing against live auth state. |

## Closed items

See [`verification/README.md`](verification/README.md) for current automated gates (`15` tests, lint, typecheck, production build) and live `http://localhost:3000` browser verification results.
