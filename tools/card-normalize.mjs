// Render card images into a 1012x638 (ISO ID-1, 1.586) transparent PNG canvas, object-fit: contain, centred, no stretching.
//   node tools/card-normalize.mjs <src> <dest.png> [<src> <dest.png> ...]
//   optional crop before fitting: <src>#x,y,w,h
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
const require = createRequire(new URL("../node_modules/.pnpm/playwright@1.63.0/node_modules/playwright/package.json", import.meta.url));
const { chromium } = require("playwright");
const W = 1012, H = 638;
const mime = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml" };
const args = process.argv.slice(2);
if (args.length < 2 || args.length % 2) { console.error("usage: node tools/card-normalize.mjs <src>[#x,y,w,h] <dest.png> ..."); process.exit(1); }
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
for (let i = 0; i < args.length; i += 2) {
  const [file, crop] = args[i].split("#");
  const ext = file.split(".").pop().toLowerCase();
  const src = `data:${mime[ext]};base64,${readFileSync(path.resolve(file)).toString("base64")}`;
  let inner;
  if (crop) {
    const [x, y, w, h] = crop.split(",").map(Number);
    // scale the crop box to fit the canvas, then position the full image so only the box shows
    const s = Math.min(W / w, H / h);
    const bw = Math.round(w * s), bh = Math.round(h * s);
    inner = `<div style="position:absolute;left:${(W - bw) / 2}px;top:${(H - bh) / 2}px;width:${bw}px;height:${bh}px;overflow:hidden"><img src="${src}" style="position:absolute;left:${-x * s}px;top:${-y * s}px;transform-origin:0 0;transform:scale(${s})"></div>`;
  } else {
    inner = `<img src="${src}" style="width:${W}px;height:${H}px;object-fit:contain;display:block">`;
  }
  await p.setContent(`<html><body style="margin:0;width:${W}px;height:${H}px;background:transparent;overflow:hidden;position:relative">${inner}</body></html>`);
  await p.waitForTimeout(300);
  await p.screenshot({ path: args[i + 1], omitBackground: true, clip: { x: 0, y: 0, width: W, height: H } });
  console.log("wrote", args[i + 1], "from", args[i]);
}
await b.close();
