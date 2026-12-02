import assert from "node:assert/strict";
import test from "node:test";
import { blank } from "./commitments";
import type { DailyCat, DailyTx } from "./daily";
import { DUE_DAYS, INSIGHTS_MAX, MONTHS_SHOWN, OPEN_AFTER, boardOf, byCardOf, compareOf, insightsOf, managerMonths, openingOf, risesOf, smallOf, twiceOf, weeksOf, type ManagerData } from "./money-manager";

// Every purchase here is made up: shops that do not exist and amounts chosen for the arithmetic.
let n = 0;
const tx = (day: string, amount: number, merchant: string, cat: DailyCat = "other", over: Partial<DailyTx> = {}): DailyTx => ({ id: `t${++n}`, amount, merchant, at: `${day}T12:00`, cat, cardId: null, src: "statement", ...over });

const TODAY = "2026-12-02";
/** Two whole months and the start of a third, as a statement of October and November and one purchase he recorded. */
const october = [
  tx("2026-10-02", 412.5, "سوق الواحة التجريبي", "groceries"),
  tx("2026-10-09", 96.4, "مطعم السنبلة التجريبي", "dining"),
  tx("2026-10-15", 41.5, "بث الواحة التجريبي", "online"),
  tx("2026-10-22", 318.6, "سوق الواحة التجريبي", "groceries"),
  tx("2026-10-28", 131, "محطة الطريق التجريبية", "fuel"),
];
const november = [
  tx("2026-11-03", 388.2, "سوق الواحة التجريبي", "groceries"),
  tx("2026-11-06", 164.3, "مطعم السنبلة التجريبي", "dining"),
  tx("2026-11-06", 164.3, "مطعم السنبلة التجريبي", "dining"),
  tx("2026-11-11", 912.4, "مطعم السنبلة التجريبي", "dining"),
  tx("2026-11-15", 53.75, "بث الواحة التجريبي", "online"),
  tx("2026-11-21", 77.6, "محطة الطريق التجريبية", "fuel"),
  tx("2026-11-27", 204.9, "سوق الواحة التجريبي", "groceries"),
  // Twelve small ones, 17.75 each.
  ...Array.from({ length: 12 }, (_, i) => tx(`2026-11-${String(i + 8).padStart(2, "0")}`, 17.75, "مقهى الركن التجريبي", "dining")),
];
const december = [tx("2026-12-01", 61.4, "مطعم السنبلة التجريبي", "dining", { src: "manual" })];
const data = (over: Partial<ManagerData> = {}): ManagerData => ({ txs: [...october, ...november, ...december], startDay: 1, today: TODAY, commitments: [], ...over });
const sum = (list: DailyTx[]): number => Math.round(list.reduce((s, t) => s + t.amount, 0) * 100) / 100;

test("his months, the latest first: which is running, and which are covered end to end", () => {
  const months = managerMonths(data());
  assert.deepEqual(months.map((m) => [m.label, m.short, m.calendar, m.current, m.whole, m.count]), [
    ["ديسمبر 2026", "ديسمبر", true, true, false, 1],
    ["نوفمبر 2026", "نوفمبر", true, false, true, 19],
    ["أكتوبر 2026", "أكتوبر", true, false, true, 5],
  ]);
  assert.equal(months[1]!.total, sum(november));
  assert.equal(months[2]!.total, sum(october));
  // Today's month has not ended, so his purchases cannot have reached its end.
  assert.deepEqual(months.map((m) => [m.fromStart, m.toEnd]), [[true, false], [true, true], [true, true]]);
});

test("a statement that starts mid-month does not make a whole month, and a month of refunds alone is not listed", () => {
  const late = [tx("2026-09-18", 140.2, "سوق الواحة التجريبي", "groceries"), tx("2026-09-29", 88.1, "سوق الواحة التجريبي", "groceries")];
  const months = managerMonths(data({ txs: [...late, ...october, tx("2026-08-10", -45, "سوق الواحة التجريبي", "groceries")] }));
  assert.deepEqual(months.map((m) => [m.short, m.fromStart, m.whole]), [["أكتوبر", true, true], ["سبتمبر", false, false]]);
});

