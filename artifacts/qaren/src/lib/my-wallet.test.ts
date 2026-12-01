/**
 * «محفظتي»: what the page stores and the sentences it puts around the server's figures. The figures themselves
 * are tested with the engine (artifacts/api-server/test/advisorHoldings.test.ts).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { WALLET_CARD_KINDS, WALLET_CATS, WALLET_DEFAULT_TOTAL, WALLET_MAX_CARDS, WALLET_GUESS, WALLET_QUESTIONS, abroadFact, answersFrom, spendFrom, basisAr, cardsAr, cleanChoice, sameChoice, effectiveTotal, feeAr, kindLineAr, loungeAr, nameWithBank, rewardAr, tileAr, verdictAr, walletRoles, quickSplit, QUICK_TOTALS, QUICK_KINDS, walletUpgrade, resultState, sameIds, UPGRADE_MIN_GAIN, WELCOME_SHOWN_FROM, welcomeGiftAr, welcomeOf, type SuggestedWallet, type HeldLine, type HeldResult, type HeldWelcome, type PerkCard } from "./my-wallet";

const result = (over: Partial<HeldResult>): HeldResult => ({
  cardId: 1,
  categories: ["dining"],
  categoriesAr: ["المطاعم"],
  monthlySpend: 1000,
  kind: "cash",
  cardKind: "cash",
  unitAr: "ريال",
  yearlyUnits: 360,
  rewardsSar: 360,
  rewardsSarHigh: null,
  lowAr: null,
  highAr: null,
  fee: 0,
  feeKnown: true,
  fxCost: 0,
  fxKnown: true,
  net: 360,
  adds: 360,
  priced: true,
  canPrice: true,
  ...over,
});
const idle = { categories: [], categoriesAr: [], monthlySpend: 0, kind: null, unitAr: null, yearlyUnits: 0, rewardsSar: 0 } as const;
const perk = (over: Partial<PerkCard & { loungeVisitsPerYear: number | null }>) => ({ id: 1, nameAr: "بطاقة", loungeAccess: false, loungeVisitsPerYear: null, foreignTxFee: 2, benefitsAr: [], travelBenefitsAr: [], insuranceBenefitsAr: [], ...over });

describe("محفظتي: what is kept in the browser", () => {
  it("anything stored is made safe before it is used", () => {
    assert.deepEqual(cleanChoice(null), { ids: [], plan: [], total: WALLET_DEFAULT_TOTAL, amounts: {}, pref: "best" });
    assert.deepEqual(cleanChoice("x"), { ids: [], plan: [], total: WALLET_DEFAULT_TOTAL, amounts: {}, pref: "best" });
    // 18 Nov 2026: the saved plan is its own list, cleaned the same way, and never joins the held cards.
    assert.deepEqual(cleanChoice({ ids: [4], plan: [9, 9, -2, 11] }), { ids: [4], plan: [9, 11], total: WALLET_DEFAULT_TOTAL, amounts: {}, pref: "best" });
    assert.equal(cleanChoice({ pref: "miles" }).pref, "miles");
    assert.equal(cleanChoice({ pref: "salary" }).pref, "best");
    const c = cleanChoice({ ids: [3, 3, -1, 2.5, "7", 9], total: 12, amounts: { dining: 800, fuel: -5, salary: 9000, travel: "x" } });
    assert.deepEqual(c.ids, [3, 9]);
    assert.equal(c.total, WALLET_DEFAULT_TOTAL);
    assert.deepEqual(c.amounts, { dining: 800 });
    assert.equal(cleanChoice({ ids: Array.from({ length: 40 }, (_, i) => i + 1) }).ids.length, WALLET_MAX_CARDS);
  });

  it("«debit and prepaid cards only» is kept when he asked for it, and a wallet saved before the question means every card", () => {
    // 1 Dec 2026 (the owner: «let them be able to choose only mada cards or it doesnt matter»).
    assert.equal(cleanChoice({ ids: [4], cards: "own" }).cards, "own");
    assert.equal("cards" in cleanChoice({ ids: [4] }), false);
    assert.equal("cards" in cleanChoice({ ids: [4], cards: "all" }), false, "every card is the wallet as it always was");
    assert.equal("cards" in cleanChoice({ ids: [4], cards: "mada" }), false, "an answer we do not know is no answer");
    // It makes a different wallet: the page asks the engine again, and the account keeps the newer one.
    const base = cleanChoice({ ids: [4], total: 6000 });
    assert.equal(sameChoice(base, { ...base, cards: "own" }), false);
    assert.equal(sameChoice(base, { ...base, cards: "all" }), true);
    assert.equal(sameChoice({ ...base, cards: "own" }, { ...base, cards: "own" }), true);
    // The two answers he can give are the two the page draws, in the order it draws them.
    assert.deepEqual(WALLET_CARD_KINDS.map((k) => k.key), ["all", "own"]);
    for (const k of WALLET_CARD_KINDS) assert.ok(k.label.length > 0);
  });

  it("the total is never less than the amounts typed per kind of spending", () => {
    assert.equal(effectiveTotal({ total: 5000, amounts: {} }), 5000);
    assert.equal(effectiveTotal({ total: 5000, amounts: { dining: 1000, travel: 2000 } }), 5000);
    assert.equal(effectiveTotal({ total: 5000, amounts: { dining: 4000, travel: 3000 } }), 7000);
  });
});

describe("محفظتي: the questions, one at a time", () => {
  it("asks every kind of spending once, then everything else, and never the salary", () => {
    const keys = WALLET_QUESTIONS.map((q) => q.key);
    assert.deepEqual(keys, [...WALLET_CATS.map((c) => c.key), "other"]);
    assert.ok(WALLET_QUESTIONS.every((q) => !/راتب|دخل/.test(q.q + (q.hint ?? ""))));
  });

  it("the monthly total is the sum of the answers, and a blank answer counts as nothing", () => {
    assert.deepEqual(spendFrom({ dining: 1200, fuel: 400, other: 2000 }), { total: 3600, amounts: { dining: 1200, fuel: 400 } });
    assert.deepEqual(spendFrom({ dining: 0, travel: undefined }), { total: 0, amounts: {} });
    assert.equal(effectiveTotal(spendFrom({ dining: 1200, other: 800 })), 2000);
  });

  it("«ما أدري» uses the site's typical month (8,000 riyals, the one every card's net value is worked out on)", () => {
    assert.deepEqual(Object.keys(WALLET_GUESS).sort(), WALLET_QUESTIONS.map((q) => q.key).sort());
    assert.equal(Object.values(WALLET_GUESS).reduce((t, v) => t + v, 0), 8000);
  });

  it("a stored wallet comes back as the same answers", () => {
    assert.deepEqual(answersFrom({ total: 3600, amounts: { dining: 1200, fuel: 400 } }), { dining: 1200, fuel: 400, other: 2000 });
    assert.deepEqual(answersFrom({ total: 1600, amounts: { dining: 1200, fuel: 400 } }), { dining: 1200, fuel: 400 });
    const back = spendFrom(answersFrom({ total: 7000, amounts: { travel: 3000 } }));
    assert.deepEqual(back, { total: 7000, amounts: { travel: 3000 } });
  });
});

describe("محفظتي: the words around the figures", () => {
  it("counts cards the way Arabic does", () => {
    assert.deepEqual([1, 2, 3, 10, 11, 12].map(cardsAr), ["بطاقة واحدة", "بطاقتين", "3 بطاقات", "10 بطاقات", "11 بطاقة", "12 بطاقة"]);
  });

  it("a card nothing is paid with is named so, and its fee is the warning", () => {
    const free = verdictAr(result({ ...idle, adds: 0, net: 0 }), false, false);
    assert.equal(free.tone, "plain");
    assert.match(free.text, /ما يكلّفك شي/);
    const paid = verdictAr(result({ ...idle, fee: 490, adds: -490, net: -490, cardKind: "miles" }), false, true);
    assert.equal(paid.tone, "warn");
    assert.match(paid.text, /490 ريال/);
    assert.match(paid.text, /ما تدفع فيها/);
    assert.match(paid.text, /بأقل قيمة/, "a miles card at rest says the mile was counted at its low value");
    assert.equal(tileAr(result({ ...idle })), "ما تحتاجها");
  });

  it("a card whose fee is more than it adds is a warning with the exact figure", () => {
    const v = verdictAr(result({ fee: 200, net: 160, adds: -128 }), false, false);
    assert.equal(v.tone, "warn");
    assert.match(v.text, /بدونها أحسن بـ128 ريال/);
    assert.match(verdictAr(result({ fee: 200, net: 160, adds: -128 }), false, true).text, /الصالات والتأمين/, "benefits are not riyals, and the sentence says it");
    const alone = verdictAr(result({ fee: 1000, net: -640, adds: -640 }), true, false);
    assert.match(alone.text, /640 ريال/);
    assert.doesNotMatch(alone.text, /بدونها/);
  });

  it("a card that cannot be priced never shows a riyal figure for its rewards", () => {
    const r = result({ kind: null, cardKind: null, unitAr: null, yearlyUnits: 0, rewardsSar: 0, priced: false, canPrice: false, fee: 196, net: -196, adds: -196 });
    assert.equal(tileAr(r), "غير محسوبة");
    assert.equal(rewardAr(r), null);
    assert.match(verdictAr(r, true, false).text, /ما عندنا لها مكافأة منشورة/);
  });

  it("what is not published is said, never guessed", () => {
    assert.equal(feeAr(result({ feeKnown: false })), "رسومها السنوية غير منشورة");
    assert.match(verdictAr(result({ feeKnown: false, fxKnown: false }), false, false).text, /غير منشورة فما خصمناها.*غير منشورة فما خصمناها/);
    assert.equal(feeAr(result({})), "بدون رسوم سنوية");
    assert.equal(feeAr(result({ fee: 250 })), "رسومها 250 ريال بالسنة");
  });

  it("miles are shown in miles first, then in riyals at the low value", () => {
    assert.equal(rewardAr(result({ kind: "miles", unitAr: "ميل", yearlyUnits: 8640, rewardsSar: 346, rewardsSarHigh: 864, lowAr: "سياحي", highAr: "درجة أعمال" })), "8,640 ميل بالسنة، تعادل 346 ريال (سياحي) و864 ريال (درجة أعمال)");
    assert.equal(rewardAr(result({ kind: "points", unitAr: "نقطة", yearlyUnits: 2210, rewardsSar: 2210 })), "2,210 نقطة بالسنة، تعادل 2,210 ريال");
    assert.equal(kindLineAr({ kind: "miles", unitAr: "ميل", units: 32000, sar: 1280, sarHigh: 3200, lowAr: "سياحي", highAr: "درجة أعمال", cards: 1 }), "32,000 ميل، تعادل 1,280 ريال (سياحي) و3,200 ريال (درجة أعمال)");
    assert.equal(kindLineAr({ kind: "cash", unitAr: "ريال", units: 3618, sar: 3618, sarHigh: null, lowAr: null, highAr: null, cards: 2 }), "3,618 ريال تنزل على بطاقتك");
    assert.equal(rewardAr(result({})), "360 ريال كاش باك بالسنة");
  });

  it("every total says what it was measured on", () => {
    const spend = { monthlyTotal: 8000, dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, travel: 0, international: 0 };
    const mixed = basisAr({ spend, mixed: true }, { lowEstimate: false, fxCost: 0 });
    assert.match(mixed, /8,000 ريال بالشهر بالتوزيع المعتاد/);
    assert.match(mixed, /العروض الترحيبية ما تدخل/);
    assert.doesNotMatch(mixed, /الأميال/);
    const own = basisAr({ spend, mixed: false }, { lowEstimate: true, fxCost: 230 });
    assert.match(own, /بالتوزيع اللي كتبته/);
    assert.match(own, /رسوم العملة/);
    assert.match(own, /الأميال والنقاط محسوبة بأقل قيمة/);
    assert.doesNotMatch(own, /غير منشورة/);
    assert.match(basisAr({ spend, mixed: true }, { lowEstimate: false, fxCost: 0, cards: [{ feeKnown: true }, { feeKnown: false }] }), /بطاقة واحدة من بطاقاتك رسومها السنوية غير منشورة/);
  });

  it("salary is never mentioned", () => {
    const texts = [
      verdictAr(result({}), false, true).text,
      verdictAr(result({ ...idle, fee: 300, adds: -300 }), false, true).text,
      verdictAr(result({ canPrice: false, priced: false }), true, false).text,
      basisAr({ spend: { monthlyTotal: 5000, dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, travel: 0, international: 0 }, mixed: true }, { lowEstimate: true, fxCost: 10 }),
    ];
    for (const t of texts) assert.doesNotMatch(t, /راتب/);
  });
});

describe("محفظتي: benefits are facts from the catalogue", () => {
  it("the card to use abroad is the one with the lowest published fee", () => {
    const f = abroadFact([perk({ id: 1, foreignTxFee: 2 }), perk({ id: 2, foreignTxFee: 0 }), perk({ id: 3, foreignTxFee: null })])!;
    assert.equal(f.lowest, 0);
    assert.deepEqual(f.cardIds, [2]);
    assert.equal(f.allSame, false);
    assert.deepEqual(f.unknownIds, [3]);
    assert.equal(abroadFact([perk({ foreignTxFee: null })]), null);
    assert.equal(abroadFact([perk({ id: 1 }), perk({ id: 2 })])!.allSame, true);
  });

  it("a card is named with its bank when its own name does not say which bank", () => {
    assert.equal(nameWithBank({ nameAr: "بطاقة بلاتينيوم الائتمانية", bank: { nameAr: "بنك إس تي سي", shortNameAr: "stc" } }), "بطاقة بلاتينيوم الائتمانية (stc)");
    assert.equal(nameWithBank({ nameAr: "بطاقة الأول الائتمانية للاسترداد النقدي", bank: { nameAr: "البنك السعودي الأول", shortNameAr: "الأول" } }), "بطاقة الأول الائتمانية للاسترداد النقدي");
  });

  it("lounge visits are worded in Arabic, and «غير محدود» only when the bank says so", () => {
    assert.equal(loungeAr(perk({ loungeAccess: true, loungeVisitsPerYear: 1 })), "زيارة واحدة بالسنة");
    assert.equal(loungeAr(perk({ loungeAccess: true, loungeVisitsPerYear: 2 })), "زيارتين بالسنة");
    assert.equal(loungeAr(perk({ loungeAccess: true, loungeVisitsPerYear: 6 })), "6 زيارات بالسنة");
    assert.equal(loungeAr(perk({ loungeAccess: true, loungeVisitsPerYear: 12 })), "12 زيارة بالسنة");
    assert.equal(loungeAr(perk({ loungeAccess: true, travelBenefitsAr: ["دخول غير محدود لصالات المطارات"] })), "دخول غير محدود");
    assert.equal(loungeAr(perk({ loungeAccess: true })), "الدخول متاح، والبنك ما ينشر عدد الزيارات");
  });
});

describe("محفظتي: offers on the held cards", () => {
  const offer = (over: Partial<import("./my-wallet").WalletOffer>): import("./my-wallet").WalletOffer => ({
    id: "sab:x", bankSlug: "sab", merchantAr: "Booking.com", titleAr: "استرداد نقدي 7%", pct: 7, category: "travel", countryAr: "السعودية",
    endsAt: "2026-12-31", url: "https://www.sab.com/x/", cardsAr: "بطاقات الأول الائتمانية", network: null, codeAr: null, needsCode: false, cardOnly: false, cardIds: [1], ...over,
  });

  it("counts offers the way Arabic does, and days to the last day", async () => {
    const { offersAr, daysLeft } = await import("./my-wallet");
    assert.deepEqual([1, 2, 7, 10, 11, 296].map(offersAr), ["عرض واحد", "عرضين", "7 عروض", "10 عروض", "11 عرض", "296 عرض"]);
    assert.equal(daysLeft("2026-12-31", "2026-11-14"), 47);
    assert.equal(daysLeft("2026-11-14", "2026-11-14"), 0);
  });

  it("«برا السعودية» is a named country other than Saudi Arabia; online and unnamed stay inside", async () => {
    const { isAbroad, filterOffers } = await import("./my-wallet");
    assert.equal(isAbroad(offer({ countryAr: "الإمارات" })), true);
    assert.equal(isAbroad(offer({ countryAr: "دولي" })), false);
    assert.equal(isAbroad(offer({ countryAr: null })), false);
    const all = [offer({ id: "a" }), offer({ id: "b", merchantAr: "فندق البيلسان", category: "travel", countryAr: "الإمارات" }), offer({ id: "c", merchantAr: "مايسترو بيتزا", category: "dine" })];
    assert.deepEqual(filterOffers(all, { category: null, abroad: false, query: "" }).map((o) => o.id), ["a", "c"]);
    assert.deepEqual(filterOffers(all, { category: "travel", abroad: true, query: "" }).map((o) => o.id), ["b"]);
    assert.deepEqual(filterOffers(all, { category: null, abroad: false, query: "BOOK" }).map((o) => o.id), ["a"]);
    assert.deepEqual(filterOffers(all, { category: null, abroad: false, query: "بيتزأ" }).map((o) => o.id), ["c"]);
  });
});

describe("walletRoles: each card in a wallet has a role", () => {
  const line = (cardId: number, category: string, categoryAr: string, monthly: number, ratePct: number | null): HeldLine => ({ cardId, category, categoryAr, monthly, ratePct });
  // The wallet the default answers give (17 Nov 2026): a flat 1% card with 3% fuel and 2% abroad, and a 10% dining / 5% groceries card.
  const guide = [
    line(1, "fuel", "البنزين", 750, 3),
    line(1, "other", "باقي مصاريفك", 1000, 1),
    line(1, "online", "التسوّق أونلاين", 1000, 1),
    line(1, "shopping", "التسوّق", 1000, 1),
    line(1, "travel", "حجوزات السفر", 1000, 1),
    line(1, "international", "المشتريات برا السعودية", 750, 2),
    line(2, "groceries", "البقالة", 1500, 5),
    line(2, "dining", "المطاعم", 1000, 10),
  ];
  it("names each card by its top two categories, by what they return (Head of Product's labels)", () => {
    const roles = walletRoles(guide);
    // Card 2: dining 1,000 × 10% beats groceries 1,500 × 5%.
    assert.equal(roles.get(2)?.labelAr, "للمطاعم والبقالة");
    assert.equal(roles.get(2)?.key, "dining");
    assert.equal(roles.get(2)?.useAr, "المطاعم والبقالة");
    // Card 1: fuel 750 × 3%, then abroad 750 × 2%.
    assert.equal(roles.get(1)?.labelAr, "للبنزين والصرف برا");
    assert.equal(roles.get(1)?.key, "fuel");
    assert.equal(roles.get(1)?.useAr, "البنزين والمشتريات برا السعودية وغيرها");
  });
  it("names a one-category card by that category alone, and the rest of the spend by «باقي مصاريفك»", () => {
    const roles = walletRoles([line(1, "groceries", "البقالة", 2000, 5), line(2, "fuel", "البنزين", 800, 3), line(2, "other", "باقي مصاريفك", 500, 1)]);
    assert.equal(roles.get(1)?.labelAr, "للبقالة");
    assert.equal(roles.get(2)?.labelAr, "للبنزين وباقي مصاريفك");
  });
  it("skips cards with nothing to pay with them", () => {
    assert.equal(walletRoles([line(3, "dining", "المطاعم", 0, 10)]).size, 0);
  });
});

describe("quickSplit: the 30-second entry spreads the monthly total", () => {
  const named = (a: Record<string, number | undefined>) => Object.values(a).reduce<number>((t, v) => t + (v ?? 0), 0);
  it("keeps the site's typical month when nothing is picked", () => {
    const { total, amounts } = quickSplit(8000, []);
    assert.equal(total, 8000);
    assert.deepEqual(amounts, { dining: 1000, groceries: 1500, fuel: 750, online: 1000, shopping: 1000, travel: 1000, international: 750 });
  });
  it("doubles the weight of the picked kinds and never names more than the total", () => {
    const { amounts } = quickSplit(5000, ["groceries", "dining"]);
    // Weights: groceries 3,000 and dining 2,000 doubled, the rest as is: 10,500 in all.
    assert.equal(amounts.groceries, Math.round((5000 * 3000) / 10500 / 10) * 10);
    assert.ok((amounts.groceries ?? 0) > (amounts.online ?? 0) * 2);
    assert.ok(named(amounts) <= 5000);
  });
  it("uses at most three picked kinds", () => {
    const three = quickSplit(12000, ["travel", "international", "online"]);
    const four = quickSplit(12000, ["travel", "international", "online", "fuel"]);
    assert.deepEqual(four.amounts, three.amounts);
  });
  it("offers four totals and six kinds", () => {
    assert.deepEqual(QUICK_TOTALS.map((t) => t.total), [3000, 5000, 8000, 12000]);
    assert.equal(QUICK_KINDS.length, 6);
  });
});

describe("one suggested wallet: the 200-riyal rule and the three states (18 Nov 2026)", () => {
  const sug = (gap: number | null, added: number[], checked = false): SuggestedWallet => ({
    cardIds: added,
    added: added.map((cardId) => ({ cardId, gain: 300, categoriesAr: [] })),
    costly: [],
    holdings: null,
    net: 1000,
    heldNet: gap == null ? null : 1000 - gap,
    gap,
    checked,
  });
  it("names the suggested cards only when the gap is 200 riyals a year or more", () => {
    assert.equal(UPGRADE_MIN_GAIN, 200);
    assert.equal(walletUpgrade(sug(199, [7])), null);
    assert.deepEqual(walletUpgrade(sug(200, [7])), { cardIds: [7], gap: 200, estimate: true });
    assert.deepEqual(walletUpgrade(sug(1240, [9, 12], true)), { cardIds: [9, 12], gap: 1240, estimate: false });
  });
  it("says nothing without a suggestion, without a card to apply for, or with a broken figure", () => {
    assert.equal(walletUpgrade(null), null);
    assert.equal(walletUpgrade(undefined), null);
    assert.equal(walletUpgrade(sug(500, [])), null, "a gap from a card that costs, with nothing to apply for");
    assert.equal(walletUpgrade(sug(Number.NaN, [1])), null);
    assert.equal(walletUpgrade(sug(null, [1])), null, "no cards held: no gap");
  });
  it("puts the result in one of three states, and leads with the gap only on checked numbers", () => {
    assert.deepEqual(resultState(sug(null, [1, 2]), 0), { state: "none", gapFirst: false });
    assert.deepEqual(resultState(sug(650, [3]), 2), { state: "gap", gapFirst: false });
    assert.deepEqual(resultState(sug(650, [3], true), 2), { state: "gap", gapFirst: true });
    assert.deepEqual(resultState(sug(120, [], true), 1), { state: "fine", gapFirst: true });
    assert.deepEqual(resultState(null, 1), { state: "none", gapFirst: false });
  });
  it("compares two lists of cards in any order", () => {
    assert.equal(sameIds([3, 1], [1, 3]), true);
    assert.equal(sameIds([3], [1, 3]), false);
  });
});

// 29 Nov 2026 (the owner: «the Cards engine is not calculating the welcoming points»).
describe("العرض الترحيبي: the words around the engine's figure", () => {
  const offer = (over: Partial<HeldWelcome>): HeldWelcome => ({ textAr: "25,000 ميل عند إنفاق 1,000 ريال خلال 90 يوماً", units: 25000, unitAr: "ميل", cashSar: 0, sar: 1000, ...over });

  it("says what is given in its own unit", () => {
    assert.equal(welcomeGiftAr(offer({})), "25,000 ميل ترحيبي");
    assert.equal(welcomeGiftAr(offer({ units: 15000, unitAr: "نقطة", sar: 189, cashSar: 150 })), "15,000 نقطة و150 ريال ترحيبية");
    assert.equal(welcomeGiftAr(offer({ units: 75000, unitAr: "نقطة", sar: 150 })), "75,000 نقطة ترحيبية");
    assert.equal(welcomeGiftAr(offer({ units: 0, unitAr: null, cashSar: 200, sar: 200 })), "200 ريال ترحيبية");
  });

  it("is said on the page only when it is worth saying, and never for a card without one", () => {
    assert.equal(welcomeOf(result({})), null);
    assert.equal(welcomeOf(result({ welcome: null })), null);
    assert.equal(welcomeOf(undefined), null);
    assert.equal(welcomeOf(result({ welcome: offer({ units: 500, unitAr: "نقطة", sar: 5 }) })), null, "«500 نقطة = 5 ريال» is noise next to a card");
    assert.equal(welcomeOf(result({ welcome: offer({ sar: WELCOME_SHOWN_FROM }) }))?.sar, WELCOME_SHOWN_FROM);
    assert.equal(welcomeOf(result({ welcome: offer({}) }))?.units, 25000);
  });
});
