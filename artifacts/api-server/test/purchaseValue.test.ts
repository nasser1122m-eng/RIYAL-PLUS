/**
 * «الريال الضائع» on one purchase (src/lib/purchase-value.ts). Pure: no database, no cards' file.
 * What must hold: the lost riyal is the best of his cards less the card he paid with, never under zero; a tie goes
 * to the card he paid with; a card with no figure says nothing; and a purchase paid from his account (mada, `paid: 0`)
 * returned nothing, so its lost riyal is the whole of what his best card would have returned.
 *
 * And of a month's purchases (30 Nov 2026: a statement brings a whole month at once): a card's monthly cap is counted
 * once, so the month's lost riyals never come to more than his cards could have paid; where no cap is reached every
 * figure is the single purchase's own. The cards here are made up.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { ScorableCard } from "../src/lib/scoring";
import { monthCardOf } from "../src/lib/purchase-cards";
import { NO_FIGURE, NO_RETURN, valueByMonth, valueFaces, valueMonth, type MonthCard, type MonthItem, type PurchaseFace } from "../src/lib/purchase-value";

const face = (cardId: number, sar: number | null, approx = false): PurchaseFace => ({ cardId, sar, approx });

test("paid with one of his cards: the best of them less that one", () => {
  const v = valueFaces("a", [face(1, 1), face(2, 3.5), face(3, 2)], 1);
  assert.deepEqual([v.paid?.cardId, v.best?.cardId, v.lostSar], [1, 2, 2.5]);
  // Paid with the best: nothing lost, and the best named is the one he paid with.
  assert.deepEqual([valueFaces("b", [face(1, 1), face(2, 3.5)], 2).best?.cardId, valueFaces("b", [face(1, 1), face(2, 3.5)], 2).lostSar], [2, 0]);
  // A tie goes to the card he paid with.
  assert.equal(valueFaces("c", [face(1, 3.5), face(2, 3.5)], 2).best?.cardId, 2);
});

test("a card with no figure says nothing of a lost riyal; a card that is not his is no card", () => {
  assert.equal(valueFaces("a", [face(1, null), face(2, 3)], 1).lostSar, null);
  assert.deepEqual([valueFaces("b", [face(1, 1), face(2, 3)], 9).paid, valueFaces("b", [face(1, 1), face(2, 3)], 9).lostSar], [null, null]);
});

test("paid from his account (mada): it returned nothing, and the whole of his best card's return is lost", () => {
  const v = valueFaces("a", [face(1, 1), face(2, 3.5, true)], 0);
  assert.deepEqual(v.paid, NO_RETURN);
  assert.deepEqual([v.best?.cardId, v.best?.approx, v.lostSar], [2, true, 3.5]);
  // One card of his is enough to compare with.
  assert.equal(valueFaces("b", [face(1, 0.8)], 0).lostSar, 0.8);
  // None of his cards returns anything on it, or abroad each costs more than it returns: nothing was lost.
  assert.deepEqual([valueFaces("c", [face(1, 0)], 0).lostSar, valueFaces("c", [face(1, 0)], 0).best?.cardId], [0, 0]);
  assert.deepEqual([valueFaces("d", [face(1, -1.2), face(2, -0.4)], 0).lostSar, valueFaces("d", [face(1, -1.2), face(2, -0.4)], 0).best?.cardId], [0, 0]);
  // His cards have no figure at all: nothing is said.
  assert.equal(valueFaces("e", [face(1, null)], 0).lostSar, null);
  assert.equal(valueFaces("f", [], 0).lostSar, null);
});

test("paid from his account abroad: his bank's own foreign fee is not known, so nothing is said of a lost riyal", () => {
  // A card that returns 2% and takes 2.75% abroad is 0.75% under nothing; his account's card takes a fee too, and
  // «nothing lost» would be said of a purchase that may well have lost. No figure, either way.
  const under = valueFaces("a", [face(1, -1.2), face(2, -0.4)], 0, true);
  assert.deepEqual([under.paid, under.lostSar], [NO_FIGURE, null]);
  const over = valueFaces("b", [face(1, 3)], 0, true);
  assert.deepEqual([over.paid, over.best?.cardId, over.lostSar], [NO_FIGURE, 1, null]);
  // Paid abroad with one of his cards: both have their own published fees, and the figure stands.
  assert.equal(valueFaces("c", [face(1, -1.2), face(2, 3)], 1, true).lostSar, 4.2);
  // In a month's valuing it is the kind of spending that says so, and such a purchase uses none of a card's cap.
  const capped = made(1, { dining: 10, international: 2 }, 1, { all: 40 });
  const v = valueMonth([...buy(3, 500, "international", 0, "x"), ...buy(3, 200, "dining", 0, "d")], [capped]);
  assert.deepEqual(v.map((x) => x.lostSar), [null, null, null, 20, 20, 0]);
});

// ---- a month's purchases

const r1 = (n: number): number => Math.round(n * 10) / 10;
/** A made-up card: a rate for each kind (per cent), and what it pays at most in a month, in a kind and in all. */
const made = (id: number, rates: Partial<Record<MonthItem["category"], number>>, base: number, caps: { kind?: Partial<Record<MonthItem["category"], number>>; all?: number } | null = null): MonthCard => {
  const rate = (c: MonthItem["category"]) => rates[c] ?? base;
  return {
    id,
    face: (category, amount) => ({ cardId: id, sar: r1((amount * rate(category)) / 100), approx: false }),
    ...(caps
      ? {
          month: (spend) => {
            let sum = 0;
            for (const c of Object.keys(spend) as MonthItem["category"][]) sum += Math.min((spend[c] * rate(c)) / 100, caps.kind?.[c] ?? Infinity);
            return Math.min(sum, caps.all ?? Infinity);
          },
        }
      : {}),
  };
};
const buy = (n: number, amount: number, category: MonthItem["category"], paid: number, tag = "p"): MonthItem[] => Array.from({ length: n }, (_, i) => ({ id: `${tag}${i}`, amount, category, paid }));
const sumLost = (list: { lostSar: number | null }[]): number => r1(list.reduce((s, v) => s + (v.lostSar ?? 0), 0));

