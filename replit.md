# ريال بلس — Riyal Plus

An Arabic-first Saudi consumer platform for comparing credit cards, investment platforms, and card-linked merchant offers.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Integration tests run against the dev database with a branded Clerk session fixture: `pnpm --filter @workspace/api-server run test:admin-crud` / `test:public-investment` / `test:wallet-route` (and the importer/agent `test:*` scripts); they create and delete their own rows
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — API contract (source of truth); `lib/api-client-react/src/generated/` — Orval output (hooks + schemas), never hand-edit
- `lib/db/src/schema/` — Drizzle schema (source of truth for tables); seed data in the API server's seed module (auto-seeds an empty DB)
- `artifacts/api-server/src/` — Express routes (`routes/admin*.ts` for the private admin API), storage functions, scoring engine (`rules-v1`, pure module)
- `artifacts/api-server/src/ai/` — the AI team: registry (8 agents), task queue, change requests, verification, research (fetch + LLM extraction with evidence quotes), worker/scheduler runtime, `agents/` one module per employee. `docs/ai-team-architecture.md` is the binding spec — read it before touching anything under `src/ai/`
- `artifacts/qaren/` — web app (Vite + React + wouter + TanStack Query). `DESIGN.md` there is the binding design system/page-template spec; shared UI primitives live in `src/components/rp/`
- `artifacts/qaren/src/lib/format.ts` — the only place dates/currency/percent are formatted (Gregorian, Latin digits)

## Architecture decisions

- Offers ↔ cards is many-to-many; bank-wide offers are expanded to all cards of that bank when computing eligibility
- Catalog records retain their source fields and use `updatedAt` for freshness; `archivedAt` is a soft archive, and expired offers remain available in admin rather than being deleted
- Public catalog lists, recommendations, comparisons and calculators use active, unarchived records without a verification-status gate; active cards and offers are live when saved
- AI change requests retain their human approval workflow: `applyChangeRequest` validates proposals with the generated `Update*Body`/`Create*Body` Zod schemas, applies changes transactionally, and writes `field_history`. Major financial fields always need a human decision
- LLM calls go through Replit AI Integrations (OpenAI-compatible proxy, `@workspace/integrations-openai-ai-server`); every extracted value must be backed by a verbatim quote from the fetched page and every number in generated text must exist in the input record (`unsupportedNumbers`)
- Agent schedules are disabled by default; the worker runs in-process (concurrency 1) and the scheduler only enqueues tasks for agents whose schedule the admin enabled
- Public detail pages use slugs; admin uses numeric ids; compare endpoints take `ids` (2–4)
- Auth: Replit-managed Clerk; first user becomes admin, additional admins via `ADMIN_EMAILS`
- Frontend invalidates queries globally through a `MutationCache.onSuccess` handler rather than per-mutation

## Product

The product combines financial comparison, offer discovery, yearly card-value calculations, favorites, owned cards, and an administrative review queue.

### Brand and editorial direction

- The website name is **ريال بلس — Riyal Plus**. Keep «قارن» when it is an action, not a brand.
- Visual direction (user-confirmed Sep 2026): follow the structure and discipline of leading comparison sites such as NerdWallet — white pages, one strong green, hairline borders, editorial product rows with pick labels, fact grids and accordions — with our own brand assets only. The user rejected a "warm sand / decorative" look as AI-generated. `artifacts/qaren/DESIGN.md` is binding; reuse `src/components/rp/` primitives.
- Full RTL and natural Saudi Arabic; Latin digits and Gregorian dates everywhere.
- Never present demonstration data as independently verified. Missing investment figures remain «غير معلن»; do not estimate them.
- Preserve existing functionality during visual redesigns. Sources, dates, suitability caveats, and methodology must remain visible.
- "Best" claims must state the objective criterion (e.g. «أعلى خصم معلن حالياً»); compare-table winners are only highlighted when all compared items share the same unit (cashback % vs points are never ranked against each other).

## User preferences

- The owner is not a programmer: every admin-facing string (task titles, log lines, errors) is a plain Arabic sentence; no emojis
- Nothing the AI finds may be published without the owner's approval; keep the approve / reject / edit-then-approve flow on every proposal
- Do not redesign or break the public site while working on the admin dashboard

## Gotchas

- Run `pnpm --filter @workspace/api-spec run codegen` after any change to `openapi.yaml`, then typecheck the web app
- Orval cannot generate an operation that has both path params and query params with the same generated names — keep such filters client-side
- `zod.coerce.boolean()` turns the string `"false"` into `true`; parse boolean query params explicitly
- Never call `toLocaleDateString('ar-SA')` directly (it yields Hijri dates and Arabic-Indic digits); use `formatDate` from `src/lib/format.ts`
- Artifact metadata (`artifact.toml`) is changed only through the validated artifact tooling, never by direct edit
- Do not write explicit JSX type arguments (`<DataTable<Row> …>`) in the web app — the Vite babel plugin fails to parse them; let TypeScript infer
- `/cards/compare` reads card ids only from the `?ids=` query string; every compare link (compare bar, calculators, detail pages) must include them
- Learn articles are static data in `artifacts/qaren/src/lib/articles.ts`; `/learn/:slug` renders from it
- Every public page sets its own title/description with `usePageMeta` (`src/lib/page-meta.ts`); private paths get `noindex` there. `/sitemap.xml` and `/robots.txt` are served by the API server (routed at the site root); adding a learn article means adding its slug to `ARTICLE_SLUGS` in the API's `lib/sitemap.ts` (a test checks this)
- Admin pages use `AdminPage` from `src/components/admin/shell.tsx`, the kit in `src/components/admin/kit.tsx`, and all Arabic labels from `src/lib/admin-labels.ts` — do not re-declare label maps per page
- Removing a table while adding others: `drizzle push` may not drop it — drop it manually in dev after confirming it is unused
- The OpenAI proxy model rejects the `temperature` parameter; use `max_completion_tokens` and `response_format: json_object` + zod validation

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
