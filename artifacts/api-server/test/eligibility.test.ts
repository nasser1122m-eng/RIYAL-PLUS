import assert from "node:assert/strict";
import { test } from "node:test";
import { rankCards, type ScorableCard, type SpendingProfileInput } from "../src/lib/scoring";
import {
  checkEligibility,
  qualifyCards,
  rankCardsForSituation,
  situationAnswered,
  type EligibilityCard,
} from "../src/lib/scoring/eligibility";
import { planWallet } from "../src/lib/scoring/wallet";

type Card = ScorableCard & EligibilityCard;

const card = (over: Partial<Card> & { id: number }): Card => ({
  nameAr: `بطاقة ${over.id}`,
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
  salaryTransferRequired: false,
  applicantResidency: "both",
  employerTypes: ["government", "private", "military", "self_employed", "retired"],
  ...over,
});
const toScorable = (c: Card): ScorableCard => c;

// ---------------------------------------------------------------- salary
test("salary: below the published minimum hides, at or above keeps, unpublished is unknown", () => {
  assert.equal(checkEligibility(card({ id: 1, minSalary: 10_000 }), { monthlySalary: 8_000 }).status, "ineligible");
  assert.equal(checkEligibility(card({ id: 1, minSalary: 10_000 }), { monthlySalary: 10_000 }).status, "eligible");
  const unknown = checkEligibility(card({ id: 1, minSalary: null }), { monthlySalary: 8_000 });
  assert.equal(unknown.status, "unknown");
  assert.deepEqual(unknown.unknownAr, ["الحد الأدنى للراتب غير معلن"]);
});

test("salary: an unanswered or zero salary is never checked", () => {
  assert.equal(checkEligibility(card({ id: 1, minSalary: 10_000 }), {}).status, "eligible");
  assert.equal(checkEligibility(card({ id: 1, minSalary: 10_000 }), { monthlySalary: 0 }).status, "eligible");
  assert.equal(situationAnswered({ monthlySalary: 0 }), false);
});

// ---------------------------------------------------------------- salary transfer
test("salary transfer: required hides only someone who cannot transfer", () => {
  const required = card({ id: 1, salaryTransferRequired: true });
  assert.equal(checkEligibility(required, { canTransferSalary: false }).status, "ineligible");
  assert.deepEqual(checkEligibility(required, { canTransferSalary: false }).failedAr, ["تشترط تحويل الراتب"]);
  assert.equal(checkEligibility(required, { canTransferSalary: true }).status, "eligible");
  assert.equal(checkEligibility(card({ id: 1, salaryTransferRequired: false }), { canTransferSalary: false }).status, "eligible");
});

test("salary transfer: unpublished is unknown for someone who cannot transfer, irrelevant otherwise", () => {
  const unpublished = card({ id: 1, salaryTransferRequired: null });
  assert.equal(checkEligibility(unpublished, { canTransferSalary: false }).status, "unknown");
  assert.equal(checkEligibility(unpublished, { canTransferSalary: true }).status, "eligible");
  assert.equal(checkEligibility(unpublished, {}).status, "eligible");
});

// ---------------------------------------------------------------- who can apply
test("who can apply: Saudis-only hides residents, residents-only hides Saudis, both keeps everyone", () => {
  assert.equal(checkEligibility(card({ id: 1, applicantResidency: "saudi" }), { nationality: "resident" }).status, "ineligible");
  assert.equal(checkEligibility(card({ id: 1, applicantResidency: "saudi" }), { nationality: "saudi" }).status, "eligible");
  assert.equal(checkEligibility(card({ id: 1, applicantResidency: "resident" }), { nationality: "saudi" }).status, "ineligible");
  assert.equal(checkEligibility(card({ id: 1, applicantResidency: "both" }), { nationality: "resident" }).status, "eligible");
  assert.equal(checkEligibility(card({ id: 1, applicantResidency: null }), { nationality: "resident" }).status, "unknown");
});

// ---------------------------------------------------------------- employer
test("employer: a sector the bank does not list hides, a listed one keeps, unpublished is unknown", () => {
  const govOnly = card({ id: 1, employerTypes: ["government", "military"] });
  const r = checkEligibility(govOnly, { employer: "self_employed" });
  assert.equal(r.status, "ineligible");
  assert.match(r.failedAr[0]!, /الأعمال الحرة/);
  assert.equal(checkEligibility(govOnly, { employer: "military" }).status, "eligible");
  assert.equal(checkEligibility(card({ id: 1, employerTypes: null }), { employer: "retired" }).status, "unknown");
  // An empty list says nothing about who is accepted.
  assert.equal(checkEligibility(card({ id: 1, employerTypes: [] }), { employer: "retired" }).status, "unknown");
});

// ---------------------------------------------------------------- combined
test("a clear failure wins over an unknown, and every reason is listed", () => {
  const r = checkEligibility(
    card({ id: 1, minSalary: 20_000, applicantResidency: null, salaryTransferRequired: true }),
    { monthlySalary: 10_000, nationality: "saudi", canTransferSalary: false },
  );
  assert.equal(r.status, "ineligible");
  assert.equal(r.failedAr.length, 2);
  assert.equal(r.unknownAr.length, 1);
});

