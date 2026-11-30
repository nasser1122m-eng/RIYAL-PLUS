import assert from "node:assert/strict";
import test from "node:test";
import { analyse, wholeParts, budgetOf, categoryOf, cleanDaily, cycleBefore, cycleLabel, cycleOf, filedMonths, fromStatement, pastMonths, planTxs, progressOf, spentUntil, emptyDaily, limitsFromWallet, merchantKey, monthPlan, paceAr, spentByCat, spentIn, type DailyTx } from "./daily";

test("the brief's own example: 4,000 a month, 30 days, day 12, 1,900 spent", () => {
  const p = monthPlan(4000, 1900, 30, 12);
  assert.equal(p.left, 2100);
  assert.equal(p.daysLeft, 19);
  assert.equal(p.perDay, 110);
  assert.equal(p.due, 1600);
  assert.equal(p.gap, 300);
  assert.equal(p.pace, "near");
  assert.equal(paceAr(p), "زايد 300 ريال عن خطتك");
});

test("green at or under the plan, yellow up to a tenth of the budget over it, red beyond", () => {
  assert.equal(monthPlan(4000, 1600, 30, 12).pace, "ok");
  assert.equal(monthPlan(4000, 1000, 30, 12).pace, "ok");
  assert.equal(monthPlan(4000, 2000, 30, 12).pace, "near");
  assert.equal(monthPlan(4000, 2001, 30, 12).pace, "over");
  assert.equal(paceAr(monthPlan(4000, 1600, 30, 12)), "ماشي على خطتك");
  assert.equal(paceAr(monthPlan(4000, 1000, 30, 12)), "أقل من خطتك بـ600 ريال");
});

test("past the budget the figure stays, negative, and a day's share is zero", () => {
  const p = monthPlan(4000, 4250, 30, 20);
  assert.equal(p.left, -250);
  assert.equal(p.perDay, 0);
  assert.equal(p.pace, "over");
  assert.equal(paceAr(p), "زايد 1,583 ريال عن خطتك");
});

test("the last day still has one day left", () => {
  const p = monthPlan(3000, 2400, 30, 30);
  assert.equal(p.daysLeft, 1);
  assert.equal(p.perDay, 600);
});

test("his month runs from his start day to the day before the next one", () => {
  assert.deepEqual(cycleOf("2026-11-12", 1), { start: "2026-11-01", end: "2026-11-30", days: 30, dayNo: 12 });
  assert.deepEqual(cycleOf("2026-11-26", 27), { start: "2026-10-27", end: "2026-11-26", days: 31, dayNo: 31 });
  assert.deepEqual(cycleOf("2026-11-27", 27), { start: "2026-11-27", end: "2026-12-26", days: 30, dayNo: 1 });
  assert.deepEqual(cycleOf("2027-01-05", 27), { start: "2026-12-27", end: "2027-01-26", days: 31, dayNo: 10 });
});

test("a start day the month does not have falls on its last day", () => {
  assert.deepEqual(cycleOf("2027-02-28", 31), { start: "2027-02-28", end: "2027-03-30", days: 31, dayNo: 1 });
  assert.deepEqual(cycleOf("2027-02-27", 31), { start: "2027-01-31", end: "2027-02-27", days: 28, dayNo: 28 });
});

const tx = (over: Partial<DailyTx>): DailyTx => ({ id: Math.random().toString(36), amount: 100, merchant: "x", at: "2026-11-10T12:00", cat: "groceries", cardId: null, src: "manual", ...over });

test("only this month's purchases count, and a refund brings the spending down", () => {
  const c = cycleOf("2026-11-12", 1);
  const txs = [tx({ amount: 85.5 }), tx({ amount: 200, cat: "dining" }), tx({ amount: -50, cat: "dining" }), tx({ amount: 999, at: "2026-10-31T23:59" }), tx({ amount: 70, at: "2026-12-01T00:00" })];
  assert.equal(spentIn(txs, c), 235.5);
  const by = spentByCat(txs, c);
  assert.equal(by.groceries, 85.5);
  assert.equal(by.dining, 150);
  assert.equal(by.fuel, 0);
});

