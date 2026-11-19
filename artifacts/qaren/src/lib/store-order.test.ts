import { test } from "node:test";
import assert from "node:assert/strict";
import { orderStores, per100Ar, storeFace, type StoreForOrder } from "./store-order";

const card = (over: Partial<NonNullable<StoreForOrder["best"]>> = {}) => ({
  nameAr: "بطاقة الأول بريميير الائتمانية",
  slug: "sab-premier",
  bankSlug: "sab",
  bankNameAr: "البنك السعودي الأول",
  offer: true,
  approx: false,
  ...over,
});
const store = (slug: string, bestPer100: number | null, offerCount: number, mine?: StoreForOrder["mine"]): StoreForOrder => ({
  slug,
  offerCount,
  bestPer100,
  best: bestPer100 == null ? null : card(),
  points: { rate: 3.2, example: true },
  mine,
});
const his = (per100: number | null, over: Partial<NonNullable<StoreForOrder["mine"]>> = {}) => ({
  ...card({ nameAr: "بطاقة الراجحي بلاتينيوم", slug: "alrajhi-platinum", bankSlug: "alrajhi", bankNameAr: "مصرف الراجحي", offer: false }),
  per100,
  known: per100 != null,
  ...over,
});

test("riyals per 100: one decimal at most", () => {
  assert.equal(per100Ar(21.34), "21.3");
  assert.equal(per100Ar(12), "12");
  assert.equal(per100Ar(0.2), "0.2");
});

test("no cards: the most any card returns, its bank named, and «وش معك؟»", () => {
  const f = storeFace(store("halal", 21.3, 1), false);
  assert.deepEqual(f, { lead: "يرجع لك حتى", figure: "21.3 ريال", card: "من كل 100، ببطاقة الأول", hint: "وش معك؟ شوف رقمك" });
});

test("example points never join the number", () => {
  assert.equal(storeFace(store("noon", 1, 0), false)?.figure, "1 ريال");
});

test("his cards, no bank offer on them here: his number, and the most here when it is more", () => {
  const f = storeFace(store("halal", 21.3, 1, his(0.2)), true);
  assert.equal(f?.lead, "يرجع لك");
  assert.equal(f?.figure, "0.2 ريال");
  assert.match(f!.card, /^من كل 100، ببطاقتك الراجحي/);
  assert.equal(f?.hint, "أعلى شي هنا: 21.3 ريال ببطاقة الأول");
  // His card is the best here: no small line.
  assert.equal(storeFace(store("noon", 0.2, 0, his(0.2)), true)?.hint, null);
});

test("his card has the bank's offer here: his number and nothing else", () => {
  const f = storeFace(store("halal", 21.3, 1, his(21.3, { offer: true })), true);
  assert.equal(f?.figure, "21.3 ريال");
  assert.equal(f?.hint, null);
});

test("points or miles counted in riyals carry «≈»", () => {
  assert.equal(storeFace(store("x", 2, 0, his(1.5, { approx: true })), true)?.figure, "≈ 1.5 ريال");
});

test("without cards: stores with a bank offer first, then the most any card returns", () => {
  const { list, same } = orderStores([store("a", 30, 0), store("b", 5, 1), store("c", 12, 2)], false);
  assert.deepEqual(list.map((s) => s.slug), ["c", "b", "a"]);
  assert.equal(same, false);
});

test("with his cards: his offers first, then his number; the same number everywhere claims no order", () => {
  const withOffer = store("b", 21, 1, his(21, { offer: true }));
  const { list } = orderStores([store("a", 30, 0, his(1)), withOffer, store("c", 12, 0, his(3))], true);
  assert.deepEqual(list.map((s) => s.slug), ["b", "c", "a"]);
  const flat = orderStores([store("a", 30, 0, his(0.2)), store("b", 5, 1, his(0.2)), store("c", 12, 0, his(0.2))], true);
  assert.equal(flat.same, true);
  assert.deepEqual(flat.list.map((s) => s.slug), ["b", "a", "c"]);
});
