#!/usr/bin/env node
// Brings the look of the owner's Base44 app (repo «optispend») into this site, file by file.
//
//   node scripts/import-base44-look.mjs /path/to/optispend
//
// What it copies: the pages, their parts, the small UI kit they use and the app's own logic files.
// What it never copies: Base44's sign-in, its server wiring and its SDK client. Those have local
// versions here (src/app/shim, src/app/api, src/app/lib/AuthContext.jsx), which keep a visitor's
// data in their own browser.
//
// A file listed in ADAPTED was changed by hand after the first import: the script leaves it alone and
// says so, so a later import cannot undo that work without someone looking.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const from = process.argv[2];
if (!from || !existsSync(join(from, "src", "routes", "_authed"))) {
  console.error("Give the folder of the Base44 app: node scripts/import-base44-look.mjs /path/to/optispend");
  process.exit(1);
}
const SRC = join(from, "src");
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "artifacts", "qaren", "src", "app");

// The parts of the UI kit the pages use. The rest of the kit is not brought in.
const UI = ["button.jsx", "dialog.jsx", "input.jsx", "popover.jsx", "dropdown-menu.jsx", "image.jsx", "image-helpers.js", "sonner.jsx"];
const LIB = [
  "banks.js", "card-advisor.server.js", "card-products.server.js", "cashback-fns.js", "cashback-meta.js", "categories.js",
  "engine-fns.js", "engine.server.js", "format.js", "geo.js", "import-fns.js", "savings-fns.js", "server-fns.js",
  "spend.server.js", "subscription-metrics.js", "utils.js", "wallet-fns.js",
];
const SKIP_COMPONENTS = new Set(["auth", "ui", "DefaultCatchBoundary.jsx", "NotFound.jsx"]);

// Changed by hand here after the import (see the note at the top of each file).
const ADAPTED = new Set(
  (existsSync(join(OUT, "ADAPTED.txt")) ? readFileSync(join(OUT, "ADAPTED.txt"), "utf8") : "")
    .split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")),
);

const rewrite = (code) =>
  code
    .replaceAll('"@/components/', '"@/app/components/')
    .replaceAll('"@/lib/', '"@/app/lib/')
    .replaceAll('"@/hooks/', '"@/app/hooks/')
    .replaceAll('"@/api/', '"@/app/api/')
    .replaceAll('"@tanstack/react-router"', '"@/app/shim/router"')
    .replaceAll('"@tanstack/react-start"', '"@/app/shim/start"');

// Designed, but not on the site yet: partner cashback needs partners (and a map package the site does not carry).
// Their files are kept as the design tool wrote them under src/app/.base44/, ready for the day there are partners.
// (10 Dec 2026: the cashback page itself is on the site as a page for showing only, with examples; its page file
// and data file are adapted by hand and listed in ADAPTED.txt. The map page and its pieces stay parked.)
// 23 Dec 2026, the owner: «remove all features except Cards engine, and subscriptions». Everything else the design
// tool has is parked the same way: kept under .base44/ as it was written, and not brought into the site.
const REMOVED = (rel) =>
  /^pages\/(index|engine|spending|transactions|budgets|accounts|cashback|account|sign|partners)\.jsx$/.test(rel) ||
  /^components\/(accounts|budgets|cashback|dashboard|engine|notifications|transactions)\//.test(rel) ||
  /^components\/(MonthProvider|MonthSelector|SampleBar|Soon|SpendRing)\.jsx$/.test(rel) ||
  /^lib\/(AuthContext|account-sync|account|cashback-fns|cashback-meta|engine-fns|engine\.server|geo|soon)\.jsx?$/.test(rel);
const PARKED = (rel) => REMOVED(rel);

let copied = 0;
const kept = [];
function bring(srcFile, outRel) {
  if (ADAPTED.has(outRel) || PARKED(outRel)) {
    const fresh = rewrite(readFileSync(srcFile, "utf8"));
    const basis = join(OUT, ".base44", outRel);
    const changedUpstream = existsSync(basis) && readFileSync(basis, "utf8") !== fresh;
    if (changedUpstream && !PARKED(outRel)) kept.push(outRel);
    mkdirSync(dirname(basis), { recursive: true });
    writeFileSync(basis, fresh);
    return;
  }
  const out = join(OUT, outRel);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, rewrite(readFileSync(srcFile, "utf8")));
  // The same text is kept under .base44/, so a later import can tell what changed in the Base44 app.
  const basis = join(OUT, ".base44", outRel);
  mkdirSync(dirname(basis), { recursive: true });
  writeFileSync(basis, rewrite(readFileSync(srcFile, "utf8")));
  copied += 1;
}
function walk(dir, each) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, each);
    else each(p);
  }
}

for (const name of readdirSync(join(SRC, "routes", "_authed"))) bring(join(SRC, "routes", "_authed", name), join("pages", name));
for (const name of readdirSync(join(SRC, "components"))) {
  if (SKIP_COMPONENTS.has(name)) continue;
  const p = join(SRC, "components", name);
  if (statSync(p).isDirectory()) walk(p, (f) => bring(f, join("components", relative(join(SRC, "components"), f))));
  else bring(p, join("components", name));
}
for (const name of UI) bring(join(SRC, "components", "ui", name), join("components", "ui", name));
for (const name of LIB) bring(join(SRC, "lib", name), join("lib", name));
bring(join(SRC, "hooks", "useServerData.js"), join("hooks", "useServerData.js"));

console.log(`Copied ${copied} files into src/app.`);
if (kept.length) {
  console.log("\nChanged in the Base44 app since the last import, but adapted by hand here (compare with src/app/.base44/…):");
  for (const f of kept) console.log("  " + f);
}