test("a month whose first day is not the 1st is named by its two ends, and by its first day where there is room for one", () => {
  const [m] = managerMonths({ txs: [tx("2026-11-05", 120.6, "سوق الواحة التجريبي")], startDay: 27, today: TODAY });
  assert.equal(m!.label, "27 أكتوبر إلى 26 نوفمبر");
  assert.equal(m!.short, "من 27 أكتوبر");
  assert.equal(m!.calendar, false);
});

test("week by week: seven days from the month's first, the last takes the rest, and the weeks add up to the month", () => {
  const [, nov] = managerMonths(data());
  const weeks = weeksOf(november, nov!.cycle, TODAY);
  // Each week by the day it starts on: a range of two numbers changes places in a line read from the right.
  assert.deepEqual(weeks.map((w) => w.label), ["1/11", "8/11", "15/11", "22/11", "29/11"]);
  assert.deepEqual(weeks.map((w) => [w.from, w.to]), [["2026-11-01", "2026-11-07"], ["2026-11-08", "2026-11-14"], ["2026-11-15", "2026-11-21"], ["2026-11-22", "2026-11-28"], ["2026-11-29", "2026-11-30"]]);
  assert.equal(Math.round(weeks.reduce((s, w) => s + w.sum, 0) * 100) / 100, sum(november));
  assert.equal(weeks[0]!.sum, 716.8);
  assert.equal(weeks[4]!.sum, 0);
  assert.equal(weeks.some((w) => w.ahead), false);
  // Today's month: the weeks still ahead are marked, and a week of refunds alone draws nothing.
  const dec = managerMonths(data({ txs: [...december, tx("2026-12-01", -90, "سوق الواحة التجريبي")] }))[0]!;
  const now = weeksOf([...december, tx("2026-12-01", -90, "سوق الواحة التجريبي")], dec.cycle, TODAY);
  assert.deepEqual(now.map((w) => w.ahead), [false, true, true, true, true]);
  assert.equal(now[0]!.sum, 0);
  // A statement that ends inside the month, or starts inside it: the weeks his purchases do not reach are marked, and
  // that is not the same as a week in which he spent nothing.
  const early = weeksOf(november.filter((t) => t.at < "2026-11-11"), nov!.cycle, TODAY, { from: "2026-11-01", to: "2026-11-10" });
  assert.deepEqual(early.map((w) => [w.outside, w.ahead]), [[false, false], [false, false], [true, false], [true, false], [true, false]]);
  const lateStart = weeksOf(november.filter((t) => t.at >= "2026-11-18"), nov!.cycle, TODAY, { from: "2026-11-18", to: "2026-11-30" });
  assert.deepEqual(lateStart.map((w) => w.outside), [true, true, false, false, false]);
  assert.equal(weeks.some((w) => w.outside), false, "a month covered whole has none");
  // A month from the 27th: the same rule.
  const off = managerMonths({ txs: [tx("2026-11-05", 120.6, "سوق الواحة التجريبي")], startDay: 27, today: TODAY })[0]!;
  assert.deepEqual(weeksOf([], off.cycle, TODAY).map((w) => w.label), ["27/10", "3/11", "10/11", "17/11", "24/11"]);
});

test("a month against the one before: whole against whole, with the kind that moved most the same way", () => {
  const d = data();
  const [, nov] = managerMonths(d);
  const c = compareOf(d, nov!)!;
  assert.equal(c.before, "أكتوبر", "the month before needs no year: it is the one before");
  assert.equal(c.sameDay, false);
  assert.equal(c.now, sum(november));
  assert.equal(c.then, sum(october));
  assert.equal(c.by, Math.round((sum(november) - sum(october)) * 100) / 100);
  // Dining rose most: 164.3 × 2 + 912.4 + 12 × 17.75 against 96.4.
  assert.deepEqual(c.kind, { key: "dining", by: Math.round((164.3 * 2 + 912.4 + 12 * 17.75 - 96.4) * 100) / 100 });
});

test("no comparison when his purchases do not cover both months", () => {
  const late = [tx("2026-09-18", 140.2, "سوق الواحة التجريبي", "groceries"), tx("2026-09-29", 88.1, "سوق الواحة التجريبي", "groceries")];
  const d = data({ txs: [...late, ...october] });
  const [oct, sep] = managerMonths(d);
  assert.equal(compareOf(d, oct!), null, "September starts on the 18th: October is not set against it");
  assert.equal(compareOf(d, sep!), null, "and September has no month before it");
});

