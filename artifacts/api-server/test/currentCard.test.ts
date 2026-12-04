import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateCard, rankCards, type ScorableCard, type SpendingProfileInput } from "../src/lib/scoring";
import {
  ALREADY_BEST_MARGIN_SAR,
  compareCurrentCard,
  explainGap,
} from "../src/lib/scoring/current-card";

const card = (over: Partial<ScorableCard> & { id: number; nameAr: string }): ScorableCard => ({
  annualFee: 0,
  firstYearFree: false,
  minSalary: 5000,
  cashbackRate: 1,
  cashbackMaxMonthly: null,
  pointsProgram: null,
  pointsPerRiyal: null,
  pointValueSar: null,
  milesProgram: null,
  milesPerRiyal: null,
  loungeAccess: false,
  foreignTxFee: 2,
  earnRates: null,
  categories: ["cashback"],
  welcomeBonusAr: null,
  ...over,
});
const rates = (over: Partial<Record<string, number>>, base = 1) => ({
  dining: base, travel: base, groceries: base, fuel: base, online: base, shopping: base, international: base, other: base, ...over,
});

// 2,000 dining + 2,000 groceries + 500 international a month.
const profile: SpendingProfileInput = {
  monthlySalary: 15_000, dining: 2_000, groceries: 2_000, travel: 0, fuel: 0, online: 0, shopping: 0, international: 500,
};

// 1% everywhere, no fee, 2% FX: (4,500 × 1% × 12) − 0 − (500 × 2% × 12) = 540 − 120 = 420.
const flat = card({ id: 1, nameAr: "ثابتة" });
// 5% dining, 1% elsewhere, 300 fee, 0% FX: (2,000 × 5% + 2,500 × 1%) × 12 − 300 = 1,500 − 300 = 1,200.
const diner = card({ id: 2, nameAr: "مطاعم", annualFee: 300, foreignTxFee: 0, earnRates: rates({ dining: 5 }) });
// 1.2% everywhere, no fee, 2% FX: 648 − 120 = 528 → 108 above flat, i.e. just outside the margin.
const nearFlat = card({ id: 3, nameAr: "قريبة", cashbackRate: 1.2 });
const nearer = card({ id: 4, nameAr: "أقرب", cashbackRate: 1.1 }); // 594 − 120 = 474 → 54 above flat.
const miles = card({ id: 5, nameAr: "أميال", milesProgram: "برنامج", milesPerRiyal: 1, cashbackRate: null });
const noFee = card({ id: 6, nameAr: "رسوم غير معلنة", annualFee: null, cashbackRate: 3 });

test("the best card is best-card's first result and the gap is the difference of the two net values", () => {
  const all = [flat, diner, nearFlat];
  const result = compareCurrentCard(all, flat, profile);
  assert.equal(result.best?.cardId, rankCards(all, profile)[0]!.cardId);
  assert.equal(result.best?.cardId, diner.id);
  assert.equal(result.current.netValue, estimateCard(flat, profile).netValue);
  assert.equal(result.current.netValue, 420);
  assert.equal(result.best?.netValue, 1200);
  assert.equal(result.gap, 780);
  assert.equal(result.verdict, "gap");
  assert.equal(result.isCurrentBest, false);
});

test("the reasons itemise categories, the annual fee and FX cost, and add up to the gap", () => {
  const result = compareCurrentCard([flat, diner], flat, profile);
  const total = result.reasons.reduce((sum, r) => sum + r.impact, 0);
  assert.equal(Math.round(total * 100) / 100, result.gap);
  const byKind = Object.fromEntries(result.reasons.map((r) => [r.category ?? r.kind, r]));
  assert.equal(byKind.dining.impact, 960); // (5% − 1%) × 2,000 × 12
  assert.equal(byKind.dining.currentRatePercent, 1);
  assert.equal(byKind.dining.bestRatePercent, 5);
  assert.equal(byKind.annual_fee.impact, -300, "the best card's fee works against it");
  assert.equal(byKind.fx.impact, 120, "the visitor's FX fee is part of the gap");
  assert.equal(result.reasons[0]!.category, "dining", "largest contribution first");
  // Same categories on both sides: nothing to explain.
  assert.deepEqual(explainGap(estimateCard(flat, profile), estimateCard(flat, profile)), []);
});

