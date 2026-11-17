import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_INSURANCE_INPUTS,
  bestInsurance,
  cheapestEligibleLoan,
  estimatePremium,
  insuranceAnswerReason,
  leaderBy,
  loanAnswerReason,
  loanQuote,
  monthlyInstalment,
  noClaimsDiscount,
  sortInsurance,
  sortLoanQuotes,
  uniqueLeaderId,
  type InsuranceTerms,
  type LoanTerms,
} from "./finance-estimates";

const loan = (over: Partial<LoanTerms> = {}): LoanTerms => ({
  aprMin: 6,
  adminFeePercent: 1,
  adminFeeMax: 5000,
  minSalary: 4000,
  minAmount: 10_000,
  maxAmount: 500_000,
  minTermMonths: 6,
  maxTermMonths: 60,
  maxDsrPercent: 33.33,
  salaryTransferRequired: false,
  ...over,
});
const inputs = { amount: 100_000, termMonths: 60, salary: 10_000, salaryTransfer: true };

test("amortised instalment matches the standard formula and handles 0% APR", () => {
  // 100,000 at 6% over 60 months = 1,933.28 (textbook value)
  assert.equal(Math.round(monthlyInstalment(100_000, 6, 60) * 100) / 100, 1933.28);
  assert.equal(monthlyInstalment(12_000, 0, 12), 1000);
  assert.equal(monthlyInstalment(0, 6, 12), 0);
});

test("loan quote totals instalments plus the capped admin fee", () => {
  const q = loanQuote(loan(), inputs);
  assert.equal(q.eligible, true);
  assert.equal(q.monthly, 1933.28);
  assert.equal(q.adminFee, 1000);
  assert.equal(q.total, Math.round((1933.28 * 60 + 1000) * 100) / 100);
  const capped = loanQuote(loan({ maxAmount: 2_000_000 }), { ...inputs, amount: 1_000_000 });
  assert.equal(capped.adminFee, 5000);
  assert.equal(loanQuote(loan({ adminFeePercent: null }), inputs).adminFee, null);
});

test("ineligible products keep their figures and explain every reason", () => {
  const q = loanQuote(
    loan({ minSalary: 15_000, salaryTransferRequired: true, maxAmount: 50_000, maxTermMonths: 48 }),
    { ...inputs, salaryTransfer: false },
  );
  assert.equal(q.eligible, false);
  assert.equal(q.reasons.length, 4);
  assert.match(q.reasons.join("|"), /15,000 ريال/);
  assert.match(q.reasons.join("|"), /تحويل الراتب/);
  assert.match(q.reasons.join("|"), /50,000/);
  assert.match(q.reasons.join("|"), /من 6 إلى 48 شهراً/);
  assert.ok(q.monthly && q.monthly > 0);
});

test("instalment above the salary deduction cap is ineligible", () => {
  const q = loanQuote(loan(), { ...inputs, amount: 300_000, salary: 10_000 });
  assert.equal(q.eligible, false);
  // The percent sits in a left-to-right isolate so it reads «33.33%» inside Arabic text.
  assert.match(q.reasons[0]!, /\u206633.33%\u2069 من راتبك/);
});

test("unknown APR yields no instalment rather than a guess", () => {
  const q = loanQuote(loan({ aprMin: null }), inputs);
  assert.equal(q.monthly, null);
  assert.equal(q.total, null);
});

test("cheapest eligible loan ignores ineligible and unknown totals; ties are reported", () => {
  const rows = [
    { id: 1, product: loan({ aprMin: 4 }), quote: loanQuote(loan({ aprMin: 4, minSalary: 50_000 }), inputs) },
    { id: 2, product: loan({ aprMin: 7 }), quote: loanQuote(loan({ aprMin: 7 }), inputs) },
    { id: 3, product: loan({ aprMin: 5 }), quote: loanQuote(loan({ aprMin: 5 }), inputs) },
    { id: 4, product: loan({ aprMin: null }), quote: loanQuote(loan({ aprMin: null }), inputs) },
  ];
  const lead = cheapestEligibleLoan(rows)!;
  assert.equal(lead.item.id, 3);
  assert.equal(lead.eligibleCount, 3);
  assert.match(loanAnswerReason(lead, inputs), /أقل إجمالي سداد/);
  assert.deepEqual(sortLoanQuotes(rows, "total").map((r) => r.id), [3, 2, 4, 1]);
  const tie = cheapestEligibleLoan([rows[2]!, { ...rows[2]!, id: 5 }])!;
  assert.equal(tie.tied, 2);
  assert.match(loanAnswerReason(tie, inputs), /يتساوى مع 1 منتج آخر/);
  assert.equal(cheapestEligibleLoan([rows[0]!]), null);
});