test("a month where no cap is reached: every purchase is its own figure, as before", () => {
  const cards = [made(1, { dining: 10 }, 1, { kind: { dining: 200 } }), made(2, { dining: 3 }, 1)];
  const items: MonthItem[] = [...buy(4, 150, "dining", 0, "a"), ...buy(3, 80, "groceries", 2, "b"), ...buy(2, 60, "dining", 2, "c")];
  const month = valueMonth(items, cards);
  const alone = items.map((it) => valueFaces(it.id, cards.map((c) => c.face(it.category, it.amount)!), it.paid));
  assert.deepEqual(month, alone);
});

test("paid from his account: the card's monthly cap is counted once, not on every purchase", () => {
  // 10% on dining, 200 at most a month: thirty meals of 200 are 6,000, and the card would have paid 200 of it.
  const one = [made(1, { dining: 10 }, 1, { kind: { dining: 200 } })];
  const v = valueMonth(buy(30, 200, "dining", 0), one);
  assert.deepEqual(v.slice(0, 10).map((x) => x.lostSar), Array(10).fill(20));
  assert.deepEqual(v.slice(10).map((x) => x.lostSar), Array(20).fill(0));
  assert.equal(sumLost(v), 200);
  // The purchase that reaches the cap is worth what was left under it: 13 × 15 = 195, and 5 are left for the next.
  const part = valueMonth(buy(15, 150, "dining", 0), one);
  assert.deepEqual([part[12]!.lostSar, part[13]!.lostSar, part[14]!.lostSar, sumLost(part)], [15, 5, 0, 200]);
  // Another kind of spending is under its own rate still, until the card's most for the month in all.
  const all = [made(1, { dining: 10 }, 1, { kind: { dining: 200 }, all: 230 })];
  const mixed = valueMonth([...buy(12, 200, "dining", 0, "d"), ...buy(5, 1000, "shopping", 0, "s")], all);
  assert.deepEqual([sumLost(mixed.slice(0, 12)), mixed.slice(12).map((x) => x.lostSar)], [200, [10, 10, 10, 0, 0]]);
});

test("with the cap filled, the next best of his cards is the one a purchase lost on", () => {
  const cards = [made(1, { dining: 10 }, 1, { kind: { dining: 200 } }), made(2, { dining: 3 }, 1)];
  const v = valueMonth(buy(12, 200, "dining", 0), cards);
  assert.deepEqual(v.map((x) => x.best?.cardId), [...Array(10).fill(1), 2, 2]);
  assert.deepEqual(v.map((x) => x.lostSar), [...Array(10).fill(20), 6, 6]);
});

