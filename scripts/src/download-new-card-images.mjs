// Downloads the official card images (and image candidates) + bank logos named in a new-cards research file
// into data/cards-research/raw-<date>/ WITHOUT touching the site's images. A separate step trims and fits the
// chosen picture to the site's 1012x638 card frame and only then copies it into artifacts/qaren/public.
//
//   node scripts/src/download-new-card-images.mjs data/cards-research/new-cards-2026-11-07.json

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const dataArg = process.argv.slice(2).find((a) => a.endsWith(".json"));
if (!dataArg) { console.error("Give the research file, e.g. data/cards-research/new-cards-2026-11-07.json"); process.exit(1); }
const data = JSON.parse(readFileSync(path.resolve(root, dataArg), "utf8"));
const stamp = (data.generatedAt || new Date().toISOString()).slice(0, 10);
const outDir = path.join(root, "data", "cards-research", `raw-${stamp}`);
mkdirSync(outDir, { recursive: true });

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
// The file type comes from the bytes themselves (some bank CDNs send images as application/octet-stream).
const sniff = (b) => {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8) return "jpg";
  if (b.length > 6 && b.toString("ascii", 0, 3) === "GIF") return "gif";
  if (b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "webp";
  const head = b.toString("utf8", 0, Math.min(b.length, 400)).trim().toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) return "svg";
  return null;
};

const jobs = [];
for (const c of data.cards || []) [c.imageUrl, ...(c.imageCandidates || [])].filter(Boolean).forEach((u, i) => jobs.push({ kind: "card", slug: c.slug, i, url: u }));
for (const b of data.banks || []) [b.logoUrl, ...(b.logoCandidates || [])].filter(Boolean).forEach((u, i) => jobs.push({ kind: "bank", slug: b.slug, i, url: u }));

const results = [];
for (const j of jobs) {
  try {
    const r = await fetch(j.url, {
      headers: { "User-Agent": UA, Accept: "image/avif,image/webp,image/png,image/svg+xml,image/*,*/*;q=0.8", Referer: new URL(j.url).origin + "/" },
      redirect: "follow", signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    const ext = sniff(buf);
    if (!ext) throw new Error("not an image (" + (r.headers.get("content-type") || "?") + ", " + buf.length + " bytes)");
    const file = `${j.kind}-${j.slug}-${j.i}.${ext}`;
    writeFileSync(path.join(outDir, file), buf);
    results.push({ ...j, file, bytes: buf.length, ok: true });
    console.log(`ok    ${file}  ${buf.length} bytes`);
  } catch (e) {
    results.push({ ...j, ok: false, error: String(e?.message || e) });
    console.log(`FAIL  ${j.kind} ${j.slug} #${j.i}: ${e?.message || e}  ${j.url}`);
  }
}
writeFileSync(path.join(outDir, "raw-manifest.json"), JSON.stringify({ at: new Date().toISOString(), source: dataArg, results }, null, 2));
const ok = results.filter((r) => r.ok).length;
console.log(`\n=== ${ok}/${results.length} downloaded into data/cards-research/raw-${stamp} (the site's images were not touched) ===`);
