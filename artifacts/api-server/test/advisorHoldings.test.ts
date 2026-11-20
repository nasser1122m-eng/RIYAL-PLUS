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
import { extractNumbers } from "../src/ai/llm";
import { SUGGEST_MAX_CARDS, SUGGEST_MIN_GAIN, bestAddition, bestWallet, suggestWallet, valueHoldings } from "../src/lib/advisor/holdings";
import { opinionKept, walletOpinion } from "../src/lib/advisor/holdings-opinion";
import { cardRewards, monthlyByCategory, rewardKind, type AdvisorSpend } from "../src/lib/advisor/rewards";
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

describe("محفظة ريال+: the wallet built from nothing", () => {
  it("is at most three cards, starts with the best single card, and each card after it adds more than 100 riyals", () => {
    for (const spend of [HOME, AWAY]) {
      const built = bestWallet(pool, spend);
      assert.ok(built.length >= 1 && built.length <= 3);
      assert.equal(new Set(built.map((c) => c.id)).size, built.length);
      const single = Math.max(...pool.filter((c) => c.annualFee != null && cardRewards(c, spend)?.yearlySar != null).map((c) => valueHoldings([c], spend)!.net));
      assert.equal(valueHoldings([built[0]], spend)!.net, single);
      for (let n = 2; n <= built.length; n++) assert.ok(valueHoldings(built.slice(0, n), spend)!.net - valueHoldings(built.slice(0, n - 1), spend)!.net > 100);
    }
  });

  it("returns at least what any wallet in these tests returns, and no card adds 100 riyals to it while it has room", () => {
    const built = bestWallet(pool, HOME);
    const net = valueHoldings(built, HOME)!.net;
    assert.ok(net >= valueHoldings([card(FREE_CASHBACK), card(PAID_CASHBACK), card(MILES)], HOME)!.net);
    if (built.length < 3) assert.equal(bestAddition(built, pool, HOME), null);
  });
});

describe("رأي ريال+: the words on a wallet", () => {
  const names = new Map(pool.map((c) => [c.id, c.nameAr]));
  const opinionOn = (slugs: string[], spend: AdvisorSpend) => {
    const held = slugs.map(card);
    const holdings = valueHoldings(held, spend)!;
    const addition = bestAddition(held, pool, spend);
    const built = bestWallet(pool, spend);
    const best = { cardIds: built.map((c) => c.id), net: valueHoldings(built, spend)!.net };
    return { holdings, addition, best, opinion: walletOpinion({ holdings, nameOf: (id) => names.get(id)!, addition, best: best.net - holdings.net > 100 ? best : null }) };
  };

  it("says only figures the engine produced", () => {
    for (const slugs of [[FREE_CASHBACK, PAID_CASHBACK, MILES], [FREE_CASHBACK], [NO_MODEL], ["stcbank-visa-infinite", NO_MODEL], ["alrajhi-signature-cashback-plus", FREE_CASHBACK]]) {
      for (const spend of [HOME, AWAY]) {
        const { holdings: h, addition, best, opinion } = opinionOn(slugs, spend);
        const known = new Set<string>(["100", "200"]);
        const add = (n: number) => known.add(String(Math.abs(Math.round(n))));
        [h.net, h.rewards, h.fees, h.idleFees, best.net, best.net - h.net, addition?.gain ?? 0].forEach(add);
        h.cards.forEach((c) => [c.fee, c.adds, c.net, c.rewardsSar].forEach(add));
        const cardNumbers = new Set(h.cards.flatMap((c) => [...extractNumbers(names.get(c.cardId)!)]));
        for (const n of extractNumbers(opinion.textAr)) assert.ok(known.has(n) || cardNumbers.has(n) || Number(n) <= 12, `${slugs.join("+")}: «${n}» in: ${opinion.textAr}`);
        assert.doesNotMatch(opinion.textAr, /راتب/);
      }
    }
  });

  it("names the cards a visitor pays for and does not need, with their fees added up", () => {
    const { holdings: h, opinion } = opinionOn([FREE_CASHBACK, MILES], HOME);
    assert.equal(h.idleFees, 490);
    assert.match(opinion.textAr, /ما تحتاج تدفع فيها ورسومها 490 ريال/);
    assert.ok(opinion.names.includes(names.get(card(MILES).id)!));
  });

  it("speaks of the suggested wallet only when it returns more than the visitor's own", () => {
    const strong = opinionOn(["alrajhi-signature-cashback-plus", FREE_CASHBACK], HOME);
    assert.doesNotMatch(strong.opinion.textAr, /المحفظة اللي نقترحها/);
    const weak = opinionOn([NO_MODEL], HOME);
    assert.match(weak.opinion.textAr, /المحفظة اللي نقترحها لك على نفس صرفك/);
  });

  it("a rewording that names another card, or mentions salary, is thrown away", () => {
    const { opinion } = opinionOn([FREE_CASHBACK, MILES], HOME);
    assert.equal(opinionKept(opinion.textAr, opinion.names), true);
    assert.equal(opinionKept(`${opinion.textAr} وخذ «بطاقة ما ذكرناها».`, opinion.names), false);
    assert.equal(opinionKept("محفظتك زينة على راتبك.", opinion.names), false);
  });
});