test("paid with the capped card itself: what it really returned, and after its cap what another would have", () => {
  const cards = [made(1, { dining: 10 }, 1, { kind: { dining: 200 } }), made(2, { dining: 3 }, 1)];
  const v = valueMonth(buy(12, 200, "dining", 1), cards);
  // Ten meals on the best card: nothing lost. The eleventh returned nothing on it, and 3% on the other was lost.
  assert.deepEqual(v.slice(0, 10).map((x) => [x.paid?.sar, x.best?.cardId, x.lostSar]), Array(10).fill([20, 1, 0]));
  assert.deepEqual(v.slice(10).map((x) => [x.paid?.sar, x.best?.cardId, x.lostSar]), Array(2).fill([0, 2, 6]));
});

test("what he really paid with a card is valued on what he really put on it", () => {
  const cards = [made(1, { dining: 10 }, 1, { kind: { dining: 200 } }), made(2, { dining: 3 }, 1)];
  // Ten meals from his account (the cap would have been filled by them), then one really paid with the capped card:
  // it really returned its 10%, and nothing was lost on it.
  const v = valueMonth([...buy(10, 200, "dining", 0, "a"), ...buy(1, 200, "dining", 1, "b")], cards);
  assert.deepEqual([v[10]!.paid?.sar, v[10]!.best?.cardId, v[10]!.lostSar], [20, 1, 0]);
  assert.equal(sumLost(v.slice(0, 10)), 200);
});

test("each month starts from nothing, and the answers keep the request's order", () => {
  const one = [made(1, { dining: 10 }, 1, { kind: { dining: 200 } })];
  const items = [...buy(11, 200, "dining", 0, "m1-").map((x) => ({ ...x, g: 0 })), ...buy(11, 200, "dining", 0, "m2-").map((x) => ({ ...x, g: 1 }))];
  // Mixed up month by month in the request: each month's own order is what counts.
  const mixed = items.flatMap((_, i) => (i < 11 ? [items[i]!, items[i + 11]!] : []));
  const v = valueByMonth(mixed, one);
  assert.deepEqual(v.map((x) => x.id), mixed.map((x) => x.id));
  assert.equal(sumLost(v.filter((x) => x.id.startsWith("m1-"))), 200);
  assert.equal(sumLost(v.filter((x) => x.id.startsWith("m2-"))), 200);
  // With no month given, the request is one month.
  assert.equal(sumLost(valueByMonth(buy(22, 200, "dining", 0), one)), 200);
});

// ---- through the calculator itself (lib/purchase-cards.ts), on a made-up card

const scorable = (over: Partial<ScorableCard> & { id: number; nameAr: string }): ScorableCard => ({
  annualFee: 0,
  firstYearFree: false,
  minSalary: 5000,
  cashbackRate: 1,
  cashbackMaxMonthly: null,
  pointsProgram: null,
  pointsPerRiyal: null,
  pointValueSar: null,
  milesProgram: null,
  milesPerRiyal: null,
  loungeAccess: false,
  foreignTxFee: 2,
  earnRates: null,
  categories: ["cashback"],
  welcomeBonusAr: null,
  ...over,
});

test("the calculator's own caps: a card that pays 100 a month at most never loses him more than 100 in a month", () => {
  const capped = monthCardOf(scorable({ id: 7, nameAr: "بطاقة تجريبية بحد شهري", cashbackRate: 2, cashbackMaxMonthly: 100 }));
  assert.equal(typeof capped.month, "function");
  // Sixty purchases of 200 at 2% are 240 by the rate; the bank pays 100.
  const v = valueMonth(buy(60, 200, "shopping", 0), [capped]);
  assert.deepEqual(v.slice(0, 25).map((x) => x.lostSar), Array(25).fill(4));
  assert.deepEqual(v.slice(25).map((x) => x.lostSar), Array(35).fill(0));
  assert.equal(sumLost(v), 100);
  // Under the cap nothing changes: each is the single purchase's figure.
  assert.deepEqual(valueMonth(buy(10, 37.5, "fuel", 0), [capped]).map((x) => x.lostSar), Array(10).fill(capped.face("fuel", 37.5)!.sar));
  // A card with no cap is asked nothing about the month.
  assert.equal(monthCardOf(scorable({ id: 8, nameAr: "بطاقة تجريبية بدون حد", cashbackRate: 2 })).month, undefined);
});
