// ريال+: merges the bank-cards reading of 23/29 Dec 2026 (222 cards, 21 issuers) into the site's card list, by slug.
//
// The owner, 31 Dec 2026: «Merge it into our card records by slug (the 156 cards we already had keep their slugs).
// Treat null as "not published", not zero, and read each record's notes and confidence before overwriting a fee.»
//
// What is taken from the new reading, what is kept from ours, and why:
//   - A yearly fee: the new figure when the new record gives one; ours is kept when the new record has none (a
//     bank that shows only a promotion, or no fee table), and says so. A fee from a low-confidence record of a
//     card we did not have is not published.
//   - Whether a fee includes VAT is carried with it (`annualFeeVat`): the engine adds 15% only where the bank says
//     the figure is before VAT.
//   - What a card pays back (rates, caps, points and miles a riyal, the programme) is OURS for a card we already
//     had: the new reading's `cashbackRate` is the headline («up to 10%»), not the rate of ordinary spending, and
//     its `pointsProgram` names cashback schemes too. The few cards whose rates were re-read are in ENGINE below.
//   - A card we did not have gets no rate unless it is in ENGINE: it can be picked as «بطاقتي», never suggested.
//
// usage: node merge.mjs <our-list.json> <new-cards.json> <pictures.json> <out.json> <report.json>
import fs from "node:fs";

const [, , OLD, NEW, PICS, OUT, REPORT] = process.argv;
const ours = JSON.parse(fs.readFileSync(OLD, "utf8")).cards;
const fresh = JSON.parse(fs.readFileSync(NEW, "utf8"));
const pictures = JSON.parse(fs.readFileSync(PICS, "utf8")); // slug -> { url } for the cards that get a new picture
const neu = fresh.cards;
const byNew = new Map(neu.map((card) => [card.slug, card]));
const byOld = new Map(ours.map((card) => [card.slug, card]));

const RATE_KEYS = ["dining", "travel", "groceries", "fuel", "online", "shopping", "international", "other"];
const flat = (rate, more = {}) => ({ ...Object.fromEntries(RATE_KEYS.map((key) => [key, rate])), ...more });

// Rates re-read from the bank's page text saved with the new reading (raw/<slug>.txt), each checked by hand.
const ENGINE = {
  // «أخرى %0.7 لا محدود», fuel 11% (cap 100), restaurants and delivery 5% (200), supermarkets 5% (200),
  // international 2%. We held one flat rate of 1.25% and wrote that the table could not be read in full.
  "snb-cashback-premium": { cashbackRate: 0.7, cashbackMaxMonthly: null, earnRates: flat(0.7, { dining: 5, groceries: 5, fuel: 11, international: 2 }) },
  // New to the list. «% 0.6 Cashback On Domestic Spend, % 1 Cashback On International Spend», no cap.
  "alrajhi-digital-cashback-prepaid": { cashbackRate: 0.6, cashbackMaxMonthly: null, earnRates: flat(0.6, { international: 1 }) },
  // New to the list, for existing holders only. Local 1%, international 1.5%, online 1.25%.
  "riyad-alhilal-world-cashback": { cashbackRate: 1, cashbackMaxMonthly: null, earnRates: flat(1, { international: 1.5, online: 1.25 }) },
};

// 31 Dec 2026, the owner, on the pictures that were looked at one by one: «the cards with wrong images dont add it».
// A card we did not have whose picture in the reading is not the card's own face (a person, a banner, the bank's
// thumbnail that cuts the card, a phone with several cards) is not added. A card we already had stays, without a
// picture, as it was: «just the data is the importaint regarding the old Cards».
const NOT_ADDED = new Set([
  "alrajhi-swar-pro-wearable",
  "bsf-corporate-platinum",
  "bsf-corporate-platinum-low-limit",
  "bsf-disc-mastercard-gold",
  "bsf-disc-visa-classic",
  "bsf-disc-visa-gold",
  "bsf-payday-prepaid",
  "gib-meem-go",
  "riyad-level-up-virtual",
  "stcbank-business-debit",
]);

// Cards for companies, not for a person's own spending: kept in the list, never suggested.
const isBusiness = (card) => (card.categories || []).includes("business") || /\b(corporate|business|purchas(e|ing))\b/i.test(card.nameEn || "");
const isDiscontinued = (card) => /^discontinued/i.test(String(card.notes || ""));

const vatOf = (card) => (card.annualFeeIncludesVat === true ? "included" : card.annualFeeIncludesVat === false ? "excluded" : "unstated");
const day = (value) => String(value || "").slice(0, 10) || null;
const bankOf = new Map(ours.map((card) => [card.bank.slug, { bank: card.bank, bankAr: card.bankAr, bankEn: card.bankEn, bankSlug: card.bankSlug }]));

const report = { fee: [], kept: [], type: [], filled: [], changed: [], added: [], notAdded: [], notRead: [], lowFee: [], noArabicName: [], engine: Object.keys(ENGINE) };
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.011;

