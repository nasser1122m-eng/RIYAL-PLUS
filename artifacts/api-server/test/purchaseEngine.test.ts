import assert from "node:assert/strict";
import { test } from "node:test";
import type { ScorableCard } from "../src/lib/scoring";
import {
  estimatePurchase,
  offerSaving,
  rankPurchase,
  spendCategoryForCompany,
  SPEND_CATEGORY_FOR_COMPANY,
  type PurchaseOfferFacts,
} from "../src/lib/scoring/purchase";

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
const offer = (over: Partial<PurchaseOfferFacts> & { id: number }): PurchaseOfferFacts => ({
  discountType: "percent",
  discountPercent: 10,
  cashbackPercent: null,
  maxDiscount: null,
  minSpend: null,
  ...over,
});

test("every directory category maps to a card earn category, with delivery as online and hotels/flights as travel", () => {
  assert.equal(spendCategoryForCompany("dining"), "dining");
  assert.equal(spendCategoryForCompany("delivery"), "online");
  assert.equal(spendCategoryForCompany("hotels"), "travel");
  assert.equal(spendCategoryForCompany("flights"), "travel");
  assert.equal(spendCategoryForCompany("electronics"), "shopping");
  assert.equal(spendCategoryForCompany("something-new"), "other", "unknown categories fall back to other");
  for (const value of Object.values(SPEND_CATEGORY_FOR_COMPANY)) {
    assert.ok(["dining", "travel", "groceries", "fuel", "online", "shopping", "international", "other"].includes(value));
  }
});

test("cashback uses the category rate and the monthly cap", () => {
  const diner = card({ id: 1, nameAr: "مطاعم", earnRates: rates({ dining: 5 }), cashbackMaxMonthly: 20 });
  const small = estimatePurchase(diner, "dining", 200);
  assert.equal(small.status, "valued");
  assert.equal(small.rewardKind, "cashback");
  assert.equal(small.ratePercent, 5);
  assert.equal(small.rewardValue, 10);
  assert.equal(small.capApplied, false);
  const big = estimatePurchase(diner, "dining", 1000);
  assert.equal(big.rewardValue, 20, "50 SAR of cashback is capped at the 20 SAR monthly ceiling");
  assert.equal(big.capApplied, true);
  assert.equal(big.monthlyCap, 20);
});

test("points are valued at their published riyal value and report the points earned", () => {
  const points = card({ id: 2, nameAr: "نقاط", cashbackRate: null, pointsProgram: "x", pointsPerRiyal: 1, pointValueSar: 0.01, earnRates: rates({ travel: 4 }) });
  const r = estimatePurchase(points, "travel", 500);
  assert.equal(r.rewardKind, "points");
  assert.equal(r.ratePercent, 4);
  assert.equal(r.rewardValue, 20);
  assert.equal(r.pointsEarned, 2000);
});

test("miles are never given a riyal value", () => {
  const miles = card({ id: 3, nameAr: "أميال", cashbackRate: null, milesProgram: "الفرسان", milesPerRiyal: 1, earnRates: rates({ travel: 3 }) });
  const r = estimatePurchase(miles, "travel", 400);
  assert.equal(r.status, "miles");
  assert.equal(r.milesEarned, 1200);
  assert.equal(r.rewardValue, null);
  assert.equal(r.totalValue, null);
  assert.equal(r.rank, null);
});

test("a card without a published rate is unknown, never guessed", () => {
  const blank = card({ id: 4, nameAr: "غير معلنة", cashbackRate: null, earnRates: null });
  const r = estimatePurchase(blank, "dining", 300);
  assert.equal(r.status, "unknown");
  assert.equal(r.rewardValue, null);
  assert.equal(r.totalValue, null);
  const points = card({ id: 5, nameAr: "نقاط بلا قيمة", cashbackRate: null, pointsProgram: "x", pointsPerRiyal: 2, pointValueSar: null });
  assert.equal(estimatePurchase(points, "dining", 300).status, "unknown");
});

test("abroad, the FX fee is deducted and an unpublished fee makes the card unknown", () => {
  const abroad = card({ id: 6, nameAr: "دولية", earnRates: rates({ international: 3 }), foreignTxFee: 2 });
  const r = estimatePurchase(abroad, "international", 1000);
  assert.equal(r.rewardValue, 30);
  assert.equal(r.fxFeePercent, 2);
  assert.equal(r.fxCost, 20);
  assert.equal(r.totalValue, 10);
  const noFee = card({ id: 7, nameAr: "رسوم غير معلنة", foreignTxFee: null });
  assert.equal(estimatePurchase(noFee, "international", 1000).status, "unknown");
  assert.equal(estimatePurchase(noFee, "dining", 1000).fxCost, 0, "FX fees only apply abroad");
});

test("offer savings respect max discount, minimum spend and non-percent offers", () => {
  assert.deepEqual(offerSaving(offer({ id: 1, discountPercent: 15 }), 200), { saving: 30, minSpendUnmet: false });
  assert.deepEqual(offerSaving(offer({ id: 2, discountPercent: 50, maxDiscount: 40 }), 200), { saving: 40, minSpendUnmet: false });
  assert.deepEqual(offerSaving(offer({ id: 3, minSpend: 500 }), 200), { saving: null, minSpendUnmet: true });
  assert.deepEqual(offerSaving(offer({ id: 4, discountType: "cashback", discountPercent: null, cashbackPercent: 5 }), 200), { saving: 10, minSpendUnmet: false });
  assert.deepEqual(offerSaving(offer({ id: 5, discountType: "fixed", discountPercent: null }), 200), { saving: null, minSpendUnmet: false });
});

test("ranking adds the store offer to the reward, puts miles and unknown cards after the ranked ones", () => {
  const highRate = card({ id: 1, nameAr: "معدل عالٍ", earnRates: rates({ shopping: 5 }) });
  const withOffer = card({ id: 2, nameAr: "عليها عرض", earnRates: rates({ shopping: 1 }) });
  const miles = card({ id: 3, nameAr: "أميال", cashbackRate: null, milesProgram: "x", milesPerRiyal: 1 });
  const blank = card({ id: 4, nameAr: "غير معلنة", cashbackRate: null });
  const storeOffer = offer({ id: 9, discountPercent: 10 });
  const ranked = rankPurchase([blank, miles, highRate, withOffer], "shopping", 200, (c) => (c.id === 2 ? [storeOffer] : []));
  assert.deepEqual(ranked.map((r) => [r.cardId, r.status, r.rank]), [
    [2, "valued", 1], // 2 + 20 offer
    [1, "valued", 2], // 10
    [3, "miles", null],
    [4, "unknown", null],
  ]);
  assert.equal(ranked[0].offer?.id, 9);
  assert.equal(ranked[0].offerSaving, 20);
  assert.equal(ranked[0].totalValue, 22);
});

test("the offer with the biggest computable saving is picked; an unmet minimum spend loses to a usable offer", () => {
  const c = card({ id: 1, nameAr: "بطاقة" });
  const r = estimatePurchase(c, "dining", 200, [
    offer({ id: 1, discountPercent: 30, minSpend: 300 }),
    offer({ id: 2, discountType: "other", discountPercent: null }),
    offer({ id: 3, discountPercent: 10 }),
  ]);
  assert.equal(r.offer?.id, 3);
  assert.equal(r.offerSaving, 20);
  assert.equal(r.offerMinSpendUnmet, false);
});