test("today's month is read against the same days of the month before, never against its whole", () => {
  const d = data();
  const [dec] = managerMonths(d);
  const c = compareOf(d, dec!)!;
  assert.equal(c.sameDay, true);
  assert.equal(c.now, 61.4);
  // November's first two days hold nothing.
  assert.equal(c.then, 0);
  assert.equal(c.by, 61.4);
});

test("the same amount at the same shop on the same day is put to him; a small one, another day or another amount is not", () => {
  assert.deepEqual(twiceOf(november), [{ day: "2026-11-06", merchant: "مطعم السنبلة التجريبي", amount: 164.3, times: 2 }]);
  assert.deepEqual(twiceOf([tx("2026-11-08", 17.75, "مقهى الركن التجريبي"), tx("2026-11-08", 17.75, "مقهى الركن التجريبي")]), [], "two coffees are not a double charge");
  assert.deepEqual(twiceOf([tx("2026-11-08", 75, "أ ب ج"), tx("2026-11-09", 75, "أ ب ج"), tx("2026-11-08", 76, "أ ب ج")]), []);
  const three = twiceOf([tx("2026-11-08", 75, "متجر الظل التجريبي 12"), tx("2026-11-08", 75, "متجر الظل التجريبي 14"), tx("2026-11-08", 75, "متجر الظل التجريبي")]);
  assert.equal(three[0]!.times, 3, "a branch number does not make another shop");
});

test("a shop that is paid the same amount again and again is not a double charge: by its habit, or by how many on the day", () => {
  // A service charged by use: the same top-up twice on one day and twice on another. Neither day is put to him.
  const byUse = [tx("2026-11-04", 57.5, "خدمة السحاب التجريبية"), tx("2026-11-04", 57.5, "خدمة السحاب التجريبية"), tx("2026-11-19", 57.5, "خدمة السحاب التجريبية"), tx("2026-11-19", 57.5, "خدمة السحاب التجريبية")];
  assert.deepEqual(twiceOf(byUse), []);
  // The habit is read from everything he holds, not from the month on the board alone.
  const november = byUse.slice(0, 2); const october = [tx("2026-10-09", 57.5, "خدمة السحاب التجريبية"), tx("2026-10-09", 57.5, "خدمة السحاب التجريبية")];
  assert.equal(twiceOf(november).length, 1, "alone, the one day would be put to him");
  assert.deepEqual(twiceOf(november, [...october, ...november]), [], "with October held too, it is how the service is paid");
  // Its small top-ups on other days count as the habit too.
  assert.deepEqual(twiceOf(november, [...november, tx("2026-11-21", 12.4, "خدمة السحاب التجريبية"), tx("2026-11-21", 12.4, "خدمة السحاب التجريبية")]), []);
  // Four equal payments on one day are tickets or top-ups, not a slip of the till.
  assert.deepEqual(twiceOf(Array.from({ length: 4 }, () => tx("2026-11-08", 64.2, "تذاكر الواحة التجريبية"))), []);
  // Another shop's one double payment is still put to him.
  assert.deepEqual(twiceOf([...byUse, tx("2026-11-06", 164.3, "مطعم السنبلة التجريبي"), tx("2026-11-06", 164.3, "مطعم السنبلة التجريبي")]).map((t) => t.merchant), ["مطعم السنبلة التجريبي"]);
});

