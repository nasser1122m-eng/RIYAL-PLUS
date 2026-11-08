// ADD-ONLY import of newly researched cards into the Riyal+ database.
//
//   node --env-file=.env scripts/src/add-new-cards.mjs data/cards-research/new-cards-2026-11-07.json            (dry run)
//   node --env-file=.env scripts/src/add-new-cards.mjs data/cards-research/new-cards-2026-11-07.json --apply    (writes)
//
// Unlike import-cards.mjs this script NEVER updates or archives anything that is already in the database:
//   - a bank is inserted only when its slug is new (existing banks are left exactly as they are);
//   - a card is inserted only when its slug is new (an existing slug is reported and skipped);
//   - credit, charge, prepaid and debit cards are all accepted.
// The row mapping (summary, earn rates, image path, source line) is the same as import-cards.mjs, so new cards look
// exactly like the existing ones on the site. Everything runs in one transaction: all or nothing.

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const require = createRequire(path.join(root, "lib/db/package.json"));
const { Client } = require("pg");

const APPLY = process.argv.includes("--apply");
const dir = path.join(root, "data", "cards-research");
const dataArg = process.argv.slice(2).find((a) => a.endsWith(".json"));
if (!dataArg) { console.error("Give the research file, e.g. data/cards-research/new-cards-2026-11-07.json"); process.exit(1); }
const data = JSON.parse(readFileSync(path.resolve(root, dataArg), "utf8"));
let manifest = { cards: {}, banks: {} };
try { manifest = JSON.parse(readFileSync(path.join(dir, "images-manifest.json"), "utf8")); } catch { console.log("(no images-manifest.json — cards will be added without images)"); }

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL missing in .env"); process.exit(1); }
const db = new Client({ connectionString: url, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: false } });
db.on("error", (e) => console.error("[db] connection error:", e.message));

