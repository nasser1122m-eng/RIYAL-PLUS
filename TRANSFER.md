# ريال بلس — نقل الموقع / Riyal Plus transfer guide

## Contents
- `artifacts/qaren` — the public website and admin (React + Vite, Arabic RTL).
- `artifacts/api-server` — the API (Node + Express), serves `/api/*`, sitemap and robots.
- `lib/db` — database schema (Drizzle ORM, PostgreSQL).
- `lib/api-spec`, `lib/api-zod`, `lib/api-client-react` — OpenAPI spec and generated client/validators.
- `lib/loyalty-rules`, `lib/integrations-openai-ai-server` — shared code.
- `scripts` — test runners and seed helpers. `docs` — design and audit notes.
- `artifacts/mockup-sandbox` — design preview tool (not needed in production).

Not included: `node_modules`, build output, database data, uploaded images in object storage, secrets.

## Requirements
- Node.js 20+ (24 recommended), pnpm 9+, PostgreSQL 15+.

## Setup
```bash
pnpm install
export DATABASE_URL=postgres://user:pass@host:5432/riyalplus
pnpm --filter @workspace/db run push        # creates the tables
```

## Environment variables
| Name | Used by | Notes |
|---|---|---|
| DATABASE_URL | API | PostgreSQL connection string |
| PORT | API, web | port to listen on |
| CLERK_SECRET_KEY, CLERK_PUBLISHABLE_KEY | API | sign-in (Clerk) |
| VITE_CLERK_PUBLISHABLE_KEY | web (build time) | same publishable key |
| SESSION_SECRET | API | random long string |
| ADMIN_EMAILS | API | comma-separated admin emails |
| PUBLIC_SITE_URL | API | e.g. https://riyalplus.com (sitemap, emails) |
| ALLOWED_ORIGINS | API | optional, CORS |
| AI_INTEGRATIONS_OPENAI_API_KEY, AI_INTEGRATIONS_OPENAI_BASE_URL | API | OpenAI key; base URL https://api.openai.com/v1 outside Replit |
| PRIVATE_OBJECT_DIR, PUBLIC_OBJECT_SEARCH_PATHS, DEFAULT_OBJECT_STORAGE_BUCKET_ID | API | image uploads; on Replit this is App Storage (Google Cloud Storage). Elsewhere, replace `artifacts/api-server/src/lib/objectStorage.ts` with your own storage (S3, GCS, etc.) |
| EMAIL_DIGEST_SCHEDULER, LOG_LEVEL, TESSERACT_PATH | API | optional |

## Run (development)
```bash
pnpm --filter @workspace/api-server run dev
PORT=5173 BASE_PATH=/ pnpm --filter @workspace/qaren run dev
```
The web app calls the API on the same domain under `/api`, so in production put both behind one domain: `/api/*`, `/sitemap.xml`, `/robots.txt` → API; everything else → the web build.

## Build (production)
```bash
pnpm --filter @workspace/api-server run build
node artifacts/api-server/dist/index.mjs                 # API, needs PORT
PORT=3000 BASE_PATH=/ pnpm --filter @workspace/qaren run build   # static files in artifacts/qaren/dist/public
```
Serve `artifacts/qaren/dist/public` as static files with a fallback of every unknown path to `index.html`.

## Data
On first start the API seeds sample insurance, finance and reward rows into empty tables. Cards, offers, banks and investments are owner-maintained in the database and are NOT in this archive — export them separately (pg_dump) from the live database.
