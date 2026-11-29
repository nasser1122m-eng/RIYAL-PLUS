/**
 * Card value & recommendation engine — pure functions, no I/O.
 *
 * Contract: given a spending profile and card facts, return the estimated
 * yearly value, a per-category breakdown, and Arabic explanations. The HTTP
 * layer only serializes these results, so a future AI layer (e.g. an LLM that
 * re-ranks or rewrites explanations) can wrap or replace `rankCards` without
 * touching routes or the database.
 */

export const ENGINE_ID = "rules-v1";

export const DISCLAIMER_AR =
  "النتيجة تقديرية وليست توصية ائتمانية. تحقق من الرسوم والمزايا وشروط الأهلية لدى البنك قبل التقديم.";

export type SpendCategory =
  | "dining"
  | "travel"
  | "groceries"
  | "fuel"
  | "online"
  | "shopping"
  | "international"
  | "other";

export const SPEND_CATEGORY_LABELS_AR: Record<SpendCategory, string> = {
  dining: "مطاعم",
  travel: "سفر",
  groceries: "بقالة",
  fuel: "وقود",
  online: "تسوق إلكتروني",
  shopping: "تسوق",
  international: "مشتريات دولية",
  other: "أخرى",
};

export interface SpendingProfileInput {
  monthlySalary: number;
  monthlySpend?: number | null;
  dining: number;
  travel: number;
  groceries: number;
  fuel: number;
  online: number;
  shopping: number;
  international: number;
}

export interface EarnRates {
  dining: number;
  travel: number;
  groceries: number;
  fuel: number;
  online: number;
  shopping: number;
  international: number;
  other: number;
}

/**
 * One row of a bank's «spend tiers» (29 Nov 2026): cashback that depends on the month's whole spend on the card.
 * Several banks here pay nothing on their best categories until the month's spend on the card reaches a floor,
 * raise the rate as it grows, and cap each category on its own (SAB: nothing under 2,000 a month, then 3%, 5% from
 * 10,000 and 10% from 15,000, with 200 riyals a month at most on dining and 100 on each of groceries and fuel).
 * The database holds one rate a category, so until now the engine paid the first paying row's rate on every
 * riyal: a card given 1,500 a month of groceries was counted as paying 3% on it, and the bank pays 0.
 *
 * `from` is the month's spend on the card at which the row starts; the row in force is the last one whose `from`
 * the spend reaches. A category the row does not name keeps the card's own rate.
 */
export interface SpendTier {
  from: number;
  /** Cashback percent by category in this row. */
  rates: Partial<Record<SpendCategory, number>>;
  /** SAR a month at most on a category in this row. */
  caps?: Partial<Record<SpendCategory, number>>;
  /** SAR a month at most on the card's whole cashback in this row. */
  totalCap?: number;
}

/** The row in force for a month's spend on the card; null when the card has no tiers. */
export function spendTierFor(tiers: SpendTier[] | null | undefined, monthlyOnCard: number): SpendTier | null {
  if (!tiers || tiers.length === 0) return null;
  let row: SpendTier | null = null;
  for (const t of tiers) if (monthlyOnCard >= t.from && (row == null || t.from >= row.from)) row = t;
  return row;
}

/**
 * The month's spend on the card from which its tiers start to pay anything, when the bank sets such a floor; null
 * for a card with no tiers, or whose first row already pays. The page tells him of it beside the card.
 */
export function spendFloor(card: { spendTiers?: SpendTier[] | null }): number | null {
  const paying = (card.spendTiers ?? []).filter((t) => Object.values(t.rates).some((v) => (v ?? 0) > 0)).sort((a, b) => a.from - b.from)[0];
  return paying && paying.from > 0 ? paying.from : null;
}