const NETWORKS = new Set(["visa", "mastercard", "amex", "mada"]);
const TIERS = new Set(["classic", "gold", "platinum", "signature", "infinite", "world", "world_elite"]);
const CATS = new Set(["cashback", "travel", "miles", "no_fee", "dining", "shopping", "premium", "islamic", "starter"]);
const TYPES = new Set(["credit", "charge", "prepaid", "debit"]);
const publicPath = (file) => (file ? "/" + file.replace(/^artifacts\/qaren\/public\//, "") : null);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const arr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()) : []);
const earn = (c) => {
  const e = c.earnRates;
  if (!e || typeof e !== "object") return null;
  const keys = ["dining", "travel", "groceries", "fuel", "online", "shopping", "international", "other"];
  if (!keys.some((k) => typeof e[k] === "number")) return null;
  const base = num(c.cashbackRate) ?? num(c.pointsPerRiyal) ?? num(c.milesPerRiyal) ?? num(e.other) ?? 0;
  return Object.fromEntries(keys.map((k) => [k, num(e[k]) ?? base]));
};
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
  if (c.summaryAr) return c.summaryAr; // a card may carry its own reviewed summary (e.g. prepaid / business cards)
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

const stats = { banksNew: 0, banksKept: 0, cardsNew: 0, cardsSkipped: 0, withImage: 0, problems: 0 };

await db.connect();
try {
  if (APPLY) await db.query("begin");
  const existingBanks = new Map((await db.query("select id, slug, brand_color from banks")).rows.map((r) => [r.slug, r]));
  const existingCards = new Set((await db.query("select slug from credit_cards")).rows.map((r) => r.slug));
  const bankId = new Map([...existingBanks].map(([slug, r]) => [slug, r.id]));
  const brand = new Map([...existingBanks].map(([slug, r]) => [slug, r.brand_color]));

  for (const b of data.banks || []) {
    if (existingBanks.has(b.slug)) { stats.banksKept++; console.log(`bank = ${b.slug} (already in the database — left as is)`); continue; }
    const logo = publicPath(manifest.banks?.[b.slug]?.file);
    const row = [b.slug, b.nameAr, b.nameEn || b.slug, b.shortNameAr || null, logo, b.brandColor || "#0F172A", false, b.bankType || "traditional", b.website || null, "الموقع الرسمي", b.sourceUrl || b.website || null];
    stats.banksNew++;
    if (APPLY) {
      const r = await db.query("insert into banks (slug, name_ar, name_en, short_name_ar, logo_url, brand_color, is_islamic, bank_type, website, source, source_url) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id", row);
      bankId.set(b.slug, r.rows[0].id);
    } else bankId.set(b.slug, -1);
    brand.set(b.slug, b.brandColor || "#0F172A");
    console.log(`bank + ${b.slug} ${b.nameAr}${logo ? "  logo: " + logo : "  (no logo)"}`);
  }

  for (const c of data.cards) {
    if (existingCards.has(c.slug)) { stats.cardsSkipped++; console.log(`card = ${c.slug} (already in the database — skipped, nothing changed)`); continue; }
    if (!bankId.has(c.bankSlug)) { stats.problems++; console.log(`card ! ${c.slug}: bank ${c.bankSlug} not found — skipped`); continue; }
    if (!TYPES.has(c.cardType)) { stats.problems++; console.log(`card ! ${c.slug}: unknown card type ${c.cardType} — skipped`); continue; }
    const imgEntry = manifest.cards?.[c.slug];
    const img = publicPath(imgEntry?.file) ? publicPath(imgEntry.file) + (imgEntry.bytes ? `?v=${imgEntry.bytes}` : "") : null;
    if (img) stats.withImage++;
    const row = {
      slug: c.slug, bank_id: bankId.get(c.bankSlug), name_ar: c.nameAr, name_en: c.nameEn || null, image_url: img, image_alt_ar: img ? `صورة ${c.nameAr}` : null,
      network: NETWORKS.has(c.network) ? c.network : null, tier: TIERS.has(c.tier) ? c.tier : null,
      card_art_color: brand.get(c.bankSlug) || "#1E293B",
      annual_fee: num(c.annualFee), first_year_free: !!c.firstYearFree, min_salary: num(c.minSalary), cashback_rate: num(c.cashbackRate), cashback_max_monthly: num(c.cashbackMaxMonthly),
      points_program: c.pointsProgram || null, points_per_riyal: num(c.pointsPerRiyal), point_value_sar: num(c.pointValueSar), miles_program: c.milesProgram || null, miles_per_riyal: num(c.milesPerRiyal),
      lounge_access: !!c.loungeAccess, lounge_visits_per_year: Number.isInteger(c.loungeVisitsPerYear) ? c.loungeVisitsPerYear : null, foreign_tx_fee: num(c.foreignTxFee),
      benefits_ar: arr(c.benefitsAr), travel_benefits_ar: arr(c.travelBenefitsAr), insurance_benefits_ar: arr(c.insuranceBenefitsAr), welcome_bonus_ar: c.welcomeBonusAr || null,
      categories: arr(c.categories).filter((x) => CATS.has(x)), is_islamic: c.isIslamic === true, summary_ar: summary(c), earn_rates: earn(c),
      source: `الموقع الرسمي للبنك — تم التحقق ${c.checkedAt || data.generatedAt}`, source_url: c.sourceUrl || null, terms_url: c.termsUrl || c.feesSourceUrl || null, apply_url: c.applyUrl || null,
      card_type: c.cardType, status: "active", additional_card_fee: num(c.additionalCardFee), apple_pay: typeof c.applePay === "boolean" ? c.applePay : null, samsung_pay: typeof c.samsungPay === "boolean" ? c.samsungPay : null,
      salary_transfer_required: typeof c.salaryTransferRequired === "boolean" ? c.salaryTransferRequired : null,
    };
    if (c.limitationsAr) row.limitations_ar = arr(c.limitationsAr);
    if (c.eligibilityAr) row.eligibility_ar = c.eligibilityAr;
    const cols = Object.keys(row);
    const vals = cols.map((k) => (k === "earn_rates" && row[k] ? JSON.stringify(row[k]) : row[k]));
    stats.cardsNew++;
    if (APPLY) await db.query(`insert into credit_cards (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")})`, vals);
    console.log(`card + ${c.bankSlug.padEnd(8)} ${c.slug.padEnd(36)} ${c.cardType.padEnd(7)} fee=${row.annual_fee ?? "-"} ${img ? "img" : "NO IMAGE"}  | ${row.summary_ar ?? ""}`);
  }
  if (APPLY) await db.query("commit");
  console.log(`\n=== ${APPLY ? "APPLIED" : "DRY RUN"}: banks +${stats.banksNew} (kept ${stats.banksKept}) · cards +${stats.cardsNew} (skipped ${stats.cardsSkipped} already there) · with image ${stats.withImage} · problems ${stats.problems} ===`);
  if (!APPLY) console.log("Nothing was written. Run the 'add' launcher to write.");
} catch (e) {
  if (APPLY) await db.query("rollback").catch(() => {});
  console.error("FAILED — nothing was written:", e.message);
  process.exitCode = 1;
} finally {
  await db.end().catch(() => {});
}
