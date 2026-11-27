import assert from "node:assert/strict";
import test from "node:test";
import { emptyCommit, type Commitment } from "./commitments";
import { emptyDaily, type DailyState } from "./daily";
import { emptyDeals } from "./deals";
import { INSIGHTS_MAX, insightsOf, monthOf, reachOf, sharesOf, slicesOf, wholeShares, type InsightInput } from "./wallet-dash";

const TODAY = "2026-11-27";
const names: Record<number, string> = { 1: "الأول كاش باك", 2: "الراجحي بلس", 3: "الأهلي سفر" };
const base: InsightInput = { heldCount: 2, state: "fine", gapFirst: true, sug: { added: [], costly: [], gap: 0, checked: true }, held: [{ cardId: 1, monthlySpend: 3000, fee: 0 }, { cardId: 2, monthlySpend: 5000, fee: 450 }], nameOf: (id) => names[id] ?? "", lost: null, month: null, offers: [], today: TODAY };

test("how much of the possible his cards take", () => {
  assert.equal(reachOf(3234, 3950), 82);
  assert.equal(reachOf(3950, 3950), 100);
  assert.equal(reachOf(4100, 3950), 100);
  assert.equal(reachOf(-200, 3950), 0);
  assert.equal(reachOf(null, 3950), null);
  assert.equal(reachOf(1200, null), null);
  assert.equal(reachOf(1200, 0), null);
});