/** The subset of card facts the engine needs. */
export interface ScorableCard {
  id: number;
  nameAr: string;
  annualFee: number | null;
  firstYearFree: boolean;
  minSalary: number | null;
  cashbackRate: number | null;
  cashbackMaxMonthly: number | null;
  /** Cashback cap per spending category, SAR a month (e.g. Mazeed: 200 on each category). Optional. */
  categoryCapsMonthly?: Partial<Record<SpendCategory, number>> | null;
  /**
   * The bank's spend tiers, for a cashback card that has them. Only where a month's spend is known (a wallet, a
   * profile): a single purchase is priced without them, at the card's own rate. Optional.
   */
  spendTiers?: SpendTier[] | null;
  pointsProgram: string | null;
  pointsPerRiyal: number | null;
  pointValueSar: number | null;
  milesProgram: string | null;
  milesPerRiyal: number | null;
  loungeAccess: boolean;
  foreignTxFee: number | null;
  earnRates: EarnRates | null;
  categories: string[];
  welcomeBonusAr: string | null;
}

export interface BreakdownItem {
  category: SpendCategory;
  labelAr: string;
  monthlySpend: number;
  ratePercent: number;
  yearlyValue: number;
}

export interface CardEstimate {
  cardId: number;
  yearlyRewards: number | null;
  annualFee: number | null;
  netValue: number | null;
  fxCost: number | null;
  eligible: boolean | null;
  breakdown: BreakdownItem[];
  reasonsAr: string[];
}

export interface RankedCard extends CardEstimate {
  rank: number;
  score: number;
}

const CATEGORIES: SpendCategory[] = [
  "dining",
  "travel",
  "groceries",
  "fuel",
  "online",
  "shopping",
  "international",
  "other",
];

const round = (n: number, digits = 2): number => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

const nonNegativeFinite = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, value) : 0;

const knownNonNegative = (value: number | null): number | null =>
  value != null && Number.isFinite(value) && value >= 0 ? value : null;

export const pointsConversionAvailable = (card: ScorableCard): boolean =>
  knownNonNegative(card.pointsPerRiyal) != null &&
  card.pointsPerRiyal! > 0 &&
  knownNonNegative(card.pointValueSar) != null;

export const hasPointsRewardFacts = (card: ScorableCard): boolean =>
  card.pointsProgram != null ||
  card.pointsPerRiyal != null ||
  card.pointValueSar != null;

export const isCashbackCard = (card: ScorableCard): boolean =>
  card.milesProgram == null &&
  !hasPointsRewardFacts(card) &&
  card.cashbackRate != null &&
  Number.isFinite(card.cashbackRate) &&
  card.cashbackRate >= 0;

/**
 * Catalog sorting and ratings share one fixed reference profile. Its
 * 8,000 SAR/month includes 750 SAR of international spend, so an unknown
 * international fee makes the objective value unscorable rather than zero.
 */
export const CATALOG_REFERENCE_PROFILE: Readonly<SpendingProfileInput> = Object.freeze({
  monthlySalary: 15_000,
  monthlySpend: 8_000,
  dining: 1_000,
  travel: 1_000,
  groceries: 1_500,
  fuel: 750,
  online: 1_000,
  shopping: 1_000,
  international: 750,
});

export function categoryRatePercent(
  card: ScorableCard,
  category: SpendCategory,
): number | null {
  if (card.milesProgram != null) return null;

  if (hasPointsRewardFacts(card)) {
    if (!pointsConversionAvailable(card)) return null;
    const pointsPerRiyal =
      card.earnRates?.[category] ?? card.pointsPerRiyal!;
    if (!Number.isFinite(pointsPerRiyal) || pointsPerRiyal < 0) return null;
    const ratePercent = pointsPerRiyal * card.pointValueSar! * 100;
    return Number.isFinite(ratePercent) ? ratePercent : null;
  }

  if (isCashbackCard(card)) {
    const rate = card.earnRates?.[category] ?? card.cashbackRate!;
    return Number.isFinite(rate) && rate >= 0 ? rate : null;
  }

  // Miles (or any other unvalued reward unit) have no SAR return estimate.
  return null;
}

function hasMonetizableRewardModel(card: ScorableCard): boolean {
  if (card.milesProgram != null) return false;
  if (hasPointsRewardFacts(card)) {
    return pointsConversionAvailable(card);
  }
  return isCashbackCard(card);
}