test("the wallet's amounts become the limits, and what they leave of the total is «أخرى»", () => {
  const limits = limitsFromWallet({ total: 8000, amounts: { dining: 1500, groceries: 2000, fuel: 600 } }, true);
  assert.equal(limits.dining, 1500);
  assert.equal(limits.other, 3900);
  assert.equal(budgetOf(limits), 8000);
  assert.equal(budgetOf(limitsFromWallet({ total: 5000, amounts: {} }, false)), 0);
});

test("what is kept is cleaned: no balance, no message text, no unknown field survives", () => {
  const dirty = {
    set: true,
    startDay: 27,
    limits: { dining: 1500.4, nonsense: 9, fuel: -3 },
    txs: [
      { id: "a", amount: 85.5, merchant: "PANDA", at: "2026-11-26T13:05", cat: "groceries", cardId: 42, src: "paste", key: "k", balance: 1234, text: "شراء ..." },
      { id: "a", amount: 10, merchant: "dup id", at: "2026-11-26T13:05", cat: "groceries" },
      { id: "b", amount: 0, merchant: "zero", at: "2026-11-26T13:05" },
      { id: "c", amount: 20, merchant: "bad date", at: "yesterday" },
      { id: "d", amount: -30, merchant: "refund", at: "2026-11-26T14:00", cat: "what" },
    ],
    merchantCats: { panda: "groceries", x: "nope" },
    last4: { "4521": 42, abcd: 1, "12345": 2 },
    balance: 99999,
  };
  const s = cleanDaily(dirty);
  assert.equal(s.startDay, 27);
  assert.equal(s.limits.dining, 1500);
  assert.equal(s.limits.fuel, 0);
  assert.equal(s.txs.length, 2);
  assert.deepEqual(Object.keys(s.txs[0]!).sort(), ["amount", "at", "cardId", "cat", "id", "key", "merchant", "src"]);
  assert.equal(s.txs[1]!.cat, "other");
  assert.deepEqual(s.merchantCats, { panda: "groceries" });
  assert.deepEqual(s.last4, { "4521": 42 });
  assert.equal("balance" in s, false);
  assert.deepEqual(cleanDaily(null), emptyDaily());
});

test("a store's name is looked up without its branch number", () => {
  assert.equal(merchantKey("PANDA RIYADH 12"), "panda riyadh");
  assert.equal(merchantKey("ALDREES-0456"), "aldrees");
  assert.equal(merchantKey("صيدلية النهدي #3"), "صيدليه النهدي");
});

test("a store's kind: his own answer first, then a store of the library, then the names we read", () => {
  const stores = [
    { slug: "noon", nameAr: "نون", nameEn: "Noon", category: "online" },
    { slug: "booking", nameAr: "بوكينج", nameEn: "Booking.com", category: "travel" },
  ];
  assert.equal(categoryOf("NOON.COM RIYADH", {}, stores), "online");
  assert.equal(categoryOf("BOOKING.COM 4432", {}, stores), "travel");
  assert.equal(categoryOf("PANDA RIYADH 12", {}, stores), "groceries");
  assert.equal(categoryOf("ALDREES-0456", {}, stores), "fuel");
  assert.equal(categoryOf("مطعم البيك", {}, stores), "dining");
  assert.equal(categoryOf("NAHDI PHARMACY", {}, stores), null);
  assert.equal(categoryOf("NAHDI PHARMACY 77", { "nahdi pharmacy": "other" }, stores), "other");
  assert.equal(categoryOf("PANDA RIYADH 12", { "panda riyadh": "shopping" }, stores), "shopping");
  assert.equal(categoryOf("", {}, stores), null);
});

test("a month's name: the calendar's, or its two ends when his month starts on another day", () => {
  assert.equal(cycleLabel(cycleOf("2026-11-12", 1)), "نوفمبر 2026");
  assert.equal(cycleLabel(cycleOf("2026-11-26", 27)), "27 أكتوبر إلى 26 نوفمبر");
  assert.equal(cycleBefore(cycleOf("2026-11-12", 1), 1).start, "2026-10-01");
  assert.equal(cycleBefore(cycleOf("2027-01-05", 27), 27).start, "2026-11-27");
});

