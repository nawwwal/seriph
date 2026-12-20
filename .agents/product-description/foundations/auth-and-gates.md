# Authentication and gates

How Seriph separates public surfaces from private owner-scoped font libraries.

## Auth model

Seriph uses Firebase email/password authentication. Every catalog record, search index entry, import batch, and family mutation belongs to a single signed-in owner (`uid`).

- **Initial load:** While Firebase resolves the initial auth state, `/` and `/login` render the animated `SERIPH` wave splash (`LoadingSplash`).
- **Signed-out visitor:**
  - `/` renders the public [Landing page](../glossary.md#landing-page) with zero Firestore or `/api/v1` reads.
  - `/login` renders the [Sign in](../auth/sign-in.md) form.
  - `/search` and `/family/[familyId]` render a centered gate card (`Sign in to search your library.` or `Sign in to view this family.`) with a `Sign in` link to `/login`, and skip all data fetches.
- **Signed-in owner:**
  - `/` renders the signed-in shelf workspace (`WelcomeState` if 0 families, `ShelfState` otherwise).
  - `/login` redirects immediately to `/`.
  - `/search` and `/family/[familyId]` load owner-scoped data using a Firebase ID token sent as a Bearer token to `/api/v1/**`.

## Font serving & opt-in sharing vs. private API

Font serving routes on `seriph.web.app` (`/s/**` and `/css2`) are private by default: they require either a verified owner Firebase ID token (`Authorization: Bearer`) or an explicit, revocable, per-family opt-in share token (`?token=<shareToken>` backed by server-only `fontShares/{token}` docs in Firestore). In-app font previews across Shelf, Search, Typeahead, Family Detail, and Type Playground load `/s/**` via authenticated `fetch` + the browser `FontFace` API. Original font downloads (`/d/**`) and all catalog management/import APIs under `/api/v1/**` require a valid owner Firebase ID token.

## Sign-out cleanup

Clicking `Sign out` in the profile menu clears all in-memory and IndexedDB family caches, preview caches, authenticated `FontFace` / binary font caches, shelf page caches, and search index caches for the outgoing user ID before signing out of Firebase Auth.

## Open questions and verification

- Confirm behavior when a Firebase ID token expires mid-session while idle on `/` or `/search`.

Verified against seriph branch `fix/seriph-audit-overhaul` (base `d58ff3e`).
