// Contact sheet of card images: node tools/card-sheet.mjs <dir> <out-prefix> [perPage=24]
// Renders each image into a 1012x638-ratio box (object-fit: contain) on a checkerboard so transparency, crop and aspect are visible.
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
const require = createRequire(new URL("../node_modules/.pnpm/playwright@1.63.0/node_modules/playwright/package.json", import.meta.url));
const { chromium } = require("playwright");
const [dir, out, per = "24"] = process.argv.slice(2);
const mime = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml" };
const files = readdirSync(dir).filter((f) => /\.(png|jpe?g|webp|svg)$/i.test(f)).sort();
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
for (let i = 0; i < files.length; i += +per) {
  const chunk = files.slice(i, i + +per);
  const cells = chunk.map((f) => {
    const ext = f.split(".").pop().toLowerCase();
    const src = `data:${mime[ext]};base64,${readFileSync(path.resolve(dir, f)).toString("base64")}`;
    return `<div class="c"><div class="box"><img src="${src}"></div><div class="l">${f}</div></div>`;
  }).join("");
  const html = `<html><body style="margin:0;background:#fff;font:11px monospace"><style>
  .g{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:10px}
  .box{aspect-ratio:1012/638;background:repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/20px 20px;border:1px solid #999;display:flex;align-items:center;justify-content:center;overflow:hidden}
  img{width:100%;height:100%;object-fit:contain} .l{text-align:center;padding:2px}</style><div class="g">${cells}</div></body></html>`;
  await p.setContent(html);
  await p.waitForTimeout(800);
  const file = `${out}-${String(i / +per + 1).padStart(2, "0")}.png`;
  await p.screenshot({ path: file, fullPage: true });
  console.log("saved", file, chunk.length);
}
await b.close();