const history: DailyTx[] = [
  tx({ id: "s1", amount: 4300, at: "2026-09-10T10:00" }),
  tx({ id: "o1", amount: 1500, at: "2026-10-05T10:00" }),
  tx({ id: "o2", amount: 800, at: "2026-10-12T23:59" }),
  tx({ id: "o3", amount: 1400, at: "2026-10-13T00:00" }),
  tx({ id: "n1", amount: 1900, at: "2026-11-08T10:00" }),
];
const kept = { txs: history, startDay: 1, budgets: { "2026-09-01": 4500, "2026-10-01": 4000 }, limits: { ...emptyDaily().limits, other: 3800 } };

test("the months that ended, the latest first, each against the budget he had then", () => {
  const months = pastMonths(kept, "2026-11-12");
  assert.deepEqual(months.map((m) => [m.label, m.budget, m.spent, m.left, m.count]), [
    ["أكتوبر 2026", 4000, 3700, 300, 3],
    ["سبتمبر 2026", 4500, 4300, 200, 1],
  ]);
  // A month whose budget was not kept is read against today's.
  assert.equal(pastMonths({ ...kept, budgets: {} }, "2026-11-12")[0]!.budget, 3800);
  // This month is not a past month.
  assert.equal(pastMonths(kept, "2026-11-12").some((m) => m.cycle.start === "2026-11-01"), false);
});

test("progress: this month against the last, up to the same day, and how many months ended within budget", () => {
  assert.equal(spentUntil(history, cycleOf("2026-10-20", 1), 12), 2300);
  const p = progressOf(kept, "2026-11-12");
  assert.deepEqual(p.sameDay, { dayNo: 12, now: 1900, before: 2300, label: "أكتوبر 2026" });
  assert.equal(p.ended, 2);
  assert.equal(p.within, 2);
  assert.equal(progressOf({ ...kept, budgets: { "2026-09-01": 4000 } }, "2026-11-12").within, 1);
  assert.equal(progressOf({ ...kept, txs: history.slice(4) }, "2026-11-12").sameDay, null);
  // He began recording late last month: there is nothing fair to compare the first days with.
  assert.equal(progressOf({ ...kept, txs: [history[3]!, history[4]!] }, "2026-11-12").sameDay, null);
});

// ---- the plan, and the months a statement added (30 Nov 2026). All rows are made up.

const st = (over: Partial<DailyTx>): DailyTx => tx({ src: "statement", ...over });
const mixed: DailyTx[] = [
  // October, from a statement.
  st({ id: "a", amount: 200, merchant: "PANDA RIYADH 12", cat: "groceries", at: "2026-10-03T12:00" }),
  st({ id: "b", amount: 310.5, merchant: "PANDA RIYADH 7", cat: "groceries", at: "2026-10-19T12:00" }),
  st({ id: "c", amount: 90, merchant: "KUDU", cat: "dining", at: "2026-10-20T12:00" }),
  st({ id: "d", amount: -40, merchant: "KUDU", cat: "dining", at: "2026-10-21T12:00" }),
  // November: one from the statement, one he recorded himself.
  st({ id: "e", amount: 500, merchant: "NOON.COM", cat: "online", at: "2026-11-05T12:00" }),
  tx({ id: "f", amount: 120, merchant: "قهوة الصباح", cat: "dining", at: "2026-11-06T09:10" }),
];
const both = { txs: mixed, startDay: 1, budgets: {}, limits: { ...emptyDaily().limits, other: 3000 } };

test("a statement's purchases are no part of a month's plan: not what is left, not a month that ended, not the comparison", () => {
  assert.deepEqual(planTxs(mixed).map((t) => t.id), ["f"]);
  assert.equal(fromStatement(mixed[0]!), true);
  const mine = { ...both, txs: planTxs(mixed) };
  // November's plan counts what he recorded himself, and that only.
  assert.equal(spentIn(mine.txs, cycleOf("2026-11-12", 1)), 120);
  assert.equal(monthPlan(3000, spentIn(mine.txs, cycleOf("2026-11-12", 1)), 30, 12).left, 2880);
  // October held nothing of his own: it is no month of the plan, and nothing is compared with it.
  assert.deepEqual(pastMonths(mine, "2026-11-12"), []);
  assert.deepEqual([progressOf(mine, "2026-11-12").sameDay, progressOf(mine, "2026-11-12").ended], [null, 0]);
});

