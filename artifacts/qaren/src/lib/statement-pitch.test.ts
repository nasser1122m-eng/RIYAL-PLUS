import assert from "node:assert/strict";
import { test } from "node:test";

import type { DailyCat } from "./daily";
import type { Recurring } from "./statement";
import { CARDS_WAY_AR, PLUS_PRICE, cardsBack, cardsMonthly, minutesKept, noPitchWhy, pitchOf, sameLineForLess, spendForCards, subsBack, worthOffering } from "./statement-pitch";
import { ALTS, MOBILE_PLANS, SERVICES } from "./subs-catalog";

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

test("minutes: the other line keeps his when it is without limit, or counts no fewer to every network", () => {
  assert.equal(minutesKept("300 دقيقة داخل الشبكة", "400 دقيقة"), true);
  assert.equal(minutesKept("1,000 دقيقة", "1,000 دقيقة"), true);
  assert.equal(minutesKept("1,500 دقيقة", "1,000 دقيقة"), false);
  assert.equal(minutesKept("بلا حدود", "بلا حدود"), true);
  assert.equal(minutesKept("بلا حدود داخل الشبكة، 200 لغيرها", "بلا حدود"), true);
  // A «بلا حدود» of his, even inside his company only, is not kept by any count.
  assert.equal(minutesKept("بلا حدود داخل الشبكة، 200 لغيرها", "1,000 دقيقة"), false);
  assert.equal(minutesKept("بلا حدود", "2,000 دقيقة"), false);
  // Minutes tied to the other company's network are not his minutes.
  assert.equal(minutesKept("1,000 دقيقة", "بلا حدود داخل الشبكة، 1,000 لغيرها"), false);
  assert.equal(minutesKept("300 دقيقة داخل الشبكة", "300 دقيقة داخل الشبكة"), false);
});

test("the phone's line: a published line with his internet and his minutes, for less in a year", () => {
  for (const now of MOBILE_PLANS) {
    const less = sameLineForLess(now);
    if (!less) continue;
    // Nothing taken: the internet, the minutes, and a year that truly costs less.
    assert.ok(now.dataGb == null ? less.plan.dataGb == null : less.plan.dataGb == null || less.plan.dataGb >= now.dataGb, `${now.id} → ${less.plan.id}: internet`);
    assert.ok(minutesKept(now.minutesAr, less.plan.minutesAr), `${now.id} → ${less.plan.id}: minutes`);
    assert.ok(less.yearly >= 1 && less.yearly <= (now.price - less.plan.price) * 12 + 0.001, `${now.id} → ${less.plan.id}: ${less.yearly}`);
  }
  // stc's first plan (300 minutes inside stc) against Zain's 80 (400 minutes to every network), the same internet.
  const basic = MOBILE_PLANS.find((p) => p.id === "stc-basic")!;
  assert.equal(sameLineForLess(basic)?.plan.id, "zain-80");
  assert.deepEqual(subsBack([rec("STC", basic.price, { kind: "bill" })], today), { yearly: 120, count: 1, ways: [{ key: "m:stc", titleAr: "خط الجوال: زين مفوتر 80", yearly: 120 }] });
  // A line without limit inside his company is not moved to a line that counts minutes, whatever it would save.
  const lite = MOBILE_PLANS.find((p) => p.id === "stc-2lite")!;
  const kept = sameLineForLess(lite);
  assert.ok(kept == null || kept.plan.minutesAr === "بلا حدود", JSON.stringify(kept));
  // A company that prices by thirty days: a year of it is 365 days, so a riyal less by the month may be no saving.
  const m150 = MOBILE_PLANS.find((p) => p.id === "mobily-150")!;
  assert.equal(sameLineForLess(m150), null);
  // A bill that is none of the company's plans (calls on top, a home line) is not guessed at.
  assert.deepEqual(subsBack([rec("STC", basic.price + 12, { kind: "bill" })], today), nothing);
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
  const subs = subsBack([rec("DISNEY PLUS", disney.price), rec("STC", basic.price, { kind: "bill" }), rec("FITNESS TIME", 319)], today);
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

