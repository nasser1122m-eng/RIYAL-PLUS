import assert from "node:assert/strict";
import { test } from "node:test";
import type { ScorableCard, SpendingProfileInput } from "../src/lib/scoring";
import { planWallet, WALLET_MIN_GAIN_SAR } from "../src/lib/scoring/wallet";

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
const profile = (over: Partial<SpendingProfileInput> = {}): SpendingProfileInput => ({
  monthlySalary: 15000, dining: 2000, groceries: 2000, travel: 0, fuel: 0, online: 0, shopping: 0, international: 0, ...over,
});

const diner = card({ id: 1, nameAr: "مطاعم", annualFee: 200, earnRates: rates({ dining: 10 }) });
const grocer = card({ id: 2, nameAr: "بقالة", annualFee: 150, earnRates: rates({ groceries: 8 }) });
const flat = card({ id: 3, nameAr: "ثابتة", annualFee: 0, cashbackRate: 1 });

test("each category goes to its best card, every fee is counted once and the gain over one card is reported", () => {
  const r = planWallet([diner, grocer, flat], profile());
  assert.equal(r.verdict, "two");
  const w = r.recommended!;
  assert.deepEqual(w.assignments.map((a) => [a.category, a.cardId]), [["dining", 1], ["groceries", 2]]);
  assert.equal(w.totalFees, 350);
  // dining 2000×10%×12 = 2400 − 200, groceries 2000×8%×12 = 1920 − 150
  assert.equal(w.netValue, 2200 + 1770);
  assert.equal(r.singleBest?.cardId, 1); // 2400 + 240 − 200 = 2440
  assert.equal(r.gainOverSingle, 3970 - 2440);
  assert.equal(r.alternatives.three, null, "a third idle card would only add a fee, so no 3-card wallet exists");
});

test("a second card is only recommended when it beats the single card by the documented minimum gain", () => {
  const nearlyUseless = card({ id: 9, nameAr: "هامشية", annualFee: 0, earnRates: rates({ groceries: 1.3 }) });
  const r = planWallet([diner, nearlyUseless], profile());
  // adding it gains 2000×0.3%×12 = 72 < minimum → one card is enough
  assert.ok(72 < WALLET_MIN_GAIN_SAR);
  assert.equal(r.verdict, "single");
  assert.equal(r.recommended, null);
  assert.equal(r.alternatives.two?.netValue, 2440 + 72);
  assert.match(r.reasonsAr[0]!, /بطاقة واحدة تكفيك/);
});

test("international spend is assigned by FX-adjusted rate and charged only to that card", () => {
  const highRateHighFx = card({ id: 4, nameAr: "رسوم عالية", earnRates: rates({ international: 3 }), foreignTxFee: 2.75 });
  const noFx = card({ id: 5, nameAr: "بلا رسوم", earnRates: rates({ international: 1.5 }), foreignTxFee: 0 });
  const r = planWallet([highRateHighFx, noFx, diner], profile({ international: 3000 }));
  const w = r.recommended!;
  assert.equal(w.assignments.find((a) => a.category === "international")?.cardId, 5);
  assert.equal(w.totalForeignTxCost, 0);
  // Groceries earn 1% on both remaining cards, so either holder yields the same 2,980 net; the
  // engine must still price it exactly and name the FX-free card's role from its categories.
  assert.equal(w.netValue, 2980);
  const holder = w.cards.find((c) => c.cardId === 5)!;
  assert.ok(holder.categories.includes("international"));
  assert.match(holder.roleAr, /^لل.*مشتريات الدولية$/);
  assert.ok(w.cards.every((c) => c.cardId === 5 || c.foreignTxCost === 0));
});