test("a payment made once a month that rose: from two months that follow each other, by five riyals and a twentieth at least", () => {
  const rises = risesOf(data());
  assert.deepEqual(rises, [{ name: "بث الواحة التجريبي", from: 41.5, to: 53.75, by: 12.25, month: "2026-11-01", when: "نوفمبر 2026" }]);
  const base = (amount: number, day = "2026-11-15") => [tx("2026-10-15", 200.4, "خدمة النور التجريبية"), tx(day, amount, "خدمة النور التجريبية")];
  assert.equal(risesOf(data({ txs: base(204.4) })).length, 0, "four riyals is not a rise");
  assert.equal(risesOf(data({ txs: base(209.4) })).length, 0, "nine riyals on two hundred is under a twentieth");
  assert.equal(risesOf(data({ txs: base(211.4) })).length, 1);
  assert.equal(risesOf(data({ txs: base(260.4, "2026-12-01").concat(tx("2026-09-15", 200.4, "خدمة النور التجريبية")).filter((t) => !t.at.startsWith("2026-10")) })).length, 0, "September and December do not follow each other");
  assert.equal(risesOf(data({ txs: [...base(260.4), tx("2026-11-20", 260.4, "خدمة النور التجريبية")] })).length, 0, "two purchases in the month: not a monthly payment");
  // Past half as much again it is another purchase, not the same one grown dearer.
  assert.equal(risesOf(data({ txs: base(300.6) })).length, 1, "a half more, to the riyal");
  assert.equal(risesOf(data({ txs: base(301.4) })).length, 0, "more than a half more");
  // A restaurant or a supermarket he went to once in each month is a different basket, not a price that rose.
  for (const kind of ["dining", "groceries", "fuel", "shopping", "travel"] as const) assert.equal(risesOf(data({ txs: [tx("2026-10-12", 61.3, "متجر الظل التجريبي", kind), tx("2026-11-12", 78.9, "متجر الظل التجريبي", kind)] })).length, 0, kind);
  for (const kind of ["online", "international", "other"] as const) assert.equal(risesOf(data({ txs: [tx("2026-10-12", 61.3, "متجر الظل التجريبي", kind), tx("2026-11-12", 78.9, "متجر الظل التجريبي", kind)] })).length, 1, kind);
});

test("a commitment whose amount changes and rose on his last two months is a rise too; paused ones are left out", () => {
  const power = blank({ name: "الكهرباء", amount: 300, variable: true, history: [{ month: "2026-09", amount: 280.6 }, { month: "2026-10", amount: 310.2 }, { month: "2026-11", amount: 437.8 }] });
  assert.deepEqual(risesOf(data({ txs: [], commitments: [power] })), [{ name: "الكهرباء", from: 310.2, to: 437.8, by: 127.6, month: "2026-11-01", when: "نوفمبر 2026" }]);
  assert.equal(risesOf(data({ txs: [], commitments: [{ ...power, status: "paused" }] })).length, 0);
  assert.equal(risesOf(data({ txs: [], commitments: [{ ...power, history: [{ month: "2026-08", amount: 280.6 }, { month: "2026-11", amount: 437.8 }] }] })).length, 0, "August and November do not follow each other");
});

test("the small purchases: how many and what they came to", () => {
  assert.deepEqual(smallOf(november), { count: 12, sum: 213 });
  assert.deepEqual(smallOf([tx("2026-11-08", 30, "أ ب ج"), tx("2026-11-08", -12, "أ ب ج")]), { count: 0, sum: 0 });
});

test("which card paid: his card, his account's own card, and what he did not say; the shares add up to 100", () => {
  const list = [tx("2026-11-03", 300, "أ ب ج", "other", { cardId: 42 }), tx("2026-11-04", 150, "أ ب ج", "other", { debit: true }), tx("2026-11-05", 50.5, "أ ب ج"), tx("2026-11-06", 100, "أ ب ج", "other", { cardId: 42 })];
  const cards = byCardOf(list);
  assert.deepEqual(cards.map((c) => [c.key, c.cardId, c.debit, c.sum, c.count]), [["card:42", 42, false, 400, 2], ["debit", null, true, 150, 1], ["none", null, false, 50.5, 1]]);
  assert.equal(cards.reduce((s, c) => s + c.share, 0), 100);
  assert.deepEqual(byCardOf([]), []);
});

