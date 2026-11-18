import assert from "node:assert/strict";
import test from "node:test";
import type { CreditCard } from "@workspace/api-client-react";
import { CARD_GROUPS, groupCards, isCardGroupKey } from "./card-groups";

// Only the fields the groups read.
const card = (id: number, over: Record<string, unknown> = {}): CreditCard =>
  ({ id, cashbackRate: 1, annualFee: 300, pointsProgram: null, pointsPerRiyal: null, pointValueSar: null, milesProgram: null, milesPerRiyal: null, earnRates: null, catalogNetValue: null, ...over }) as unknown as CreditCard;

const catalogue = [
  card(1, { catalogNetValue: 500, annualFee: 0 }),
  card(2, { cashbackRate: 2, catalogNetValue: null, annualFee: 0 }),
  card(3, { cashbackRate: null, pointsProgram: "نقاط", pointsPerRiyal: 0.5 }),
  card(4, { cashbackRate: null, pointsProgram: "نقاط", pointsPerRiyal: 1, pointValueSar: 0.01, catalogNetValue: 50, annualFee: 0 }),
  card(5, { cashbackRate: null, milesProgram: "الفرسان", milesPerRiyal: 1 / 3 }),
  card(6, { cashbackRate: null, milesProgram: "الفرسان", milesPerRiyal: 0.5, annualFee: 0 }),
  card(7, { cashbackRate: null, annualFee: 150 }),
  card(8, { cashbackRate: null, annualFee: null }),
];

test("every group states its criterion and a card sits in each group it qualifies for", () => {
  assert.equal(CARD_GROUPS.length, 5);
  for (const g of CARD_GROUPS) assert.match(g.criterion, /^مرتبة/);
  const byKey = Object.fromEntries(groupCards(catalogue).map((g) => [g.group.key, g.cards.map((c) => c.id)]));
  assert.deepEqual(byKey.cashback, [1, 2], "net value first, unknown last");
  assert.deepEqual(byKey.points, [4, 3], "published point value first, then by fee");
  assert.deepEqual(byKey.miles, [6, 5], "miles per riyal");
  assert.deepEqual(byKey.no_fee, [2, 1, 4, 6], "cashback rate, then net value; a miles card with no fee belongs here too");
  assert.deepEqual(byKey.basic, [7, 8], "annual fee, unknown last");
  assert.ok(isCardGroupKey("no_fee") && !isCardGroupKey("awards"));
});

test("the mini pill is a saved figure in words, never an estimate without its label", () => {
  const pill = Object.fromEntries(CARD_GROUPS.map((g) => [g.key, g.pill]));
  assert.equal(pill.cashback!(catalogue[0]!), "500 ريال بالسنة");
  assert.equal(pill.cashback!(catalogue[1]!), "2%");
  assert.equal(pill.points!(catalogue[3]!), "≈ 50 ريال بالسنة");
  assert.equal(pill.points!(catalogue[2]!), "نقطة لكل 2 ريال");
  assert.equal(pill.miles!(catalogue[4]!), "ميل لكل 3 ريال");
  assert.equal(pill.no_fee!(catalogue[0]!), "كاش باك 1%");
  assert.equal(pill.basic!(catalogue[6]!), "150 ريال");
  assert.equal(pill.basic!(catalogue[7]!), "غير معلن");
});
