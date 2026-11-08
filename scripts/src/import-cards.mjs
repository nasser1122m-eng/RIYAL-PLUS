// Imports the researched bank + card catalogue into the Riyal+ database.
//
//   node --env-file=.env scripts/src/import-cards.mjs            (dry run: prints what would change)
//   node --env-file=.env scripts/src/import-cards.mjs --apply    (writes)
//
// Reads data/cards-research/riyal-plus-banks-cards-<date>.json and images-manifest.json.
// Banks are upserted by slug (existing ids kept). Cards are upserted by slug; cards that exist in the
// database but not in the research file (the old sample catalogue) are archived, not deleted, so
// nothing that references them breaks. Only official-source data is written; unknown = NULL.

import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { Client } = require("pg");

const APPLY = process.argv.includes("--apply");
const dir = path.join(root, "data", "cards-research");
const dataFile = process.argv.find((a) => a.endsWith(".json")) || path.join(dir, readdirSync(dir).filter((f) => /^riyal-plus-banks-cards-.*\.json$/.test(f)).sort().pop());
const data = JSON.parse(readFileSync(dataFile, "utf8"));
let manifest = { cards: {}, banks: {} };
try { manifest = JSON.parse(readFileSync(path.join(dir, "images-manifest.json"), "utf8")); } catch { console.log("(no images-manifest.json — cards will be imported without local images)"); }

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL missing in .env"); process.exit(1); }
const db = new Client({ connectionString: url, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: false } });

