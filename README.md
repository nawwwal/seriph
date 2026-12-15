```
   ███████╗███████╗██████╗ ██╗██████╗ ██╗  ██╗
   ██╔════╝██╔════╝██╔══██╗██║██╔══██╗██║  ██║
   ███████╗█████╗  ██████╔╝██║██████╔╝███████║
   ╚════██║██╔══╝  ██╔══██╗██║██╔═══╝ ██╔══██║
   ███████║███████╗██║  ██║██║██║     ██║  ██║
   ╚══════╝╚══════╝╚═╝  ╚═╝╚═╝╚═╝     ╚═╝  ╚═╝
```

# The attic, finally lit.

Somewhere on your drive there is a folder named `fonts-final-v3` (or `Desktop/type`, or a zip you mailed yourself in 2019).

Inside: years of purchases, freebies, foundries, late-night downloads. Outside: silence. You cannot *see* them. So you open Google Fonts again.

**Seriph** turns that pile into a library you can browse, search, and use.

Live: [seriph.naw.al](https://seriph.naw.al) · Font CDN: `https://seriph.web.app`

---

## Before / after

```text
BEFORE                              AFTER
──────                              ─────
~/Downloads/                         SERIPH
  Final Fonts/                         shelf of covers
  fonts-backup-2019.zip                A-Z · mood · classification · sort
  Desktop/type stuff/                  open · test · copy CSS · download
  "new folder (3)"                     find "warm editorial"
  ???                                  Ivar Text · use it
```

---

## What you can do

| You | It |
| --- | --- |
| Upload `.otf`, `.ttf`, `.woff`, `.woff2`, folders, or zips | Families group; WOFF2 & specimens show up right away |
| Browse the shelf | Covers, A–Z rail, classification/variable/mood filters, sorting |
| Open a family | Play with text, weights & variable axes, copy CSS, download zip |
| Search | Instant name typeahead + hybrid MRL semantic search |

---

## A session (imagined)

```text
$ seriph open
  218 families · last drop: Selfie Neue Sharp VF

$ seriph find "warm editorial"
  Ivar Text ........ editorial · warm · reading
  Freight Text Pro .. book · quiet
  Tiempos Text ...... news · sharp

$ seriph use ivar
  css  https://seriph.web.app/css2?family=Ivar+Text
  file https://seriph.web.app/s/.../IvarText-Regular.woff2
  open https://seriph.naw.al/family/...
```

---

## Browse by letter

Same idea as the rail in the app. Letters with matching families stay bright; empty initials dim.

```text
┌───┬───┬───┬───┬───┐
│ A │ B │ C │ D │ e │
├───┼───┼───┼───┼───┤
│ F │ g │ H │ i │ j │
├───┼───┼───┼───┼───┤
│ K │ L │ M │ N │ o │
├───┼───┼───┼───┼───┤
│ P │ q │ R │ S │ T │
├───┼───┼───┼───┼───┤
│ U │ V │ W │ x │ y │
├───┼───┼───┼───┼───┤
│ Z │   │   │   │   │
└───┴───┴───┴───┴───┘
  bright = present    soft = empty shelf
```

---

## Not this

| Not | Seriph |
| --- | --- |
| A font marketplace | Your private library |
| Another free-font dump | Specimens of faces you already paid for or found |
| A tag spreadsheet | Search that understands mood and shape |

---

## Stack

```text
  browser ──► Next.js 16 + @ui-sdk/react ──► Firebase Auth / Firestore / Storage
                 │
                 ▼
          Cloud Functions (nodejs24)
          fast ingest · durable Cloud Tasks · multi-style specimen · Gemini + MRL vectors
                 │
                 ▼
          Hosting CDN: /s  /d  /css2
```

Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, `@ui-sdk/react`, Motion, Vercel.
Firebase Auth, Firestore, Storage; Cloud Functions gen2 (`nodejs24`); Vertex AI / Gemini for multimodal analysis and embeddings.

---

## Run locally

```bash
# Node 24
npm install
cp .env.example .env.local
npm run dev                  # http://localhost:3000
```

| Env | What |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_*` | Client Firebase config |
| `FIREBASE_ADMIN_*`, `FIREBASE_STORAGE_BUCKET` | Server admin access |
| `SEARCH_FUNCTION_URL` | Search Cloud Function URL (`searchFontsHttpUs`) |
| `NEXT_PUBLIC_FAST_INGEST_URL` | Optional fast-ingest Cloud Function URL (`ingestFontsFastHttp`) |
| `UPLOAD_SECRET_TOKEN` | Optional local upload bypass |

Keep secrets out of git.

### Functions

```bash
cd functions && npm install && npm run build
firebase emulators:start --only functions,firestore,storage   # optional
```

---

## Checks

```bash
npm run lint          # lines (<= 150) · secrets · eslint (web) · tsc (functions)
npm run typecheck     # web TypeScript check
npm run build         # Next.js production build
npm test              # web contract tests
npm test --prefix functions   # functions unit & search/ingest tests
```

---

## Documentation

| Doc | What |
| --- | --- |
| [Agent router](.agents/AGENTS.md) | Context map, quick facts, and coding rules |
| [Implementation status](.agents/implementation-status.md) | Current live vs. branch build state |
| [Deployment guide](.agents/deployment.md) | Firebase deploy, Remote Config, IAM, checklists |
| [Product description](.agents/product-description/README.md) | Outside-in UX specification across every feature |
| [API spec](.agents/openapi/seriph-api.yaml) | HTTP API contract |

---

## Repo

| Path | What |
| --- | --- |
| `app/` | Routes and API handlers |
| `components/` | UI components and `@ui-sdk/react` primitives |
| `lib/` | Client and server helpers |
| `functions/` | Fast & durable ingest, enrichment, search, and CDN handlers |
| `models/` | Shared types |
| `.agents/` | Architecture, deployment, product UX spec, and OpenAPI contract |

---

## Contributing

Keep checks and tests green. Update `.env.example` when adding env vars and `functions/package.json` when changing backend dependencies.

---

```text
     Aa   Bb   Cc   Dd   Ee   …
     the shelf is waiting.
```

**Seriph**, your fonts, visible again.
