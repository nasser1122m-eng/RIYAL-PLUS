// Crop every raster card face to its own edges and fit it edge-to-edge into a 1012x638 transparent PNG
// with a uniform corner radius (32px at full width, scaled for narrower/portrait cards).
//   node tools/card-fit.mjs <srcDir> <outDir> [file ...]
import { createRequire } from "node:module";
import { readdirSync, readFileSync, mkdirSync } from "node:fs";
import path from "node:path";
const require = createRequire(new URL("../node_modules/.pnpm/playwright@1.63.0/node_modules/playwright/package.json", import.meta.url));
const { chromium } = require("playwright");
const W = 1012, H = 638, R = 32;
const ALPHA = +(process.env.ALPHA || 200); // card-body alpha threshold; lower it for semi-transparent (glassy/white) card art
const mime = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };
const [srcDir, outDir, ...only] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const files = (only.length ? only : readdirSync(srcDir)).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort();
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
for (const f of files) {
  const ext = f.split(".").pop().toLowerCase();
  const src = `data:${mime[ext]};base64,${readFileSync(path.join(srcDir, f)).toString("base64")}`;
  await p.setContent(`<html><body style="margin:0;background:transparent"><canvas id="c"></canvas></body></html>`);
  const box = await p.evaluate(async ([src, ALPHA]) => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.getElementById("c"); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0);
    const { data, width: w, height: h } = ctx.getImageData(0, 0, c.width, c.height);
    const px = (x, y) => { const i = (y * w + x) * 4; return [data[i], data[i + 1], data[i + 2], data[i + 3]]; };
    const corners = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)];
    const transparent = corners.every((c) => c[3] < 16);
    const bg = corners[0];
    // card body = (nearly) opaque pixels; soft shadows/glows are semi-transparent and ignored. Opaque files: pixels that differ from the corner colour.
    const isCard = (x, y) => { const [r, g, bl, a] = px(x, y); if (a < ALPHA) return false; if (transparent) return true; return Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(bl - bg[2]) > 40; };
    const cols = new Array(w).fill(0), rows = new Array(h).fill(0);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (isCard(x, y)) { cols[x]++; rows[y]++; }
    // a column/row belongs to the card when at least 2% of it is card body (ignores stray pixels and antialiasing)
    let x0 = cols.findIndex((c) => c >= h * 0.02), x1 = w - 1 - [...cols].reverse().findIndex((c) => c >= h * 0.02);
    let y0 = rows.findIndex((c) => c >= w * 0.02), y1 = h - 1 - [...rows].reverse().findIndex((c) => c >= w * 0.02);
    if (x0 < 0 || y0 < 0) { x0 = 0; y0 = 0; x1 = -1; y1 = -1; }
    return { w, h, transparent, x0, y0, x1, y1 };
  }, [src, ALPHA]);
  let { w, h, x0, y0, x1, y1 } = box;
  let cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  if (x1 < 0 || cw < w * 0.15 || ch < h * 0.15) { x0 = 0; y0 = 0; cw = w; ch = h; } // detection failed: keep whole image
  const s = Math.min(W / cw, H / ch);
  const rw = Math.round(cw * s), rh = Math.round(ch * s);
  const r = Math.round(R * Math.min(rw, rh) / H); // radius follows the card's short side (ISO ID-1), so portrait cards match
  const html = `<html><body style="margin:0;width:${W}px;height:${H}px;background:transparent;overflow:hidden;position:relative">
    <div style="position:absolute;left:${Math.round((W - rw) / 2)}px;top:${Math.round((H - rh) / 2)}px;width:${rw}px;height:${rh}px;overflow:hidden;border-radius:${r}px">
      <img src="${src}" style="position:absolute;left:${-x0 * s}px;top:${-y0 * s}px;width:${w * s}px;height:${h * s}px"></div></body></html>`;
  await p.setContent(html); await p.waitForTimeout(150);
  const out = path.join(outDir, f.replace(/\.(jpe?g|webp)$/i, ".png"));
  await p.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: W, height: H } });
  console.log(`${f.padEnd(46)} ${w}x${h} ${box.transparent ? "alpha " : "opaque"} card ${cw}x${ch} @${x0},${y0} -> ${rw}x${rh} r${r}`);
}
await b.close();
