/**
 * «محفظتي» (src/lib/advisor/holdings.ts) on the snapshot of 116 real cards (test/fixtures/advisor-cards.json).
 * Pure: no database, no model.
 *
 * What must hold: every riyal comes from `cardRewards`; each kind of spending is paid with exactly one card;
 * every held card costs its annual fee, used or not; welcome offers are never counted; a card that cannot
 * be priced adds no rewards and says so; spend abroad avoids a card whose foreign-currency fee is not
 * published; and the split found is the best one there is.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import type { CreditCard } from "@workspace/api-zod";
import { bestAddition, valueHoldings } from "../src/lib/advisor/holdings";
import { cardRewards, monthlyByCategory, type AdvisorSpend } from "../src/lib/advisor/rewards";
import { subSpend } from "../src/lib/advisor/wallet";
import type { ScorableCard, SpendCategory } from "../src/lib/scoring";

const cards = JSON.parse(readFileSync(resolve(process.cwd(), "artifacts/api-server/test/fixtures/advisor-cards.json"), "utf8")) as CreditCard[];
const scorable = (c: CreditCard): ScorableCard => ({
  id: c.id,
  nameAr: c.nameAr,
  annualFee: c.annualFee,
  firstYearFree: c.firstYearFree,
  minSalary: c.minSalary,
  cashbackRate: c.cashbackRate,
  cashbackMaxMonthly: c.cashbackMaxMonthly,
  pointsProgram: c.pointsProgram,
  pointsPerRiyal: c.pointsPerRiyal,
  pointValueSar: c.pointValueSar,
  milesProgram: c.milesProgram,
  milesPerRiyal: c.milesPerRiyal,
  loungeAccess: c.loungeAccess,
  foreignTxFee: c.foreignTxFee,
  earnRates: c.earnRates,
  categories: c.categories,
  welcomeBonusAr: c.welcomeBonusAr,
});
const card = (slug: string): ScorableCard => {
  const c = cards.find((x) => x.slug === slug);
  assert.ok(c, `fixture has no card ${slug}`);
  return scorable(c);
};
const pool = cards.filter((c) => (c.cardType === "credit" || c.cardType === "charge") && !c.slug.endsWith("-business")).map(scorable);

/** 8,000 a month inside Saudi Arabia, the usual mix. */
const HOME: AdvisorSpend = { monthlyTotal: 8000, dining: 1450, groceries: 1900, fuel: 750, online: 1150, shopping: 1150, travel: 0, international: 0 };
/** 12,000 a month with trips and spend abroad. */
const AWAY: AdvisorSpend = { monthlyTotal: 12000, dining: 1800, groceries: 2400, fuel: 960, online: 1440, shopping: 1440, travel: 1200, international: 960 };

const FREE_CASHBACK = "sab-cashback-visa"; // no fee, 3% on dining, groceries and fuel
const PAID_CASHBACK = "snb-cashback-premium"; // 200 a year
const MILES = "alrajhi-alfursan-platinum"; // 490 a year
const NO_MODEL = "albilad-silver"; // no rewards the calculator can read
const FX_UNKNOWN = "anb-alfursan-signature"; // foreign-currency fee not published
const FX_FREE = "stcbank-visa-platinum"; // 0% abroad

/** The best split by trying every one of them, with nothing but `cardRewards`. */
function bruteForce(held: ScorableCard[], spend: AdvisorSpend): number {
  const cats = monthlyByCategory(spend).filter(([, v]) => v > 0).map(([c]) => c);
  const abroad = (monthlyByCategory(spend).find(([c]) => c === "international")?.[1] ?? 0) * 12;
  let best = -Infinity;
  const owner = new Array<number>(cats.length).fill(0);
  const walk = (k: number) => {
    if (k === cats.length) {
      let total = 0;
      held.forEach((c, i) => {
        const mine = cats.filter((_, j) => owner[j] === i) as SpendCategory[];
        total -= Math.round(c.annualFee ?? 0);
        if (mine.length === 0) return;
        total += cardRewards(c, subSpend(spend, mine))?.yearlySar ?? 0;
        if (mine.includes("international")) total -= Math.round((abroad * (c.foreignTxFee ?? 0)) / 100);
      });
      best = Math.max(best, total);
      return;
    }
    for (let i = 0; i < held.length; i++) {
      owner[k] = i;
      walk(k + 1);
    }
  };
  walk(0);
  return Math.round(best);
}

