// Render a (JS-heavy) page in headless Chromium and print its visible text + image URLs.
//   node tools/page-text.mjs <url> [maxChars=20000]
// Useful for bank product pages that show "Loading..." to plain fetches.
import { createRequire } from "node:module";
const require = createRequire(new URL("../node_modules/.pnpm/playwright@1.63.0/node_modules/playwright/package.json", import.meta.url));
const { chromium } = require("playwright");
const [url, max = "20000"] = process.argv.slice(2);
if (!url) { console.error("usage: node tools/page-text.mjs <url> [maxChars]"); process.exit(1); }
const b = await chromium.launch();
const p = await b.newPage({ locale: "ar-SA", userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36" });
await p.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch((e) => console.error("goto:", e.message));
await p.waitForTimeout(1500);
const text = await p.evaluate(() => document.body.innerText);
const imgs = await p.evaluate(() => [...document.images].map((i) => i.currentSrc || i.src).filter(Boolean));
const links = await p.evaluate(() => [...document.querySelectorAll("a[href$='.pdf'],a[href*='.pdf?']")].map((a) => a.href));
console.log("URL:", p.url());
console.log("=== TEXT ===\n" + text.slice(0, +max));
console.log("=== IMAGES ===\n" + [...new Set(imgs)].join("\n"));
console.log("=== PDF LINKS ===\n" + [...new Set(links)].join("\n"));
await b.close();
