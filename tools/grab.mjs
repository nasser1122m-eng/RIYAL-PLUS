// Download a file through headless Chromium (works on bot-protected bank CDNs):
//   node tools/grab.mjs <url> <out-file>
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const require = createRequire(new URL("../node_modules/.pnpm/playwright@1.63.0/node_modules/playwright/package.json", import.meta.url));
const { chromium } = require("playwright");
const [url, out] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36" });
const r = await p.goto(url, { timeout: 60000 });
const ct = r.headers()["content-type"];
const body = await r.body();
writeFileSync(out, body);
console.log(r.status(), ct, body.length, out);
await b.close();