describe("محفظتي: what the cards a visitor holds return together", () => {
  it("one card with no fee returns exactly what the calculator says it earns in a year", () => {
    const c = card(FREE_CASHBACK);
    const h = valueHoldings([c], HOME)!;
    const alone = cardRewards(c, HOME)!;
    assert.equal(h.rewards, alone.yearlySar);
    assert.equal(h.net, alone.yearlySar);
    assert.equal(h.fees, 0);
    assert.equal(h.cards[0].adds, h.net);
    assert.equal(h.cards[0].monthlySpend, HOME.monthlyTotal);
    assert.equal(h.lowEstimate, false);
  });

  it("each kind of spending is paid with exactly one card, and all of the spend is placed", () => {
    const h = valueHoldings([card(FREE_CASHBACK), card(PAID_CASHBACK), card(MILES)], AWAY)!;
    const placed = h.cards.flatMap((c) => c.categories);
    assert.equal(new Set(placed).size, placed.length);
    assert.equal(placed.length, 8);
    assert.equal(h.cards.reduce((t, c) => t + c.monthlySpend, 0), AWAY.monthlyTotal);
    assert.equal(h.guide.length, 8);
    for (const g of h.guide) assert.ok(h.cards.find((c) => c.cardId === g.cardId)!.categories.includes(g.category));
    assert.deepEqual([...h.guide].sort((a, b) => b.monthly - a.monthly), h.guide, "biggest spend first");
  });

  it("a held card costs its annual fee even when nothing is paid with it", () => {
    const free = card(FREE_CASHBACK);
    const miles = card(MILES);
    const alone = valueHoldings([free], HOME)!;
    const both = valueHoldings([free, miles], HOME)!;
    const unused = both.cards.find((c) => c.cardId === miles.id)!;
    assert.equal(unused.monthlySpend, 0);
    assert.equal(unused.rewardsSar, 0);
    assert.equal(unused.adds, -Math.round(miles.annualFee!));
    assert.equal(both.net, alone.net - Math.round(miles.annualFee!));
    assert.equal(both.fees, Math.round(miles.annualFee!));
    assert.equal(both.idleFees, Math.round(miles.annualFee!));
    assert.equal(alone.idleFees, 0);
  });

  it("the totals add up: net = rewards − fees − foreign-currency fees, and it is the sum of the cards", () => {
    for (const spend of [HOME, AWAY]) {
      const h = valueHoldings([card(FREE_CASHBACK), card(PAID_CASHBACK), card(MILES), card(FX_FREE)], spend)!;
      assert.equal(h.net, h.rewards - h.fees - h.fxCost);
      assert.equal(h.net, h.cards.reduce((t, c) => t + c.net, 0));
      for (const c of h.cards) assert.equal(c.net, c.rewardsSar - c.fee - c.fxCost);
    }
  });

  it("welcome offers are never counted: the cards are already in the visitor's pocket", () => {
    const withWelcome = cards.filter((c) => c.welcomeBonusAr).map(scorable);
    let checked = 0;
    for (const c of withWelcome) {
      const alone = cardRewards(c, AWAY);
      if (alone?.yearlySar == null || alone.firstYearSar == null || alone.firstYearSar <= alone.yearlySar) continue;
      const h = valueHoldings([c], AWAY)!;
      assert.equal(h.rewards, alone.yearlySar, `${c.nameAr}: only a normal year's rewards`);
      checked++;
    }
    assert.ok(checked >= 3, "the fixture has cards whose welcome offer is reached");
  });

  it("a card the calculator cannot price adds no rewards and is named as such", () => {
    const c = card(NO_MODEL);
    const h = valueHoldings([c], HOME)!;
    assert.equal(h.rewards, 0);
    assert.equal(h.cards[0].canPrice, false);
    assert.equal(h.cards[0].priced, false);
    assert.equal(h.net, -Math.round(c.annualFee!));
    // Next to a card that can be priced, the spend moves to that card.
    const two = valueHoldings([c, card(FREE_CASHBACK)], HOME)!;
    assert.equal(two.cards.find((x) => x.cardId === c.id)!.monthlySpend, 0);
  });

  it("spend abroad avoids a card whose foreign-currency fee is not published, and the fee is counted when it is", () => {
    const unknown = card(FX_UNKNOWN);
    const free = card(FX_FREE);
    assert.equal(unknown.foreignTxFee, null);
    const h = valueHoldings([unknown, free], AWAY)!;
    assert.equal(h.guide.find((g) => g.category === "international")!.cardId, free.id);
    assert.equal(h.fxCost, 0);
    // A 2% card carrying everything pays 2% of the spend abroad.
    const paid = card(FREE_CASHBACK);
    const one = valueHoldings([paid], AWAY)!;
    assert.equal(one.fxCost, Math.round((AWAY.international * 12 * paid.foreignTxFee!) / 100));
    assert.equal(one.cards[0].fxKnown, true);
    // Held alone, the unknown card carries the spend abroad and says the fee is not known.
    const alone = valueHoldings([unknown], AWAY)!;
    assert.equal(alone.cards[0].fxKnown, false);
    assert.equal(alone.fxCost, 0);
  });

  it("the split is the best there is (checked against every possible split)", () => {
    const wallets = [
      [FREE_CASHBACK, PAID_CASHBACK, MILES],
      [FREE_CASHBACK, "stcbank-visa-infinite", "bsf-almosafer-visa-signature"],
      ["alrajhi-signature-cashback-plus", "riyad-alhilal-platinum-cashback"],
    ];
    for (const slugs of wallets) {
      const held = slugs.map(card);
      for (const spend of [HOME, AWAY]) {
        const h = valueHoldings(held, spend)!;
        assert.equal(h.net, bruteForce(held, spend), slugs.join(" + "));
      }
    }
  });

  it("adding a card never makes the rewards smaller, and a second free card never lowers the net", () => {
    const one = valueHoldings([card(FREE_CASHBACK)], HOME)!;
    const two = valueHoldings([card(FREE_CASHBACK), card("snb-cashback")], HOME)!;
    assert.ok(two.net >= one.net);
    assert.ok(two.rewards >= one.rewards);
  });

  it("the order the cards are given in does not change the total", () => {
    const a = valueHoldings([card(FREE_CASHBACK), card(PAID_CASHBACK), card(MILES)], AWAY)!;
    const b = valueHoldings([card(MILES), card(PAID_CASHBACK), card(FREE_CASHBACK)], AWAY)!;
    assert.equal(a.net, b.net);
  });

  it("a rate per kind of spending is only given when the card's kinds add up to its total", () => {
    for (const slugs of [[FREE_CASHBACK, PAID_CASHBACK], ["alrajhi-signature-cashback-plus"], [FREE_CASHBACK, MILES, FX_FREE]]) {
      const h = valueHoldings(slugs.map(card), AWAY)!;
      for (const c of h.cards) {
        const lines = h.guide.filter((g) => g.cardId === c.cardId);
        if (lines.some((g) => g.ratePct == null)) continue;
        const sum = lines.reduce((t, g) => t + (g.ratePct! / 100) * g.monthly * 12, 0);
        assert.ok(Math.abs(sum - c.rewardsSar) <= Math.max(6, c.rewardsSar * 0.02), `${c.cardId}: ${sum} vs ${c.rewardsSar}`);
      }
    }
  });

  it("nothing to value: no cards, or no spend", () => {
    assert.equal(valueHoldings([], HOME), null);
    assert.equal(valueHoldings([card(FREE_CASHBACK)], { ...HOME, monthlyTotal: 0, dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0 }), null);
  });

  it("twelve cards on eight kinds of spending are valued in well under a second", () => {
    const held = pool.filter((c) => cardRewards(c, AWAY)?.yearlySar != null).slice(0, 12);
    assert.equal(held.length, 12);
    const t = performance.now();
    const h = valueHoldings(held, AWAY)!;
    assert.ok(performance.now() - t < 1500, `took ${Math.round(performance.now() - t)}ms`);
    assert.equal(h.cards.length, 12);
  });
});

