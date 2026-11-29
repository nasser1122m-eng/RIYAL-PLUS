import assert from "node:assert/strict";
import { test } from "node:test";

import type { Recurring } from "./statement";
import { PLUS_PRICE, billsBack, cardsBack, worthOffering } from "./statement-pitch";
import { SERVICES } from "./subs-catalog";

const suggested = (net: number, gap: number | null) => ({ suggested: { cardIds: [1, 2], added: [], costly: [], holdings: null, net, heldNet: gap == null ? null : net - gap, gap, checked: true } });
const rec = (name: string, amount: number, over: Partial<Recurring> = {}): Recurring => ({ key: name.toLowerCase(), name, amount, times: 3, day: 5, kind: "sub", every: "month", sure: true, ...over });

test("what comes back on cards is the engine's own figure, never rounded up", () => {
  // No cards of his own: the suggested wallet's return from nothing.
  assert.deepEqual(cardsBack(suggested(2670, null), 0), { yearly: 2670, monthly: 222, over: false });
  // He holds cards: only what the suggested wallet returns over his own.
  assert.deepEqual(cardsBack(suggested(2670, 360.9), 1), { yearly: 360, monthly: 30, over: true });
});

test("no figure where the engine has none, or where it comes to under a riyal a month", () => {
  assert.equal(cardsBack(null, 0), null);
  assert.equal(cardsBack({ suggested: null }, 0), null);
  assert.equal(cardsBack(suggested(2670, 0), 2), null);
  assert.equal(cardsBack(suggested(2670, null), 2), null);
  assert.equal(cardsBack(suggested(11, null), 0), null);
});

test("the subscription is offered only where what comes back covers it twice over", () => {
  assert.equal(PLUS_PRICE, 15);
  assert.equal(worthOffering(29), false);
  assert.equal(worthOffering(30), true);
});

test("a subscription counts only when it is a company's published plan at its published price", () => {
  const netflix = SERVICES.find((s) => s.id === "netflix")!;
  const standard = netflix.plans.find((p) => p.id === "standard")!;
  const under = netflix.plans.find((p) => p.id === standard.down!.to)!;
  const today = "2026-11-29";
  // The plan's own price: the first way down «التزاماتي» knows for it.
  const got = billsBack([rec("NETFLIX.COM", standard.price)], today);
  assert.equal(got.count, 1);
  assert.equal(got.yearly, Math.floor(standard.yearly != null ? standard.price * 12 - standard.yearly : (standard.price - under.price) * 12));
  // A price the company does not publish, a name that is no company's, a transfer, a bill that changes: nothing.
  assert.deepEqual(billsBack([rec("NETFLIX.COM", standard.price + 3)], today), { yearly: 0, count: 0 });
  assert.deepEqual(billsBack([rec("XQZ TRADING EST", standard.price)], today), { yearly: 0, count: 0 });
  assert.deepEqual(billsBack([rec("NETFLIX.COM", standard.price, { person: true })], today), { yearly: 0, count: 0 });
  assert.deepEqual(billsBack([rec("NETFLIX.COM", standard.price, { varies: true })], today), { yearly: 0, count: 0 });
  assert.deepEqual(billsBack([rec("NETFLIX.COM", standard.price, { every: "year" })], today), { yearly: 0, count: 0 });
});
