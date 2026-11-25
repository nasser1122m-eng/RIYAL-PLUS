# Builder tools for «ريال+»

Check scripts and design sources the builder uses around the site. They are **not part of the site** and are never deployed: this branch has no shared history with `main`, so it cannot be merged into it by accident.

Saved here on 25 Nov 2026 so they survive a change of workspace. Before that they lived only in the builder's temporary workspace.

## What is here

| Folder | What it holds |
|---|---|
| `rs/` | Checks run before every release: `ord.cjs` (site order, 95 checks), `subs.cjs` (bills page, 81), `audit.cjs` (94 views: small text, small touch targets, overflow), `first.cjs` (first screen at 15 sizes), `safichk.cjs`, `speed.cjs`, `states.cjs`, `widths.cjs`, `hand.cjs`, picture makers (`safishots.cjs`, `homepics.cjs`), and one-off helpers. `*.before-*.cjs` are older versions kept for comparison. |
| `fx/lib.cjs` | The shared helper the `rs/` scripts load (`require('../fx/lib.cjs')`): opens the local copy of the site under the live address. |
| `homes10/` | The ten home page designs of 23 Nov 2026: `project-src/` holds the 20 boards and `canvas.json` of the design canvas; `render.cjs`, `rt.cjs`, `h1.cjs`, `sheets.cjs` draw and check them. |
| `start-local.example.sh` | How the local copy is started. Values are placeholders. |

## Running

1. Local Postgres with a copy of the site's data, and the site built (`rs/build.sh`).
2. Start the local server (see `start-local.example.sh`); it must answer on `127.0.0.1:5188`.
3. `NODE_PATH=$(npm root -g) node rs/ord.cjs` (Playwright and Chromium installed).

Paths inside the scripts point at the workspace they were written in (`/home/claude/w/...` and a scratch folder). Change them to your own before running.

## Rules

- No secrets here. Keys and database addresses stay in `.env` and on Render.
- Nothing in this branch changes the live site.
