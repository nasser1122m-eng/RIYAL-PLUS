import assert from "node:assert/strict";
import { test } from "node:test";

import type { DailyCat } from "./daily";
import { canSaveOf, talkOf } from "./negotiate";
import type { Recurring } from "./statement";
import { commitmentsFrom } from "./statement-commitments";
import { CARDS_WAY_AR, PLUS_PRICE, cardsBack, cardsMonthly, commitsBack, lineBack, lineBrand, linesBack, needAr, noPitchWhy, pitchOf, spendForCards, startNeed, subsBack, worthOffering } from "./statement-pitch";
import { ALTS, MOBILE_PLANS, NEEDS, SERVICES, TYPICAL_NEED, TYPICAL_USE, monthOfPlan, yearOfPlan } from "./subs-catalog";

const suggested = (net: number, gap: number | null) => ({ suggested: { cardIds: [1, 2], added: [], costly: [], holdings: null, net, heldNet: gap == null ? null : net - gap, gap, checked: true } });
const rec = (name: string, amount: number, over: Partial<Recurring> = {}): Recurring => ({ key: name.toLowerCase(), name, amount, times: 3, day: 5, kind: "sub", every: "month", sure: true, ...over });
const today = "2026-11-29";
const none: Record<DailyCat, number> = { dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, travel: 0, international: 0, other: 0 };

test("what comes back on cards is the engine's own figure, never rounded up", () => {
  // No cards of his own: the suggested wallet's return from nothing.
  assert.deepEqual(cardsBack(suggested(2670.8, null), 0), { yearly: 2670, over: false });
  // He holds cards: only what the suggested wallet returns over his own.
  assert.deepEqual(cardsBack(suggested(2670, 360.9), 1), { yearly: 360, over: true });
});

test("no figure from the cards where the engine has none", () => {
  assert.equal(cardsBack(null, 0), null);
  assert.equal(cardsBack({ suggested: null }, 0), null);
  assert.equal(cardsBack(suggested(2670, 0), 2), null);
  assert.equal(cardsBack(suggested(2670, null), 2), null);
});

test("the engine is asked about his purchases and the subscriptions a card pays for, never a transfer", () => {
  const spend = spendForCards({ ...none, dining: 1000, online: 500, other: 300 }, [
    rec("NETFLIX.COM", 49),
    rec("XQZ CLUB", 200, { sure: false }),
    rec("STC", 230, { kind: "bill", move: true }),
    rec("TRANSFER RENT", 2500, { kind: "rent", person: true, move: true }),
    rec("ICLOUD", 120, { every: "year" }),
  ]);
  // Netflix and a year of iCloud by the month are bought online; the club we do not know is a purchase of no named kind.
  assert.deepEqual(spend, { total: 1800 + 49 + 10 + 200, amounts: { dining: 1000, online: 500 + 59 } });
  assert.equal(cardsMonthly({ ...none, other: 300 }, [rec("XQZ CLUB", 200, { sure: false })]).other, 500);
  // A service charged by use, or a payment seen once that is his to judge, is among the kinds' sums already
  // (lib/statement.ts marks it): it is not added to them a second time.
  const counted = [rec("CLOUDCO INC", 390, { sure: false, usage: true, varies: true, counted: true }), rec("CLOUD THING", 20, { sure: false, counted: true })];
  assert.deepEqual(cardsMonthly({ ...none, international: 390, online: 20 }, counted), { ...none, international: 390, online: 20 });
  assert.equal(spendForCards({ ...none, international: 390, online: 20 }, counted).total, 410);
});

const nothing = { yearly: 0, count: 0, ways: [] };

