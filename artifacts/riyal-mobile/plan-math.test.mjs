import test from 'node:test';
import assert from 'node:assert/strict';
import { plans, comparePlan } from './plan-bridge.mjs';

test('28-day and 30-day renewals keep the annual differences before display rounding', () => {
  const cases = [
    ['yaqoot-x', 155, 'yaqoot-2x', 230.54],
    ['salam-74', 160, 'salam-99', 534.83],
  ];
  for (const [id, monthly, next, yearly] of cases) {
    const result = comparePlan('mobile', id, monthly);
    assert.equal(result.candidate.id, next);
    assert.equal(result.year, yearly);
    assert.equal(Math.round(result.diff * 12), Math.round(yearly * 100));
    assert.equal(comparePlan('mobile', next, result.candidate.cost).diff, 0);
  }
});

test('use the prepaid total instead of multiplying a rounded monthly figure by twelve', () => {
  const annual = plans.home.levels.find(p => p.id === 'go-fibre-300-year');
  assert.equal(annual.annualCost, 2628.90);
  assert.equal(annual.cost, 219.08);
});

test('unconfirmed new commitment, promotional price and changed payment type stay out of totals', () => {
  for (const [key, id, amount] of [
    ['home', 'stc-fibre-stream', 402.50],
    ['home', 'mobily-fibre-300', 287.50],
    ['mobile', 'yaqoot-unl', 490],
  ]) {
    const r = comparePlan(key, id, amount);
    assert.equal(r.year, 0);
    assert.equal(r.candidate, null);
    assert.ok(r.conditional);
    assert.doesNotMatch(r.conditional.note, /نفس باقتك أو أكثر/);
  }
  const match = comparePlan('home', 'mobily-fibre-500', 402.50);
  assert.equal(match.candidate.id, 'go-fibre-500');
  assert.equal(match.year, 162);
});

test('a larger social allowance and more text messages keep an otherwise equivalent offer', () => {
  const r = comparePlan('mobile', 'mobily-65', 180);
  assert.equal(r.candidate.id, 'mobily-100');
  assert.equal(r.year, 780);
});

test('list-priced and user-edited bills honour Riyal+ switching thresholds', () => {
  assert.equal(comparePlan('mobile','stc-basic', 90).year, 120);
  assert.equal(comparePlan('mobile','stc-basic', 89.99).year, 0);
  for (const price of [0, -1, NaN, Infinity]) {
    assert.equal(comparePlan('mobile','stc-basic', price).year, 0);
  }
});
