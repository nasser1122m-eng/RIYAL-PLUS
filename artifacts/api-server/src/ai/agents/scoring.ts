import type {
  ComparisonWeights,
  CreditCardRow,
  InvestmentPlatformRow,
} from "@workspace/db";
import { estimateCard, type SpendingProfileInput } from "../../lib/scoring";

/** Fixed neutral monthly profile used only for deterministic editorial lists. */
export const BALANCED_PROFILE: SpendingProfileInput = {
  monthlySalary: 15_000,
  monthlySpend: 8_000,
  dining: 1_000,
  travel: 1_000,
  groceries: 1_500,
  fuel: 750,
  online: 1_000,
  shopping: 1_000,
  international: 750,
};

export interface ScoredItem {
  id: number;
  slug: string;
  nameAr: string;
  score: number;
  reasonsAr: string[];
}

export function scoreCard(
  card: CreditCardRow,
  key: string,
  weights: ComparisonWeights,
): ScoredItem | null {
  if (
    card.annualFee == null ||
    card.minSalary == null ||
    card.foreignTxFee == null ||
    card.earnRates == null
  ) {
    return null;
  }
  if (key === "cards_no_fee" && card.annualFee !== 0) return null;
  const estimate = estimateCard(card, BALANCED_PROFILE);
  if (estimate.yearlyRewards == null || estimate.netValue == null) return null;
  let base = estimate.yearlyRewards;
  if (key === "cards_cashback") {
    const monthly =
      ((BALANCED_PROFILE.monthlySpend ?? 0) * (card.cashbackRate ?? 0)) / 100;
    base =
      Math.min(monthly, card.cashbackMaxMonthly ?? Number.POSITIVE_INFINITY) *
      12;
  } else if (key === "cards_travel") {
    base =
      (card.pointsPerRiyal ?? card.milesPerRiyal ?? 0) *
      (BALANCED_PROFILE.monthlySpend ?? 0) *
      12 *
      (card.pointValueSar ?? 0.01);
  }
  const fxCost =
    (BALANCED_PROFILE.international * card.foreignTxFee * 12) / 100;
  const score =
    base -
    card.annualFee * weights.feeWeight -
    fxCost * weights.fxCostWeight +
    (card.loungeAccess ? weights.loungeBonusSar : 0) +
    card.rating * 100 * weights.ratingWeight +
    (card.isIslamic ? weights.shariaBonus : 0);
  const reasons = [
    `القيمة السنوية المحسوبة ${Math.round(base)} ريال.`,
    card.annualFee === 0
      ? "لا توجد رسوم سنوية."
      : `خُصمت الرسوم السنوية البالغة ${card.annualFee} ريال.`,
  ];
  return {
    id: card.id,
    slug: card.slug,
    nameAr: card.nameAr,
    score: Math.round(score * 10) / 10,
    reasonsAr: reasons,
  };
}

export function scorePlatform(
  platform: InvestmentPlatformRow,
  weights: ComparisonWeights,
): ScoredItem | null {
  if (weights.licensedOnly && !platform.isLicensed) return null;
  const score =
    platform.rating * 100 * weights.ratingWeight -
    (platform.feePercent ?? 0) * 10_000 * weights.feeWeight -
    ((platform.minInvestment ?? 0) / 1_000) * weights.minInvestmentWeight +
    (platform.isShariaCompliant ? weights.shariaBonus : 0);
  const reasons = [
    platform.isLicensed
      ? "المنصة مسجلة كمنصة مرخصة."
      : "حالة الترخيص غير مؤكدة.",
    platform.feePercent == null
      ? "نسبة الرسوم غير معلنة."
      : `احتُسبت نسبة الرسوم ${platform.feePercent}%.`,
  ];
  return {
    id: platform.id,
    slug: platform.slug,
    nameAr: platform.nameAr,
    score: Math.round(score * 10) / 10,
    reasonsAr: reasons,
  };
}