/** Objective SAR value for a fixed, documented catalog reference profile. */
export function catalogObjectiveValue(card: ScorableCard): number | null {
  return estimateCard(card, CATALOG_REFERENCE_PROFILE).netValue;
}

/** Numeric API rating: 0 when unscorable, otherwise 0–5 at SAR 200 per star. */
export function deriveCatalogRating(card: ScorableCard): number {
  const netValue = catalogObjectiveValue(card);
  if (netValue == null || !Number.isFinite(netValue)) return 0;
  return round(Math.min(5, Math.max(0, netValue / 200)), 1);
}

/** Normalise the profile: derive "other" spend from the optional total. */
export function normalizeProfile(
  input: SpendingProfileInput,
): Record<SpendCategory, number> & { monthlySalary: number; total: number } {
  const cats: Record<SpendCategory, number> = {
    dining: nonNegativeFinite(input.dining),
    travel: nonNegativeFinite(input.travel),
    groceries: nonNegativeFinite(input.groceries),
    fuel: nonNegativeFinite(input.fuel),
    online: nonNegativeFinite(input.online),
    shopping: nonNegativeFinite(input.shopping),
    international: nonNegativeFinite(input.international),
    other: 0,
  };
  const categorised =
    cats.dining +
    cats.travel +
    cats.groceries +
    cats.fuel +
    cats.online +
    cats.shopping +
    cats.international;
  const declaredTotal =
    input.monthlySpend == null ? null : nonNegativeFinite(input.monthlySpend);
  if (declaredTotal != null && declaredTotal > categorised) {
    cats.other = declaredTotal - categorised;
  }
  return {
    ...cats,
    monthlySalary: nonNegativeFinite(input.monthlySalary),
    total: categorised + cats.other,
  };
}

