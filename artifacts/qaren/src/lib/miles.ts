import type { CreditCard, SpendCategory, SpendingProfile } from "@workspace/api-client-react";

/**
 * Riyal+ estimate of one airline mile in SAR, used only to put a «≈» riyal figure next to a yearly
 * miles total. Saudia sells AlFursan miles at USD 30 per 1,000 (≈ 0.11 SAR a mile) before bonuses;
 * redemption value varies by route and seat availability, so 0.04 is a deliberately conservative
 * estimate. It is never a bank figure and every place that uses it must say so («تقدير ريال+»).
 */
export const MILE_VALUE_SAR = 0.04;

/** «4 هللات» for the disclaimer line. */
export const MILE_VALUE_HALALA = Math.round(MILE_VALUE_SAR * 100);

/** The eight spend categories a profile carries; «other» is whatever `monthlySpend` leaves over. */
const CATEGORIES: SpendCategory[] = ["dining", "travel", "groceries", "fuel", "online", "shopping", "international", "other"];

export const TRAVEL_CATEGORIES: SpendCategory[] = ["travel", "international"];

/** Monthly spend of one category; «other» is the remainder of the total after the named ones. */
export function monthlySpendOf(profile: SpendingProfile, category: SpendCategory): number {
  if (category !== "other") return profile[category];
  const named = profile.dining + profile.travel + profile.groceries + profile.fuel + profile.online + profile.shopping + profile.international;
  return Math.max(0, (profile.monthlySpend ?? named) - named);
}

/** Miles earned per riyal in a category: the published category rate, else the card's headline rate; null when neither is published. */
export function milesRate(card: Pick<CreditCard, "earnRates" | "milesPerRiyal">, category: SpendCategory): number | null {
  const rate = card.earnRates?.[category] ?? card.milesPerRiyal;
  return rate != null && Number.isFinite(rate) && rate >= 0 ? rate : null;
}

/**
 * Yearly miles for a profile: Σ monthlySpend × 12 × miles-per-riyal over `categories` (all eight by default).
 * Returns null when the card publishes no usable rate for any spent category, so no figure is invented.
 */
export function yearlyMiles(
  card: Pick<CreditCard, "earnRates" | "milesPerRiyal" | "milesProgram">,
  profile: SpendingProfile,
  categories: SpendCategory[] = CATEGORIES,
): number | null {
  if (!card.milesProgram) return null;
  let total = 0;
  let known = false;
  for (const category of categories) {
    const spend = monthlySpendOf(profile, category);
    if (spend <= 0) continue;
    const rate = milesRate(card, category);
    if (rate == null) continue;
    known = true;
    total += spend * 12 * rate;
  }
  return known ? Math.round(total) : null;
}

/** The «≈ … ريال» companion of a miles total, at the Riyal+ estimate. */
export function milesEstimateSar(miles: number): number {
  return Math.round(miles * MILE_VALUE_SAR);
}

/** Miles cards ranked by yearly miles for the profile (highest first); cards without a usable rate are left out. */
export function rankMilesCards(
  cards: CreditCard[],
  profile: SpendingProfile,
  categories: SpendCategory[] = CATEGORIES,
): { card: CreditCard; miles: number }[] {
  return cards
    .map((card) => ({ card, miles: yearlyMiles(card, profile, categories) }))
    .filter((r): r is { card: CreditCard; miles: number } => r.miles != null)
    .sort((a, b) => b.miles - a.miles);
}
