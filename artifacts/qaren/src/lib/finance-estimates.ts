/**
 * Transparent estimate maths for the insurance and finance sections.
 *
 * Everything here is pure so it can run instantly in the browser while the
 * visitor types, and be unit-tested in Node. The same formulas are explained
 * in plain Arabic on the methodology page (/how-we-compare); keep both in sync.
 */

/* ------------------------------------------------------------------ */
/* Shared                                                              */
/* ------------------------------------------------------------------ */

export const UNPUBLISHED = "غير معلن";

const fmt = (n: number): string =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: n % 1 === 0 ? 0 : 2 }).format(n);
const sar = (n: number): string => `${fmt(n)} ريال`;

/**
 * The single best item by a numeric criterion. Items without a value are
 * skipped (never treated as zero). `tied` counts how many share the best value,
 * so a caller can refuse a «الأقل» label when the lead is not unique.
 */
export function leaderBy<T>(
  items: readonly T[],
  value: (item: T) => number | null | undefined,
  direction: "min" | "max",
): { item: T; value: number; tied: number } | null {
  let best: { item: T; value: number; tied: number } | null = null;
  for (const item of items) {
    const v = value(item);
    if (v == null || !Number.isFinite(v)) continue;
    if (!best) {
      best = { item, value: v, tied: 1 };
      continue;
    }
    const better = direction === "min" ? v < best.value : v > best.value;
    if (better) best = { item, value: v, tied: 1 };
    else if (v === best.value) best.tied += 1;
  }
  return best;
}

/** Ascending sort that keeps unknown values last instead of treating them as 0. */
function compareKnown(a: number | null | undefined, b: number | null | undefined, direction: "asc" | "desc" = "asc"): number {
  const aKnown = a != null && Number.isFinite(a);
  const bKnown = b != null && Number.isFinite(b);
  if (aKnown && bKnown) return direction === "asc" ? a! - b! : b! - a!;
  if (aKnown) return -1;
  if (bKnown) return 1;
  return 0;
}

/* ------------------------------------------------------------------ */
/* Loans                                                               */
/* ------------------------------------------------------------------ */

export type LoanTerms = {
  aprMin: number | null;
  adminFeePercent: number | null;
  adminFeeMax: number | null;
  minSalary: number | null;
  minAmount: number | null;
  maxAmount: number | null;
  minTermMonths: number | null;
  maxTermMonths: number | null;
  maxDsrPercent: number | null;
  salaryTransferRequired: boolean;
};

/** The example amount the site shows for each finance type (calculator start and points preview). */
export const TYPICAL_LOAN_AMOUNT = { personal: 100_000, auto: 120_000, home: 900_000 } as const;

export type LoanInputs = {
  amount: number;
  termMonths: number;
  salary: number;
  salaryTransfer: boolean;
};

export type LoanQuote = {
  apr: number | null;
  monthly: number | null;
  adminFee: number | null;
  /** Sum of all instalments plus the admin fee. */
  total: number | null;
  eligible: boolean;
  reasons: string[];
};

/** Standard amortising instalment for a principal at an annual percentage rate. */
export function monthlyInstalment(principal: number, aprPercent: number, months: number): number {
  if (!(principal > 0) || !(months > 0)) return 0;
  const r = aprPercent / 1200;
  if (r <= 0) return principal / months;
  return (principal * r) / (1 - Math.pow(1 + r, -months));
}

