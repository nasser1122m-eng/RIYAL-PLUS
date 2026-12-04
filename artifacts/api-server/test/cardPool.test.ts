/**
 * Which cards the suggested wallet may draw from (lib/advisor/pool.ts). 1 Dec 2026, the owner: «let them be able to
 * choose only mada cards or it doesnt matter». Made-up cards.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isOwnMoneyCard, isPersonalCreditCard, suggestionCards } from "../src/lib/advisor/pool";
import { suggestWallet, valueHoldings } from "../src/lib/advisor/holdings";
import type { AdvisorSpend } from "../src/lib/advisor/rewards";
import type { ScorableCard } from "../src/lib/scoring";

const card = (slug: string, cardType: string, isIslamic = false) => ({ slug, cardType, isIslamic });
const CARDS = [
  card("bank-a-cashback", "credit", true),
  card("bank-a-charge", "charge"),
  card("bank-b-account-card", "debit", true),
  card("wallet-c-prepaid", "prepaid"),
  card("bank-d-corporate-business", "credit"),
  card("wallet-e-corporate-business", "prepaid"),
];
const slugs = (list: { slug: string }[]) => list.map((c) => c.slug);

describe("the cards a suggestion may draw from", () => {
  it("asked for nothing: personal credit and charge cards, as before", () => {
    assert.deepEqual(slugs(suggestionCards(CARDS)), ["bank-a-cashback", "bank-a-charge"]);
    assert.deepEqual(slugs(suggestionCards(CARDS, {})), slugs(CARDS.filter(isPersonalCreditCard)));
    assert.deepEqual(slugs(suggestionCards(CARDS, { islamic: false, ownMoney: false })), ["bank-a-cashback", "bank-a-charge"]);
  });

  it("debit and prepaid only: the cards that spend his own money, and no credit card", () => {
    assert.deepEqual(slugs(suggestionCards(CARDS, { ownMoney: true })), ["bank-b-account-card", "wallet-c-prepaid"]);
    for (const c of suggestionCards(CARDS, { ownMoney: true })) assert.equal(isPersonalCreditCard(c), false);
    // A company's card is never suggested, whatever its kind.
    assert.equal(isOwnMoneyCard(card("wallet-e-corporate-business", "prepaid")), false);
    assert.equal(isPersonalCreditCard(card("bank-d-corporate-business", "credit")), false);
    // The two sets share nothing, and a kind we do not know is in neither.
    assert.equal(CARDS.some((c) => isOwnMoneyCard(c) && isPersonalCreditCard(c)), false);
    assert.equal(isOwnMoneyCard(card("x", "loan")), false);
    assert.equal(isPersonalCreditCard(card("x", "loan")), false);
  });

  it("the two answers together narrow twice", () => {
    assert.deepEqual(slugs(suggestionCards(CARDS, { islamic: true })), ["bank-a-cashback"]);
    assert.deepEqual(slugs(suggestionCards(CARDS, { islamic: true, ownMoney: true })), ["bank-b-account-card"]);
    assert.deepEqual(suggestionCards([card("wallet-c-prepaid", "prepaid")], { islamic: true, ownMoney: true }), []);
  });
});

// ---- The engine on such a pool: the same search, a smaller figure, and nothing when nothing fits.
const scorable = (id: number, nameAr: string, over: Partial<ScorableCard>): ScorableCard =>
  ({ id, nameAr, annualFee: 0, firstYearFree: false, minSalary: null, cashbackRate: null, cashbackMaxMonthly: null, pointsProgram: null, pointsPerRiyal: null, pointValueSar: null, milesProgram: null, milesPerRiyal: null, loungeAccess: false, foreignTxFee: 2, earnRates: null, categories: [], welcomeBonusAr: null, categoryCapsMonthly: null, spendTiers: null, ...over }) as ScorableCard;
const CREDIT = [scorable(1, "ائتمانية خمسة بالمية", { cashbackRate: 5, annualFee: 300 }), scorable(2, "ائتمانية مجانية", { cashbackRate: 2 })];
const OWN = [scorable(11, "مسبقة الدفع مجانية", { cashbackRate: 1 }), scorable(12, "مسبقة الدفع برسوم", { cashbackRate: 1.5, annualFee: 280 }), scorable(13, "بطاقة حساب", { cashbackRate: 0.5 })];
const spend = (monthlyTotal: number): AdvisorSpend => ({ monthlyTotal, dining: Math.round(monthlyTotal * 0.2), groceries: Math.round(monthlyTotal * 0.3), fuel: 0, online: Math.round(monthlyTotal * 0.2), shopping: 0, travel: 0, international: 0 });

describe("the engine on debit and prepaid cards", () => {
  it("suggests from them alone, and what they return is under what credit cards return", () => {
    const s = spend(6000);
    const own = suggestWallet([], OWN, s);
    const credit = suggestWallet([], CREDIT, s);
    assert.ok(own.cards.length >= 1);
    for (const c of own.cards) assert.ok(OWN.some((x) => x.id === c.id));
    const ownNet = valueHoldings(own.cards, s)!.net;
    const creditNet = valueHoldings(credit.cards, s)!.net;
    // 6,000 a month: 1.5% less a fee of 280 is 800 a year, 1% free is 720.
    assert.equal(Math.round(ownNet), 800);
    assert.ok(creditNet > ownNet);
  });

  it("on a small month the free card wins over the one with a fee", () => {
    const s = spend(2000);
    const own = suggestWallet([], OWN, s);
    assert.deepEqual(own.cards.map((c) => c.id), [11]);
    assert.equal(Math.round(valueHoldings(own.cards, s)!.net), 240);
  });

  it("nothing fits: no card is suggested, and nothing is made up", () => {
    assert.deepEqual(suggestWallet([], [], spend(6000)).cards, []);
    // Asked for miles from cards that give none: the kind of reward empties the pool before the search.
    const milesOnly = OWN.filter((c) => c.milesProgram != null);
    assert.deepEqual(suggestWallet([], milesOnly, spend(6000)).cards, []);
  });

  it("his own credit cards stay, and a debit or prepaid card is added only if it earns its place", () => {
    const s = spend(6000);
    const kept = suggestWallet([CREDIT[1]], OWN, s);
    // He holds 2% free on everything: no card at 1.5% or under adds 200 riyals a year, so nothing is added.
    assert.deepEqual(kept.cards.map((c) => c.id), [2]);
    assert.deepEqual(kept.added, []);
  });
});