test("a subscription counts when it is a company's published plan at its published price, and nothing is taken from him", () => {
  const plans = SERVICES.flatMap((s) => s.plans.map((p) => ({ s, p })));
  // A plan the company sells by the year for less: the year's price is the saving, in whole riyals, never rounded up.
  const byYear = plans.find(({ s, p }) => p.yearly != null && p.price * 12 - p.yearly >= 1 && s.kind !== "music")!;
  const got = subsBack([rec(byYear.s.nameAr, byYear.p.price)], today);
  const saves = Math.floor(byYear.p.price * 12 - byYear.p.yearly!);
  assert.deepEqual(got, { yearly: saves, count: 1, ways: [{ key: `s:${byYear.s.id}`, titleAr: `ادفع ${byYear.s.nameAr} سنوي`, yearly: saves }] });
  // A plan whose only way down is the plan under it: that takes something from him, and is not counted.
  const onlyDown = plans.find(({ p }) => p.down && p.yearly == null && !p.swap)!;
  assert.deepEqual(subsBack([rec(onlyDown.s.nameAr, onlyDown.p.price)], today), nothing);
  // A price the company does not publish, a name that is no company's, a transfer, a bill that changes: nothing.
  assert.deepEqual(subsBack([rec(byYear.s.nameAr, byYear.p.price + 3)], today), nothing);
  assert.deepEqual(subsBack([rec("XQZ TRADING EST", byYear.p.price)], today), nothing);
  assert.deepEqual(subsBack([rec(byYear.s.nameAr, byYear.p.price, { person: true })], today), nothing);
  assert.deepEqual(subsBack([rec(byYear.s.nameAr, byYear.p.price, { varies: true })], today), nothing);
  assert.deepEqual(subsBack([rec(byYear.s.nameAr, byYear.p.price, { every: "year" })], today), nothing);
});

const bill = (name: string, amount: number, over: Partial<Recurring> = {}): Recurring => rec(name, amount, { kind: "bill", times: 1, ...over });
const planOf = (id: string) => MOBILE_PLANS.find((p) => p.id === id)!;

