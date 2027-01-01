import assert from "node:assert/strict";
import test from "node:test";
import {
  activeFirst,
  advance,
  alternativesOf,
  amountOf,
  blank,
  calendar,
  cleanCommit,
  commitIcs,
  daysAr,
  emptyCommit,
  fromOldPicks,
  hintOf,
  inactive,
  isOver,
  lastFrom,
  leftAr,
  markPaid,
  matchCommitment,
  paidByMessage,
  monthlyOf,
  readyList,
  savedOf,
  totals,
  upcoming,
  withCardFees,
  type Commitment,
  optionMonthly,
} from "./commitments";
import { yearOfPlan, MOBILE_PLANS, SERVICES } from "./subs-catalog";

// The brief's six, with its own made-up amounts (they check the sums, they are not real prices).
const six = (): Commitment[] => [
  blank({ id: "net", name: "إنترنت", amount: 300, next: "2026-12-01" }),
  blank({ id: "mob", name: "جوال", amount: 150 }),
  blank({ id: "help", name: "عاملة منزلية", amount: 1500 }),
  blank({ id: "tv", name: "اشتراك مشاهدة", amount: 45 }),
  blank({ id: "gym", name: "نادي", amount: 2400, every: "year" }),
  blank({ id: "ins", name: "تأمين سيارة", amount: 1800, every: "year" }),
];
const set = (items: Commitment[], id: string, over: Partial<Commitment>) => items.map((c) => (c.id === id ? { ...c, ...over } : c));

test("the brief's example: 2,345 a month and 28,140 a year", () => {
  assert.deepEqual(totals(six()), { month: 2345, year: 28140 });
  assert.equal(savedOf(six()), 0);
});

test("cancelling the viewing subscription: 2,300 and 27,600, and 540 on the counter", () => {
  const after = set(six(), "tv", { status: "cancelled" });
  assert.deepEqual(totals(after), { month: 2300, year: 27600 });
  assert.equal(savedOf(after), 540);
  // Taking it back takes its riyals back.
  assert.equal(savedOf(set(after, "tv", { status: "active" })), 0);
});

test("pausing the gym moves it to the inactive list and leaves the counter alone", () => {
  const after = set(six(), "gym", { status: "paused" });
  assert.deepEqual(inactive(after).map((c) => c.id), ["gym"]);
  assert.equal(activeFirst(after).some((c) => c.id === "gym"), false);
  assert.equal(savedOf(after), 0);
  assert.deepEqual(totals(after), { month: 2145, year: 25740 });
});

test("the monthly equivalent: the amount × times a year ÷ 12", () => {
  assert.equal(monthlyOf(blank({ name: "x", amount: 60, every: "week" })), 260);
  assert.equal(monthlyOf(blank({ name: "x", amount: 300, every: "quarter" })), 100);
  assert.equal(monthlyOf(blank({ name: "x", amount: 600, every: "half" })), 100);
  assert.equal(monthlyOf(blank({ name: "x", amount: 2400, every: "year" })), 200);
  assert.deepEqual(activeFirst(six()).map((c) => c.id), ["help", "net", "gym", "mob", "ins", "tv"]);
});

test("a changing amount uses the average of the last three months he entered", () => {
  const power = blank({ name: "الكهرباء", amount: 500, variable: true, history: [{ month: "2026-07", amount: 900 }, { month: "2026-08", amount: 600 }, { month: "2026-09", amount: 300 }, { month: "2026-10", amount: 300 }] });
  assert.equal(amountOf(power), 400);
  assert.equal(amountOf({ ...power, history: [{ month: "2026-10", amount: 310 }] }), 310);
  assert.equal(amountOf({ ...power, history: [] }), 500);
});

test("marking the internet paid moves its day a month on", () => {
  assert.equal(markPaid(six()[0]!, "2026-11-26").next, "2027-01-01");
  assert.equal(advance("2026-11-26", "week"), "2026-12-03");
  assert.equal(advance("2026-11-30", "quarter"), "2027-02-28");
  assert.equal(advance("2026-01-31", "month"), "2026-02-28");
  assert.equal(advance("2026-11-26", "half"), "2027-05-26");
  assert.equal(advance("2026-11-26", "year"), "2027-11-26");
  // No day yet: it counts from today.
  assert.equal(markPaid(blank({ name: "x", amount: 10 }), "2026-11-26").next, "2026-12-26");
  // A changing amount notes what was paid for that month.
  assert.deepEqual(markPaid(blank({ name: "x", amount: 10, variable: true, next: "2026-11-28" }), "2026-11-26", 420).history, [{ month: "2026-11", amount: 420 }]);
});

