// Copy uploaded images (card art, logos, offer images) from the old live site
// into the local storage folder, so they keep working after the move.
//
//   node --env-file=.env scripts/src/copy-images.mjs
//
// Reads DATABASE_URL (to find which image paths are referenced), SOURCE_SITE_URL
// (the old site, default: the Replit deployment) and STORAGE_DIR (default ./storage).

import { createRequire } from "node:module";
import { mkdir, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "../../lib/db/package.json"));
const { Client } = require("pg");

const sourceSite = (process.env.SOURCE_SITE_URL || "https://saudi-finance-comparison-hub.replit.app").replace(/\/$/, "");
const storageDir = path.resolve(process.env.STORAGE_DIR || "./storage");
const publicRoot = (process.env.PUBLIC_OBJECT_SEARCH_PATHS || "/riyalplus/public").split(",")[0].trim();
const PREFIX = "/api/storage/public-objects/";

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL is not set in .env"); process.exit(1); }
const db = new Client({ connectionString: url, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: false } });

async function referencedImages() {
  const { rows } = await db.query(`
    select image_url as u from credit_cards where image_url like $1
    union select logo_url from banks where logo_url like $1
    union select logo_url from companies where logo_url like $1
    union select image_url from offers where image_url like $1
    union select logo_url from investment_platforms where logo_url like $1
    union select logo_url from insurance_plans where logo_url like $1
    union select logo_url from loan_products where logo_url like $1`, [PREFIX + "%"]).catch(async (err) => {
    // Some tables may not have a logo column; fall back to the core set.
    const { rows } = await db.query(`
      select image_url as u from credit_cards where image_url like $1
      union select logo_url from banks where logo_url like $1
      union select logo_url from companies where logo_url like $1
      union select image_url from offers where image_url like $1
      union select logo_url from investment_platforms where logo_url like $1`, [PREFIX + "%"]);
    return { rows };
  });
  return [...new Set(rows.map((r) => r.u).filter(Boolean))];
}

async function main() {
  await db.connect();
  const urls = await referencedImages();
  await db.end();
  console.log(`${urls.length} images referenced by the catalogue`);
  const bucketDir = path.join(storageDir, ...publicRoot.split("/").filter(Boolean));
  let copied = 0, skipped = 0, failed = 0;
  for (const u of urls) {
    const objectName = decodeURIComponent(u.slice(PREFIX.length).split("?")[0]);
    const dest = path.join(bucketDir, objectName);
    try {
      await stat(dest); skipped += 1; continue;
    } catch {}
    try {
      const res = await fetch(sourceSite + u);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = Buffer.from(await res.arrayBuffer());
      const contentType = (res.headers.get("content-type") || "application/octet-stream").split(";")[0].trim();
      await mkdir(path.dirname(dest), { recursive: true });
      await writeFile(dest, data);
      await writeFile(`${dest}.meta.json`, JSON.stringify({ contentType, cacheControl: "public, max-age=31536000, immutable", metadata: {} }));
      copied += 1;
      console.log(`   copied ${objectName} (${data.length} bytes)`);
    } catch (err) {
      failed += 1;
      console.log(`   FAILED ${objectName}: ${err.message}`);
    }
  }
  console.log(`Done. ${copied} copied, ${skipped} already present, ${failed} failed.`);
}

main().catch((err) => { console.error(err.message); process.exitCode = 1; });