test("monthly caps are respected and relieved by moving spend to the other card", () => {
  const capped = card({ id: 6, nameAr: "مسقوفة", earnRates: rates({ dining: 10, groceries: 10 }), cashbackMaxMonthly: 100 });
  const steady = card({ id: 7, nameAr: "مستقرة", earnRates: rates({ dining: 3, groceries: 3 }) });
  const r = planWallet([capped, steady], profile(), { size: "two" });
  const w = r.recommended!;
  const cappedPlan = w.cards.find((c) => c.cardId === 6)!;
  assert.ok(cappedPlan.yearlyRewards <= 1200, "the cap is never exceeded");
  assert.equal(cappedPlan.categories.length, 1, "one category moved off the capped card");
  assert.equal(w.netValue, 1200 + 2000 * 0.03 * 12);
});

test("ineligible and unknown-fact cards are excluded and miles cards are reported, not valued", () => {
  const rich = card({ id: 10, nameAr: "راتب عالٍ", minSalary: 50000, earnRates: rates({ dining: 20 }) });
  const unknownFee = card({ id: 11, nameAr: "رسوم مجهولة", annualFee: null, earnRates: rates({ dining: 20 }) });
  const unknownFx = card({ id: 12, nameAr: "عملات مجهولة", foreignTxFee: null, earnRates: rates({ dining: 20 }) });
  const miles = card({ id: 13, nameAr: "أميال", milesProgram: "برنامج", milesPerRiyal: 1 });
  const r = planWallet([diner, grocer, rich, unknownFee, unknownFx, miles], profile({ international: 500 }));
  const used = new Set(r.recommended!.cards.map((c) => c.cardId));
  assert.ok(!used.has(10) && !used.has(11) && !used.has(12) && !used.has(13));
  assert.deepEqual(r.milesCardIds, [13]);
  assert.equal(r.excludedUnknownCount, 2);
  assert.equal(r.candidateCount, 2);
});

test("forced sizes return that size even when it is not worth it, with the honest comparison", () => {
  const spare = card({ id: 14, nameAr: "احتياطية", earnRates: rates({ groceries: 1.2 }) });
  const r = planWallet([diner, spare], profile(), { size: "two" });
  assert.equal(r.verdict, "two");
  assert.equal(r.recommended?.size, 2);
  assert.ok(r.gainOverSingle! < WALLET_MIN_GAIN_SAR);
  const three = planWallet([diner, spare], profile(), { size: "three" });
  assert.equal(three.verdict, "none");
  assert.match(three.reasonsAr[0]!, /ثلاث بطاقات/);
});

test("owned cards are valued together and the single best addition must clear the minimum gain", () => {
  const r = planWallet([diner, grocer, flat], profile(), { ownedCardIds: [3] });
  assert.equal(r.current?.wallet?.netValue, 4000 * 0.01 * 12);
  assert.equal(r.current?.bestAddition?.cardId, 1);
  assert.equal(r.current?.bestAddition?.gain, 2440 - 480); // diner takes dining (2200), flat keeps groceries (240)
  const complete = planWallet([diner, grocer, flat], profile(), { ownedCardIds: [1, 2] });
  assert.equal(complete.current?.bestAddition, null);
  const owningIneligible = planWallet([diner, card({ id: 15, nameAr: "مملوكة", minSalary: 90000 })], profile(), { ownedCardIds: [15] });
  assert.equal(owningIneligible.current?.unvaluedCardIds.length, 0, "an owned card is valued even above the salary rule");
});

test("results are deterministic across input order", () => {
  const cards = [diner, grocer, flat, card({ id: 20, nameAr: "وقود", earnRates: rates({ fuel: 6 }) })];
  const p = profile({ fuel: 800, international: 400 });
  const a = JSON.stringify(planWallet(cards, p));
  const b = JSON.stringify(planWallet([...cards].reverse(), p));
  assert.equal(a, b);
});

test("no spend and no eligible card are explicit", () => {
  assert.equal(planWallet([diner], profile({ dining: 0, groceries: 0 })).verdict, "none");
  const none = planWallet([card({ id: 30, nameAr: "x", minSalary: 99999 })], profile());
  assert.equal(none.verdict, "none");
  assert.match(none.reasonsAr[0]!, /لا توجد بطاقة مؤهلة/);
});