test("the visitor's card is already the best: no gap, no reasons, a 'best' verdict", () => {
  const result = compareCurrentCard([flat, diner], diner, profile);
  assert.equal(result.verdict, "best");
  assert.equal(result.isCurrentBest, true);
  assert.equal(result.gap, 0);
  assert.deepEqual(result.reasons, []);
});

test("within the margin counts as a strong choice; just outside it does not", () => {
  const close = compareCurrentCard([flat, nearer], flat, profile);
  assert.equal(close.gap, 54);
  assert.ok(close.gap! <= ALREADY_BEST_MARGIN_SAR);
  assert.equal(close.verdict, "close");
  const outside = compareCurrentCard([flat, nearFlat], flat, profile);
  assert.equal(outside.gap, 108);
  assert.equal(outside.verdict, "gap");
});

test("a card left out of the ranking that out-earns the top card is reported as best, never as a negative gap", () => {
  // The ranking holds personal credit cards only, so a visitor's prepaid or business card is not in
  // it, but it can still be valued. (An unpublished minimum salary no longer keeps a card out.)
  const unranked = card({ id: 7, nameAr: "خارج الترتيب", cashbackRate: 10 });
  const result = compareCurrentCard([flat], unranked, profile);
  assert.equal(result.best?.cardId, flat.id);
  assert.equal(result.gap, 0);
  assert.equal(result.verdict, "best");
  assert.equal(result.isCurrentBest, false);
});

test("missing data on the chosen card is named and no gap is invented", () => {
  const unknown = compareCurrentCard([flat, diner, noFee], noFee, profile);
  assert.equal(unknown.current.status, "unknown");
  assert.equal(unknown.current.netValue, null);
  assert.equal(unknown.gap, null);
  assert.equal(unknown.verdict, "unvalued");
  assert.deepEqual(unknown.current.missingAr, ["الرسوم السنوية غير معلنة"]);
  assert.equal(unknown.best?.cardId, diner.id, "the best card is still named");

  const fx = compareCurrentCard([flat], card({ id: 8, nameAr: "عملات غير معلنة", foreignTxFee: null }), profile);
  assert.deepEqual(fx.current.missingAr, ["رسوم المشتريات الدولية غير معلنة"]);

  const m = compareCurrentCard([flat, miles], miles, profile);
  assert.equal(m.current.status, "miles");
  assert.equal(m.gap, null);
  assert.equal(m.verdict, "unvalued");
  assert.match(m.current.missingAr[0]!, /لا نحوّل الأميال إلى ريالات/);
});

test("with no rankable card in the catalogue the verdict says so", () => {
  const result = compareCurrentCard([miles], flat, profile);
  assert.equal(result.best, null);
  assert.equal(result.verdict, "no_best");
  assert.equal(result.gap, null);
});

test("a chosen comparison card replaces the best card in the gap, but best-card's leader is still reported", () => {
  const all = [flat, diner, nearFlat];
  const vsNear = compareCurrentCard(all, flat, profile, nearFlat);
  assert.equal(vsNear.mode, "chosen");
  assert.equal(vsNear.compared?.cardId, nearFlat.id);
  assert.equal(vsNear.compared?.rank, 2);
  assert.equal(vsNear.best?.cardId, diner.id);
  assert.equal(vsNear.gap, 108);
  assert.equal(vsNear.verdict, "gap");

  // The visitor's card beats the chosen one: no negative gap, and the reasons say where it wins.
  const ahead = compareCurrentCard(all, diner, profile, flat);
  assert.equal(ahead.verdict, "best");
  assert.equal(ahead.gap, 0);
  assert.equal(Math.round(ahead.reasons.reduce((s, r) => s + r.impact, 0)), -780);

  // Comparing a card with itself falls back to the best card.
  assert.equal(compareCurrentCard(all, flat, profile, flat).mode, "best");

  // A chosen card without a riyal value is named, and no gap is invented.
  const unvalued = compareCurrentCard(all, flat, profile, noFee);
  assert.equal(unvalued.verdict, "compared_unvalued");
  assert.equal(unvalued.gap, null);
  assert.equal(unvalued.compared?.rank, null);
});
