/**
 * «وين أدفع اليوم؟» — value one purchase on each of the visitor's cards.
 *
 * Pure layer over the single-card engine: each card is priced with
 * `estimateCard` on a one-category profile whose monthly spend is the
 * purchase amount, so per-category rates, points' published riyal value,
 * the monthly cashback cap and the FX fee are exactly the engine's.
 * Miles never get a riyal value; they are listed with the miles earned.
 * An active offer at the chosen store that applies to the card adds its
 * computable saving (percent/cashback, respecting max discount and min spend).
 */
import type { OfferCategory } from "@workspace/db";
import {
  estimateCard,
  hasPointsRewardFacts,
  isCashbackCard,
  type ScorableCard,
  type SpendCategory,
  type SpendingProfileInput,
} from "./index";

export const PURCHASE_ENGINE_ID = "purchase-rules-v1";

export const PURCHASE_DISCLAIMER_AR =
  "تقدير لعملية شراء واحدة بالمعدلات المنشورة. السقف الشهري محسوب كأن هذه أول عملية في الشهر، وشروط العرض والبطاقة لدى البنك هي المرجع.";

/**
 * Which card earn category a store in each directory category falls under.
 * Merchants are paid in person unless their business is online-only, so
 * delivery apps count as online purchases and hotels/flights as travel.
 */
export const SPEND_CATEGORY_FOR_COMPANY: Record<OfferCategory, SpendCategory> = {
  travel: "travel",
  hotels: "travel",
  flights: "travel",
  dining: "dining",
  shopping: "shopping",
  fashion: "shopping",
  electronics: "shopping",
  health_beauty: "shopping",
  delivery: "online",
  entertainment: "other",
  cars: "other",
};

export function spendCategoryForCompany(category: string): SpendCategory {
  return SPEND_CATEGORY_FOR_COMPANY[category as OfferCategory] ?? "other";
}

export type RewardKind = "cashback" | "points" | "miles" | "unknown";

export interface PurchaseOfferFacts {
  id: number;
  discountType: string;
  discountPercent: number | null;
  cashbackPercent: number | null;
  maxDiscount: number | null;
  minSpend: number | null;
}

export interface OfferSaving {
  /** Riyal saving for the amount, or null when the offer's value is not a computable percent. */
  saving: number | null;
  minSpendUnmet: boolean;
}