const NETWORKS = new Set(["visa", "mastercard", "amex", "mada"]);
const TIERS = new Set(["classic", "gold", "platinum", "signature", "infinite", "world", "world_elite"]);
const CATS = new Set(["cashback", "travel", "miles", "no_fee", "dining", "shopping", "premium", "islamic", "starter"]);
const publicPath = (file) => (file ? "/" + file.replace(/^artifacts\/qaren\/public\//, "") : null);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const arr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()) : []);
const earn = (c) => {
  const e = c.earnRates;
  if (!e || typeof e !== "object") return null;
  const keys = ["dining", "travel", "groceries", "fuel", "online", "shopping", "international", "other"];
  if (!keys.some((k) => typeof e[k] === "number")) return null;
  // A category the bank does not single out earns the card's base rate (base cashback %, or the base points/miles per riyal).
  const base = num(c.cashbackRate) ?? num(c.pointsPerRiyal) ?? num(c.milesPerRiyal) ?? num(e.other) ?? 0;
  return Object.fromEntries(keys.map((k) => [k, num(e[k]) ?? base]));
};
// «نقطة لكل 6 ريال» / «7.5 نقطة لكل 100 ريال» / «3 نقاط لكل ريال» — the same wording the site uses.
const perRiyal = (rate, unit) => {
  if (rate == null || !Number.isFinite(rate) || rate <= 0) return null;
  const fmt = (n) => String(Math.round(n * 100) / 100);
  const plural = unit === "نقطة" ? "نقاط" : "أميال", dual = unit === "نقطة" ? "نقطتان" : "ميلان";
  if (rate >= 1) {
    if (rate === 1) return `${unit} لكل ريال`;
    if (rate === 2) return `${dual} لكل ريال`;
    const n = Math.round(rate * 100) / 100;
    return `${fmt(n)} ${Number.isInteger(n) && n >= 3 && n <= 10 ? plural : unit} لكل ريال`;
  }
  const inv = 1 / rate;
  if (Math.abs(inv - Math.round(inv)) < 0.06) return `${unit} لكل ${Math.round(inv)} ريال`;
  const quarter = Math.round(inv * 4) / 4;
  if (inv < 10 && Math.abs(inv - quarter) < 0.02) return `${unit} لكل ${fmt(quarter)} ريال`;
  if (rate >= 0.5) return `${fmt(rate)} ${unit} لكل ريال`;
  return `${fmt(rate * 100)} ${unit} لكل 100 ريال`;
};
const summary = (c) => {
  const bits = [];
  const e = earn(c);
  if (c.cashbackRate != null) {
    const max = e ? Math.max(c.cashbackRate, ...Object.values(e)) : c.cashbackRate;
    const cap = c.cashbackMaxMonthly != null ? ` بسقف ${c.cashbackMaxMonthly} ر.س شهرياً` : "";
    if (max > c.cashbackRate) bits.push((c.cashbackRate > 0 ? `كاش باك من ${c.cashbackRate}% إلى ${max}% حسب الفئة` : `كاش باك حتى ${max}% على فئات محددة`) + cap);
    else bits.push(`كاش باك ${c.cashbackRate}%` + cap);
  } else if (c.milesProgram) {
    const r = perRiyal(num(c.milesPerRiyal), "ميل");
    bits.push(`أميال ${c.milesProgram}` + (r ? ` — ${r}` : ""));
  } else if (c.pointsProgram) {
    const r = perRiyal(num(c.pointsPerRiyal), "نقطة");
    bits.push(`نقاط ${c.pointsProgram}` + (r ? ` — ${r}` : ""));
  }
  if (c.annualFee === 0) bits.push("بدون رسوم سنوية"); else if (c.annualFee != null) bits.push(`رسوم سنوية ${c.annualFee} ر.س`);
  if (c.loungeAccess) bits.push("دخول صالات المطارات");
  return bits.length ? bits.join(" · ") + "." : null;
};
const banksIn = data.banks.filter((b) => data.cards.some((c) => c.bankSlug === b.slug));
const now = new Date();
const stats = { banksNew: 0, banksUpdated: 0, cardsNew: 0, cardsUpdated: 0, cardsArchived: 0, withImage: 0 };

await db.connect();
try {
  if (APPLY) await db.query("begin");
  const existingBanks = new Map((await db.query("select id, slug, logo_url, brand_color from banks")).rows.map((r) => [r.slug, r]));
  const bankId = new Map();
  for (const b of banksIn) {
    const ex = existingBanks.get(b.slug);
    const logo = ex?.logo_url || publicPath(manifest.banks?.[b.slug]?.file) || null;
    const row = { slug: b.slug, name_ar: b.nameAr, name_en: b.nameEn || b.slug, short_name_ar: b.shortNameAr || null, logo_url: logo, brand_color: ex?.brand_color || b.brandColor || "#0F172A", is_islamic: ["alrajhi", "alinma", "albilad", "aljazira"].includes(b.slug), bank_type: b.bankType || "traditional", website: b.website || null, source: "الموقع الرسمي للبنك", source_url: b.sourceUrl || b.website || null };
    if (ex) {
      stats.banksUpdated++;
      if (APPLY) await db.query("update banks set name_ar=$2, name_en=$3, short_name_ar=coalesce($4, short_name_ar), logo_url=$5, website=coalesce($6, website), source=$7, source_url=coalesce($8, source_url), bank_type=$9, is_islamic=$10, archived_at=null, updated_at=now() where slug=$1", [row.slug, row.name_ar, row.name_en, row.short_name_ar, row.logo_url, row.website, row.source, row.source_url, row.bank_type, row.is_islamic]);
      bankId.set(b.slug, ex.id);
    } else {
      stats.banksNew++;
      if (APPLY) {
        const r = await db.query("insert into banks (slug, name_ar, name_en, short_name_ar, logo_url, brand_color, is_islamic, bank_type, website, source, source_url) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id", [row.slug, row.name_ar, row.name_en, row.short_name_ar, row.logo_url, row.brand_color, row.is_islamic, row.bank_type, row.website, row.source, row.source_url]);
        bankId.set(b.slug, r.rows[0].id);
      } else bankId.set(b.slug, -1);
    }
    console.log((ex ? "bank ~ " : "bank + ") + b.slug + (row.logo_url ? "  logo: " + row.logo_url : ""));
  }

  const existingCards = new Map((await db.query("select id, slug, archived_at from credit_cards")).rows.map((r) => [r.slug, r]));
  const seen = new Set();
  for (const c of data.cards) {
    if (!["credit", "charge"].includes(c.cardType)) continue;
    seen.add(c.slug);
    // «?v=<bytes>» changes whenever the picture changes, so browsers that cached the old file fetch the new one.
    const imgEntry = manifest.cards?.[c.slug];
    const img = publicPath(imgEntry?.file) ? publicPath(imgEntry.file) + (imgEntry.bytes ? `?v=${imgEntry.bytes}` : "") : null;
    if (img) stats.withImage++;
    const bank = banksIn.find((b) => b.slug === c.bankSlug);
    const row = {
      slug: c.slug, bank_id: bankId.get(c.bankSlug), name_ar: c.nameAr, name_en: c.nameEn || null, image_url: img, image_alt_ar: img ? `صورة ${c.nameAr}` : null,
      network: NETWORKS.has(c.network) ? c.network : null, tier: TIERS.has(c.tier) ? c.tier : null,
      card_art_color: existingBanks.get(c.bankSlug)?.brand_color || bank?.brandColor || "#1E293B",
      annual_fee: num(c.annualFee), first_year_free: !!c.firstYearFree, min_salary: num(c.minSalary), cashback_rate: num(c.cashbackRate), cashback_max_monthly: num(c.cashbackMaxMonthly),
      points_program: c.pointsProgram || null, points_per_riyal: num(c.pointsPerRiyal), point_value_sar: num(c.pointValueSar), miles_program: c.milesProgram || null, miles_per_riyal: num(c.milesPerRiyal),
      lounge_access: !!c.loungeAccess, lounge_visits_per_year: Number.isInteger(c.loungeVisitsPerYear) ? c.loungeVisitsPerYear : null, foreign_tx_fee: num(c.foreignTxFee),
      benefits_ar: arr(c.benefitsAr), travel_benefits_ar: arr(c.travelBenefitsAr), insurance_benefits_ar: arr(c.insuranceBenefitsAr), welcome_bonus_ar: c.welcomeBonusAr || null,
      categories: arr(c.categories).filter((x) => CATS.has(x)), is_islamic: c.isIslamic === true, summary_ar: summary(c), earn_rates: earn(c),
      source: `الموقع الرسمي للبنك — تم التحقق ${c.checkedAt || data.generatedAt}`, source_url: c.sourceUrl || null, terms_url: c.termsUrl || c.feesSourceUrl || null, apply_url: c.applyUrl || null,
      card_type: c.cardType, status: "active", additional_card_fee: num(c.additionalCardFee), apple_pay: typeof c.applePay === "boolean" ? c.applePay : null, samsung_pay: typeof c.samsungPay === "boolean" ? c.samsungPay : null,
      salary_transfer_required: typeof c.salaryTransferRequired === "boolean" ? c.salaryTransferRequired : null,
    };
    const cols = Object.keys(row);
    const vals = cols.map((k) => (k === "earn_rates" && row[k] ? JSON.stringify(row[k]) : row[k]));
    const ex = existingCards.get(c.slug);
    if (ex) {
      stats.cardsUpdated++;
      if (APPLY) await db.query(`update credit_cards set ${cols.filter((k) => k !== "slug").map((k, i) => `${k}=$${i + 2}`).join(", ")}, archived_at=null, updated_at=now() where slug=$1`, [row.slug, ...cols.filter((k) => k !== "slug").map((k) => (k === "earn_rates" && row[k] ? JSON.stringify(row[k]) : row[k]))]);
    } else {
      stats.cardsNew++;
      if (APPLY) await db.query(`insert into credit_cards (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")})`, vals);
    }
    console.log(`${ex ? "card ~" : "card +"} ${c.bankSlug.padEnd(9)} ${c.slug.padEnd(44)} fee=${row.annual_fee ?? "-"} ${img ? "img" : "   "}`);
  }
  for (const [slug, ex] of existingCards) {
    if (seen.has(slug) || ex.archived_at) continue;
    stats.cardsArchived++;
    if (APPLY) await db.query("update credit_cards set archived_at=now(), status='discontinued', updated_at=now() where slug=$1", [slug]);
    console.log("card x (archived old sample) " + slug);
  }
  if (APPLY) await db.query("commit");
  console.log(`\n=== ${APPLY ? "APPLIED" : "DRY RUN"}: banks +${stats.banksNew} ~${stats.banksUpdated} · cards +${stats.cardsNew} ~${stats.cardsUpdated} archived ${stats.cardsArchived} · with image ${stats.withImage} ===`);
  if (!APPLY) console.log("Nothing was written. Re-run with --apply to write.");
} catch (e) {
  if (APPLY) await db.query("rollback").catch(() => {});
  console.error("FAILED — nothing was written:", e.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
