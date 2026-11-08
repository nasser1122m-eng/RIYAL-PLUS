import assert from "node:assert/strict";
import test from "node:test";
import type { CreditCard, WalletPlan, WalletPlanResponse } from "@workspace/api-client-react";
import { buildWalletView, categoriesText, countForChoice, profileFromBucket, sizeForCount } from "./wallet-designer";
import { MILE_VALUE_HALALA, milesEstimateSar, rankMilesCards, yearlyMiles } from "./miles";

// Only the fields the designer reads; everything else is irrelevant to it.
const bank = { id: 1, nameAr: "بنك", shortNameAr: null, website: "https://bank.com.sa" };
const card = (id: number, over: Record<string, unknown> = {}): CreditCard =>
  ({ id, slug: `c${id}`, nameAr: `بطاقة ${id}`, bank, bankId: 1, isIslamic: true, cashbackRate: 1, annualFee: 0, pointsProgram: null, pointsPerRiyal: null, pointValueSar: null, milesProgram: null, milesPerRiyal: null, earnRates: null, catalogNetValue: 100, ...over }) as unknown as CreditCard;

const profile = profileFromBucket(8000);
const flat = (rate: number) => ({ dining: rate, travel: rate, groceries: rate, fuel: rate, online: rate, shopping: rate, international: rate, other: rate });
const milesTravel = card(10, { milesProgram: "الفرسان", milesPerRiyal: 1 / 3, cashbackRate: null, earnRates: { ...flat(1 / 3), travel: 1, international: 1 }, welcomeBonusAr: "25,000 ميل ترحيبي عند إنفاق 10,000 ر.س في أول 90 يوماً" });
const milesFlat = card(11, { milesProgram: "الفرسان", milesPerRiyal: 0.5, cashbackRate: null, isIslamic: false });
const c1 = card(1);
const c2 = card(2);
const c3 = card(3);

const planOf = (cards: CreditCard[], netValue: number): WalletPlan => ({
  size: cards.length, netValue, yearlyRewards: netValue + 100, totalFees: 100, totalForeignTxCost: 0, reasonsAr: [], assignments: [],
  cards: cards.map((c, i) => ({ card: c, roleAr: i === 0 ? "للمطاعم والبقالة" : "لكل ما تبقى", categories: i === 0 ? ["dining", "groceries"] : ["other"], yearlyRewards: 500, annualFee: 0, foreignTxCost: 0, netValue: 500 })),
});
const two = planOf([c1, c2], 1200);
const three = planOf([c1, c2, c3], 1250);
const response = (over: Partial<WalletPlanResponse> = {}): WalletPlanResponse => ({
  verdict: "two", recommended: two, singleBest: { card: c1, netValue: 900 }, gainOverSingle: 300, alternatives: { two, three }, milesCards: [milesTravel, milesFlat],
  excludedUnknownCount: 0, hiddenCount: 0, hiddenCards: [], qualifications: [], candidateCount: 10, current: null, reasonsAr: [], minGainSar: 150, profileSummaryAr: "", disclaimerAr: "", engine: "", ...over,
});

test("a spend bucket is spread with the engine's reference proportions and a 1.8× salary rounded to 500", () => {
  assert.equal(profile.monthlySalary, 14500);
  assert.equal(profile.monthlySpend, 8000);
  assert.deepEqual([profile.dining, profile.travel, profile.groceries, profile.fuel, profile.online, profile.shopping, profile.international], [1000, 1000, 1500, 752, 1000, 1000, 752]);
  assert.equal(sizeForCount(1), "auto");
  assert.equal(sizeForCount(2), "two");
  assert.equal(sizeForCount(3), "three");
  assert.equal(sizeForCount("auto"), "auto");
});

test("«الأفضل لي» follows the engine's verdict and explains the count with the engine's own figures", () => {
  assert.equal(countForChoice(response(), "auto"), 2);
  assert.equal(countForChoice(response({ verdict: "three", recommended: three }), "auto"), 3);
  assert.equal(countForChoice(response({ verdict: "single", recommended: null }), "auto"), 1);
  assert.equal(countForChoice(response({ verdict: "none", recommended: null }), "auto"), 1);
  assert.equal(countForChoice(response(), 3), 3, "an asked count is never overridden by the verdict");
  const twoChosen = buildWalletView(response(), "auto", "cash", profile, false);
  assert.equal(twoChosen.shownCount, 2);
  assert.equal(twoChosen.plan?.netValue, 1200);
  assert.equal(twoChosen.chosenNoteAr, "اخترنا لك بطاقتين: الثانية ترفع صافيك 300 ر.س بالسنة فوق أفضل بطاقة وحدها، والثالثة ما تضيف إلا 50 ر.س — أقل من حدّنا (150 ر.س).");
  const oneChosen = buildWalletView(response({ verdict: "single", recommended: null, singleBest: { card: c1, netValue: 1150 } }), "auto", "cash", profile, false);
  assert.equal(oneChosen.shownCount, 1);
  assert.match(oneChosen.chosenNoteAr ?? "", /^اخترنا لك بطاقة وحدة: البطاقة الثانية ما ترفع صافيك إلا 50 ر\.س/);
  assert.equal(buildWalletView(response(), 2, "cash", profile, false).chosenNoteAr, null, "no note for an asked count");
  assert.equal(buildWalletView(response(), "auto", "miles", profile, false).chosenNoteAr, null, "miles wallets are not the engine's count");
});

