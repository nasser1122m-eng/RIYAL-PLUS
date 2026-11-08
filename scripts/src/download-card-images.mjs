// Downloads every official card image + bank logo listed in the research JSON into the web app's
// public assets, and writes a manifest (slug → local path) for the DB import. Runs on the Mac (needs network).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dataFile = process.argv[2] || join(root, "data", "cards-research", "riyal-plus-banks-cards-2026-11-03.json");
const outDir = join(root, "artifacts", "qaren", "public", "assets", "cards", "official");
const logoDir = join(root, "artifacts", "qaren", "public", "assets", "brands", "institutions", "official");
mkdirSync(outDir, { recursive: true }); mkdirSync(logoDir, { recursive: true });

const data = JSON.parse(readFileSync(dataFile, "utf8"));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const extOf = (ct, url) => {
  const m = /image\/(png|jpeg|jpg|webp|svg\+xml|gif)/.exec(ct || "");
  if (m) return m[1].replace("jpeg", "jpg").replace("svg+xml", "svg");
  const u = /\.(png|jpe?g|webp|svg|gif)(\?|$)/i.exec(url); return u ? u[1].toLowerCase().replace("jpeg", "jpg") : "bin";
};
async function grab(url, dir, base) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "image/*,*/*;q=0.8", Referer: new URL(url).origin + "/" }, redirect: "follow" });
  if (!res.ok) throw new Error("HTTP " + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 500) throw new Error("too small (" + buf.length + " bytes)");
  const ext = extOf(res.headers.get("content-type"), url);
  if (ext === "bin") throw new Error("not an image: " + res.headers.get("content-type"));
  const file = join(dir, base + "." + ext); writeFileSync(file, buf); return { file: file.replace(root + "/", ""), bytes: buf.length, type: ext };
}
const manifest = { generatedAt: new Date().toISOString(), cards: {}, banks: {}, failed: [] };
let ok = 0;
for (const b of data.banks) {
  if (!b.logoUrl) continue;
  try { const r = await grab(b.logoUrl, logoDir, b.slug); manifest.banks[b.slug] = r; ok++; console.log("logo ✓", b.slug, r.bytes); }
  catch (e) { manifest.failed.push({ kind: "logo", slug: b.slug, url: b.logoUrl, error: String(e.message || e) }); console.log("logo ✗", b.slug, e.message); }
}
for (const c of data.cards) {
  if (!c.imageUrl) continue;
  try { const r = await grab(c.imageUrl, outDir, c.slug); manifest.cards[c.slug] = { ...r, bank: c.bankSlug, nameAr: c.nameAr }; ok++; console.log("card ✓", c.slug, r.bytes); }
  catch (e) { manifest.failed.push({ kind: "card", slug: c.slug, url: c.imageUrl, error: String(e.message || e) }); console.log("card ✗", c.slug, e.message); }
  await new Promise((r) => setTimeout(r, 150));
}
writeFileSync(join(root, "data", "cards-research", "images-manifest.json"), JSON.stringify(manifest, null, 2));
console.log(`\n=== done: ${ok} files saved, ${manifest.failed.length} failed. Manifest: data/cards-research/images-manifest.json ===`);