/** The fee fields of a card, from the new record when it publishes one, else from ours. */
function feeOf(old, card) {
  if (card && card.annualFee != null) {
    const lowAndNew = !old && card.confidence === "low";
    if (lowAndNew) {
      report.lowFee.push({ slug: card.slug, fee: card.annualFee, why: "a low-confidence record of a card we did not have: the fee is not published" });
      return { annualFee: null, annualFeeVat: null, annualFeeText: card.annualFeeText ?? null, feeReadOn: day(card.checkedAt), feeSourceUrl: card.feesSourceUrl ?? null, feeFrom: "not-published" };
    }
    if (old) {
      const was = old.annualFee;
      const same = was != null && (near(was, card.annualFee) || (card.annualFeeIncludesVat === true && near(was * 1.15, card.annualFee)));
      if (!same) report.fee.push({ slug: card.slug, was, now: card.annualFee, vat: vatOf(card), confidence: card.confidence, text: String(card.annualFeeText || "").slice(0, 220), notes: String(card.notes || "").slice(0, 260) });
    }
    return { annualFee: card.annualFee, annualFeeVat: vatOf(card), annualFeeText: card.annualFeeText ?? null, feeReadOn: day(card.checkedAt), feeSourceUrl: card.feesSourceUrl ?? card.sourceUrl ?? null, feeFrom: "reading" };
  }
  if (old && old.annualFee != null) {
    if (card) report.kept.push({ slug: old.slug, fee: old.annualFee, readOn: day(old.updatedAt), confidence: card.confidence, why: String(card.notes || "").slice(0, 240) });
    return { annualFee: old.annualFee, annualFeeVat: "unstated", annualFeeText: card?.annualFeeText ?? null, feeReadOn: day(old.updatedAt), feeSourceUrl: old.sourceUrl ?? null, feeFrom: card ? "earlier-reading" : "not-reread" };
  }
  return { annualFee: null, annualFeeVat: null, annualFeeText: card?.annualFeeText ?? null, feeReadOn: day(card?.checkedAt ?? old?.updatedAt), feeSourceUrl: card?.feesSourceUrl ?? null, feeFrom: "not-published" };
}

/** A field of ours filled or corrected from the new record, unless that record is low confidence. */
function take(old, card, field, { allow = () => true } = {}) {
  const now = card[field];
  if (now == null || card.confidence === "low" || !allow(now)) return old[field] ?? null;
  const was = old[field];
  const norm = (value) => (typeof value === "string" ? value.trim().toLowerCase() : value);
  if (was == null) report.filled.push({ slug: old.slug, field, now });
  else if (norm(was) !== norm(now)) report.changed.push({ slug: old.slug, field, was, now });
  return now;
}

const out = [];
for (const old of ours) {
  const card = byNew.get(old.slug);
  if (!card) {
    report.notRead.push(old.slug);
    out.push({ ...old, ...feeOf(old, null), checkedAt: null, confidence: null });
    continue;
  }
  if (old.cardType !== card.cardType && card.confidence !== "low") report.type.push({ slug: old.slug, was: old.cardType, now: card.cardType });
  const engine = ENGINE[old.slug] || {};
  out.push({
    ...old,
    cardType: card.confidence !== "low" ? card.cardType : old.cardType,
    network: take(old, card, "network"),
    tier: take(old, card, "tier"),
    // «Not labeled Islamic» on the page read is not the bank saying the card is conventional: ours is kept then.
    isIslamic: take(old, card, "isIslamic", { allow: (value) => value === true || old.isIslamic == null }),
    minSalary: take(old, card, "minSalary"),
    salaryTransferRequired: take(old, card, "salaryTransferRequired"),
    firstYearFree: take(old, card, "firstYearFree"),
    foreignTxFee: take(old, card, "foreignTxFee"),
    loungeAccess: take(old, card, "loungeAccess"),
    // Only where ours is empty: the new figure is sometimes the number of lounges, not of visits.
    loungeVisitsPerYear: take(old, card, "loungeVisitsPerYear", { allow: (value) => typeof value === "number" && old.loungeVisitsPerYear == null }),
    applePay: take(old, card, "applePay"),
    additionalCardFee: old.additionalCardFee ?? (typeof card.additionalCardFee === "number" ? card.additionalCardFee : null),
    ...feeOf(old, card),
    ...engine,
    imageUrl: old.imageUrl || pictures[old.slug]?.url || null,
    applyUrl: card.applyUrl || old.applyUrl || null,
    termsUrl: card.termsUrl || old.termsUrl || null,
    sourceUrl: card.sourceUrl || old.sourceUrl || null,
    source: `الموقع الرسمي للبنك — قراءة ${day(card.checkedAt)}`,
    // The day the card's page was last read. Its rates are ours unless the card is in ENGINE; the cashback cards
    // were compared with the new reading one by one before this date was moved.
    updatedAt: `${day(card.checkedAt)}T00:00:00.000Z`,
    checkedAt: day(card.checkedAt),
    confidence: card.confidence,
  });
}