test("«قادم»: a payment five days off is listed and marked on its day; one past its day stays on top", () => {
  const today = "2026-11-26";
  const items = [
    blank({ id: "a", name: "بعد 5", amount: 10, next: "2026-12-01" }),
    blank({ id: "b", name: "متأخر", amount: 10, next: "2026-11-24" }),
    blank({ id: "c", name: "بعد 14", amount: 10, next: "2026-12-10" }),
    blank({ id: "d", name: "آخر يوم", amount: 10, next: "2026-12-09" }),
    blank({ id: "e", name: "موقوف", amount: 10, next: "2026-11-27", status: "paused" }),
    blank({ id: "f", name: "بدون موعد", amount: 10 }),
  ];
  const rows = upcoming(items, today);
  assert.deepEqual(rows.map((r) => [r.item.id, r.daysLeft]), [["b", -2], ["a", 5], ["d", 13]]);
  const cal = calendar(items, today);
  assert.equal(cal.length, 14);
  assert.equal(cal[0]!.date, today);
  assert.equal(cal.find((d) => d.date === "2026-12-01")!.count, 1);
  assert.equal(cal[0]!.count, 1, "the late one is marked on today");
  assert.equal(cal.find((d) => d.date === "2026-11-27")!.count, 0);
  assert.equal(daysAr(5), "باقي 5 أيام");
  assert.equal(daysAr(0), "اليوم");
  assert.equal(daysAr(1), "بكرة");
  assert.equal(daysAr(-2), "فات موعده بـيومين");
});

test("a free trial's end shows as a row from three days before it", () => {
  const trial = (endsOn: string) => [blank({ id: "t", name: "تجربة", amount: 30, endsOn })];
  assert.equal(upcoming(trial("2026-11-30"), "2026-11-26").length, 0);
  assert.deepEqual(upcoming(trial("2026-11-29"), "2026-11-26").map((r) => [r.kind, r.daysLeft]), [["ends", 3]]);
  assert.deepEqual(upcoming(trial("2026-11-26"), "2026-11-26").map((r) => [r.kind, r.daysLeft]), [["ends", 0]]);
  assert.equal(upcoming(trial("2026-11-25"), "2026-11-26").length, 0);
});

test("the calendar file repeats as the commitment does, with an alert three days ahead", () => {
  const ics = commitIcs(blank({ id: "net", name: "إنترنت", amount: 300, next: "2026-12-01" }), "2026-11-26")!;
  assert.match(ics, /DTSTART;VALUE=DATE:20261201/);
  assert.match(ics, /RRULE:FREQ=MONTHLY\r\n/);
  assert.match(ics, /TRIGGER:-P3D/);
  assert.match(ics, /SUMMARY:إنترنت: 300 ريال/);
  assert.match(commitIcs(blank({ name: "x", amount: 1, every: "quarter", next: "2026-12-01" }), "2026-11-26")!, /RRULE:FREQ=MONTHLY;INTERVAL=3/);
  assert.match(commitIcs(blank({ name: "x", amount: 1, every: "half", next: "2026-12-01" }), "2026-11-26")!, /RRULE:FREQ=MONTHLY;INTERVAL=6/);
  assert.match(commitIcs(blank({ name: "x", amount: 1, every: "week", next: "2026-12-01" }), "2026-11-26")!, /RRULE:FREQ=WEEKLY/);
  assert.match(commitIcs(blank({ name: "x", amount: 1, every: "year", next: "2026-12-01" }), "2026-11-26")!, /RRULE:FREQ=YEARLY/);
  assert.equal(commitIcs(blank({ name: "x", amount: 1 }), "2026-11-26"), null);
});

test("a card with a yearly fee becomes a yearly commitment by its name, once", () => {
  const cards = [{ id: 42, name: "الراجحي كاش باك بلس", annualFee: 450 }, { id: 95, name: "الأول كاش باك", annualFee: 0 }, { id: 7, name: "بلا رسوم معروفة", annualFee: null }];
  const s = withCardFees(emptyCommit(), cards);
  assert.deepEqual(s.items.map((c) => [c.name, c.amount, c.every, c.pay]), [["رسوم الراجحي كاش باك بلس", 450, "year", "card:42"]]);
  assert.equal(withCardFees(s, cards), s);
  assert.equal(withCardFees({ ...emptyCommit(), noFee: [42] }, cards).items.length, 0);
});