test("the notes of a month: what to check first, three at most, each in his words", () => {
  const d = data();
  const board = boardOf(d, "2026-11-01");
  assert.equal(board.insights.length, INSIGHTS_MAX);
  assert.deepEqual(board.insights.map((i) => i.key), ["twice", "rise", "more"]);
  assert.deepEqual(board.insights[0], { key: "twice", title: "نفس المبلغ مرتين في يوم واحد", text: "164.3 ريال عند مطعم السنبلة التجريبي يوم 6/11. تأكد إنه مو خصم مكرر." });
  assert.deepEqual(board.insights[1], { key: "rise", title: "مبلغ زاد عليك", text: "بث الواحة التجريبي: كان 41.5 وصار 53.75 ريال." });
  // The plate says how the month stands against October; the note adds the kind behind it and does not say the total again.
  assert.deepEqual(board.insights[2], { key: "more", title: "أكبر زيادة: مطاعم وكافيهات", text: `زاد ${Math.round(164.3 * 2 + 912.4 + 12 * 17.75 - 96.4).toLocaleString("en-US")} ريال عن أكتوبر.` });
  // Without the first three, the next two take their place: the kind that took most of the month, and the small ones.
  const calm = november.filter((t) => t.merchant !== "بث الواحة التجريبي" && !(t.at.startsWith("2026-11-06") && t.id === november[2]!.id));
  const alone = { ...d, txs: calm };
  const [month] = managerMonths(alone);
  const notes = insightsOf(alone, month!, boardOf(alone).analysis!, null);
  assert.deepEqual(notes.map((i) => i.key), ["top", "small"]);
  assert.match(notes[0]!.title, /^\d+% من صرفك على مطاعم وكافيهات$/);
  assert.equal(notes[1]!.title, "12 عملية صغيرة، مجموعها 213 ريال");
  // A count is written as Arabic says it: «5 عمليات», not «5 عملية».
  const five = { ...d, txs: [...Array.from({ length: 5 }, (_, i) => tx(`2026-11-${String(i * 6 + 2).padStart(2, "0")}`, 300.2, "سوق الواحة التجريبي", "groceries")), tx("2026-11-12", 95.5, "محطة الطريق التجريبية", "fuel")] };
  assert.deepEqual(boardOf(five).insights, [{ key: "top", title: "94% من صرفك على بقالة وسوبرماركت", text: "1,501 ريال في 5 عمليات." }]);
});

test("the note against the month before: the same days for today's month, a fall as well as a rise, and nothing without a kind", () => {
  // Today's month, against the first two days of November.
  const d = data({ txs: [...october, ...november, tx("2026-11-01", 80, "مطعم السنبلة التجريبي", "dining"), tx("2026-12-01", 420.5, "مطعم السنبلة التجريبي", "dining", { src: "manual" })] });
  assert.deepEqual(boardOf(d, "2026-12-01").insights.find((i) => i.key === "more"), { key: "more", title: "أكبر زيادة: مطاعم وكافيهات", text: "زاد 341 ريال عن نفس الأيام من نوفمبر." });
  // October against a dearer September.
  const september = [tx("2026-09-02", 900, "سوق الواحة التجريبي", "groceries"), tx("2026-09-27", 500, "مطعم السنبلة التجريبي", "dining")];
  const fell = data({ txs: [...september, ...october] });
  assert.deepEqual(boardOf(fell, "2026-10-01").insights.find((i) => i.key === "less"), { key: "less", title: "أكبر نزول: مطاعم وكافيهات", text: "نزل 404 ريال عن سبتمبر." });
  // A comparison with no kind behind it adds nothing to what the plate says.
  const [, nov] = managerMonths(data());
  const bare = insightsOf(data(), nov!, boardOf(data(), "2026-11-01").analysis!, { before: "أكتوبر", now: 2000, then: 1000, by: 1000, sameDay: false, kind: null });
  assert.equal(bare.some((i) => i.key === "more" || i.key === "less"), false);
});

test("months that do not start on the 1st are set against «الشهر اللي قبله», not against a name", () => {
  const txs = [tx("2026-09-28", 100.2, "سوق الواحة التجريبي", "groceries"), tx("2026-10-20", 100.3, "سوق الواحة التجريبي", "groceries"), tx("2026-10-28", 300.4, "سوق الواحة التجريبي", "groceries"), tx("2026-11-22", 100.1, "سوق الواحة التجريبي", "groceries")];
  const d: ManagerData = { txs, startDay: 27, today: TODAY, commitments: [] };
  const months = managerMonths(d);
  assert.deepEqual(months.map((m) => [m.short, m.whole]), [["من 27 أكتوبر", true], ["من 27 سبتمبر", true]]);
  const c = compareOf(d, months[0]!)!;
  assert.equal(c.before, "الشهر اللي قبله");
  assert.equal(c.by, 200);
});

test("«أخرى» taking most of a month is no note: it says nothing he can act on", () => {
  const d = data({ txs: [tx("2026-11-03", 900, "أ ب ج"), tx("2026-11-20", 100, "سوق الواحة التجريبي", "groceries")] });
  assert.deepEqual(boardOf(d).insights, []);
});