/** Estimate one card's yearly value for a profile. */
export function estimateCard(
  card: ScorableCard,
  input: SpendingProfileInput,
): CardEstimate {
  const profile = normalizeProfile(input);
  const breakdown: BreakdownItem[] = [];
  let monthlyRewards = 0;
  let rewardsComplete = hasMonetizableRewardModel(card);
  // The bank's row for this month's spend on the card, when it pays by tiers (cashback cards only).
  const tier = isCashbackCard(card) ? spendTierFor(card.spendTiers, profile.total) : null;

  for (const cat of CATEGORIES) {
    const spend = profile[cat];
    if (spend <= 0) continue;
    const own = categoryRatePercent(card, cat);
    const tiered = tier?.rates[cat];
    const rate = tiered != null && Number.isFinite(tiered) && tiered >= 0 ? tiered : own;
    if (rate == null) {
      rewardsComplete = false;
      continue;
    }

    const raw = (spend * rate) / 100;
    const catCap = isCashbackCard(card) ? (tier?.caps?.[cat] ?? card.categoryCapsMonthly?.[cat]) : undefined;
    const monthlyValue = catCap != null && Number.isFinite(catCap) && catCap >= 0 ? Math.min(raw, catCap) : raw;
    monthlyRewards += monthlyValue;
    breakdown.push({
      category: cat,
      labelAr: SPEND_CATEGORY_LABELS_AR[cat],
      monthlySpend: round(spend),
      ratePercent: rate,
      yearlyValue: round(monthlyValue * 12),
    });
  }

  // A numeric cashbackRate alone does not classify a points/miles product as
  // cashback; only the same reward-model classification used for earn rates
  // can activate the SAR-denominated cap.
  let capped = false;
  const cardCap = tier?.totalCap ?? card.cashbackMaxMonthly;
  const monthlyCashbackCap =
    cardCap != null && Number.isFinite(cardCap)
      ? Math.max(0, cardCap)
      : null;
  if (
    isCashbackCard(card) &&
    rewardsComplete &&
    monthlyCashbackCap != null &&
    monthlyCashbackCap > 0 &&
    monthlyRewards > monthlyCashbackCap
  ) {
    const factor = monthlyCashbackCap / monthlyRewards;
    for (const item of breakdown) item.yearlyValue = round(item.yearlyValue * factor);
    monthlyRewards = monthlyCashbackCap;
    capped = true;
  }

  const yearlyRewards = rewardsComplete ? round(monthlyRewards * 12) : null;
  const annualFee =
    knownNonNegative(card.annualFee) == null
      ? null
      : round(knownNonNegative(card.annualFee)!);
  const foreignTxFee =
    knownNonNegative(card.foreignTxFee);
  const yearlyForeignTxCost =
    profile.international === 0
      ? 0
      : foreignTxFee == null
        ? null
        : round((profile.international * foreignTxFee * 12) / 100);
  const netValue =
    yearlyRewards == null || annualFee == null || yearlyForeignTxCost == null
      ? null
      : round(yearlyRewards - annualFee - yearlyForeignTxCost);
  const eligible =
    knownNonNegative(card.minSalary) == null
      ? null
      : profile.monthlySalary >= knownNonNegative(card.minSalary)!;

  const reasonsAr: string[] = [];
  const top = [...breakdown].sort((a, b) => b.yearlyValue - a.yearlyValue)[0];
  if (top && top.yearlyValue > 0) {
    reasonsAr.push(
      `أكبر عائد يأتي من ${top.labelAr}: حوالي ${Math.round(top.yearlyValue).toLocaleString("en-US")} ريال سنوياً بمعدل ${top.ratePercent}%.`,
    );
  }
  if (yearlyRewards == null) {
    reasonsAr.push(
      card.milesProgram != null
        ? "قيمة الأميال بالريال غير متاحة، لذلك لا يمكن تقدير عائدها."
        : "معدلات المكافآت أو قيمة تحويلها إلى الريال غير متاحة، لذلك لا يمكن تقدير العائد.",
    );
  }
  if (annualFee == null) {
    reasonsAr.push("الرسوم السنوية غير معلنة، لذلك لا يمكن حساب صافي القيمة.");
  } else if (profile.international > 0 && foreignTxFee == null) {
    reasonsAr.push(
      "رسوم المشتريات الدولية غير معلنة، لذلك لا يمكن حساب صافي القيمة بدقة.",
    );
  } else if (yearlyRewards == null) {
    // Unknown rewards prevent a meaningful comparison with known fees.
  } else if (annualFee === 0 && profile.international === 0) {
    reasonsAr.push("لا توجد رسوم سنوية أو رسوم مشتريات دولية في هذا التقدير.");
  } else if (annualFee === 0) {
    reasonsAr.push("لا توجد رسوم سنوية؛ يُخصم من القيمة تقدير رسوم المشتريات الدولية.");
  } else if (netValue != null && netValue >= 0) {
    reasonsAr.push(
      `المكافآت المتوقعة (${yearlyRewards!.toLocaleString("en-US")} ريال) بعد الرسوم السنوية ورسوم المشتريات الدولية المقدّرة تترك لك ${netValue.toLocaleString("en-US")} ريال.`,
    );
  } else {
    reasonsAr.push(
      "الرسوم السنوية ورسوم المشتريات الدولية المقدّرة تتجاوز المكافآت المتوقعة بنمط إنفاقك الحالي.",
    );
  }
  if (card.firstYearFree && annualFee != null && annualFee > 0) {
    reasonsAr.push("السنة الأولى مجانية، ما يمنحك وقتاً لتجربة البطاقة قبل دفع الرسوم.");
  }
  if (capped) {
    reasonsAr.push(
      `تم احتساب الحد الأقصى للكاش باك الشهري (${card.cashbackMaxMonthly!.toLocaleString("en-US")} ريال)، فإنفاقك يتجاوز السقف.`,
    );
  }
  if (profile.international > 0) {
    reasonsAr.push(
      foreignTxFee == null
        ? "رسوم المشتريات الدولية غير معلنة، لذلك لا يمكن تقدير تكلفتها."
        : foreignTxFee === 0
        ? "لا توجد رسوم على المشتريات الدولية، وهذا مناسب لإنفاقك خارج المملكة."
        : `تُطبق رسوم ${foreignTxFee}% على المشتريات الدولية، أي حوالي ${round((profile.international * foreignTxFee * 12) / 100).toLocaleString("en-US")} ريال سنوياً.`,
    );
  }
  if (profile.travel > 0 && card.loungeAccess) {
    reasonsAr.push("تشمل دخول صالات المطارات، وهي ميزة عملية بحكم إنفاقك على السفر.");
  }
  if (eligible === false) {
    reasonsAr.push(
      `الحد الأدنى للراتب لهذه البطاقة ${knownNonNegative(card.minSalary)!.toLocaleString("en-US")} ريال، وهو أعلى من الراتب المدخل.`,
    );
  } else if (eligible == null) {
    reasonsAr.push("البنك ما ينشر حداً أدنى للراتب؛ تأكد من شروط الأهلية عنده قبل التقديم.");
  }

  return {
    cardId: card.id,
    fxCost: yearlyForeignTxCost,
    yearlyRewards,
    annualFee,
    netValue,
    eligible,
    breakdown,
    reasonsAr,
  };
}