test("the ready list is the catalogue's plans at their prices", () => {
  const list = readyList();
  assert.equal(list.length, MOBILE_PLANS.length + SERVICES.reduce((n, s) => n + s.plans.length, 0));
  const first = MOBILE_PLANS[0]!;
  assert.equal(list.find((r) => r.key === `m:${first.id}`)!.price, first.price);
});

test("what «خفّض فواتيرك» kept comes over; its example plan does not", () => {
  const today = "2026-11-26";
  assert.equal(fromOldPicks({ example: true, plan: "stc-3plus", streams: {}, bills: {} }, today).length, 0);
  const s = SERVICES[0]!;
  const got = fromOldPicks({ example: false, plan: "stc-3plus", needGb: 30, streams: { [s.id]: s.plans[0]!.id }, bills: { help: 1500, power: 400, rent: 30000 }, due: { help: "27", rent: "2027-06-30" } }, today);
  assert.deepEqual(got.map((c) => c.ref?.type), ["mobile", "service", "bill", "bill", "bill"]);
  const help = got.find((c) => c.ref?.type === "bill" && c.ref.bill === "help")!;
  assert.deepEqual([help.amount, help.every, help.next], [1500, "month", "2026-11-27"]);
  const rent = got.find((c) => c.ref?.type === "bill" && c.ref.bill === "rent")!;
  assert.deepEqual([rent.every, rent.endsOn], ["year", "2027-06-30"]);
  assert.equal(got.find((c) => c.ref?.type === "bill" && c.ref.bill === "power")!.variable, true);
  assert.deepEqual(fromOldPicks(null, today), []);
});

test("the one hint: the bigger of a cheaper alternative and paying with his best card", () => {
  const today = "2026-11-26";
  const dear = [...MOBILE_PLANS].sort((a, b) => b.price - a.price)[0]!;
  const phone = blank({ name: "جوالي", amount: dear.price, ref: { type: "mobile", plan: dear.id }, needGb: 10 });
  const alts = alternativesOf(phone, [phone], today);
  assert.ok(alts.length > 0 && alts[0]!.yearly! > 0);
  assert.equal(hintOf(phone, [phone], null, today)!.kind, "alt");
  // A typed commitment has no published alternative and no card hint.
  const gymTyped = blank({ name: "نادي الحي", amount: 200 });
  assert.equal(hintOf(gymTyped, [gymTyped], { cardId: 42, name: "الراجحي", ratePct: 5 }, today), null);
  // A subscription with nothing cheaper gets the card, unless he pays it with that card already, or not by card.
  const s = SERVICES.find((x) => x.plans.some((p) => p.yearly == null && !p.swap && !p.down))!;
  const p = s.plans.find((x) => x.yearly == null && !x.swap && !x.down)!;
  const sub = blank({ name: s.nameAr, amount: p.price, ref: { type: "service", service: s.id, plan: p.id } });
  const pay = { cardId: 42, name: "الراجحي كاش باك", ratePct: 10 };
  const h = hintOf(sub, [sub], pay, today);
  if (alternativesOf(sub, [sub], today).every((a) => (a.yearly ?? 0) < 1)) {
    assert.equal(h!.kind, "card");
    assert.equal(h!.yearly, Math.round(p.price * 12 * 10) / 100);
    assert.equal(hintOf({ ...sub, pay: "card:42" }, [sub], pay, today), null);
    assert.equal(hintOf({ ...sub, pay: "sadad" }, [sub], pay, today), null);
    assert.equal(hintOf({ ...sub, status: "paused" }, [sub], pay, today), null);
  }
});

test("moving to an alternative: what the commitment becomes", () => {
  const today = "2026-11-26";
  const dear = [...MOBILE_PLANS].sort((a, b) => b.price - a.price)[0]!;
  const phone = blank({ name: "جوالي", amount: dear.price, ref: { type: "mobile", plan: dear.id }, needGb: 10 });
  const alt = alternativesOf(phone, [phone], today)[0]!;
  assert.equal(alt.apply!.amount! < dear.price, true);
  // Over a year as each plan is sold (23 Dec 2026: the biggest saving may be a plan sold by four weeks).
  const to = MOBILE_PLANS.find((p) => p.id === (alt.apply!.ref as { plan: string }).plan)!;
  assert.equal(alt.yearly, Math.round((yearOfPlan(dear) - yearOfPlan(to)) * 100) / 100);
  const moved = { ...phone, ...alt.apply, switched: alt.yearly! };
  assert.equal(savedOf([moved]), alt.yearly);
});

