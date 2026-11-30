/**
 * A bank's spend tiers (lib/scoring/index.ts SpendTier; the tables in lib/advisor/programs.ts). Pure: no server.
 *
 * What must hold: under the bank's floor the card pays nothing on its tiered categories; from it, the row's rate,
 * each category under its own cap and the whole under the row's; a bigger month moves to the next row; a category
 * the row does not name keeps the card's own rate; and one purchase priced alone is priced without tiers.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CARD_SPEND_TIERS, categoryCapsFor, spendTiersFor } from "../src/lib/advisor/programs";
import { cardRewards } from "../src/lib/advisor/rewards";
import { suggestWallet, valueHoldings } from "../src/lib/advisor/holdings";
import { estimateCard, spendFloor, spendTierFor, type ScorableCard, type SpendingProfileInput } from "../src/lib/scoring";

const card = (over: Partial<ScorableCard>): ScorableCard => ({
  id: 1,
  nameAr: "بطاقة",
  annualFee: 0,
  firstYearFree: false,
  minSalary: null,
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
  categories: [],
  welcomeBonusAr: null,
  ...over,
});
/** A month: the named kinds, and `other` for what he spends on none of them (the profile keeps it as the total's remainder). */
type Month = Partial<Omit<SpendingProfileInput, "monthlySpend">> & { other?: number };
const month = ({ other = 0, ...named }: Month): SpendingProfileInput => {
  const kinds = { dining: 0, travel: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, international: 0, ...named };
  const categorised = kinds.dining + kinds.travel + kinds.groceries + kinds.fuel + kinds.online + kinds.shopping + kinds.international;
  return { monthlySalary: 0, ...kinds, monthlySpend: categorised + other };
};
const yearly = (c: ScorableCard, p: Month) => estimateCard(c, month(p)).yearlyRewards;

// The cards as the database holds them (one rate a category), with the bank's tiers beside.
const SAB = card({ nameAr: "بطاقة الأول الائتمانية للاسترداد النقدي", cashbackRate: 1, earnRates: { dining: 3, travel: 1, groceries: 3, fuel: 3, online: 1, shopping: 1, international: 2, other: 1 } });
const RIYAD = card({ nameAr: "فيزا سيقنتشر كاش باك الإسلامية", annualFee: 500, cashbackRate: 0, cashbackMaxMonthly: 500, earnRates: { dining: 5, travel: 0, groceries: 5, fuel: 5, online: 0, shopping: 0, international: 0, other: 0 } });
const SAIB = card({ nameAr: "بطاقة الاسترداد النقدي البلاتينية الائتمانية", annualFee: 399, cashbackRate: 0.5, earnRates: { dining: 3, travel: 0.5, groceries: 3, fuel: 3, online: 0.5, shopping: 0.5, international: 1.5, other: 0.5 } });
const SNB = card({ nameAr: "بطاقة الأهلي الائتمانية للاسترداد النقدي", cashbackRate: 0.5, cashbackMaxMonthly: 200, earnRates: { dining: 0.5, travel: 0.5, groceries: 0.5, fuel: 0.5, online: 0.5, shopping: 0.5, international: 0.5, other: 0.5 } });
const tiered = (c: ScorableCard): ScorableCard => ({ ...c, spendTiers: spendTiersFor(c.nameAr) });

