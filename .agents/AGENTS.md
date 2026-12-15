# Seriph

Seriph turns a scattered "attic" of font files into a **visual, semantically
searchable library** — for a human to rediscover and use their own fonts, and
for AI agents to query type by mood and intent in a future phase.

This file is the **router**. The durable project context lives in this `.agents/`
directory. Read the relevant doc before changing its area.

## Context Map

| Doc | Read it when you need... |
| --- | --- |
| [product.md](product.md) | Why Seriph exists, who it is for, primary jobs, product principles, and done criteria. |
| [architecture.md](architecture.md) | Store-first ingestion (fast path + durable pipeline), async enrichment, and data model. |
| [models-and-stack.md](models-and-stack.md) | Multimodal analysis, embeddings, quantized MRL/Firestore vector search, and alternatives. |
| [search-and-agents.md](search-and-agents.md) | Hybrid/semantic/visual search, RRF scoring, and future MCP access for agents. |
| [frontend-ux.md](frontend-ux.md) | Front-end surface map, `@ui-sdk/react` primitives, theming/tokens, nav/header search, and interactions. Read before any UI change. |
| [ingestion-at-scale.md](ingestion-at-scale.md) | Fast direct ingest, durable import batches, task dispatch, and upload tray behavior. Read before upload or trigger work. |
| [implementation-status.md](implementation-status.md) | Current live vs. local branch state, verification status, and next actions. Start here. |
| [deployment.md](deployment.md) | Deployment commands, Remote Config, IAM, troubleshooting, monitoring, and checklists. |
| [roadmap.md](roadmap.md) | Short orientation and phase order. |
| [README.md](../README.md) | Human-facing repo summary, local setup, and commands. |
| [Product description](product-description/README.md) | Outside-in UX spec covering every screen, state transition, and edge case. |
| [OpenAPI spec](openapi/seriph-api.yaml) | HTTP API contract. |
| [skills/](skills/) | Project-local Firebase skills and references. |

## Operational Quick Facts

- **Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind 4, `@ui-sdk/react` (`0.1.0-beta.25`) on Vercel;
  Firebase Auth, Firestore, Storage; Cloud Functions gen2 on `nodejs24` in
  `asia-southeast1` (`us-central1` for `searchFontsHttpUs`); Firebase Hosting CDN routes for `/s`, `/d`, and `/css2`;
  Vertex AI / Gemini for AI enrichment and embeddings.
- **GCP project:** `seriph` (#277527180126).
- **Live app:** Vercel production aliases include `https://seriph.naw.al`.
- **Font CDN:** `https://seriph.web.app` serves `/s/**`, `/d/**`, and `/css2`.
- **Import and enrichment functions:** `ingestFontsFastHttp`, `confirmFinalizedImportSource`,
  `importTaskWorker`, `queueSourceExpiry`, `queueBatchRecovery`,
  `queueEnrichmentJob`, and `syncEnrichmentBatchStatus`. Firestore events
  enqueue delayed Cloud Tasks for retry and recovery; no Scheduler jobs remain.
- **Search and CDN functions:** `searchFontsHttpUs` (512-dim Int8 MRL in-memory index + Weighted RRF + Firestore KNN fallback), `css2`, and `serveFont`.
- **Remote Config:** all AI/config flags and model names live in `functions/src/config/rcKeyNames.ts` / `rcDefaults.ts`. Do not
  hardcode model names or rollout flags.

## How To Work Here

1. Preserve the existing front-end feel. It is the fixed point.
2. Keep a font instantly viewable and downloadable; never block the core loop on AI.
3. Anything new and retrievable must land in the search/embedding layer, not only storage.
4. Read [implementation-status.md](implementation-status.md) before deployment,
   migration, search, or pipeline work.
5. Use Plane as the canonical execution roadmap when configured; use this
   `.agents/` directory for product, architecture, and operational context.

## Code Organization Rules

- Keep modules small enough to follow. Split by real
  responsibility: route handlers into auth/parsing/storage helpers, components
  into controller/state/presentation pieces, hooks into state/request/cache
  helpers, and CSS by utility family.
- Reuse existing helpers and contracts before creating parallel implementations.
  Seriph code should feel like a kit of small parts that can be recombined.
- Prefer domain-oriented modules with explicit entry points over generic dumping
  grounds. A module should answer "what domain role does this serve?"
- Use object-oriented TypeScript when it clarifies a real domain object with
  identity, lifecycle, or invariants. Otherwise prefer typed functions, plain
  objects, and interfaces. Avoid static-class namespaces; top-level functions or
  regular objects are usually clearer in TypeScript.
- External references checked for this policy: Google Engineering Practices on
  [small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html),
  Next.js [project organization](https://nextjs.org/docs/app/getting-started/project-structure),
  Uber's [domain-oriented architecture](https://www.uber.com/en-IN/blog/microservice-architecture/),
  and the TypeScript Handbook on [classes](https://www.typescriptlang.org/docs/handbook/2/classes.html).

## Quality Gates

- Shared: `npm run lint:lines`, `npm run lint:secrets`, `git diff --check`
- Web: `npm run typecheck`, `npm run lint:web`, `npm run build`, `npm test`
- Functions: `npm run build --prefix functions`, `npm run lint:functions`, `npm test --prefix functions`
- Behavioral changes: use end-to-end checks against the deployed path with
  isolated data and clean up canary records and tasks afterward.

## Guardrails

- ESLint is intentionally pinned to 9.x.
- `firebase-admin` 14.x is supported by `firebase-functions` 7.4.x.
- The Firestore vector index dimension is `2048` (`embedding_dimensions` default `"2048"`, indexed flat for `text_vec`, `mood_vec`, `use_case_vec`, and `image_vec`; in-memory MRL search quantizes to `512` Int8 dims). If `embedding_dimensions` changes, recreate the Firestore vector indexes to match.
- Existing old-schema fonts should be migrated with the admin workflow in
  `functions/src/scripts/migrateOldSchemaFonts.ts`; run it in dry-run mode first,
  then commit for the intended owner/all-owner scope.