test("a bank message that is a commitment's payment: its store, and an amount within a tenth", () => {
  const netflix = SERVICES.find((s) => s.id === "netflix")!;
  const items = [
    blank({ id: "n", name: `${netflix.nameAr} ${netflix.plans[0]!.name}`, amount: 45, ref: { type: "service", service: "netflix", plan: netflix.plans[0]!.id } }),
    blank({ id: "g", name: "نادي الحي", amount: 200 }),
    blank({ id: "p", name: "موقوف", amount: 45, ref: { type: "service", service: "shahid", plan: SERVICES.find((s) => s.id === "shahid")!.plans[0]!.id }, status: "paused" }),
  ];
  assert.equal(matchCommitment(items, "NETFLIX.COM", 45)?.id, "n");
  assert.equal(matchCommitment(items, "NETFLIX.COM 866-579", 48.9)?.id, "n");
  assert.equal(matchCommitment(items, "NETFLIX.COM", 60), null);
  assert.equal(matchCommitment(items, "PANDA", 45), null);
  assert.equal(matchCommitment(items, "نادي الحي", 210)?.id, "g");
  assert.equal(matchCommitment(items, "SHAHID", 45), null, "a paused one is not matched");
  assert.equal(matchCommitment(items, "", 45), null);
});

test("what is kept is cleaned: only the fields of a commitment survive", () => {
  const s = cleanCommit({
    migrated: true,
    noFee: [42, 42, -1, "x"],
    paidKeys: ["k1", 5],
    items: [
      { id: "a", name: " عاملة منزلية ", amount: 1500, every: "month", next: "2026-12-01", pay: "cash", workerName: "اسم", iqama: "123", status: "active" },
      { id: "a", name: "مكرر", amount: 5 },
      { id: "b", name: "", amount: 5 },
      { id: "c", name: "سالب", amount: -5 },
      { id: "d", name: "غريب", amount: 5, every: "daily", pay: "card:abc", status: "gone", next: "soon", ref: { type: "service", service: "nope", plan: "x" } },
    ],
  });
  assert.equal(s.migrated, true);
  assert.deepEqual(s.noFee, [42]);
  assert.deepEqual(s.paidKeys, ["k1"]);
  assert.equal(s.items.length, 2);
  assert.equal("workerName" in s.items[0]!, false);
  assert.equal("iqama" in s.items[0]!, false);
  assert.equal(s.items[0]!.name, "عاملة منزلية");
  assert.deepEqual([s.items[1]!.every, s.items[1]!.pay, s.items[1]!.status, s.items[1]!.next, s.items[1]!.ref], ["month", null, "active", null, undefined]);
  assert.deepEqual(cleanCommit("x"), emptyCommit());
});

test("the speed that is enough for him at home is kept only when it is one a price was read for", () => {
  const s = cleanCommit({ items: [{ id: "n1", name: "إنترنت البيت", amount: 402.5, needMbps: 300 }, { id: "n2", name: "إنترنت البيت", amount: 402.5, needMbps: 123 }, { id: "n3", name: "إنترنت البيت", amount: 402.5, needMbps: "300" }] });
  assert.equal(s.items[0]!.needMbps, 300);
  assert.equal("needMbps" in s.items[1]!, false);
  assert.equal("needMbps" in s.items[2]!, false);
});

test("a bank message pays the payment that is due, and never skips one already marked paid", () => {
  const due = blank({ name: "x", amount: 45, next: "2026-11-24" });
  assert.equal(paidByMessage(due, "2026-11-26").next, "2026-12-24");
  assert.equal(paidByMessage(blank({ name: "x", amount: 45, next: "2026-11-28" }), "2026-11-26").next, "2026-12-28");
  // He had already marked it paid: its next day is a month away, and the message changes nothing.
  const marked = blank({ name: "x", amount: 45, next: "2026-12-24" });
  assert.equal(paidByMessage(marked, "2026-11-26"), marked);
  assert.equal(paidByMessage(blank({ name: "x", amount: 45 }), "2026-11-26").next, "2026-12-26");
});

// ------------------------------------------------------------------ an instalment plan: how many payments are left