test("a phone company's bill counts whatever its amount: the published plan that covers the internet his line needs", () => {
  // Until 30 Nov 2026 a bill that was none of its company's published prices added nothing to the figure.
  const extra = planOf("stc-2extra"); // 55 GB
  const got = lineBack(bill("STC", 262), today)!;
  // Nothing said of the line yet: it starts from the typical use, and that is not his own word.
  assert.equal(got.needGb, TYPICAL_NEED);
  assert.equal(got.his, false);
  assert.deepEqual(got.to, { name: `stc ${extra.name}`, yearly: (262 - extra.price) * 12 });
  // The need he can pick that covers what the regulator publishes as a person's use.
  assert.equal(TYPICAL_USE.gb, 53);
  assert.equal(TYPICAL_NEED, 55);
  assert.match(TYPICAL_USE.url, /^https:\/\/www\.cst\.gov\.sa\//);
  assert.match(TYPICAL_USE.readOn, /^\d{4}-\d{2}-\d{2}$/);
});

test("the internet he says his line needs is what the saving stands on", () => {
  const row = bill("STC", 262);
  const m100 = planOf("mobily-100"); // 30 GB, the least a month among the plans that cover 30
  const less = lineBack({ ...row, needGb: 30 }, today)!;
  assert.equal(less.his, true);
  assert.deepEqual(less.to, { name: `موبايلي ${m100.name}`, yearly: (262 - m100.price) * 12 });
  // More internet: fewer plans cover it, and the saving is smaller.
  const more = lineBack({ ...row, needGb: 95 }, today)!;
  assert.ok(more.to != null && more.to.yearly < lineBack(row, today)!.to!.yearly, JSON.stringify(more));
  // Without limit, and nothing published without limit is under his bill: the row is still his line, with no saving.
  assert.deepEqual(lineBack({ ...row, needGb: null }, today), { key: "stc", brand: "stc", needGb: null, his: true, to: null });
  // The less he needs, the more it keeps him, never the other way round.
  const by = NEEDS.map((n) => lineBack({ ...row, needGb: n.gb }, today)!.to?.yearly ?? 0);
  assert.deepEqual(by, [...by].sort((a, b) => b - a));
  assert.equal(needAr(55), "55 جيجا");
  assert.equal(needAr(null), "بلا حدود");
});

test("where a line starts from: the typical use, or his own plan's internet when his bill is that plan and it gives less", () => {
  // A bill that is none of the company's plans: the typical use.
  assert.equal(startNeed(bill("STC", 262)), TYPICAL_NEED);
  // To the riyal one of his company's plans, with less internet than the typical use: he does not need more than he has.
  assert.equal(startNeed(bill("STC", planOf("stc-2lite").price)), 30); // 25 GB
  assert.equal(startNeed(bill("STC", planOf("stc-basic").price)), 10); // 10 GB
  assert.equal(startNeed(bill("Mobily", planOf("mobily-100").price)), 30);
  // A plan with more than the typical use, or without limit: the typical use, and he says so if he needs more.
  assert.equal(startNeed(bill("STC", planOf("stc-3plus").price)), TYPICAL_NEED);
  assert.equal(startNeed(bill("STC", planOf("stc-4extra").price)), TYPICAL_NEED);
  // Another company's price, or a bill that changes from month to month, says nothing of his plan.
  assert.equal(startNeed(bill("Zain", planOf("stc-2lite").price)), TYPICAL_NEED);
  assert.equal(startNeed(bill("STC", planOf("stc-2lite").price, { varies: true })), TYPICAL_NEED);
  // So a plan he is on for 25 GB is set against plans that cover 30, never against a smaller one.
  const lite = lineBack(bill("STC", planOf("stc-2lite").price), today)!;
  assert.equal(lite.needGb, 30);
  assert.ok(lite.to != null && lite.to.yearly >= 1);
});

test("what is no phone line counts for nothing", () => {
  // The name has to be the company: a wallet or a bank of the same name is not a line.
  for (const name of ["STC PAY", "stc bank", "XQZ TELECOM SHOP", "مطعم زين الشام"]) assert.equal(lineBack(bill(name, 262), today), null, name);
  // A transfer, an instalment, a rent: never.
  assert.equal(lineBack(bill("STC", 262, { person: true }), today), null);
  assert.equal(lineBack(bill("STC", 262, { kind: "loan" }), today), null);
  assert.equal(lineBack(bill("STC", 262, { kind: "rent" }), today), null);
  assert.equal(lineBrand(bill("STC", 262)), "stc");
  assert.equal(lineBrand(bill("فاتورة موبايلي", 262)), "mobily");
  // A small payment to the company (a top-up): no published plan is under it whatever he needs, so nothing is asked.
  const least = Math.min(...MOBILE_PLANS.map((p) => p.price));
  assert.equal(lineBack(bill("STC", least - 5), today), null);
  // A payment above every published plan is not one line's plan (a phone bought from the company, several lines):
  // nothing is asked and nothing is counted, or a device of thousands would read as a saving of tens of thousands.
  const dearest = Math.max(...MOBILE_PLANS.map(monthOfPlan));
  assert.equal(lineBack(bill("STC", 2999), today), null);
  assert.equal(lineBack(bill("STC", dearest + 2), today), null);
  assert.ok(lineBack(bill("STC", dearest + 1), today));
  // The same by the month, however often it is paid: a quarter's bill of three ordinary months is a line.
  assert.ok(lineBack(bill("STC", 262 * 3, { every: "quarter" }), today)?.to);
  assert.equal(lineBack(bill("STC", 2999, { every: "year" }), today)?.to?.yearly ?? 0, Math.floor(2999 - planOf("stc-2extra").price * 12));
  assert.deepEqual(linesBack([bill("STC", 262), rec("NETFLIX.COM", 49), bill("STC PAY", 262)], today).map((l) => l.key), ["stc"]);
  // The subscriptions' part no longer speaks for a line: one row is never counted twice.
  assert.deepEqual(subsBack([bill("STC", planOf("stc-basic").price)], today), nothing);
});

test("a line's saving is never more than the year truly costs less, and a plan priced by thirty days counts 365 days", () => {
  const byName: Record<string, string> = { stc: "STC", mobily: "Mobily", zain: "Zain", virgin: "Virgin Mobile", salam: "Salam" };
  let seen = 0;
  for (const p of MOBILE_PLANS) {
    for (const n of NEEDS) {
      for (const add of [0, 12.5, 40]) {
        const row = bill(byName[p.brand]!, p.price + add, { needGb: n.gb });
        const to = lineBack(row, today)?.to;
        if (!to) continue;
        seen++;
        // The plan it names covers the need, and a year of it costs less than a year of his bill by at least the figure.
        const plan = MOBILE_PLANS.find((x) => to.name.endsWith(` ${x.name}`) && to.yearly <= row.amount * 12 - yearOfPlan(x) + 0.001 && (n.gb == null ? x.dataGb == null : x.dataGb == null || x.dataGb >= n.gb));
        assert.ok(plan, `${p.id}+${add}, need ${n.gb}: ${JSON.stringify(to)}`);
        assert.ok(Number.isInteger(to.yearly) && to.yearly >= 1);
      }
    }
  }
  assert.ok(seen > 100, String(seen));
  // Zain's 30 GB plan against the plans that cover 30: Salam's page price is the lowest, but it is by thirty days, so
  // Mobily's is the one that costs least in a year.
  const zain = planOf("zain-120");
  const salam = planOf("salam-99");
  const m100 = planOf("mobily-100");
  assert.ok(salam.price < m100.price && yearOfPlan(salam) > yearOfPlan(m100));
  assert.deepEqual(lineBack(bill("Zain", zain.price), today)!.to, { name: `موبايلي ${m100.name}`, yearly: Math.floor((zain.price - m100.price) * 12) });
});

test("the figure and «التزاماتي» show one saving for a line: it is worked out on the commitment the sheet adds", () => {
  for (const [name, amount] of [["STC", 262], ["Mobily", 188.6], ["زين", 301], ["Virgin Mobile", 151], ["STC", 145]] as const) {
    for (const n of [undefined, ...NEEDS.map((x) => x.gb)]) {
      const row = bill(name, amount, n === undefined ? {} : { needGb: n });
      const line = lineBack(row, today);
      if (!line) continue;
      // What the sheet hands on: the row with the need its saving was worked out on.
      const [c] = commitmentsFrom([{ ...row, needGb: line.needGb }], [], today);
      assert.equal(c!.needGb, line.needGb);
      const talk = talkOf(c!, [c!], today)!;
      assert.equal(talk.waiting, false, "nothing left to ask before «التزاماتي» shows it");
      assert.equal(Math.floor(talk.sure ?? 0), line.to?.yearly ?? 0, `${name} ${amount}, need ${String(n)}`);
    }
  }
});

test("the commitments' part: the subscriptions' ways and the lines', each once", () => {
  const disney = SERVICES.find((s) => s.id === "disney")!.plans.find((p) => p.yearly != null)!;
  const rows = [rec("DISNEY PLUS", disney.price), bill("STC", 262), bill("Mobily", 188.6, { key: "mobily" }), bill("STC", 61, { key: "stc #2" })];
  const lines = linesBack(rows, today);
  assert.deepEqual(lines.map((l) => l.key), ["stc", "mobily"]);
  const all = commitsBack(subsBack(rows, today), lines);
  assert.equal(all.count, 3);
  assert.equal(all.yearly, all.ways.reduce((t, w) => t + w.yearly, 0));
  assert.equal(new Set(all.ways.map((w) => w.key)).size, 3);
  // Whose bill, on which internet, to which plan: Mobily's line here leads to the same stc plan as stc's own.
  assert.equal(all.ways[1]!.titleAr, `خط stc (55 جيجا): ${lines[0]!.to!.name}`);
  assert.equal(all.ways[2]!.titleAr, `خط موبايلي (55 جيجا): ${lines[1]!.to!.name}`);
  assert.equal(lines[0]!.to!.name, lines[1]!.to!.name);
  assert.notEqual(all.ways[1]!.titleAr, all.ways[2]!.titleAr);
  // A line with nothing under it adds no way, and takes nothing away.
  const flat = linesBack([bill("STC", 262, { needGb: null })], today);
  assert.deepEqual(commitsBack(subsBack(rows, today), flat), subsBack(rows, today));
});

test("the gym: the year's price of the very membership he pays by the month, and no other gym's", () => {
  const gym = ALTS.find((a) => a.id === "fitness-time")!;
  const month = gym.plans.find((p) => p.per === "month")!;
  const year = gym.plans.find((p) => p.per === "year" && p.nameAr.split("·")[0].trim() === month.nameAr.split("·")[0].trim())!;
  const got = subsBack([rec("FITNESS TIME", month.price)], today);
  assert.equal(got.count, 1);
  assert.equal(got.ways[0].titleAr, `${gym.nameAr}: ${year.nameAr}`);
  // The offer's price while its reading is fresh, the regular one after: either way less than twelve months.
  assert.ok(got.yearly === Math.floor(month.price * 12 - year.price) || (year.offer != null && got.yearly === Math.floor(month.price * 12 - year.offer.price)), String(got.yearly));
  // Long after the offer was read, only the regular price counts.
  assert.equal(subsBack([rec("FITNESS TIME", month.price)], "2027-06-01").yearly, Math.floor(month.price * 12 - year.price));
  assert.deepEqual(subsBack([rec("XQZ GYM", month.price)], today), nothing);
  assert.deepEqual(subsBack([rec("FITNESS TIME", month.price + 20)], today), nothing);
});

test("the parts the page lists add up to the figure it shows", () => {
  const disney = SERVICES.find((s) => s.id === "disney")!.plans.find((p) => p.yearly != null)!;
  const basic = MOBILE_PLANS.find((p) => p.id === "stc-basic")!;
  const rows = [rec("DISNEY PLUS", disney.price), rec("STC", basic.price, { kind: "bill" }), rec("FITNESS TIME", 319)];
  const subs = commitsBack(subsBack(rows, today), linesBack(rows, today));
  assert.equal(subs.count, 3);
  assert.equal(subs.yearly, subs.ways.reduce((t, w) => t + w.yearly, 0));
  assert.ok(subs.ways.every((w) => Number.isInteger(w.yearly) && w.yearly >= 1));
  const pitch = pitchOf({ yearly: 2670, over: false }, subs)!;
  assert.equal(pitch.yearly, 2670 + subs.yearly);
  assert.equal(pitch.ways.reduce((t, w) => t + w.yearly, 0), pitch.yearly);
  assert.deepEqual(pitch.ways[0], { key: "cards", titleAr: CARDS_WAY_AR, yearly: 2670 });
  assert.equal(new Set(pitch.ways.map((w) => w.key)).size, pitch.ways.length);
});

test("the whole: the two parts added, the month never rounded up, and the offer only where it pays him", () => {
  const two = [
    { key: "s:a", titleAr: "أ", yearly: 500 },
    { key: "s:b", titleAr: "ب", yearly: 430 },
  ];
  assert.deepEqual(pitchOf({ yearly: 2670, over: false }, { yearly: 930, ways: two }), { monthly: 300, yearly: 3600, cards: 2670, subs: 930, over: false, ways: [{ key: "cards", titleAr: CARDS_WAY_AR, yearly: 2670 }, ...two] });
  assert.deepEqual(pitchOf(null, { yearly: 500, ways: [two[0]] }), { monthly: 41, yearly: 500, cards: 0, subs: 500, over: false, ways: [two[0]] });
  assert.equal(pitchOf(null, { yearly: 11, ways: [] }), null);
  assert.equal(pitchOf(null, { yearly: 0, ways: [] }), null);
  assert.equal(PLUS_PRICE, 15);
  assert.equal(worthOffering(29), false);
  assert.equal(worthOffering(30), true);
});

test("no figure: the page says which it is, and never fills the place with a number", () => {
  // What the owner met on 30 Nov 2026: the engine answered, and its answer came to under a riyal a month.
  assert.equal(pitchOf(cardsBack(suggested(11, null), 0), { yearly: 0, ways: [] }), null);
  assert.equal(noPitchWhy(true, "done"), "none");
  // A month too small to ask the engine about: nothing was asked, so nothing failed.
  assert.equal(noPitchWhy(false, "idle"), "none");
  assert.equal(noPitchWhy(false, "error"), "none");
  // The engine was asked and did not answer: that is not «nothing to keep».
  assert.equal(noPitchWhy(true, "error"), "error");
});

test("a bill with halalas: the sheet's figure for the line is the one «التزاماتي» opens on, to the riyal", () => {
  // 187.47 a month is 2,249.64 a year: the saving ends in .64. The sheet cut it and «التزاماتي» rounded it, a riyal apart.
  const r = rec("STC", 187.47, { kind: "bill", needGb: 55 });
  const line = lineBack(r, today)!;
  const [c] = commitmentsFrom([r], [], today);
  const sure = talkOf(c!, [c!], today)!.sure!;
  assert.equal(Math.round((sure % 1) * 100), 64);
  assert.equal(line.to!.yearly, Math.floor(sure));
  assert.equal(canSaveOf([c!], today), line.to!.yearly);
  // And as a part of the figure: what the sheet adds for his commitments is what «التزاماتي» will open on.
  const two = [r, rec("MOBILY", 201.31, { kind: "bill", needGb: 55 })];
  const part = commitsBack(subsBack(two, today), linesBack(two, today)).yearly;
  assert.equal(part, canSaveOf(commitmentsFrom(two, [], today), today));
});