let nextId = Math.max(...ours.map((card) => Number(card.id) || 0), 999) + 1;
for (const card of neu.filter((one) => !byOld.has(one.slug)).sort((a, b) => a.slug.localeCompare(b.slug))) {
  if (NOT_ADDED.has(card.slug)) {
    // Its number is kept for it: adding it back later must not renumber the cards after it, since a saved
    // wallet names its cards by number.
    nextId++;
    report.notAdded.push(card.slug);
    continue;
  }
  const bank = bankOf.get(card.bank);
  if (!bank) throw new Error(`no bank record for ${card.bank} (${card.slug})`);
  const engine = ENGINE[card.slug] || {};
  if (!card.nameAr) report.noArabicName.push(card.slug);
  const status = isDiscontinued(card) ? "discontinued" : "active";
  const business = isBusiness(card);
  report.added.push({ slug: card.slug, bank: card.bank, type: card.cardType, status, business, fee: card.annualFee, confidence: card.confidence, picture: Boolean(pictures[card.slug]?.url) });
  out.push({
    id: nextId++,
    slug: card.slug,
    nameAr: card.nameAr || card.nameEn,
    nameEn: card.nameEn,
    ...bank,
    cardType: card.cardType,
    network: card.network ?? null,
    tier: card.tier ?? null,
    isIslamic: card.isIslamic ?? null,
    status,
    ...(business ? { audience: "business" } : {}),
    ...feeOf(null, card),
    firstYearFree: card.firstYearFree ?? null,
    additionalCardFee: typeof card.additionalCardFee === "number" ? card.additionalCardFee : null,
    minSalary: card.minSalary ?? null,
    salaryTransferRequired: card.salaryTransferRequired ?? null,
    foreignTxFee: card.foreignTxFee ?? null,
    cashbackRate: null,
    cashbackMaxMonthly: null,
    earnRates: flat(0),
    pointsProgram: card.pointsProgram ?? null,
    pointsPerRiyal: card.pointsPerRiyal ?? null,
    pointValueSar: null,
    milesProgram: card.milesProgram ?? null,
    milesPerRiyal: card.milesPerRiyal ?? null,
    ...engine,
    loungeAccess: card.loungeAccess ?? null,
    loungeVisitsPerYear: typeof card.loungeVisitsPerYear === "number" ? card.loungeVisitsPerYear : null,
    applePay: card.applePay ?? null,
    categories: card.categories ?? [],
    catalogNetValue: null,
    rating: null,
    summaryAr: null,
    welcomeBonusAr: null,
    currentOfferAr: null,
    benefitsAr: Array.isArray(card.benefitsAr) ? card.benefitsAr : [],
    travelBenefitsAr: [],
    insuranceBenefitsAr: [],
    imageUrl: pictures[card.slug]?.url || null,
    applyUrl: card.applyUrl ?? null,
    sourceUrl: card.sourceUrl ?? null,
    termsUrl: card.termsUrl ?? null,
    source: `الموقع الرسمي للبنك — قراءة ${day(card.checkedAt)}`,
    updatedAt: `${day(card.checkedAt)}T00:00:00.000Z`,
    checkedAt: day(card.checkedAt),
    confidence: card.confidence,
  });
}

// Nothing of ours may be lost, and no slug may appear twice.
const slugs = out.map((card) => card.slug);
if (new Set(slugs).size !== slugs.length) throw new Error("a slug appears twice");
for (const old of ours) if (!slugs.includes(old.slug)) throw new Error(`lost ${old.slug}`);

fs.writeFileSync(OUT, JSON.stringify({ readOn: "2026-12-23", mergedOn: "2026-12-31", source: "bank-cards-2026-12-29 (the issuers' own pages, read 23 and 29 Dec 2026), merged into the list of 9 Dec 2026", cards: out }));
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
const count = (test) => out.filter(test).length;
if (report.notAdded.length !== NOT_ADDED.size) throw new Error("a card named in NOT_ADDED is not in the reading");
console.log(`cards: ${out.length} (ours ${ours.length}, added ${report.added.length}, not added for their picture ${report.notAdded.length}, ours not re-read ${report.notRead.length})`);
console.log(`fees: changed ${report.fee.length} | ours kept where the new reading has none ${report.kept.length} | not published ${count((c) => c.annualFee == null)} | with VAT ${count((c) => c.annualFeeVat === "included")} | before VAT ${count((c) => c.annualFeeVat === "excluded")} | VAT not stated ${count((c) => c.annualFee != null && c.annualFeeVat === "unstated")}`);
console.log(`types changed ${report.type.length} | fields filled ${report.filled.length} | fields changed ${report.changed.length} | discontinued ${count((c) => c.status === "discontinued")} | business ${count((c) => c.audience === "business")} | with a picture ${count((c) => c.imageUrl)} | no Arabic name ${report.noArabicName.length}`);