describe("which row is in force", () => {
  it("the last row the month's spend reaches; none without tiers", () => {
    const rows = [{ from: 0, rates: {} }, { from: 2000, rates: {} }, { from: 10000, rates: {} }];
    assert.equal(spendTierFor(rows, 0)!.from, 0);
    assert.equal(spendTierFor(rows, 1999.99)!.from, 0);
    assert.equal(spendTierFor(rows, 2000)!.from, 2000);
    assert.equal(spendTierFor(rows, 9999)!.from, 2000);
    assert.equal(spendTierFor(rows, 10000)!.from, 10000);
    assert.equal(spendTierFor(null, 5000), null);
    assert.equal(spendTierFor([], 5000), null);
    assert.equal(spendTierFor([{ from: 2500, rates: {} }], 1000), null, "no row at all under the first one");
  });

  it("the tables are found by the card's full name, and by nothing shorter", () => {
    assert.equal(CARD_SPEND_TIERS.length, 5);
    for (const c of CARD_SPEND_TIERS) {
      assert.ok(spendTiersFor(c.name), c.name);
      assert.ok(spendTiersFor(`  ${c.name} `), "spaces around the name");
      assert.match(c.sourceUrl, /^https:\/\//);
      assert.match(c.readOn, /^2026-11-\d\d$/);
      assert.equal(c.tiers[0]!.from, 0, "every table says what the card pays under its floor");
      assert.deepEqual(c.tiers.map((t) => t.from), [...c.tiers.map((t) => t.from)].sort((a, b) => a - b), "rows in order");
    }
    assert.equal(spendTiersFor("بطاقة الأول الائتمانية"), null);
    assert.equal(spendTiersFor("بطاقة الأول الائتمانية للاسترداد النقدي بلس"), null);
    assert.equal(spendTiersFor(null), null);
  });
});

describe("SAB Cashback: nothing under 2,000 a month, then 3%, 5% and 10%, each category under its cap", () => {
  it("without the tiers the database's rate was paid on every riyal", () => {
    assert.equal(yearly(SAB, { groceries: 1500 }), 1500 * 0.03 * 12);
  });
  it("under 2,000 on the card: 0 on dining, groceries and fuel; 1% on the rest and 2% abroad still", () => {
    assert.equal(yearly(tiered(SAB), { groceries: 1500 }), 0);
    assert.equal(yearly(tiered(SAB), { groceries: 1000, online: 500, international: 400 }), (500 * 0.01 + 400 * 0.02) * 12);
  });
  it("from 2,000: 3%, with 100 a month at most on groceries and on fuel, and 200 on dining", () => {
    assert.equal(yearly(tiered(SAB), { groceries: 1500, online: 500 }), (45 + 5) * 12);
    assert.equal(yearly(tiered(SAB), { groceries: 5000 }), 100 * 12, "3% of 5,000 is 150: the cap is 100");
    assert.equal(yearly(tiered(SAB), { dining: 8000 }), 200 * 12, "3% of 8,000 is 240: the cap is 200");
    assert.equal(yearly(tiered(SAB), { groceries: 2000, fuel: 800, dining: 1200 }), (60 + 24 + 36) * 12);
  });
  it("from 10,000: 5%; from 15,000: 10%; the caps stay", () => {
    assert.equal(yearly(tiered(SAB), { groceries: 1000, dining: 1000, other: 8000 }), (50 + 50 + 80) * 12);
    assert.equal(yearly(tiered(SAB), { groceries: 1500, dining: 1500, fuel: 500, other: 11500 }), (100 + 150 + 50 + 115) * 12);
  });
});

describe("Riyad Bank Cashback Signature: nothing under 2,500; 5%, 7%, 10%; a cap a category and a cap in all", () => {
  it("under 2,500 on the card: nothing", () => {
    assert.equal(yearly(tiered(RIYAD), { groceries: 1200, fuel: 400, dining: 800 }), 0);
  });
  it("2,500 to 7,499: 5%, 100 a category", () => {
    assert.equal(yearly(tiered(RIYAD), { groceries: 2500, fuel: 800, dining: 900 }), (100 + 40 + 45) * 12);
  });
  it("7,500 to 14,999: 7%, 150 a category", () => {
    assert.equal(yearly(tiered(RIYAD), { groceries: 2000, fuel: 600, dining: 1500, other: 3900 }), (140 + 42 + 105) * 12);
    assert.equal(yearly(tiered(RIYAD), { groceries: 4000, dining: 4000 }), (150 + 150) * 12);
  });
  it("15,000 and over: 10%, 200 a category", () => {
    assert.equal(yearly(tiered(RIYAD), { groceries: 3000, fuel: 1000, dining: 3000, other: 8000 }), (200 + 100 + 200) * 12);
  });
});

describe("SAIB Platinum Cashback: nothing at home under 3,000; abroad has no floor", () => {
  it("under 3,000: 0 at home, 1.5% abroad", () => {
    assert.equal(yearly(tiered(SAIB), { groceries: 1500, online: 1000, international: 400 }), 400 * 0.015 * 12);
  });
  it("from 3,000: 3% on dining, fuel and groceries under their caps, 0.5% on the rest", () => {
    assert.equal(yearly(tiered(SAIB), { groceries: 2000, dining: 1000, online: 1000 }), (60 + 30 + 5) * 12);
    assert.equal(yearly(tiered(SAIB), { groceries: 6000 }), 100 * 12);
  });
  it("exactly 15,000 is still the 5% row (the page puts it in two rows); above it, 10%", () => {
    assert.equal(yearly(tiered(SAIB), { dining: 1000, other: 14000 }), (50 + 70) * 12);
    assert.equal(yearly(tiered(SAIB), { dining: 1000, other: 14001 }), 2040.06);
  });
});

describe("SNB Cashback: one rate on everything, by the month's purchases; 200 a month at most", () => {
  it("under 500: nothing; from 500: 0.5%; from 5,000: 1%; from 10,000: 2%", () => {
    assert.equal(yearly(tiered(SNB), { groceries: 400 }), 0);
    assert.equal(yearly(tiered(SNB), { groceries: 2000, other: 1000 }), 15 * 12);
    assert.equal(yearly(tiered(SNB), { groceries: 2000, other: 4000 }), 60 * 12);
    assert.equal(yearly(tiered(SNB), { groceries: 2000, other: 7999 }), 1199.88);
  });
  it("the card's own cap still holds: 2% of 12,000 is 240, and 200 is paid", () => {
    assert.equal(yearly(tiered(SNB), { groceries: 4000, other: 8000 }), 200 * 12);
  });
});

describe("where tiers are not for", () => {
  it("a points or a miles card with tiers attached by mistake is priced as before", () => {
    const points = card({ cashbackRate: null, pointsProgram: "x", pointsPerRiyal: 1, pointValueSar: 0.01 });
    assert.equal(yearly({ ...points, spendTiers: [{ from: 0, rates: { groceries: 50 } }] }, { groceries: 1000 }), yearly(points, { groceries: 1000 }));
  });
  it("one purchase priced alone uses the card's own rate: the advisor's reward for a profile uses the tiers it is given, and none otherwise", () => {
    const one = { monthlyTotal: 300, dining: 0, travel: 0, groceries: 300, fuel: 0, online: 0, shopping: 0, international: 0 };
    assert.equal(cardRewards({ ...tiered(SAB), spendTiers: null }, one)!.yearlySar, 300 * 0.03 * 12);
    assert.equal(cardRewards(tiered(SAB), one)!.yearlySar, 0);
  });
});

describe("in a wallet", () => {
  const spend = (monthlyTotal: number, over: Record<string, number> = {}) => ({ monthlyTotal, dining: 0, travel: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, international: 0, ...over });
  const flat = card({ id: 2, nameAr: "واحد بالمية على كل شي", cashbackRate: 1 });

  it("the floor is told with the card, and is what its first paying row starts at", () => {
    assert.equal(spendFloor(tiered(SAB)), 2000);
    assert.equal(spendFloor(tiered(RIYAD)), 2500);
    assert.equal(spendFloor(tiered(SAIB)), 3000);
    assert.equal(spendFloor(tiered(SNB)), 500);
    assert.equal(spendFloor(flat), null);
    assert.equal(spendFloor({ spendTiers: [{ from: 0, rates: { dining: 3 } }] }), null, "a first row that pays is no floor");
    const held = valueHoldings([{ ...tiered(SAB), id: 1 }], spend(5000, { groceries: 1500, dining: 500 }))!;
    assert.equal(held.cards[0]!.floorSar, 2000);
    assert.equal(valueHoldings([flat], spend(5000))!.cards[0]!.floorSar, null);
  });

  it("the split never leaves a tiered card under its floor when putting more on it pays more", () => {
    // 1,500 of groceries alone is under SAB's 2,000: with the rest of his month on it too, it pays 3% on them.
    const both = valueHoldings([{ ...tiered(SAB), id: 1 }, flat], spend(4000, { groceries: 1500 }))!;
    const sab = both.cards.find((c) => c.cardId === 1)!;
    assert.ok(sab.monthlySpend >= 2000, `SAB carries ${sab.monthlySpend}`);
    assert.ok(sab.rewardsSar >= 1500 * 0.03 * 12, `SAB returns ${sab.rewardsSar}`);
    // And a month too small for the floor leaves the groceries with the card that pays on them.
    const small = valueHoldings([{ ...tiered(SAB), id: 1 }, flat], spend(1500, { groceries: 1200 }))!;
    assert.equal(small.net, 1500 * 0.01 * 12);
  });

  it("a tiered card is tried among the cards to add even when no single kind of spending reaches its floor", () => {
    // Twenty cards that each beat it on every kind alone and on the whole spend taken alone at 1%...
    const crowd = Array.from({ length: 20 }, (_, i) => card({ id: 100 + i, nameAr: `زحمة ${i}`, cashbackRate: 1.2, annualFee: 0 }));
    const sab = { ...tiered(SAB), id: 1 };
    // ...and a month where SAB with all of it (3% on 3,300 of its kinds, 1% on the rest) beats any of them.
    const s = suggestWallet([], [...crowd, sab], spend(6000, { groceries: 1500, dining: 1000, fuel: 800 }));
    assert.ok(s.cards.some((c) => c.id === 1), `suggested ${s.cards.map((c) => c.id)}`);
  });
});

describe("Al Rajhi Cashback Plus: 200 a month at most on a category, 500 in all", () => {
  const SIG = card({ nameAr: "بطاقة كاش باك بلس سيجنيتشر الائتمانية", annualFee: 450, cashbackRate: 0.5, cashbackMaxMonthly: 500, earnRates: { dining: 10, travel: 0.5, groceries: 5, fuel: 0.5, online: 0.5, shopping: 0.5, international: 2, other: 0.5 } });
  const capped = (c: ScorableCard): ScorableCard => ({ ...c, categoryCapsMonthly: categoryCapsFor(c.nameAr) });
  it("the caps are found under either spelling of the card's name, and for the Platinum one", () => {
    assert.deepEqual(categoryCapsFor("بطاقة كاش باك بلس سيجنيتشر الائتمانية"), { dining: 200, groceries: 200 });
    assert.deepEqual(categoryCapsFor("كاش باك بلس سيجنتشر الائتمانية"), { dining: 200, groceries: 200 });
    assert.deepEqual(categoryCapsFor("كاش باك بلس بلاتينيوم الائتمانية"), { dining: 200, groceries: 200, international: 200 });
    assert.equal(categoryCapsFor("بطاقة كاش باك الائتمانية"), null);
  });
  it("10% of 3,000 on dining is 300: 200 is paid; under the cap nothing changes", () => {
    assert.equal(yearly(SIG, { dining: 3000 }), 300 * 12, "as the database alone has it");
    assert.equal(yearly(capped(SIG), { dining: 3000 }), 200 * 12);
    assert.equal(yearly(capped(SIG), { dining: 1500, groceries: 2000 }), (150 + 100) * 12);
    assert.equal(yearly(capped(SIG), { dining: 3000, groceries: 6000, other: 10000 }), (200 + 200 + 50) * 12);
    assert.equal(yearly(capped(SIG), { dining: 3000, groceries: 6000, other: 30000 }), 500 * 12, "and 500 in all");
  });
});