test("shares are whole and add up to 100", () => {
  assert.deepEqual(wholeShares([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(wholeShares([0, 0]), [0, 0]);
  assert.deepEqual(wholeShares([3000, 5000]), [38, 62]);
  const s = sharesOf([{ cardId: 1, monthlySpend: 3000, rewardsSar: 684 }, { cardId: 2, monthlySpend: 5000, rewardsSar: 3000 }]);
  assert.deepEqual(s.map((c) => [c.spendPct, c.backPct]), [[38, 19], [62, 81]]);
  assert.equal(sharesOf([{ cardId: 1, monthlySpend: 100, rewardsSar: -5 }])[0]!.rewards, 0);
});

test("nothing to fix: the one good line", () => {
  const list = insightsOf(base);
  assert.equal(list.length, 1);
  assert.equal(list[0]!.kind, "fine");
  assert.equal(list[0]!.title, "بطاقاتك ممتازة لصرفك");
  assert.equal(insightsOf({ ...base, heldCount: 1, held: [base.held[0]!] })[0]!.title, "بطاقتك ممتازة لصرفك");
  // Not said while a card in the comparison is not checked.
  assert.deepEqual(insightsOf({ ...base, gapFirst: false }).map((i) => i.kind), ["quiet"]);
});

test("no cards: the first line asks for them", () => {
  const list = insightsOf({ ...base, heldCount: 0, state: "none", held: [], sug: { added: [], costly: [], gap: null, checked: true } });
  assert.equal(list[0]!.kind, "empty");
  assert.deepEqual(list[0]!.go, { label: "أضف بطاقاتي", to: "pick" });
});

test("the card that adds the most, with its riyals and what it is for", () => {
  const one = insightsOf({ ...base, state: "gap", sug: { added: [{ cardId: 3, gain: 1240, categoriesAr: ["البقالة", "المطاعم"] }], costly: [], gap: 1240, checked: true } });
  assert.equal(one[0]!.kind, "add");
  assert.equal(one[0]!.title, "+1,240 ريال بالسنة لو أضفت الأهلي سفر");
  assert.equal(one[0]!.line, "نقترحها لصرفك على البقالة والمطاعم.");
  assert.equal(one[0]!.estimate, false);
  assert.deepEqual(one[0]!.go, { label: "شوف البطاقة", to: "plan" });
  const two = insightsOf({ ...base, state: "gap", sug: { added: [{ cardId: 3, gain: 900, categoriesAr: [] }, { cardId: 2, gain: 400, categoriesAr: [] }], costly: [], gap: 1300, checked: false } });
  assert.equal(two[0]!.title, "+1,300 ريال بالسنة بالمحفظة اللي نقترحها");
  assert.equal(two[0]!.estimate, true);
  // A gap under 200 riyals is not worth a card.
  assert.equal(insightsOf({ ...base, sug: { added: [{ cardId: 3, gain: 120, categoriesAr: [] }], costly: [], gap: 120, checked: true } })[0]!.kind, "fine");
});

test("a card that costs him comes first, in ink and with no «cancel»", () => {
  const list = insightsOf({ ...base, state: "gap", sug: { added: [{ cardId: 3, gain: 600, categoriesAr: ["السفر"] }], costly: [{ cardId: 2, costs: 310 }], gap: 600, checked: true } });
  assert.deepEqual(list.map((i) => i.kind), ["costly", "add"]);
  assert.equal(list[0]!.title, "الراجحي بلس تكلّفك 310 ريال بالسنة");
  assert.ok(!/الغ|ألغ|cancel/i.test(list.map((i) => i.title + i.line).join(" ")));
});

test("a card at rest is named once, with its fee when it has one", () => {
  const list = insightsOf({ ...base, held: [{ cardId: 1, monthlySpend: 8000, fee: 0 }, { cardId: 2, monthlySpend: 0, fee: 450 }] });
  const idle = list.find((i) => i.kind === "idle")!;
  assert.equal(idle.title, "الراجحي بلس ما تحتاجها على صرفك");
  assert.equal(idle.line, "ما تشيل شي من صرفك، ورسومها 450 ريال بالسنة.");
  // A card the suggested wallet drops is said once, as a cost.
  const dropped = insightsOf({ ...base, state: "gap", sug: { added: [], costly: [{ cardId: 2, costs: 450 }], gap: 450, checked: true }, held: [{ cardId: 1, monthlySpend: 8000, fee: 0 }, { cardId: 2, monthlySpend: 0, fee: 450 }] });
  assert.deepEqual(dropped.map((i) => i.kind), ["costly"]);
});

const commit = (over: Partial<Commitment>): Commitment => ({ id: "c1", name: "نتفليكس", amount: 45, variable: false, history: [], every: "month", next: "2026-11-29", pay: null, endsOn: null, status: "active", switched: 0, ...over });
const dailyWith = (spent: number): DailyState => ({ ...emptyDaily(), set: true, limits: { ...emptyDaily().limits, groceries: 2000, dining: 1000 }, startDay: 1, txs: [{ id: "t1", amount: spent, merchant: "PANDA", at: "2026-11-20T10:00", cat: "groceries", cardId: 1, src: "manual" }] });

test("his month, read from the device", () => {
  const m = monthOf(dailyWith(1200), { ...emptyCommit(), items: [commit({}), commit({ id: "c2", name: "النادي", amount: 300, next: "2026-12-20" }), commit({ id: "c3", name: "قديم", status: "cancelled" as Commitment["status"] })] }, { ...emptyDeals(), entries: [] }, TODAY);
  assert.equal(m.daily.set, true);
  assert.equal(m.daily.budget, 3000);
  assert.equal(m.daily.spent, 1200);
  assert.equal(m.daily.left, 1800);
  assert.equal(m.daily.pct, 40);
  assert.equal(m.daily.count, 1);
  assert.equal(m.commit.count, 2);
  assert.equal(m.commit.month, 345);
  assert.equal(m.commit.next?.item.name, "نتفليكس");
  assert.equal(m.commit.next?.daysLeft, 2);
  assert.deepEqual(m.deals, { confirmed: 0, pending: 0 });
  const blank = monthOf(emptyDaily(), emptyCommit(), emptyDeals(), TODAY);
  assert.equal(blank.daily.set, false);
  assert.equal(blank.commit.next, null);
});

test("lost riyals, a budget passed, a payment in three days and an offer ending this week", () => {
  const month = monthOf(dailyWith(3400), { ...emptyCommit(), items: [commit({})] }, emptyDeals(), TODAY);
  const list = insightsOf({ ...base, lost: { total: 37.5, count: 3 }, month, offers: [{ merchantAr: "جرير", pct: 10, titleAr: "خصم", endsAt: "2026-11-30", cardsAr: "بطاقات الراجحي" }, { merchantAr: "بعيد", pct: null, titleAr: "خصم", endsAt: "2027-01-30", cardsAr: "" }] });
  assert.equal(list.length, INSIGHTS_MAX);
  assert.deepEqual(list.map((i) => i.kind), ["lost", "over", "due", "offer"]);
  assert.equal(list[0]!.title, "ضاع عليك 37.5 ريال هالشهر");
  assert.equal(list[0]!.line, "في 3 عمليات دفعتها ببطاقة ترجع أقل من بطاقة ثانية معك.");
  assert.equal(list[1]!.title, "تعدّيت ميزانية الشهر بـ 400 ريال");
  assert.equal(list[2]!.title, "نتفليكس: باقي يومين");
  assert.equal(list[2]!.line, "45 ريال، من «التزاماتي».");
  assert.equal(list[3]!.title, "عرض جرير ينتهي بعد 3 أيام");
  assert.equal(list[3]!.line, "10% على بطاقات الراجحي، حسب شروط البنك.");
  // Less than a riyal lost, a payment far off and an offer far off say nothing.
  const quiet = insightsOf({ ...base, lost: { total: 0.4, count: 1 }, month: monthOf(dailyWith(100), { ...emptyCommit(), items: [commit({ next: "2026-12-10" })] }, emptyDeals(), TODAY), offers: [{ merchantAr: "بعيد", pct: null, titleAr: "خصم", endsAt: "2027-01-30", cardsAr: "" }] });
  assert.deepEqual(quiet.map((i) => i.kind), ["fine"]);
});

test("the ring: a card's slices sit together, its largest first, and the ring closes", () => {
  const line = (category: string, cardId: number, monthly: number) => ({ category, categoryAr: category, cardId, monthly, ratePct: 1 });
  const ring = slicesOf([line("fuel", 1, 600), line("groceries", 2, 2000), line("online", 1, 1200), line("dining", 2, 1500), line("travel", 1, 0), line("other", 1, 700)], [1, 2]);
  assert.deepEqual(ring.map((s) => [s.category, s.shade]), [["online", 0], ["other", 1], ["fuel", 2], ["groceries", 0], ["dining", 1]]);
  assert.equal(ring[0]!.start, 0);
  assert.ok(Math.abs(ring.reduce((t, s) => t + s.pct, 0) - 100) < 1e-9);
  assert.ok(Math.abs(ring[3]!.start - (2500 / 6000) * 100) < 1e-9);
  assert.deepEqual(slicesOf([line("fuel", 1, 0)], [1]), []);
});
