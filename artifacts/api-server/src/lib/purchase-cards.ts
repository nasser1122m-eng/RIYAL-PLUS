/**
 * His cards as «الريال الضائع» values a purchase on them (src/lib/purchase-value.ts): the calculator of «محفظتي»
 * (lib/advisor/rewards), asked about one purchase, and about a month's spending when the bank caps what the card pays
 * in a month. No database here: a card comes in as the calculator reads it.
 */
import { categoryCapsFor } from "./advisor/programs";
import { cardRewards, type AdvisorSpend } from "./advisor/rewards";
import type { MonthCard, MonthSpend, PurchaseFace, SpendKind } from "./purchase-value";
import type { ScorableCard } from "./scoring";

const round1 = (n: number): number => Math.round(n * 10) / 10;
const NAMED = ["dining", "groceries", "fuel", "online", "shopping", "travel", "international"] as const;

function spendFor(category: SpendKind, amount: number): AdvisorSpend {
  const spend: AdvisorSpend = { monthlyTotal: amount, dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, travel: 0, international: 0 };
  if (category !== "other") spend[category] = amount;
  return spend;
}

/** One card on one purchase, or null when the calculator cannot read the card's rewards at all. */
export function scorableFace(card: ScorableCard, category: SpendKind, amount: number): PurchaseFace | null {
  // One purchase is not a month: it is priced at the card's own rate, without the bank's spend tiers.
  const r = cardRewards({ ...card, spendTiers: null }, spendFor(category, amount));
  if (!r) return null;
  const reward = r.yearlySar == null ? null : r.yearlySar / 12;
  const fx = category === "international" ? (r.fxCost == null ? null : r.fxCost / 12) : 0;
  const sar = reward == null || fx == null ? null : round1(reward - fx);
  return { cardId: card.id, sar, approx: r.kind !== "cash" && (reward ?? 0) > 0 };
}

/**
 * The card for a month's valuing. A card whose bank publishes a monthly cap, on a kind of spending or on all of it,
 * also says what a month's spending returns with that cap applied: the same calculator, the same card without its
 * spend tiers, a month's figure in place of one purchase's. A card with no cap says nothing more than its rate.
 */
export function monthCardOf(card: ScorableCard): MonthCard {
  const plain = { ...card, spendTiers: null };
  // The calculator's own two caps: the card's monthly most, and its most in a kind of spending.
  const capped = (plain.cashbackMaxMonthly != null && plain.cashbackMaxMonthly > 0) || (plain.categoryCapsMonthly ?? categoryCapsFor(plain.nameAr)) != null;
  const face = (category: SpendKind, amount: number) => scorableFace(card, category, amount);
  if (!capped) return { id: card.id, face };
  return {
    id: card.id,
    face,
    month: (spend: MonthSpend) => {
      const total = NAMED.reduce((sum, c) => sum + spend[c], spend.other);
      if (total <= 0) return 0;
      const r = cardRewards(plain, { monthlyTotal: total, dining: spend.dining, groceries: spend.groceries, fuel: spend.fuel, online: spend.online, shopping: spend.shopping, travel: spend.travel, international: spend.international });
      if (!r || r.yearlySar == null) return null;
      // Abroad the card's fee comes off, as on the single purchase.
      const fx = spend.international > 0 ? (r.fxCost == null ? null : r.fxCost / 12) : 0;
      return fx == null ? null : r.yearlySar / 12 - fx;
    },
  };
}
