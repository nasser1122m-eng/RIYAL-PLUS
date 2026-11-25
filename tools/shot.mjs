// Screenshot a page with headless Chromium (Playwright).
//   node tools/shot.mjs <url> <out.png> [width=390] [fullPage=1]
// Run from the repo root. Works for http://localhost:5100/... and for public bank pages.
import { createRequire } from "node:module";
const require = createRequire(new URL("../node_modules/.pnpm/playwright@1.63.0/node_modules/playwright/package.json", import.meta.url));
const { chromium } = require("playwright");
const [url, out, w = "390", full = "1"] = process.argv.slice(2);
if (!url || !out) { console.error("usage: node tools/shot.mjs <url> <out.png> [width] [fullPage 0|1]"); process.exit(1); }
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: +w, height: 844 }, deviceScaleFactor: 2, locale: "ar-SA" });
await p.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
await p.waitForTimeout(800);
await p.screenshot({ path: out, fullPage: full === "1" });
await b.close();
console.log("saved", out);
