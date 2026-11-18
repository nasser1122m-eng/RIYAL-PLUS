import assert from "node:assert/strict";
import test from "node:test";
import type { CreditCard } from "@workspace/api-client-react";
import { answerWhy, catalogueCounts, profileForSpend, weeklyFigures } from "./home-figures";

const card = (over: Partial<CreditCard> & { id: number; nameAr: string; bankId: number }): CreditCard =>
  ({
    slug: `c${over.id}`, status: "active", bank: { nameAr: `بنك ${over.bankId}` }, annualFee: 0, cashbackRate: null, earnRates: null,
    pointsProgram: null, pointsPerRiyal: null, milesProgram: null, milesPerRiyal: null, loungeAccess: false, loungeVisitsPerYear: null,
    ...over,
  }) as unknown as CreditCard;

test("the spend profile keeps the engine's proportions and sums to the monthly figure", () => {
  const p = profileForSpend(6000);
  assert.equal(p.monthlySpend, 6000);
  assert.equal(p.dining + p.travel + p.groceries + p.fuel + p.online + p.shopping + p.international + p.other, 6000);
  assert.equal(p.dining, 1000);
  assert.equal(profileForSpend(3000).groceries, 750);
});

test("the reason names the two strongest categories, or the flat rate, or the miles rate", () => {
  assert.equal(answerWhy({ cashbackRate: 0.5, earnRates: { dining: 10, groceries: 5, fuel: 0.5 } as never, pointsProgram: null, pointsPerRiyal: null, milesProgram: null, milesPerRiyal: null }), "10% على المطاعم و5% على البقالة — أهم بندين في صرفك.");
  assert.equal(answerWhy({ cashbackRate: 1.5, earnRates: { other: 1.5 } as never, pointsProgram: null, pointsPerRiyal: null, milesProgram: null, milesPerRiyal: null }), "1.5% كاش باك على كل المشتريات.");
  assert.equal(answerWhy({ cashbackRate: null, earnRates: null, pointsProgram: null, pointsPerRiyal: null, milesProgram: "الفرسان", milesPerRiyal: 0.4 }), "ميل لكل 2.5 ريال في برنامج الفرسان.");
});

test("the four figures each take the best card by their written criterion", () => {
  const cards = [
    card({ id: 1, nameAr: "أ", bankId: 1, cashbackRate: 1.5, annualFee: 1000 }),
    card({ id: 2, nameAr: "ب", bankId: 2, cashbackRate: 0.5, earnRates: { dining: 10, groceries: 5 } as never, annualFee: 500 }),
    card({ id: 3, nameAr: "ج", bankId: 3, loungeAccess: true, annualFee: 0, loungeVisitsPerYear: 2 }),
    card({ id: 4, nameAr: "د", bankId: 3, loungeAccess: true, annualFee: 300 }),
    card({ id: 5, nameAr: "هـ", bankId: 4, milesProgram: "الفرسان", milesPerRiyal: 0.4, annualFee: 1000 }),
    card({ id: 6, nameAr: "و", bankId: 4, milesProgram: "الفرسان", milesPerRiyal: 0.4, annualFee: 2000 }),
    card({ id: 7, nameAr: "ز", bankId: 5, cashbackRate: 9, status: "archived" as never }),
  ];
  const f = Object.fromEntries(weeklyFigures(cards).map((x) => [x.key, x]));
  assert.equal(f.base_cashback.value + f.base_cashback.unit, "1.5%");
  assert.equal(f.base_cashback.who, "أ — بنك 1 · رسوم 1,000 ريال");
  assert.equal(f.category_cashback.value + f.category_cashback.unit, "10%");
  assert.equal(f.category_cashback.criterion, "أعلى كاش باك على فئة واحدة (المطاعم)");
  assert.deepEqual([f.lounge_fee.value, f.lounge_fee.unit], ["0", "ريال"]);
  assert.equal(f.lounge_fee.who, "ج — بنك 3 · زيارتين بالسنة");
  assert.deepEqual([f.miles.value, f.miles.unit, f.miles.criterion], ["2.5", "ريال للميل", "أقل ريالات لكل ميل"]);
  assert.equal(f.miles.slug, "c5");
  assert.deepEqual(catalogueCounts(cards), { cards: 6, banks: 4 });
});

test("a figure is skipped, not invented, when no card qualifies", () => {
  const f = weeklyFigures([card({ id: 1, nameAr: "أ", bankId: 1 })]);
  assert.deepEqual(f, []);
});