test("yearly miles are published rate × spend × 12 per category, and the riyal figure is the labelled estimate", () => {
  assert.equal(yearlyMiles(milesTravel, profile, ["travel", "international"]), Math.round((1000 + 752) * 12));
  assert.equal(yearlyMiles(card(12, { milesProgram: "x", milesPerRiyal: null, cashbackRate: null }), profile), null, "no published rate → no figure");
  assert.equal(rankMilesCards([milesTravel, milesFlat], profile)[0]?.card.id, 11);
  assert.equal(milesEstimateSar(10_000), 400);
  assert.equal(MILE_VALUE_HALALA, 4);
});

test("the asked wallet is shown when every extra card earns its fee", () => {
  const v = buildWalletView(response(), 2, "cash", profile, false);
  assert.equal(v.cards.length, 2);
  assert.equal(v.plan?.netValue, 1200);
  assert.equal(v.smallerNoteAr, null);
  assert.equal(v.cards[0]?.roleAr, "للمطاعم والبقالة");
});

test("a smaller wallet takes over, with an honest note, when the extra card's gain is under the engine's threshold", () => {
  const threeAsked = buildWalletView(response(), 3, "cash", profile, false);
  assert.equal(threeAsked.shownCount, 2);
  assert.match(threeAsked.smallerNoteAr ?? "", /^الأفضل بطاقتين، مو ثلاث: البطاقة الإضافية ما ترفع صافيك إلا 50 ر\.س بالسنة/);
  const twoAsked = buildWalletView(response({ singleBest: { card: c1, netValue: 1150 } }), 2, "cash", profile, false);
  assert.equal(twoAsked.shownCount, 1);
  assert.equal(twoAsked.plan, null);
  const negative = buildWalletView(response({ singleBest: { card: c1, netValue: 1300 } }), 3, "cash", profile, false);
  assert.equal(negative.shownCount, 1);
  assert.match(negative.smallerNoteAr ?? "", /رسومها أعلى من مكافآتها/);
});

test("one card reports the engine's net value only (no invented rewards figure)", () => {
  const v = buildWalletView(response(), 1, "cash", profile, false);
  assert.equal(v.cards.length, 1);
  assert.equal(v.plan, null);
  const only = v.cards[0];
  assert.ok(only && only.kind === "cash" && only.yearlyRewards === null && only.netValue === 900);
});

test("miles: the best miles card for all spend, or daily cash card + travel miles card + the other two-wallet card", () => {
  const one = buildWalletView(response(), 1, "miles", profile, false);
  assert.equal(one.cards[0]?.card.id, 11, "highest yearly miles on the whole profile");
  const islamic = buildWalletView(response(), 1, "miles", profile, true);
  assert.equal(islamic.cards[0]?.card.id, 10, "Sharia filter applies to the miles pool");
  const threeMiles = buildWalletView(response(), 3, "miles", profile, false);
  assert.deepEqual(threeMiles.cards.map((c) => [c.kind, c.card.id]), [["cash", 1], ["miles", 10], ["cash", 2]]);
  assert.equal(threeMiles.plan, null, "no combined total for a mixed wallet");
  const travel = threeMiles.cards[1];
  assert.ok(travel && travel.kind === "miles" && travel.welcome, "the welcome miles ride along with the miles card");
  if (travel && travel.kind === "miles" && travel.welcome) {
    assert.equal(travel.welcome.firstYearMiles, travel.yearlyMiles + 25000);
    assert.equal(travel.welcome.reached, true, "8,000/month × 90 days = 24,000 ≥ 10,000");
  }
  const noWelcome = one.cards[0];
  assert.ok(noWelcome && noWelcome.kind === "miles" && noWelcome.welcome === null, "a card without a welcome line carries none");
});

test("both: the cash wallet plus one labelled miles extra outside the total", () => {
  const v = buildWalletView(response(), 2, "both", profile, false);
  assert.equal(v.cards.length, 3);
  assert.equal(v.cards[2]?.kind, "miles");
  assert.equal(v.plan?.netValue, 1200);
  assert.equal(v.hasMiles, true);
  const noMiles = buildWalletView(response({ milesCards: [] }), 2, "both", profile, false);
  assert.equal(noMiles.cards.length, 2);
  assert.ok(noMiles.cards[0]?.noteAr);
});

test("the Sharia filter reports non-Islamic engine picks instead of trimming the wallet", () => {
  assert.equal(buildWalletView(response(), 2, "cash", profile, true).nonIslamic.length, 0);
  const mixed = planOf([c1, card(5, { isIslamic: false })], 1200);
  const v = buildWalletView(response({ alternatives: { two: mixed, three }, recommended: mixed }), 2, "cash", profile, true);
  assert.deepEqual(v.nonIslamic.map((c) => c.id), [5]);
});

test("nothing to show carries the engine's own reason", () => {
  const v = buildWalletView(response({ alternatives: { two: null, three: null }, recommended: null, reasonsAr: ["سبب المحرك"] }), 2, "cash", profile, false);
  assert.equal(v.cards.length, 0);
  assert.equal(v.emptyAr, "سبب المحرك");
  assert.equal(categoriesText(["dining", "other"]), "مطاعم، الباقي");
});