test("an unpublished admin fee makes the total unknown and keeps the loan out of the ranking", () => {
  const noFee = loanQuote(loan({ aprMin: 3, adminFeePercent: null }), inputs);
  assert.notEqual(noFee.monthly, null, "the instalment is still known");
  assert.equal(noFee.adminFee, null);
  assert.equal(noFee.total, null);
  const zeroFee = loanQuote(loan({ aprMin: 3, adminFeePercent: 0 }), inputs);
  assert.notEqual(zeroFee.total, null, "a published zero fee is a known fee");
  const rows = [
    { id: 1, quote: noFee },
    { id: 2, quote: loanQuote(loan({ aprMin: 6 }), inputs) },
  ];
  assert.equal(cheapestEligibleLoan(rows)!.item.id, 2);
});

const plan = (over: Partial<InsuranceTerms>): InsuranceTerms => ({
  type: "motor_tpl",
  basePremium: 800,
  ratePercent: null,
  deductible: 0,
  coverageLimit: 10_000_000,
  ...over,
});

test("insurance estimates follow the published formula per type", () => {
  const i = { ...DEFAULT_INSURANCE_INPUTS, carValue: 100_000, driverAge: 23, claimFreeYears: 3 };
  // comprehensive: max(2000, 100k × 2.5%) × 1.35 × (1 − 0.20)
  assert.equal(estimatePremium(plan({ type: "motor_comprehensive", ratePercent: 2.5, basePremium: 2000 }), i), 2700);
  // minimum premium applies to cheap cars
  assert.equal(estimatePremium(plan({ type: "motor_comprehensive", ratePercent: 2.5, basePremium: 2000 }), { ...i, carValue: 20_000, driverAge: 40, claimFreeYears: 0 }), 2000);
  assert.equal(estimatePremium(plan({ type: "motor_tpl", basePremium: 800 }), i), 864);
  assert.equal(estimatePremium(plan({ type: "medical", basePremium: 5000 }), { ...i, ageBand: "18_30", dependants: 2 }), 13000);
  assert.equal(estimatePremium(plan({ type: "travel", basePremium: 50 }), { ...i, region: "worldwide", tripDays: 10 }), 170);
  assert.equal(estimatePremium(plan({ type: "home", ratePercent: 0.15, basePremium: 450 }), { ...i, propertyValue: 1_000_000 }), 1500);
  assert.equal(estimatePremium(plan({ type: "home", ratePercent: null }), i), null);
  assert.equal(noClaimsDiscount(9), 0.3);
  assert.equal(noClaimsDiscount(-1), 0);
});

test("best insurance states its criterion and breaks ties by deductible honestly", () => {
  const rows = [
    { id: 1, plan: plan({ deductible: 1000 }), estimate: 900 },
    { id: 2, plan: plan({ deductible: 500 }), estimate: 900 },
    { id: 3, plan: plan({ deductible: 0 }), estimate: null },
  ];
  const lead = bestInsurance(rows)!;
  assert.equal(lead.item.id, 2);
  assert.equal(lead.pricedCount, 2);
  assert.match(insuranceAnswerReason(lead), /تتساوى مع 1 خطة أخرى.*وتحمّلها أقل/);
  const unique = bestInsurance([rows[0]!, { ...rows[1]!, estimate: 950 }])!;
  assert.equal(unique.item.id, 1);
  assert.match(insuranceAnswerReason(unique), /^أقل تكلفة تقديرية \(900 ريال\) بين 2 خطط/);
  assert.deepEqual(sortInsurance(rows, "deductible").map((r) => r.id), [3, 2, 1]);
  assert.deepEqual(sortInsurance(rows, "premium").map((r) => r.id), [2, 1, 3]);
});

test("row labels only go to a unique leader with a known value", () => {
  const items = [{ id: 1, v: 3 }, { id: 2, v: 3 }, { id: 3, v: null }];
  assert.equal(uniqueLeaderId(items, (x) => x.v, "min"), null);
  assert.equal(uniqueLeaderId([{ id: 1, v: 2 }, { id: 2, v: 3 }], (x) => x.v, "min"), 1);
  assert.equal(uniqueLeaderId([{ id: 1, v: 2 }], (x) => x.v, "min"), null);
  assert.equal(leaderBy([{ v: null }], (x) => x.v, "max"), null);
});
