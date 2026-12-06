import test from "node:test";
import assert from "node:assert/strict";

import { cycleOf, type DailyTx } from "./daily";
import type { StatementTx } from "./statement";
import { opsByMonth, opsFrom, type OpsOptions } from "./statement-ops";

const tx = (date: string, merchant: string, amount: number, more: Partial<StatementTx> = {}): StatementTx => ({ date, merchant, amount, ...more });
const base: OpsOptions = { answered: {}, stores: [], verdicts: {}, paid: null, leave: new Set(), have: [] };
const kept = (t: DailyTx) => [t.at, t.merchant, t.amount, t.cat, t.cardId, t.debit ?? false, t.src];

test("a statement's purchases become operations: the amount, the shop, the day, the kind and the card, and nothing else", () => {
  const txs = [tx("2026-10-05", "بنده", 210.5), tx("2026-10-06", "SOFTCO INC", 64.8, { abroad: true, mcc: "5734" }), tx("2026-10-07", "XQZ TRADING EST", 40)];
  const plan = opsFrom(txs, { ...base, paid: { cardId: 7 } });
  assert.deepEqual(plan.add.map(kept), [
    ["2026-10-05T12:00", "بنده", 210.5, "groceries", 7, false, "statement"],
    ["2026-10-06T12:00", "SOFTCO INC", 64.8, "international", 7, false, "statement"],
    ["2026-10-07T12:00", "XQZ TRADING EST", 40, "other", 7, false, "statement"],
  ]);
  assert.deepEqual([plan.held, plan.left], [0, 0]);
  // Only the kept fields, and an id of its own each.
  assert.deepEqual(Object.keys(plan.add[0]!).sort(), ["amount", "at", "cardId", "cat", "id", "key", "merchant", "src"]);
  assert.equal(new Set(plan.add.map((t) => t.id)).size, 3);
});

test("which card paid is said once for the whole statement: one of his, the account's own card, or a card that is not his", () => {
  const txs = [tx("2026-10-05", "بنده", 210.5)];
  assert.deepEqual(opsFrom(txs, { ...base, paid: "debit" }).add.map(kept), [["2026-10-05T12:00", "بنده", 210.5, "groceries", null, true, "statement"]]);
  assert.deepEqual(opsFrom(txs, { ...base, paid: null }).add.map(kept), [["2026-10-05T12:00", "بنده", 210.5, "groceries", null, false, "statement"]]);
});

test("a transfer, a payment through SADAD and money that came in are never operations", () => {
  const txs = [tx("2026-10-01", "TRANSFER TO SOMEONE", 500, { move: true, person: true }), tx("2026-10-02", "SADAD BILL", 300, { move: true }), tx("2026-10-03", "بنده", 0), tx("2026-10-04", "بنده", 99)];
  assert.deepEqual(opsFrom(txs, base).add.map((t) => t.merchant), ["بنده"]);
});

test("what he follows as a commitment is left to «التزاماتي»", () => {
  const txs = [tx("2026-10-15", "STC", 187.45), tx("2026-10-28", "STC", 96.3), tx("2026-10-20", "بنده", 300)];
  const plan = opsFrom(txs, { ...base, leave: new Set(["stc"]) });
  assert.deepEqual(plan.add.map((t) => t.merchant), ["بنده"]);
  assert.equal(plan.left, 2);
});

test("the same statement read twice adds nothing the second time; two coffees the same day are two", () => {
  const txs = [tx("2026-10-04", "QAHWAT ALSABAH", 13), tx("2026-10-04", "QAHWAT ALSABAH", 13), tx("2026-10-05", "QAHWAT ALSABAH", 13)];
  const first = opsFrom(txs, base);
  assert.equal(first.add.length, 3, "two purchases the same in every way are two purchases");
  assert.equal(new Set(first.add.map((t) => t.key)).size, 3);
  const second = opsFrom(txs, { ...base, have: first.add });
  assert.deepEqual([second.add.length, second.held], [0, 3]);
  // A longer statement over the same days: only what is new.
  const longer = opsFrom([...txs, tx("2026-10-09", "QAHWAT ALSABAH", 13)], { ...base, have: first.add });
  assert.deepEqual([longer.add.map((t) => t.at), longer.held], [["2026-10-09T12:00"], 3]);
});

test("a purchase he already recorded from the bank's message is not added again", () => {
  const mine: DailyTx[] = [
    { id: "a1", amount: 210.5, merchant: "PANDA RIYADH 12", at: "2026-10-05T18:40", cat: "groceries", cardId: 7, src: "paste", key: "p|210.5SAR|panda riyadh|1234|2026-10-05T18:40" },
    { id: "a2", amount: 40, merchant: "", at: "2026-10-07T09:00", cat: "other", cardId: null, src: "manual" },
  ];
  const txs = [tx("2026-10-05", "PANDA", 210.5), tx("2026-10-05", "PANDA", 210.5), tx("2026-10-07", "XQZ TRADING EST", 40), tx("2026-10-08", "PANDA", 210.5)];
  const plan = opsFrom(txs, { ...base, have: mine });
  // One of the two the same day was his message; the one he typed with no shop's name is that day's 40; the other day is new.
  assert.deepEqual(plan.add.map((t) => t.at), ["2026-10-05T12:00", "2026-10-08T12:00"]);
  assert.equal(plan.held, 2);
  // Another shop for the same amount the same day is another purchase.
  assert.equal(opsFrom([tx("2026-10-05", "JARIR", 210.5)], { ...base, have: mine }).add.length, 1);
});

test("where they went: counted by his own month", () => {
  const ops = [{ at: "2026-11-02T12:00" }, { at: "2026-11-01T12:00" }, { at: "2026-10-31T12:00" }, { at: "2026-10-04T12:00" }, { at: "2026-09-30T12:00" }];
  assert.deepEqual(opsByMonth(ops, (day) => cycleOf(day, 1).start), [{ start: "2026-11-01", count: 2 }, { start: "2026-10-01", count: 2 }, { start: "2026-09-01", count: 1 }]);
  assert.deepEqual(opsByMonth(ops, (day) => cycleOf(day, 27).start), [{ start: "2026-10-27", count: 3 }, { start: "2026-09-27", count: 2 }]);
});

test("an instalment (a finance company, تابي، تمارا) is no purchase of the month, ticked or not", () => {
  const txs = [tx("2026-10-25", "قسط تمويل شخصي", 1150), tx("2026-10-14", "ONLINE PURCHASE - TABBY", 137.5), tx("2026-10-20", "بنده", 300)];
  const plan = opsFrom(txs, base);
  assert.deepEqual(plan.add.map((t) => t.merchant), ["بنده"]);
  assert.equal(plan.left, 2);
});
