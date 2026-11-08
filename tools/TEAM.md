# Riyal+ team working notes (2026-11-04)

Repo root: /Users/nasser/Downloads/riyal-plus (not a git repo). NOBODY deletes, moves or renames files. Overwrite in place or add new files.

## Toolchain
- `export PATH=$HOME/.riyalplus/node/bin:$PATH` (Node 22). pnpm = `corepack pnpm`. No python, no ImageMagick; `sips` exists; Playwright + headless Chromium are installed.
- Site: http://localhost:5100 (already running, PID in `pgrep -f api-server/dist/index.mjs`). It serves the built web app from artifacts/qaren/dist/public and the API from the Neon Postgres DB (DATABASE_URL in .env — never print .env).
- Rebuild the web app (design only): `corepack pnpm --filter @workspace/qaren run build` (~5 s; dist/public is emptied and re-copied from artifacts/qaren/public). Typecheck: `corepack pnpm --filter @workspace/qaren run typecheck`. Lib tests: `corepack pnpm --filter @workspace/qaren run test:lib`.
- Restart the server only if it dies: `NODE_ENV=production nohup node --env-file=.env --enable-source-maps artifacts/api-server/dist/index.mjs > /Users/nasser/.claude/jobs/4466def3/tmp/server.log 2>&1 &`
- Screenshot ("open in a browser"): `node tools/shot.mjs <url> <out.png> [width=390] [fullPage=1]` then view the PNG with the Read tool. Use width 390 for phone, 1440 for desktop. Save under /Users/nasser/.claude/jobs/4466def3/tmp/shots/<yourname>/. Tall full-page PNGs: crop with `sips -c <h> <w> --cropOffset <y> <x>` or take non-full-page shots.
- Read a JS-heavy bank page in headless Chrome: `node tools/page-text.mjs <url>` (prints visible text, image URLs, PDF links). WebFetch / WebSearch also work.
- API: /api/cards, /api/cards/:slug, /api/offers, /api/banks, /api/platforms, /api/home … (routes in artifacts/api-server/src/routes).

## Public routes
/ /cards /cards/:slug /cards/compare /best-card /current-card /banks /offers /offers/:id /insurance /insurance/:slug /insurance/compare /loans /loans/:slug /loans/compare /investments /investments/:slug /investments/compare /points /points/market /market-index /travel /wallet /where-to-pay /compare /calculators /learn /learn/:slug /search /favorites /how-we-compare /about /contact /privacy /terms /account/*

## Ownership (edit only what you own)
- data: data/cards-research/**, artifacts/qaren/public/assets/cards/**, artifacts/qaren/public/assets/brands/**, scripts/src/import-cards.mjs, scripts/src/download-card-images.mjs, the cards/banks rows in the DB. May copy image files into artifacts/qaren/dist/public/assets/** so the running site shows them.
- design: artifacts/qaren/src/** and artifacts/qaren/DESIGN.md. Only design runs the web build.
- marketing: marketing/** (docs only). business: business/** (docs only).
- Nobody touches artifacts/api-server/src, lib/**, .env.

## Communication
- Task list: TaskList / TaskGet / TaskUpdate (set in_progress / completed on your own tasks; add tasks if you find new work).
- Messages: SendMessage to "data", "design", "marketing", "business"; the lead is "main". First line of every message = one self-contained sentence.
- Cite a source URL and date for every figure you add or change. Arabic RTL stays. Real data only; missing = «غير معلن».