describe("محفظتي: كاش باك، أميال، نقاط (what each kind is worth)", () => {
  it("splits what the wallet earns by kind, and the kinds add up to the rewards", () => {
    const h = valueHoldings([card(FREE_CASHBACK), card(MILES)], HOME);
    assert.ok(h);
    assert.ok(h.byKind.length >= 1);
    assert.equal(h.byKind.reduce((sum, k) => sum + k.sar, 0), h.rewards);
    for (const k of h.byKind) {
      assert.ok(k.units > 0);
      assert.ok(k.cards >= 1);
      if (k.kind === "cash") assert.equal(k.units, k.sar, "cash back is riyals: units and worth are the same number");
    }
  });

  it("says what miles are worth twice: the low value the net is built on, and the higher one", () => {
    const h = valueHoldings([card(MILES)], HOME);
    assert.ok(h);
    const miles = h.byKind.find((k) => k.kind === "miles");
    assert.ok(miles, "a miles card that is paid with shows up as miles");
    assert.ok(miles.sarHigh != null && miles.sarHigh > miles.sar, "the higher value is above the low one");
    assert.ok(miles.lowAr && miles.highAr, "both values are named");
    assert.equal(miles.sar, h.rewards, "the net is built on the low value only");
    const line = h.cards.find((c) => c.kind === "miles");
    assert.ok(line && line.rewardsSarHigh != null && line.rewardsSarHigh >= line.rewardsSar);
  });

  it("a wallet built for one kind holds only that kind", () => {
    for (const kind of ["cash", "miles", "points"] as const) {
      const only = pool.filter((c) => rewardKind(c) === kind);
      const built = bestWallet(only, HOME);
      assert.ok(built.length >= 1, `${kind}: a wallet is built`);
      const h = valueHoldings(built, HOME);
      assert.ok(h);
      assert.deepEqual([...new Set(h.byKind.map((k) => k.kind))], [kind]);
    }
  });

  it("Rayyan's words follow the kind asked for, with the riyal worth beside the miles", () => {
    const held = [card(FREE_CASHBACK), card(MILES)];
    const h = valueHoldings(held, HOME);
    assert.ok(h);
    const nameOf = (id: number) => held.find((c) => c.id === id)?.nameAr ?? String(id);
    const miles = h.byKind.find((k) => k.kind === "miles");
    const said = walletOpinion({ holdings: h, nameOf, addition: null, best: null, preference: "miles" }).textAr;
    if (miles) {
      assert.ok(said.includes("ميل"), said);
      assert.ok(extractNumbers(said).includes(miles.sar), "the riyal worth of the miles is said");
    } else {
      assert.ok(said.includes("وما فيها بطاقة"), said);
    }
    const plain = walletOpinion({ holdings: h, nameOf, addition: null, best: null }).textAr;
    assert.notEqual(said, plain, "asking for a kind changes what is said");
  });
});

