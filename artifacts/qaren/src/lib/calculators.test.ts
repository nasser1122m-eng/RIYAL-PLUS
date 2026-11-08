import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateCashback,
  calculateCompoundInterest,
  calculateInvestmentReturn,
  calculateMilesValue,
  calculatePointsValue,
} from "./calculators";

test("cashback handles zero, empty/invalid, negative, and a monthly cap", () => {
  assert.deepEqual(calculateCashback(5_000, 2, 100), {
    monthly: 100,
    yearly: 1_200,
  });
  assert.deepEqual(calculateCashback(5_000, 2, 0), {
    monthly: 100,
    yearly: 1_200,
  });
  assert.deepEqual(calculateCashback(-1, 2), { monthly: 0, yearly: 0 });
  assert.deepEqual(calculateCashback(Number.NaN, Number.NaN), {
    monthly: 0,
    yearly: 0,
  });
  assert.deepEqual(calculateCashback(0, 10), { monthly: 0, yearly: 0 });
});

test("points and miles use only nonnegative supplied values", () => {
  assert.equal(calculatePointsValue(5_000, true, 2, 0.01), 100);
  assert.equal(calculatePointsValue(5_000, false, 2, 0.01), 50);
  assert.equal(calculatePointsValue(-5_000, true, 2, 0.01), 0);
  assert.equal(calculatePointsValue(5_000, true, -2, 0.01), 0);
  assert.equal(calculateMilesValue(5_000, 1, 0.05), 250);
  assert.equal(calculateMilesValue(-5_000, 1, 0.05), 0);
  assert.equal(calculateMilesValue(5_000, 1, Number.NaN), 0);
});

test("annual investment return supports zero-duration and bounded loss rates", () => {
  assert.deepEqual(calculateInvestmentReturn(10_000, 5, 0), {
    totalProfit: 0,
    finalValue: 10_000,
  });
  assert.deepEqual(calculateInvestmentReturn(-10_000, 5, 5), {
    totalProfit: 0,
    finalValue: 0,
  });
  assert.deepEqual(calculateInvestmentReturn(1_000, -100, 1), {
    totalProfit: -1_000,
    finalValue: 0,
  });
  assert.deepEqual(calculateInvestmentReturn(1_000, 5, -1), {
    totalProfit: 0,
    finalValue: 1_000,
  });
});

test("monthly compound interest uses month-end contributions and handles zero years", () => {
  const noReturn = calculateCompoundInterest(1_000, 100, 0, 2);
  assert.equal(noReturn.finalBalance, 3_400);
  assert.equal(noReturn.totalContributions, 3_400);
  assert.equal(noReturn.totalProfit, 0);
  assert.deepEqual(noReturn.timeline, [
    { year: 1, balance: 2_200, contributions: 2_200, profit: 0 },
    { year: 2, balance: 3_400, contributions: 3_400, profit: 0 },
  ]);

  const zeroYears = calculateCompoundInterest(1_000, 500, 5, 0);
  assert.equal(zeroYears.finalBalance, 1_000);
  assert.equal(zeroYears.totalContributions, 1_000);
  assert.equal(zeroYears.totalProfit, 0);
  assert.deepEqual(zeroYears.timeline, []);
});

test("compound interest includes fractional years and treats empty values as zero", () => {
  const fractional = calculateCompoundInterest(0, 100, 0, 1.5);
  assert.equal(fractional.finalBalance, 1_800);
  assert.equal(fractional.totalContributions, 1_800);
  assert.equal(fractional.timeline.length, 1);

  const empty = calculateCompoundInterest(
    Number.NaN,
    -100,
    Number.NaN,
    Number.NaN,
  );
  assert.equal(empty.finalBalance, 0);
  assert.equal(empty.totalContributions, 0);
  assert.equal(empty.totalProfit, 0);
});