test("the board opens on a month with enough to read: not on the first days of today's month, nor on a month his statement only touches", () => {
  // 2 December, with one purchase so far: November is what there is to read.
  const d = data();
  const board = boardOf(d);
  assert.equal(OPEN_AFTER, 7);
  assert.equal(board.opening!.label, "نوفمبر 2026");
  assert.equal(board.month!.label, "نوفمبر 2026");
  assert.equal(board.months.length, MONTHS_SHOWN);
  assert.deepEqual(board.months.map((m) => m.short), ["ديسمبر", "نوفمبر", "أكتوبر"], "the months are still offered the latest first");
  assert.equal(board.analysis!.total, sum(november));
  assert.equal(board.txs.length, november.length);
  // He picks another, and it is on the board; one he does not have falls back on the opening month.
  const dec = boardOf(d, "2026-12-01");
  assert.equal(dec.month!.label, "ديسمبر 2026");
  assert.equal(dec.opening!.label, "نوفمبر 2026");
  assert.equal(dec.txs.length, 1);
  assert.equal(boardOf(d, "2020-01-01").month!.label, "نوفمبر 2026");
  // Past its first week, today's month is the one.
  assert.equal(boardOf(data({ today: "2026-12-07" })).opening!.label, "نوفمبر 2026");
  assert.equal(boardOf(data({ today: "2026-12-08" })).opening!.label, "ديسمبر 2026");
  // Today's month alone is all there is.
  assert.equal(boardOf(data({ txs: december })).opening!.label, "ديسمبر 2026");
  // A statement taken on the 6th of November and read in late December: November holds six days, October is whole.
  const touched = data({ today: "2026-12-20", txs: [...october, tx("2026-11-03", 388.2, "سوق الواحة التجريبي", "groceries"), tx("2026-11-06", 164.3, "مطعم السنبلة التجريبي", "dining")] });
  const months = managerMonths(touched);
  assert.deepEqual(months.map((m) => [m.short, m.fromStart, m.toEnd, m.whole]), [["نوفمبر", true, false, false], ["أكتوبر", true, true, true]]);
  assert.equal(openingOf(months)!.short, "أكتوبر");
  // With no month covered whole, the latest stays.
  const both = data({ today: "2026-12-20", txs: [tx("2026-10-02", 412.5, "سوق الواحة التجريبي", "groceries"), tx("2026-11-03", 388.2, "سوق الواحة التجريبي", "groceries")] });
  assert.equal(openingOf(managerMonths(both))!.short, "نوفمبر");
  // Four months held: the three latest are offered.
  assert.deepEqual(boardOf(data({ txs: [...d.txs, tx("2026-09-03", 70.3, "أ ب ج")] })).months.map((m) => m.short), ["ديسمبر", "نوفمبر", "أكتوبر"]);
});

test("his commitments on the board: what they take a month, and what is due in thirty days with its sum", () => {
  const plan = blank({ name: "باقة الجوال التجريبية", amount: 189.75, next: "2026-12-05" });
  const club = blank({ name: "النادي التجريبي", amount: 322.4, next: "2026-12-30" });
  const far = blank({ name: "اشتراك سنوي تجريبي", amount: 480, every: "year", next: "2027-03-01" });
  const paused = blank({ name: "اشتراك موقوف تجريبي", amount: 99, next: "2026-12-04", status: "paused" });
  const board = boardOf(data({ commitments: [plan, club, far, paused] }));
  assert.deepEqual(board.subs, { count: 3, month: Math.round((189.75 + 322.4 + 480 / 12) * 100) / 100 });
  assert.deepEqual(board.due.rows.map((r) => [r.item.name, r.daysLeft]), [["باقة الجوال التجريبية", 3], ["النادي التجريبي", 28]]);
  assert.equal(board.due.sum, 512.15);
  assert.equal(DUE_DAYS, 30);
});

test("with nothing to read it has no month, and it still asks him nothing: no budget stands between him and the board", () => {
  const empty = boardOf(data({ txs: [] }));
  assert.equal(empty.month, null);
  assert.equal(empty.opening, null);
  assert.deepEqual([empty.months, empty.weeks, empty.insights, empty.cards], [[], [], [], []]);
  assert.deepEqual(empty.subs, { count: 0, month: 0 });
  // Commitments alone still fill their part.
  const withDue = boardOf(data({ txs: [], commitments: [blank({ name: "باقة الجوال التجريبية", amount: 189.75, next: "2026-12-05" })] }));
  assert.equal(withDue.month, null);
  assert.equal(withDue.due.rows.length, 1);
});
