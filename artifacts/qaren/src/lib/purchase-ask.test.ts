/**
 * What «صرفي» asks the engine about his purchases (lib/purchase-ask.ts). What must hold: no shop and no date leaves,
 * only the number of each purchase's month; the purchases go the oldest first, a month whole in one request; a
 * purchase paid with a card is shown a figure when he holds two cards or more, one paid from his account with one
 * card or more; and with one card, what he really paid with it is asked about beside the ones from his account
 * (it used some of that card's monthly cap) and shown nothing. All rows are made up.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { DailyTx } from "./daily";
import { askFor } from "./purchase-ask";

const tx = (id: string, at: string, amount: number, over: Partial<DailyTx> = {}): DailyTx => ({ id, amount, merchant: "متجر تجريبي", at: `${at}T12:00`, cat: "dining", cardId: null, src: "statement", ...over });

test("only amounts, kinds, card ids and the month's number are asked: no shop, no date", () => {
  const { parts } = askFor([tx("a", "2026-11-03", 120, { debit: true }), tx("b", "2026-10-28", 45.5, { cardId: 7, cat: "fuel" })], [7, 9], 1);
  assert.deepEqual(parts, [[{ id: "b", amount: 45.5, category: "fuel", paid: 7, g: 0 }, { id: "a", amount: 120, category: "dining", paid: 0, g: 1 }]]);
  assert.equal(/متجر|2026/.test(JSON.stringify(parts)), false);
});

test("the oldest first, each in its own month of his, from his start day", () => {
  // His month starts on the 25th: the 24th and the 25th of one calendar month are two months of his.
  const list = [tx("c", "2026-11-25", 10, { debit: true }), tx("a", "2026-11-24", 10, { debit: true }), tx("b", "2026-11-24", 10, { debit: true }), tx("d", "2026-12-02", 10, { debit: true })];
  const { parts } = askFor(list, [7], 25);
  assert.deepEqual(parts[0]!.map((x) => [x.id, x.g]), [["a", 0], ["b", 0], ["c", 1], ["d", 1]]);
});

test("who is asked about: a card's purchase with two cards or more, his account's with one or more", () => {
  const list = [tx("debit", "2026-11-03", 50, { debit: true }), tx("card", "2026-11-04", 50, { cardId: 7 }), tx("other", "2026-11-05", 50, { cardId: 99 }), tx("none", "2026-11-06", 50), tx("back", "2026-11-07", -50, { debit: true })];
  // No card of his: nothing to compare with.
  assert.deepEqual(askFor(list, [], 1).parts, []);
  // Two cards: the account's purchase and the one paid with his card. A card that is not his, a purchase with no
  // card said, and money back are not asked about.
  assert.deepEqual(askFor(list, [7, 9], 1).parts[0]!.map((x) => x.id), ["debit", "card"]);
  assert.equal(askFor(list, [7, 9], 1).quiet.size, 0);
  // One card: the account's purchase is shown; the one really paid with that card goes with it, shown nothing.
  const one = askFor(list, [7], 1);
  assert.deepEqual([one.parts[0]!.map((x) => x.id), [...one.quiet]], [["debit", "card"], ["card"]]);
  // One card and nothing from his account: nothing to ask.
  assert.deepEqual(askFor([tx("card", "2026-11-04", 50, { cardId: 7 })], [7], 1).parts, []);
});

test("a month is kept whole in a request where it fits", () => {
  const month = (m: string, n: number) => Array.from({ length: n }, (_, i) => tx(`${m}-${String(i).padStart(3, "0")}`, `2026-${m}-${String(1 + (i % 28)).padStart(2, "0")}`, 20, { debit: true }));
  const { parts } = askFor([...month("09", 250), ...month("10", 250), ...month("11", 100)], [7], 1);
  // 250 + 250 would pass the most one request takes: the second month starts a new one, and the third fits with it.
  assert.deepEqual(parts.map((p) => [p.length, [...new Set(p.map((x) => x.g))]]), [[250, [0]], [350, [1, 2]]]);
  for (const p of parts) assert.ok(p.length <= 400);
});
