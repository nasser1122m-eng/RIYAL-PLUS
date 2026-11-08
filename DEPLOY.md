# ريال بلس — Running and deploying outside Replit

This project no longer depends on Replit. It needs three things to run anywhere:

| Need | Service (free tier is enough to start) | Env variable(s) |
|---|---|---|
| PostgreSQL database | Neon (neon.tech) or Supabase | `DATABASE_URL` |
| Sign-in | Clerk (clerk.com) | `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY` |
| A place to run it | Railway (railway.app), Render, Fly, or any Docker host | — |

Optional: `OPENAI_API_KEY` (AI team), `RESEND_API_KEY` + `EMAIL_FROM` (weekly email).
All variables are listed with explanations in `.env.example`.

## How it is wired now

- **One process.** The API (`artifacts/api-server`) serves `/api/*`, `/sitemap.xml`,
  `/robots.txt` **and** the built website (`artifacts/qaren/dist/public`) with an
  `index.html` fallback. One domain, one port (`PORT`, default 5000).
- **Images** use the `local` storage driver by default: files are written under
  `STORAGE_DIR` (default `./storage`, `/app/storage` in Docker). Mount a persistent
  volume there in production. Google Cloud Storage still works with your own key
  (`STORAGE_DRIVER=gcs` + `GCS_SERVICE_ACCOUNT_JSON`).
- **Uploads** from the admin go to `/api/storage/direct-upload/<signed token>` with the
  local driver, so the browser code is identical to the cloud-bucket version.
- **AI** calls go straight to OpenAI (`OPENAI_API_KEY`). Without a key the site runs
  normally and the AI team reports that no provider is configured.
- **Email** uses a plain Resend account (`RESEND_API_KEY`, `EMAIL_FROM`).

## Local development (Mac)

```bash
cp .env.example .env            # fill in DATABASE_URL and the Clerk keys
pnpm install
pnpm --filter @workspace/db run push:env            # create the tables (first time)
pnpm --filter @workspace/api-server run build && pnpm --filter @workspace/api-server run start:env
# in a second terminal:
pnpm --filter @workspace/qaren run dev              # http://localhost:5173 (proxies /api to :5000)
```

## Production with Docker (Railway, Render, Fly, a VPS)

1. Push the repository to GitHub.
2. Create a service from the repo; the platform picks up `Dockerfile`.
3. Set the variables from `.env.example` in the service settings. `VITE_CLERK_PUBLISHABLE_KEY`
   must be available **at build time** (Railway and Render pass service variables to the build).
4. Add a persistent volume mounted at `/app/storage`.
5. Create the tables once: run `pnpm --filter @workspace/db run push-force` with
   `DATABASE_URL` set (from your Mac, or as a one-off command on the platform).
6. Point the domain at the service and set `PUBLIC_SITE_URL` to it.

On first start the API seeds sample insurance, finance and reward rows into empty tables.
Cards, offers, banks, companies and platforms are imported from the snapshot taken from
the Replit site (`data-snapshot-<date>/`) — see `scripts/` for the importer.

## Clerk notes

- Create a Clerk application, enable Email + Google sign-in, and copy the two keys.
- Add your production domain in Clerk → Domains. The optional Frontend-API proxy in
  `src/middlewares/clerkProxyMiddleware.ts` only runs in production when
  `CLERK_SECRET_KEY` is set and the site uses `VITE_CLERK_PROXY_URL`; with a normal
  Clerk domain you do not need it.
- The first user to sign in becomes admin; add more admins with `ADMIN_EMAILS`.