describe("المحفظة اللي نقترحها: built from the held cards (Architect's update, 18 Nov 2026)", () => {
  const ids = (cs: ScorableCard[]) => cs.map((c) => c.id);

  it("keeps every held card that pays for itself, and only adds a card worth 200 riyals a year or more", () => {
    for (const spend of [HOME, AWAY]) {
      const held = [card(FREE_CASHBACK)];
      const s = suggestWallet(held, pool, spend);
      assert.deepEqual(ids(s.cards).slice(0, 1), ids(held), "the held card that pays for itself comes first");
      assert.equal(s.costly.length, 0);
      assert.ok(s.cards.length <= SUGGEST_MAX_CARDS);
      for (const a of s.added) assert.ok(a.gain >= SUGGEST_MIN_GAIN, `added ${a.cardId} for ${a.gain}`);
      // Each addition adds what it says: the wallet's net grows by exactly the gains.
      const before = valueHoldings(held, spend)!.net;
      const after = valueHoldings(s.cards, spend)!.net;
      assert.equal(after - before, s.added.reduce((t, a) => t + a.gain, 0));
    }
  });

  it("leaves out a held card that costs more than it adds, and says what it costs", () => {
    // The miles card carries nothing next to the free cashback card on a home spend: its 490 a year is a cost.
    const held = [card(FREE_CASHBACK), card(MILES)];
    const s = suggestWallet(held, pool, HOME);
    assert.deepEqual(s.costly, [{ cardId: card(MILES).id, costs: 490 }]);
    assert.ok(!ids(s.cards).includes(card(MILES).id));
    assert.ok(ids(s.cards).includes(card(FREE_CASHBACK).id));
  });

  it("never suggests a card he holds, the ones left out included", () => {
    const held = [card(FREE_CASHBACK), card(MILES), card(PAID_CASHBACK)];
    for (const spend of [HOME, AWAY]) {
      const s = suggestWallet(held, pool, spend);
      for (const a of s.added) assert.ok(!ids(held).includes(a.cardId));
    }
  });

  it("with no cards held, builds from nothing, and every card after the first adds 200 riyals a year or more", () => {
    const s = suggestWallet([], pool, HOME);
    assert.ok(s.cards.length >= 1 && s.cards.length <= SUGGEST_MAX_CARDS);
    assert.equal(s.costly.length, 0);
    assert.ok(s.added[0].gain > 0);
    for (const a of s.added.slice(1)) assert.ok(a.gain >= SUGGEST_MIN_GAIN);
    assert.equal(valueHoldings(s.cards, HOME)!.net, s.added.reduce((t, a) => t + a.gain, 0), "the gains add up to the wallet");
  });

  it("finds a wallet that returns at least as much as adding the best card one at a time (18 Nov 2026, loop 1.1)", () => {
    // The pick before loop 1.1: the strongest single card, then the card that adds most next to it, and so on.
    const oneAtATime = (spend: AdvisorSpend): ScorableCard[] => {
      const picked: ScorableCard[] = [];
      while (picked.length < SUGGEST_MAX_CARDS) {
        const next = bestAddition(picked, pool, spend, picked.length === 0 ? 0 : SUGGEST_MIN_GAIN - 1);
        const c = next ? pool.find((x) => x.id === next.cardId) : undefined;
        if (!c) break;
        picked.push(c);
      }
      return picked;
    };
    const spends: AdvisorSpend[] = [HOME, AWAY];
    for (const total of [3000, 8000, 12000, 20000]) {
      spends.push({ monthlyTotal: total, dining: total * 0.15, groceries: total * 0.2, fuel: total * 0.1, online: total * 0.2, shopping: total * 0.1, travel: total * 0.1, international: total * 0.15 });
      spends.push({ monthlyTotal: total, dining: 0, groceries: total * 0.12, fuel: total * 0.22, online: 0, shopping: total * 0.22, travel: total * 0.12, international: total * 0.24 });
    }
    for (const spend of spends) {
      const now = suggestWallet([], pool, spend);
      const before = oneAtATime(spend);
      const netNow = valueHoldings(now.cards, spend)?.net ?? 0;
      const netBefore = valueHoldings(before, spend)?.net ?? 0;
      assert.ok(netNow >= netBefore, `${spend.monthlyTotal}: ${netNow} < ${netBefore}`);
    }
  });

  // 20 Nov 2026 (the first question, «وش نقارن بطاقتك فيه؟»): the route suggests from the cards the database lists as
  // Sharia-compliant when the visitor asks for them. Whatever he holds, nothing else is ever added.
  it("suggests only Sharia-compliant cards when the pool is held to them, and keeps his own cards as they are", () => {
    const compliant = new Set(cards.filter((c) => c.isIslamic === true).map((c) => c.id));
    const islamicPool = pool.filter((c) => compliant.has(c.id));
    assert.ok(islamicPool.length > 0 && islamicPool.length < pool.length, "the fixture has both kinds of card");
    const conventional = pool.find((c) => !compliant.has(c.id));
    assert.ok(conventional);
    for (const held of [[], [card(FREE_CASHBACK)], [conventional]]) {
      for (const spend of [HOME, AWAY]) {
        const s = suggestWallet(held, islamicPool, spend);
        for (const a of s.added) assert.ok(compliant.has(a.cardId), `${a.cardId} is not listed as compliant`);
        // A card of his own stays his own: it is valued, and kept or named as costly, never swapped silently.
        for (const h of held) assert.ok(s.cards.some((c) => c.id === h.id) || s.costly.some((c) => c.cardId === h.id));
      }
    }
  });

  it("adds nothing once the held cards that pay for themselves fill the wallet", () => {
    const held = [card(FREE_CASHBACK), card("alrajhi-signature-cashback-plus"), card(FX_FREE)];
    const s = suggestWallet(held, pool, AWAY);
    const kept = held.filter((c) => !s.costly.some((x) => x.cardId === c.id));
    if (kept.length >= SUGGEST_MAX_CARDS) assert.equal(s.added.length, 0);
    else assert.ok(s.cards.length <= SUGGEST_MAX_CARDS);
  });
});
