import assert from "node:assert/strict";
import test from "node:test";
import { budgetOf, categoryOf, cleanDaily, cycleBefore, cycleLabel, cycleOf, pastMonths, progressOf, spentUntil, emptyDaily, limitsFromWallet, merchantKey, monthPlan, paceAr, spentByCat, spentIn, type DailyTx } from "./daily";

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

test("the budgets of past months are kept clean", () => {
  assert.deepEqual(cleanDaily({ budgets: { "2026-10-01": 4000.4, bad: 5, "2026-09-01": -1 } }).budgets, { "2026-10-01": 4000 });
});
