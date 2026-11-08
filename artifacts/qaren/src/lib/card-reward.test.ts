import assert from "node:assert/strict";
import test from "node:test";
import { perRiyalText, pointsValuePercent, rewardSummary } from "./card-reward";

const base = { cashbackRate: null, earnRates: null, pointsProgram: null, pointsPerRiyal: null, milesProgram: null, milesPerRiyal: null, pointValueSar: null };

test("cashback cards show a range from the base rate to the highest category rate", () => {
  const r = rewardSummary({ ...base, cashbackRate: 1, earnRates: { dining: 5, groceries: 3, other: 1 } as never });
  assert.deepEqual(r, { kind: "cashback", value: "1%–5%", type: "كاش باك" });
  assert.equal(rewardSummary({ ...base, cashbackRate: 1.5, earnRates: { other: 1.5 } as never }).value, "1.5%");
  assert.equal(rewardSummary({ ...base, cashbackRate: 0.5 }).value, "0.5%");
});

test("cashback only on named categories (base 0) reads «حتى»", () => {
  assert.equal(rewardSummary({ ...base, cashbackRate: 0, earnRates: { dining: 5, groceries: 5, other: 0 } as never }).value, "حتى 5%");
});

test("per-riyal rates are said the way banks publish them", () => {
  assert.equal(perRiyalText(1, "نقطة"), "نقطة لكل ريال");
  assert.equal(perRiyalText(2, "نقطة"), "نقطتان لكل ريال");
  assert.equal(perRiyalText(3, "نقطة"), "3 نقاط لكل ريال");
  assert.equal(perRiyalText(2.5, "نقطة"), "2.5 نقطة لكل ريال");
  assert.equal(perRiyalText(0.1667, "نقطة"), "نقطة لكل 6 ريال");
  assert.equal(perRiyalText(0.3333, "ميل"), "ميل لكل 3 ريال");
  assert.equal(perRiyalText(0.4, "ميل"), "ميل لكل 2.5 ريال");
  assert.equal(perRiyalText(0.2353, "ميل"), "ميل لكل 4.25 ريال");
  assert.equal(perRiyalText(0.075, "نقطة"), "7.5 نقطة لكل 100 ريال");
  assert.equal(perRiyalText(0.6, "نقطة"), "0.6 نقطة لكل ريال");
  assert.equal(perRiyalText(0.75, "نقطة"), "0.75 نقطة لكل ريال");
  assert.equal(perRiyalText(0.15, "نقطة"), "15 نقطة لكل 100 ريال");
  assert.equal(perRiyalText(0.2667, "ميل"), "ميل لكل 3.75 ريال");
  assert.equal(perRiyalText(0.01, "نقطة"), "نقطة لكل 100 ريال");
  assert.equal(perRiyalText(0, "نقطة"), null);
  assert.equal(perRiyalText(null, "نقطة"), null);
});

test("miles cards show miles per riyal in words and never a percent or riyal value", () => {
  const r = rewardSummary({ ...base, milesProgram: "الفرسان", milesPerRiyal: 0.3333, earnRates: { travel: 4 } as never });
  assert.deepEqual(r, { kind: "miles", value: "ميل لكل 3 ريال", type: "أميال" });
  assert.doesNotMatch(r.value!, /%/);
  assert.equal(rewardSummary({ ...base, milesProgram: "الفرسان" }).value, null);
});

test("points cards use their published points per riyal, and say the value only when the bank publishes it", () => {
  const r = rewardSummary({ ...base, pointsProgram: "نقاط", pointsPerRiyal: 1, earnRates: { dining: 2 } as never });
  assert.deepEqual(r, { kind: "points", value: "نقطة لكل ريال", type: "نقاط" });
  const valued = rewardSummary({ ...base, pointsProgram: "نقاط المسافر", pointsPerRiyal: 0.01, pointValueSar: 1 });
  assert.deepEqual(valued, { kind: "points", value: "نقطة لكل 100 ريال", type: "نقاط ≈ 1% قيمة" });
  assert.equal(pointsValuePercent({ pointsPerRiyal: 0.075, pointValueSar: 0.07 }), 0.53);
  assert.equal(pointsValuePercent({ pointsPerRiyal: 1, pointValueSar: null }), null);
  assert.deepEqual(rewardSummary(base), { kind: "none", value: null, type: "" });
});