test("the months a statement added are filed, the latest first, each with all its purchases; today's month among them", () => {
  const filed = filedMonths(both, "2026-11-12");
  assert.deepEqual(filed.map((m) => [m.label, m.current, m.total, m.count]), [
    ["نوفمبر 2026", true, 620, 2],
    ["أكتوبر 2026", false, 560.5, 4],
  ]);
  // A month with nothing from a statement is not one of them; and his own start day is what divides the months.
  assert.deepEqual(filedMonths({ txs: planTxs(mixed), startDay: 1 }, "2026-11-12"), []);
  assert.deepEqual(filedMonths({ txs: mixed, startDay: 20 }, "2026-11-12").map((m) => [m.label, m.count]), [["20 أكتوبر إلى 19 نوفمبر", 4], ["20 سبتمبر إلى 19 أكتوبر", 2]]);
});

test("a month read as a whole: its total, its kinds with their shares, its shops, and its largest purchase", () => {
  const october = mixed.filter((t) => t.at.startsWith("2026-10"));
  const a = analyse(october);
  // What came back is taken off the total and is not a purchase.
  assert.deepEqual([a.total, a.count, a.average], [560.5, 3, 200]);
  assert.deepEqual(a.kinds, [
    { key: "groceries", sum: 510.5, count: 2, share: 91, whole: 511 },
    { key: "dining", sum: 50, count: 1, share: 9, whole: 50 },
  ]);
  assert.equal(a.kinds.reduce((s, k) => s + k.sum, 0), a.total, "the kinds add up to the total");
  // As the page shows them, in whole riyals and whole per cent: they add up to the total as it is shown, and to 100.
  assert.deepEqual([a.kinds.reduce((s, k) => s + k.whole, 0), a.kinds.reduce((s, k) => s + k.share, 0)], [Math.round(a.total), 100]);
  // Three thirds: each rounds to 33 on its own; shown, they are 34, 33 and 33.
  assert.deepEqual(wholeParts([33.34, 33.33, 33.33], 100), [34, 33, 33]);
  assert.deepEqual(wholeParts([10.4, 10.4, 10.4]), [11, 10, 10]);
  assert.deepEqual(wholeParts([]), []);
  // Two branches of one shop are one shop, under the name its latest purchase wrote.
  assert.deepEqual(a.shops, [
    { name: "PANDA RIYADH 7", sum: 510.5, count: 2 },
    { name: "KUDU", sum: 50, count: 1 },
  ]);
  assert.equal(a.biggest?.id, "b");
  // Nothing there: nothing is made up.
  assert.deepEqual(analyse([]), { total: 0, count: 0, average: 0, kinds: [], shops: [], biggest: null });
  // Five shops at most, the ones he spent most at.
  const many = Array.from({ length: 7 }, (_, i) => st({ id: `m${i}`, amount: 10 * (i + 1), merchant: `SHOP${String.fromCharCode(65 + i)}`, at: "2026-10-05T12:00" }));
  assert.deepEqual(analyse(many).shops.map((x) => x.sum), [70, 60, 50, 40, 30]);
  // Many kinds with halalas: what is listed still adds up to what is shown above it.
  const spread = (["dining", "groceries", "fuel", "online", "shopping", "other"] as const).map((cat, i) => st({ id: `k${i}`, amount: 100.4 + i * 37.37, cat, at: "2026-10-05T12:00" }));
  const b = analyse(spread);
  assert.deepEqual([b.kinds.reduce((s, k) => s + k.whole, 0), b.kinds.reduce((s, k) => s + k.share, 0)], [Math.round(b.total), 100]);
  assert.ok(b.kinds.every((k) => Math.abs(k.whole - k.sum) < 1));
});

test("the budgets of past months are kept clean", () => {
  assert.deepEqual(cleanDaily({ budgets: { "2026-10-01": 4000.4, bad: 5, "2026-09-01": -1 } }).budgets, { "2026-10-01": 4000 });
});