export function adminFee(terms: Pick<LoanTerms, "adminFeePercent" | "adminFeeMax">, amount: number): number | null {
  if (terms.adminFeePercent == null) return null;
  const fee = (Math.max(0, amount) * terms.adminFeePercent) / 100;
  return terms.adminFeeMax != null ? Math.min(fee, terms.adminFeeMax) : fee;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

export function loanQuote(terms: LoanTerms, inputs: LoanInputs): LoanQuote {
  const reasons: string[] = [];
  if (terms.minSalary != null && inputs.salary < terms.minSalary) {
    reasons.push(`يشترط راتباً لا يقل عن ${sar(terms.minSalary)}`);
  }
  if (terms.salaryTransferRequired && !inputs.salaryTransfer) reasons.push("يتطلب تحويل الراتب");
  if (terms.maxAmount != null && inputs.amount > terms.maxAmount) {
    reasons.push(`الحد الأقصى للمبلغ ${sar(terms.maxAmount)}`);
  }
  if (terms.minAmount != null && inputs.amount < terms.minAmount) {
    reasons.push(`الحد الأدنى للمبلغ ${sar(terms.minAmount)}`);
  }
  const termTooLong = terms.maxTermMonths != null && inputs.termMonths > terms.maxTermMonths;
  const termTooShort = terms.minTermMonths != null && inputs.termMonths < terms.minTermMonths;
  if (termTooLong || termTooShort) {
    reasons.push(`المدة المتاحة من ${terms.minTermMonths ?? 1} إلى ${terms.maxTermMonths ?? "—"} شهراً`);
  }

  const apr = terms.aprMin;
  const monthly = apr == null ? null : round2(monthlyInstalment(inputs.amount, apr, inputs.termMonths));
  const fee = adminFee(terms, inputs.amount);
  // An unpublished admin fee makes the total unknown, so it never enters the total-cost ranking.
  const total = monthly == null || fee == null ? null : round2(monthly * inputs.termMonths + fee);
  if (monthly != null && terms.maxDsrPercent != null && inputs.salary > 0) {
    const cap = (inputs.salary * terms.maxDsrPercent) / 100;
    if (monthly > cap) reasons.push(`القسط يتجاوز \u2066${fmt(terms.maxDsrPercent)}%\u2069 من راتبك`);
  }
  return { apr, monthly, adminFee: fee == null ? null : round2(fee), total, eligible: reasons.length === 0, reasons };
}

export type LoanSort = "total" | "apr" | "min_salary";

export const LOAN_SORT_LABELS: Record<LoanSort, string> = {
  total: "أقل إجمالي سداد",
  apr: "أقل نسبة سنوية",
  min_salary: "أقل حد أدنى للراتب",
};

/** Eligible products first, then by the chosen criterion; unknown values last. */
export function sortLoanQuotes<T extends { product: LoanTerms; quote: LoanQuote }>(rows: readonly T[], sort: LoanSort): T[] {
  return [...rows].sort((a, b) => {
    if (a.quote.eligible !== b.quote.eligible) return a.quote.eligible ? -1 : 1;
    if (sort === "apr") return compareKnown(a.quote.apr, b.quote.apr);
    if (sort === "min_salary") return compareKnown(a.product.minSalary, b.product.minSalary);
    return compareKnown(a.quote.total, b.quote.total);
  });
}

/**
 * The «الأنسب لك» answer for finance: the eligible product with the lowest
 * total repayment for the visitor's amount and term. Null when none qualify.
 */
export function cheapestEligibleLoan<T extends { quote: LoanQuote }>(rows: readonly T[]) {
  const eligible = rows.filter((r) => r.quote.eligible);
  const lead = leaderBy(eligible, (r) => r.quote.total, "min");
  return lead ? { ...lead, eligibleCount: eligible.length } : null;
}

export function loanAnswerReason(lead: { value: number; tied: number; eligibleCount: number }, inputs: LoanInputs): string {
  const scope = `بين ${lead.eligibleCount} ${lead.eligibleCount === 1 ? "منتج مؤهل" : "منتجات مؤهلة"} لمبلغ ${sar(inputs.amount)} على ${inputs.termMonths} شهراً`;
  if (lead.tied > 1) return `يتساوى مع ${lead.tied - 1} ${lead.tied === 2 ? "منتج آخر" : "منتجات أخرى"} في أقل إجمالي سداد (${sar(lead.value)}) ${scope}.`;
  return `أقل إجمالي سداد (${sar(lead.value)} شاملاً الرسوم الإدارية) ${scope}.`;
}

/* ------------------------------------------------------------------ */
/* Insurance                                                           */
/* ------------------------------------------------------------------ */

export type InsuranceKind = "motor_comprehensive" | "motor_tpl" | "medical" | "travel" | "home";
export type AgeBand = "18_30" | "31_45" | "46_60" | "61_plus";
export type TravelRegion = "gcc" | "schengen" | "worldwide";

export type InsuranceTerms = {
  type: InsuranceKind;
  basePremium: number | null;
  ratePercent: number | null;
  deductible: number | null;
  coverageLimit: number | null;
};

export type InsuranceInputs = {
  carValue: number;
  driverAge: number;
  claimFreeYears: number;
  ageBand: AgeBand;
  dependants: number;
  region: TravelRegion;
  tripDays: number;
  propertyValue: number;
};

export const DEFAULT_INSURANCE_INPUTS: InsuranceInputs = {
  carValue: 80_000,
  driverAge: 30,
  claimFreeYears: 2,
  ageBand: "31_45",
  dependants: 0,
  region: "schengen",
  tripDays: 14,
  propertyValue: 600_000,
};

/** Young drivers pay more; 30 and older is the reference driver. */
export function driverAgeFactor(age: number): number {
  if (age < 21) return 1.6;
  if (age < 25) return 1.35;
  if (age < 30) return 1.15;
  return 1;
}

/** No-claims discount by claim-free years (capped at five years). */
export const NO_CLAIMS_DISCOUNT = [0, 0.1, 0.15, 0.2, 0.25, 0.3] as const;
export function noClaimsDiscount(years: number): number {
  const idx = Math.max(0, Math.min(NO_CLAIMS_DISCOUNT.length - 1, Math.floor(years)));
  return NO_CLAIMS_DISCOUNT[idx]!;
}

export const AGE_BAND_FACTORS: Record<AgeBand, number> = { "18_30": 1, "31_45": 1.35, "46_60": 1.9, "61_plus": 2.8 };
export const AGE_BAND_LABELS: Record<AgeBand, string> = { "18_30": "18–30", "31_45": "31–45", "46_60": "46–60", "61_plus": "61 فأكثر" };
/** Each dependant adds this share of the main member's premium. */
export const DEPENDANT_FACTOR = 0.8;
export const REGION_FACTORS: Record<TravelRegion, number> = { gcc: 0.6, schengen: 1, worldwide: 1.7 };
export const REGION_LABELS: Record<TravelRegion, string> = { gcc: "دول الخليج", schengen: "أوروبا (شنغن)", worldwide: "حول العالم" };

/**
 * Estimated premium in riyals (yearly; per trip for travel). Null when the
 * plan lacks the figure the formula needs — never a guess.
 */
export function estimatePremium(plan: InsuranceTerms, inputs: InsuranceInputs): number | null {
  const base = plan.basePremium;
  switch (plan.type) {
    case "motor_comprehensive": {
      if (plan.ratePercent == null) return null;
      const valueBased = (Math.max(0, inputs.carValue) * plan.ratePercent) / 100;
      const premium = Math.max(base ?? 0, valueBased) * driverAgeFactor(inputs.driverAge) * (1 - noClaimsDiscount(inputs.claimFreeYears));
      return Math.round(premium);
    }
    case "motor_tpl": {
      if (base == null) return null;
      return Math.round(base * driverAgeFactor(inputs.driverAge) * (1 - noClaimsDiscount(inputs.claimFreeYears)));
    }
    case "medical": {
      if (base == null) return null;
      const members = 1 + Math.max(0, Math.floor(inputs.dependants)) * DEPENDANT_FACTOR;
      return Math.round(base * AGE_BAND_FACTORS[inputs.ageBand] * members);
    }
    case "travel": {
      if (base == null) return null;
      const weeks = Math.max(1, Math.ceil(Math.max(1, inputs.tripDays) / 7));
      return Math.round(base * REGION_FACTORS[inputs.region] * weeks);
    }
    case "home": {
      if (plan.ratePercent == null) return null;
      const valueBased = (Math.max(0, inputs.propertyValue) * plan.ratePercent) / 100;
      return Math.round(Math.max(base ?? 0, valueBased));
    }
  }
}

export type InsuranceSort = "premium" | "deductible" | "coverage";

export const INSURANCE_SORT_LABELS: Record<InsuranceSort, string> = {
  premium: "أقل تكلفة تقديرية",
  deductible: "أقل تحمّل",
  coverage: "أعلى حد تغطية",
};

export function sortInsurance<T extends { plan: InsuranceTerms; estimate: number | null }>(rows: readonly T[], sort: InsuranceSort): T[] {
  return [...rows].sort((a, b) => {
    if (sort === "deductible") return compareKnown(a.plan.deductible, b.plan.deductible) || compareKnown(a.estimate, b.estimate);
    if (sort === "coverage") return compareKnown(a.plan.coverageLimit, b.plan.coverageLimit, "desc") || compareKnown(a.estimate, b.estimate);
    return compareKnown(a.estimate, b.estimate) || compareKnown(a.plan.deductible, b.plan.deductible);
  });
}

/**
 * The «الأنسب لك» answer for insurance: the lowest estimated premium for the
 * visitor's answers. Ties are broken by the lower deductible, and the reason
 * says so, so the label stays true for the list it is shown on.
 */
export function bestInsurance<T extends { plan: InsuranceTerms; estimate: number | null }>(rows: readonly T[]) {
  const lead = leaderBy(rows, (r) => r.estimate, "min");
  if (!lead) return null;
  const pricedCount = rows.filter((r) => r.estimate != null).length;
  if (lead.tied === 1) return { ...lead, pricedCount, tieBrokenByDeductible: false };
  const tiedRows = rows.filter((r) => r.estimate === lead.value);
  const byDeductible = leaderBy(tiedRows, (r) => r.plan.deductible, "min");
  if (byDeductible && byDeductible.tied === 1) return { ...lead, item: byDeductible.item, pricedCount, tieBrokenByDeductible: true };
  return { ...lead, pricedCount, tieBrokenByDeductible: false };
}

export function insuranceAnswerReason(lead: { value: number; tied: number; pricedCount: number; tieBrokenByDeductible: boolean }): string {
  const scope = `بين ${lead.pricedCount} ${lead.pricedCount === 1 ? "خطة" : "خطط"} لبياناتك`;
  if (lead.tied > 1 && lead.tieBrokenByDeductible) return `تتساوى مع ${lead.tied - 1} ${lead.tied === 2 ? "خطة أخرى" : "خطط أخرى"} في أقل تكلفة تقديرية (${sar(lead.value)}) ${scope}، وتحمّلها أقل.`;
  if (lead.tied > 1) return `تتساوى مع ${lead.tied - 1} ${lead.tied === 2 ? "خطة أخرى" : "خطط أخرى"} في أقل تكلفة تقديرية (${sar(lead.value)}) ${scope}.`;
  return `أقل تكلفة تقديرية (${sar(lead.value)}) ${scope}.`;
}

/** Row chips: only a unique leader in the shown list earns a «الأقل/الأعلى» label. */
export function uniqueLeaderId<T extends { id: number }>(
  items: readonly T[],
  value: (item: T) => number | null | undefined,
  direction: "min" | "max",
): number | null {
  const lead = leaderBy(items, value, direction);
  return lead && lead.tied === 1 && items.length > 1 ? lead.item.id : null;
}