test("an asymmetric capped card is split correctly instead of being abandoned (auto, forced two, current wallet, best addition)", () => {
  // A: 10% on both categories but capped at 100 SAR/month → 1,200/yr alone.
  // B: 1% dining, 9% groceries, uncapped → 2,400/yr alone (the best single).
  // Optimum: dining → A (1,200 capped), groceries → B (2,160) = 3,360/yr.
  const a = card({ id: 40, nameAr: "مسقوفة", earnRates: rates({ dining: 10, groceries: 10 }), cashbackMaxMonthly: 100 });
  const b = card({ id: 41, nameAr: "بقالة فقط", earnRates: rates({ dining: 1, groceries: 9 }) });
  const auto = planWallet([a, b], profile());
  assert.equal(auto.verdict, "two");
  assert.equal(auto.recommended?.netValue, 3360);
  assert.deepEqual(auto.recommended?.assignments.map((x) => [x.category, x.cardId]), [["dining", 40], ["groceries", 41]]);
  assert.equal(auto.singleBest?.cardId, 41);
  assert.equal(auto.gainOverSingle, 960);
  assert.equal(planWallet([a, b], profile(), { size: "two" }).recommended?.netValue, 3360);
  const owned = planWallet([a, b], profile(), { ownedCardIds: [40] });
  assert.equal(owned.current?.wallet?.netValue, 1200);
  assert.equal(owned.current?.bestAddition?.cardId, 41);
  assert.equal(owned.current?.bestAddition?.gain, 2160);
  const both = planWallet([a, b], profile(), { ownedCardIds: [40, 41] });
  assert.equal(both.current?.wallet?.netValue, 3360);
  assert.equal(both.current?.bestAddition, null);
});

test("an owned card that earns nothing on this spend still costs its fee in the current wallet", () => {
  const idle = card({ id: 50, nameAr: "خاملة", annualFee: 300, earnRates: rates({}, 0.5) });
  const r = planWallet([diner, idle], profile(), { ownedCardIds: [50, 1] });
  // diner takes everything (2,440 incl. groceries at 1%) and the idle card still costs 300.
  assert.equal(r.current?.wallet?.netValue, 2440 - 300);
  assert.equal(r.current?.wallet?.cards.find((c) => c.cardId === 50)?.categories.length, 0);
});

test("a specialist card is found even behind a dozen stronger single-card generalists", () => {
  // 12 fee-free 2%-everywhere generalists, one 10% card capped at 50 SAR/month, and one
  // 9%-dining specialist earning nothing elsewhere. Spend: dining 1,000, groceries 1,000, fuel 10,000.
  const generalists = Array.from({ length: 12 }, (_, i) => card({ id: 100 + i, nameAr: `عامة ${i + 1}`, earnRates: rates({}, 2) }));
  const cappedTen = card({ id: 200, nameAr: "مسقوفة", earnRates: rates({}, 10), cashbackMaxMonthly: 50 });
  const diningOnly = card({ id: 201, nameAr: "مطاعم فقط", earnRates: rates({ dining: 9 }, 0) });
  const spend = profile({ dining: 1000, groceries: 1000, fuel: 10000 });
  const r = planWallet([...generalists, cappedTen, diningOnly], spend);
  // Best single: a generalist at 2% of 12,000 = 2,880/yr. Two cards: generalist (groceries+fuel 2,640)
  // + specialist (dining 1,080) = 3,720. Three: + capped card on groceries (600) = 2,400 + 1,080 + 600 = 4,080.
  assert.equal(r.singleBest?.netValue, 2880);
  assert.equal(r.alternatives.two?.netValue, 3720);
  assert.equal(r.alternatives.three?.netValue, 4080);
  assert.equal(r.verdict, "three");
  assert.deepEqual(r.recommended?.cards.map((c) => c.cardId).sort(), [100, 200, 201]);
  const ids = new Set(r.recommended?.cards.map((c) => c.cardId));
  assert.equal(ids.size, 3, "no card may appear twice");
});