export interface PurchaseEstimate<O extends PurchaseOfferFacts = PurchaseOfferFacts> {
  cardId: number;
  status: "valued" | "miles" | "unknown";
  rank: number | null;
  rewardKind: RewardKind;
  ratePercent: number | null;
  rewardValue: number | null;
  pointsEarned: number | null;
  milesEarned: number | null;
  capApplied: boolean;
  monthlyCap: number | null;
  fxFeePercent: number | null;
  fxCost: number | null;
  offer: O | null;
  offerSaving: number | null;
  offerMinSpendUnmet: boolean;
  totalValue: number | null;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const finite = (n: number | null | undefined): n is number => n != null && Number.isFinite(n);

function rewardKind(card: ScorableCard): RewardKind {
  if (card.milesProgram != null) return "miles";
  if (hasPointsRewardFacts(card)) return "points";
  if (isCashbackCard(card)) return "cashback";
  return "unknown";
}

function profileFor(category: SpendCategory, amount: number): SpendingProfileInput {
  const profile: SpendingProfileInput = {
    monthlySalary: 0,
    dining: 0,
    travel: 0,
    groceries: 0,
    fuel: 0,
    online: 0,
    shopping: 0,
    international: 0,
  };
  // "other" has no field of its own; the engine derives it from the declared total.
  if (category === "other") profile.monthlySpend = amount;
  else profile[category] = amount;
  return profile;
}

/** Saving from one offer on a purchase of `amount` riyals. */
export function offerSaving(offer: PurchaseOfferFacts, amount: number): OfferSaving {
  if (finite(offer.minSpend) && offer.minSpend > 0 && amount < offer.minSpend) {
    return { saving: null, minSpendUnmet: true };
  }
  const percent =
    offer.discountType === "cashback"
      ? (finite(offer.cashbackPercent) ? offer.cashbackPercent : offer.discountPercent)
      : offer.discountType === "percent"
        ? offer.discountPercent
        : null;
  if (!finite(percent) || percent <= 0) return { saving: null, minSpendUnmet: false };
  let saving = (amount * percent) / 100;
  if (finite(offer.maxDiscount) && offer.maxDiscount > 0) saving = Math.min(saving, offer.maxDiscount);
  return { saving: round2(saving), minSpendUnmet: false };
}

/** Pick the offer with the largest computable saving; text-only offers rank after. */
export function bestOffer<O extends PurchaseOfferFacts>(
  offers: O[],
  amount: number,
): { offer: O; saving: OfferSaving } | null {
  let best: { offer: O; saving: OfferSaving } | null = null;
  const score = (s: OfferSaving) => (s.minSpendUnmet ? -2 : s.saving == null ? -1 : s.saving);
  for (const offer of offers) {
    const saving = offerSaving(offer, amount);
    if (!best || score(saving) > score(best.saving)) best = { offer, saving };
  }
  return best;
}

/** Value one purchase on one card (without ranking). */
export function estimatePurchase<O extends PurchaseOfferFacts>(
  card: ScorableCard,
  category: SpendCategory,
  amount: number,
  offers: O[] = [],
): PurchaseEstimate<O> {
  const kind = rewardKind(card);
  const picked = bestOffer(offers, amount);
  const offerSavingValue = picked?.saving.saving ?? null;
  const fxFeePercent = category === "international" && finite(card.foreignTxFee) && card.foreignTxFee >= 0
    ? card.foreignTxFee
    : null;
  const base = {
    cardId: card.id,
    rank: null,
    rewardKind: kind,
    offer: picked?.offer ?? null,
    offerSaving: offerSavingValue,
    offerMinSpendUnmet: picked?.saving.minSpendUnmet ?? false,
    fxFeePercent,
    monthlyCap: null as number | null,
    capApplied: false,
    pointsEarned: null as number | null,
  };

  if (kind === "miles") {
    const perRiyal = card.earnRates?.[category] ?? card.milesPerRiyal;
    const fxCost = category !== "international" ? 0 : fxFeePercent == null ? null : round2((amount * fxFeePercent) / 100);
    return {
      ...base,
      status: "miles",
      ratePercent: null,
      rewardValue: null,
      milesEarned: finite(perRiyal) && perRiyal >= 0 ? Math.round(amount * perRiyal) : null,
      fxCost,
      totalValue: null,
    };
  }

  const est = estimateCard(card, profileFor(category, amount));
  const item = est.breakdown[0];
  const fxCost = est.fxCost == null ? null : round2(est.fxCost / 12);
  if (est.yearlyRewards == null || !item || fxCost == null) {
    return {
      ...base,
      status: "unknown",
      ratePercent: item?.ratePercent ?? null,
      rewardValue: null,
      milesEarned: null,
      fxCost,
      totalValue: null,
    };
  }

  const uncapped = (amount * item.ratePercent) / 100;
  const rewardValue = round2(est.yearlyRewards / 12);
  const cap = isCashbackCard(card) && finite(card.cashbackMaxMonthly) && card.cashbackMaxMonthly > 0
    ? card.cashbackMaxMonthly
    : null;
  const pointsPerRiyal = kind === "points" ? (card.earnRates?.[category] ?? card.pointsPerRiyal) : null;
  return {
    ...base,
    status: "valued",
    ratePercent: item.ratePercent,
    rewardValue,
    milesEarned: null,
    pointsEarned: finite(pointsPerRiyal) ? Math.round(amount * pointsPerRiyal) : null,
    monthlyCap: cap,
    capApplied: cap != null && uncapped > cap,
    fxCost,
    totalValue: round2(rewardValue - fxCost + (offerSavingValue ?? 0)),
  };
}

/**
 * Value a purchase on every card and rank the riyal-valued ones by total
 * value (reward − FX fee + offer saving). Miles and unknown cards follow,
 * unranked, in the caller's order.
 */
export function rankPurchase<O extends PurchaseOfferFacts>(
  cards: ScorableCard[],
  category: SpendCategory,
  amount: number,
  offersForCard: (card: ScorableCard) => O[] = () => [],
): PurchaseEstimate<O>[] {
  const all = cards.map((card) => estimatePurchase(card, category, amount, offersForCard(card)));
  const valued = all
    .filter((r) => r.status === "valued")
    .sort((a, b) => b.totalValue! - a.totalValue! || (b.offerSaving ?? 0) - (a.offerSaving ?? 0));
  valued.forEach((r, i) => { r.rank = i + 1; });
  const miles = all.filter((r) => r.status === "miles");
  const unknown = all.filter((r) => r.status === "unknown");
  return [...valued, ...miles, ...unknown];
}