describe("محفظتي: the one card worth adding", () => {
  it("is never a card already held, and its gain is the difference between the two wallets", () => {
    const held = [card(FREE_CASHBACK), card(MILES)];
    const a = bestAddition(held, pool, HOME)!;
    assert.ok(a);
    assert.ok(!held.some((c) => c.id === a.cardId));
    const before = valueHoldings(held, HOME)!;
    const after = valueHoldings([...held, pool.find((c) => c.id === a.cardId)!], HOME)!;
    assert.equal(a.gain, after.net - before.net);
    assert.ok(a.gain > 100);
    assert.ok(a.categoriesAr.length > 0);
  });

  it("no other candidate with a published fee adds more", () => {
    const held = [card(FREE_CASHBACK)];
    const a = bestAddition(held, pool, HOME)!;
    const before = valueHoldings(held, HOME)!.net;
    for (const c of pool) {
      if (c.id === held[0].id || c.annualFee == null) continue;
      const r = cardRewards(c, HOME);
      if (r?.yearlySar == null) continue;
      const gain = valueHoldings([...held, c], HOME)!.net - before;
      assert.ok(gain <= a.gain, `${c.nameAr} adds ${gain}, more than the ${a.gain} named`);
    }
  });

  it("names nothing when no card adds more than the floor", () => {
    assert.equal(bestAddition([card(FREE_CASHBACK)], pool, HOME, 1_000_000), null);
  });

  it("counts a normal year only: the welcome offer of the card to add is not part of its gain", () => {
    const held = [card(FREE_CASHBACK)];
    const a = bestAddition(held, pool, AWAY)!;
    const added = pool.find((c) => c.id === a.cardId)!;
    const after = valueHoldings([...held, added], AWAY)!;
    const mine = after.cards.find((c) => c.cardId === added.id)!;
    const alone = cardRewards(added, subSpend(AWAY, mine.categories))!;
    assert.equal(mine.rewardsSar, alone.yearlySar);
  });
});