test("unknown never hides: only clearly ineligible cards are counted as hidden", () => {
  const cards = [
    card({ id: 1, applicantResidency: "saudi" }),
    card({ id: 2, applicantResidency: null, employerTypes: null, salaryTransferRequired: null, minSalary: null }),
    card({ id: 3 }),
  ];
  const q = qualifyCards(cards, { nationality: "resident", employer: "private", canTransferSalary: false, monthlySalary: 9_000 });
  assert.deepEqual([...q.hiddenIds], [1]);
  assert.equal(q.byId.get(2)!.status, "unknown");
  assert.equal(q.byId.get(3)!.status, "eligible");
  assert.equal(q.answered, true);
});

test("an empty situation checks nothing and hides nothing", () => {
  const q = qualifyCards([card({ id: 1, applicantResidency: "saudi", minSalary: 50_000 })], {});
  assert.equal(q.answered, false);
  assert.equal(q.hiddenIds.size, 0);
});

// ---------------------------------------------------------------- ranking after filtering
const profile: SpendingProfileInput = {
  monthlySalary: 12_000, dining: 2_000, groceries: 2_000, travel: 0, fuel: 0, online: 1_000, shopping: 0, international: 0,
};
// Net value rises with the cashback rate (no fees, no FX spend).
const many = Array.from({ length: 18 }, (_, i) =>
  card({ id: i + 1, cashbackRate: 1 + i * 0.1, applicantResidency: i % 3 === 0 ? "saudi" : "both" }),
);

test("filtering happens before ranking: ranks are contiguous and keep the engine's order", () => {
  const { ranked, hiddenCount } = rankCardsForSituation(many, toScorable, profile, { situation: { nationality: "resident" } });
  const hidden = many.filter((c) => c.applicantResidency === "saudi").map((c) => c.id);
  assert.equal(hiddenCount, hidden.length);
  assert.ok(ranked.every((r) => !hidden.includes(r.cardId)));
  assert.deepEqual(ranked.map((r) => r.rank), ranked.map((_, i) => i + 1));
  const reference = rankCards(many.filter((c) => !hidden.includes(c.id)), profile);
  assert.deepEqual(ranked.map((r) => r.cardId), reference.map((r) => r.cardId));
  assert.deepEqual(ranked.map((r) => r.netValue), reference.map((r) => r.netValue));
});

test("the top-10 slice is taken from cards the visitor can get, not trimmed after", () => {
  const { ranked } = rankCardsForSituation(many, toScorable, profile, { situation: { nationality: "resident" } });
  const top10 = ranked.slice(0, 10);
  assert.equal(top10.length, 10, "hidden cards must not leave holes in the top ten");
  assert.ok(top10.every((r) => r.qualification?.status !== "ineligible"));
});

test("showHidden returns the hidden cards separately, never inside the ranked list", () => {
  const plain = rankCardsForSituation(many, toScorable, profile, { situation: { nationality: "resident" } });
  const shown = rankCardsForSituation(many, toScorable, profile, { situation: { nationality: "resident" }, showHidden: true });
  // The ranked list is identical with or without the toggle: hidden cards cannot take a top-ten place.
  assert.deepEqual(shown.ranked.map((r) => [r.cardId, r.rank]), plain.ranked.map((r) => [r.cardId, r.rank]));
  assert.equal(plain.hidden.length, 0);
  // More than ten cards rank, yet every hidden card is still reachable with its reason.
  assert.ok(shown.ranked.length > 10);
  assert.equal(shown.hidden.length, shown.hiddenCount);
  assert.ok(shown.hidden.every((r) => r.qualification?.status === "ineligible" && r.qualification.failedAr.length > 0));
  assert.deepEqual(shown.hidden.map((r) => r.rank), shown.hidden.map((_, i) => i + 1));
});

test("eligibility reads the salary saved in the situation, not the calculator's salary", () => {
  const cards = [card({ id: 1, minSalary: 10_000, cashbackRate: 5 }), card({ id: 2, minSalary: 3_000 })];
  // Calculator says 12,000; «وضعك» says 5,000 → the 10,000 card is hidden, as on every other page.
  const low = rankCardsForSituation(cards, toScorable, profile, { situation: { monthlySalary: 5_000 } });
  assert.equal(low.hiddenCount, 1);
  assert.deepEqual(low.ranked.map((r) => r.cardId), [2]);
  assert.deepEqual(qualifyCards(cards, { monthlySalary: 5_000 }).hiddenIds, new Set([1]));
  // No salary in «وضعك» → salary is not an eligibility question at all.
  const none = rankCardsForSituation(cards, toScorable, { ...profile, monthlySalary: 1_000 }, { situation: { nationality: "saudi" } });
  assert.equal(none.hiddenCount, 0);
});

test("no filter keeps today's ranking untouched", () => {
  const plain = rankCards(many, profile);
  const { ranked, hidden, hiddenCount } = rankCardsForSituation(many, toScorable, profile, null);
  assert.equal(hiddenCount, 0);
  assert.equal(hidden.length, 0);
  assert.deepEqual(ranked.map((r) => r.cardId), plain.map((r) => r.cardId));
  assert.ok(ranked.every((r) => r.qualification === null));
});

test("the wallet only combines cards left after filtering", () => {
  const q = qualifyCards(many, { nationality: "resident" });
  const pool = many.filter((c) => !q.hiddenIds.has(c.id));
  const plan = planWallet(pool, profile, { size: "two" });
  assert.ok(plan.recommended);
  assert.ok(plan.recommended!.cards.every((c) => !q.hiddenIds.has(c.cardId)));
});