test("an instalment plan counts down with each payment, and is over after the last", () => {
  // The owner, 30 Nov 2026: «دفعات تابي وتمارا اللي تنتهي بعد كم شهر، وخلّه يحط كم باقي له دفعة».
  const tabby = blank({ id: "t", name: "قسط: تابي", amount: 250, next: "2026-12-10", left: 3 });
  assert.equal(lastFrom("2026-12-10", "month", 3), "2027-02-10", "the third of three");
  assert.equal(lastFrom("2026-12-10", "month", 1), "2026-12-10");
  const one = markPaid(tabby, "2026-12-10");
  assert.deepEqual([one.next, one.left], ["2027-01-10", 2]);
  const done = markPaid(markPaid(one, "2027-01-10"), "2027-02-10");
  assert.equal(done.left, 0);
  assert.equal(isOver(done), true);
  assert.equal(isOver(tabby), false);
  assert.equal(isOver(blank({ name: "Netflix", amount: 49 })), false, "a commitment with no end is never over");
  // A commitment that is no plan loses nothing when it is paid.
  assert.equal(markPaid(blank({ name: "Netflix", amount: 49, next: "2026-12-01" }), "2026-12-01").left, undefined);
  assert.deepEqual([leftAr(1), leftAr(2), leftAr(3), leftAr(11), leftAr(0)], ["باقي دفعة وحدة", "باقي دفعتين", "باقي 3 دفعات", "باقي 11 دفعة", "خلصت دفعاته"]);
});

test("the year holds an instalment plan's own payments and no more; a plan that is paid up counts for nothing", () => {
  const net = blank({ id: "net", name: "إنترنت", amount: 300, next: "2026-12-01" });
  const tabby = blank({ id: "t", name: "قسط: تابي", amount: 250, next: "2026-12-10", left: 3 });
  assert.deepEqual(totals([net]), { month: 300, year: 3600 });
  assert.deepEqual(totals([net, tabby]), { month: 550, year: 3600 + 750 }, "three payments of 250, not twelve");
  assert.deepEqual(totals([net, { ...tabby, left: 30 }]), { month: 550, year: 3600 + 3000 }, "a long plan: a year of it");
  const over = { ...tabby, left: 0 };
  assert.deepEqual(totals([net, over]), { month: 300, year: 3600 });
  assert.deepEqual(activeFirst([net, over]).map((c) => c.id), ["net"]);
  assert.deepEqual(inactive([net, over]).map((c) => c.id), ["t"]);
  assert.equal(upcoming([over], "2026-12-09").length, 0, "nothing falls due on a plan that is paid up");
  assert.equal(savedOf([over]), 0, "paying a plan off is no saving");
});

test("how many are left is kept only when it is a whole number a plan could have", () => {
  const kept = (left: unknown) => cleanCommit({ v: 1, items: [{ id: "a", name: "قسط", amount: 100, left }] }).items[0]!.left;
  assert.equal(kept(3), 3);
  assert.equal(kept(0), 0);
  assert.equal(kept(2.5), undefined);
  assert.equal(kept(-1), undefined);
  assert.equal(kept(5000), undefined);
  assert.equal(kept("3"), undefined);
});

// 1 Jan 2027, the owner: «CHECK ALL ALGORTHEMS ... PICTURE PERFECT». Every option of every plan was recomputed from
// the catalogue's prices; the yearly savings held, and the option's monthly price did not when a plan is sold by days.
test("an option's monthly price is his year less the saving, not his payment less a twelfth of it", () => {
  const yaqoot = MOBILE_PLANS.find((p) => p.id === "yaqoot-3x") ?? MOBILE_PLANS.find((p) => p.name === "3X");
  const lebara = MOBILE_PLANS.find((p) => p.name === "إيزي 130");
  assert.ok(yaqoot && lebara);
  const hisYear = yearOfPlan(yaqoot!); // 175 every 28 days: 2,281.25 a year
  const saving = hisYear - yearOfPlan(lebara!); // Lebara's 149.50 a month: 1,794 a year
  assert.equal(optionMonthly(hisYear, saving), lebara!.price);
  // What it printed until then: his payment less a twelfth of the saving.
  assert.notEqual(Math.round((yaqoot!.price - saving / 12) * 100) / 100, lebara!.price);
  // An option that carries its own monthly price keeps it, and a figure is never under zero.
  assert.equal(optionMonthly(1200, 300, 80), 80);
  assert.equal(optionMonthly(100, 500), 0);
});
