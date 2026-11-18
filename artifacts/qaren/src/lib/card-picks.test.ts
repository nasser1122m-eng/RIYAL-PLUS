import assert from "node:assert/strict";
import test from "node:test";
import type { CreditCard } from "@workspace/api-client-react";
import { AWARD_RULES, catalogueAwards, computeCardAwards, OVERALL_FIGURE_LABEL, computeCardPicks, isRiyalRanked, leadsAlone, orderedAwards, OVERALL_PICK, overallAward, overallPick } from "./card-picks";

// Only the fields the pick rules read; everything else is irrelevant to them.
const card = (id: number, over: Partial<Record<string, unknown>> = {}): CreditCard =>
  ({
    id,
    cashbackRate: 1,
    annualFee: 300,
    foreignTxFee: null,
    loungeAccess: false,
    loungeVisitsPerYear: null,
    milesProgram: null,
    milesPerRiyal: null,
    earnRates: { base: 1 },
    catalogNetValue: null,
    ...over,
  }) as unknown as CreditCard;

test("a card that wins several criteria keeps one label and the runner-up is never called the highest", () => {
  const leader = card(1, { earnRates: { dining: 5, groceries: 4 } });
  const runnerUp = card(2, { earnRates: { dining: 3, groceries: 3 } });
  const picks = computeCardPicks([leader, runnerUp]);
  assert.match(picks.get(1) ?? "", /^الأفضل للمطاعم/);
  // Card 2 is second in both categories, so it must not receive either "highest" label.
  assert.equal(picks.get(2), undefined);
});

test("the overall leader's own category wins are not handed down to the next card", () => {
  const top = card(1, { earnRates: { online: 6 } });
  const second = card(2, { earnRates: { online: 4 } });
  const picks = computeCardPicks([top, second], [1, OVERALL_PICK]);
  assert.equal(picks.get(1), OVERALL_PICK);
  assert.equal(picks.get(2), undefined);
});

test("a criterion tied for first place is skipped, and a clear winner of another criterion still shows", () => {
  const a = card(1, { earnRates: { fuel: 3 }, foreignTxFee: 2.5 });
  const b = card(2, { earnRates: { fuel: 3 }, foreignTxFee: 1.75 });
  const picks = computeCardPicks([a, b]);
  assert.equal(picks.get(1), undefined);
  assert.match(picks.get(2) ?? "", /^الأفضل للصرف برا/);
});

test("the overall label is only given to a riyal-ranked first card, never to a miles card", () => {
  const miles = card(1, { milesProgram: "الفرسان", cashbackRate: null, earnRates: null });
  const cash = card(2, { catalogNetValue: 500 });
  assert.equal(isRiyalRanked(miles), false);
  assert.equal(overallPick([miles, cash]), undefined);
  assert.deepEqual(overallPick([cash, miles]), [2, OVERALL_PICK]);
  assert.equal(overallPick([card(3, { earnRates: null })]), undefined);
  assert.equal(overallPick([]), undefined);
});

test("awards carry a ribbon title, a short line and the figure they won on, in the fixed display order", () => {
  const dining = card(1, { earnRates: { dining: 5 } });
  const fx = card(2, { foreignTxFee: 0 });
  const miles = card(3, { milesProgram: "الفرسان", milesPerRiyal: 2, cashbackRate: null, earnRates: null });
  const top = card(4);
  const awards = computeCardAwards([miles, fx, dining, top], [4, overallAward()]);
  const order = orderedAwards(awards).map(([, a]) => a.key);
  assert.deepEqual(order, ["overall", "dining", "international", "miles"]);
  const d = awards.get(1)!;
  assert.equal(d.title, "أفضل بطاقة للمطاعم");
  assert.equal(d.short, "الأفضل للمطاعم");
  assert.deepEqual(d.figure, { label: "كاش باك المطاعم", value: "5%" });
  assert.match(d.reason, /5%/);
  assert.equal(awards.get(2)!.figure?.value, "بدون رسوم");
  // Without the server's reference value there is no figure to show (nothing is made up).
  assert.equal(awards.get(4)!.figure, undefined);
  // A miles card is never described with a riyal value.
  assert.doesNotMatch(awards.get(3)!.reason + awards.get(3)!.label, /صافي|ريال سنوياً|ريال بالسنة/);
});

test("row labels stay the same text the awards carry", () => {
  const a = card(1, { earnRates: { groceries: 4 } });
  const b = card(2, { earnRates: { groceries: 2 } });
  assert.equal(computeCardPicks([a, b]).get(1), computeCardAwards([a, b]).get(1)!.label);
  assert.equal(computeCardPicks([a, b], [2, OVERALL_PICK]).get(2), OVERALL_PICK);
});

test("every award key has a written rule for the methodology page", () => {
  const keys = new Set(AWARD_RULES.map((r) => r.key));
  for (const k of ["overall", "dining", "groceries", "online", "fuel", "travel", "no_fee", "international", "lounge", "miles"]) assert.ok(keys.has(k as never), k);
});

test("two cards tied for the top net value give no overall award, while the next award still shows", () => {
  const a = card(1, { catalogNetValue: 812.5, earnRates: { dining: 5 } });
  const b = card(2, { catalogNetValue: 812.5, earnRates: { dining: 3 } });
  assert.equal(leadsAlone([a, b]), false);
  assert.equal(overallPick([a, b]), undefined);
  // Unrounded values decide: a fraction of a riyal ahead is a real lead.
  assert.equal(leadsAlone([a, card(3, { catalogNetValue: 812.49 })]), true);
  // An unknown value never leads, and a lone valued card does.
  assert.equal(leadsAlone([card(4)]), false);
  assert.equal(leadsAlone([a]), true);
  const awards = computeCardAwards([a, b], undefined);
  assert.equal(awards.get(1)?.key, "dining");
  assert.equal([...awards.values()].some((x) => x.key === "overall"), false);
});

test("the overall award shows the fixed-profile net value it won on, rounded to whole riyals", () => {
  const a = overallAward(OVERALL_PICK, 1523.6);
  assert.deepEqual(a.figure, { label: OVERALL_FIGURE_LABEL, value: "1,524 ريال بالسنة" });
  assert.match(a.reason, /1,524 ريال بالسنة/);
  assert.equal(overallAward(OVERALL_PICK, null).figure, undefined);
});

test("awards are computed on the whole catalogue, so a card past the first 100 can still win", () => {
  const catalogue = Array.from({ length: 105 }, (_, i) =>
    card(i + 1, { catalogNetValue: 1000 - i, earnRates: { dining: i === 104 ? 9 : 2 } }));
  const awards = catalogueAwards(catalogue);
  assert.equal(awards.get(1)?.key, "overall");
  assert.equal(awards.get(1)?.figure?.value, "1,000 ريال بالسنة");
  assert.equal(awards.get(105)?.key, "dining");
  // The same pool cut to a page of 100 would have named nobody for dining (all tied at 2%).
  assert.equal([...catalogueAwards(catalogue.slice(0, 100)).values()].some((x) => x.key === "dining"), false);
  // The page can veto the overall award (e.g. the leader is not valued in riyals for this visitor).
  assert.equal(catalogueAwards(catalogue, false).get(1), undefined);
  assert.equal(catalogueAwards(undefined).size, 0);
});