/**
 * Score is estimated yearly rewards minus the annual fee and the expected
 * yearly foreign-transaction fee. No monetary value is assigned to lounge
 * access or ratings because the catalogue does not provide a SAR valuation.
 * Ineligible cards are ranked after eligible ones.
 */
export function rankCards(
  cards: ScorableCard[],
  input: SpendingProfileInput,
): RankedCard[] {
  const profile = normalizeProfile(input);
  const scored = cards.flatMap((card) => {
    // A card is ranked when its fee and rewards are known. No Saudi bank publishes a minimum
    // salary, so an unknown salary rule (eligible == null) keeps the card in; the visitor is
    // told to check with the bank. Only a published rule that excludes them (eligible == false)
    // moves it below the rest.
    if (knownNonNegative(card.annualFee) == null) {
      return [];
    }
    const est = estimateCard(card, input);
    if (est.yearlyRewards == null || est.annualFee == null || est.netValue == null) {
      return [];
    }
    const score = est.netValue;
    return {
      ...est,
      score,
      rank: 0,
    };
  });
  scored.sort(compareRankedCards);
  return scored.map((c, i) => ({ ...c, rank: i + 1 }));
}

/** Shared engine ordering, also used to break equal-net-value bulk ranks. */
export function compareRankedCards(
  a: Pick<CardEstimate, "eligible" | "netValue">,
  b: Pick<CardEstimate, "eligible" | "netValue">,
): number {
  // Cards a published rule excludes (eligible === false) rank after every other card; an unknown rule
  // (null) ranks with the eligible ones, since no bank publishes a minimum salary.
  if ((a.eligible === false) !== (b.eligible === false)) return a.eligible === false ? 1 : -1;
  return (b.netValue ?? -Infinity) - (a.netValue ?? -Infinity);
}

/** One-line Arabic description of the spending pattern. */
export function describeProfileAr(input: SpendingProfileInput): string {
  const p = normalizeProfile(input);
  if (p.total <= 0) return "لم تُدخل أي إنفاق شهري بعد.";
  const entries = CATEGORIES.map((c) => ({ c, v: p[c] }))
    .filter((e) => e.v > 0)
    .sort((a, b) => b.v - a.v);
  const top = entries[0]!;
  const share = Math.round((top.v / p.total) * 100);
  const focus =
    share >= 50
      ? `يتركز إنفاقك على ${SPEND_CATEGORY_LABELS_AR[top.c]} (${share}% من الإجمالي)`
      : `إنفاقك متنوع، وأعلى فئة هي ${SPEND_CATEGORY_LABELS_AR[top.c]} (${share}%)`;
  return `${focus}، بإجمالي ${round(p.total).toLocaleString("en-US")} ريال شهرياً.`;
}
