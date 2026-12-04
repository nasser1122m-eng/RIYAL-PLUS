/**
 * «هل بطاقتك الحالية تخسّرك؟» — compare the card a visitor already uses with the
 * best card for the same spending. Pure functions over the card engine: the
 * current card is valued with `estimateCard` and the best card is the first
 * result of `rankCards`, so both numbers equal what best-card and the card
 * pages show for the same profile. Nothing here changes how a card is valued.
 */
import {
  SPEND_CATEGORY_LABELS_AR,
  estimateCard,
  rankCards,
  type CardEstimate,
  type RankedCard,
  type ScorableCard,
  type SpendCategory,
  type SpendingProfileInput,
} from "./index";

export const CURRENT_CARD_ENGINE_ID = "current-card-v1";

/** A yearly difference at or below this is reported as "already a strong choice", not a reason to switch. */
export const ALREADY_BEST_MARGIN_SAR = 100;

export const CURRENT_CARD_CRITERION_AR = "صافي القيمة السنوية لإنفاقك (المكافآت − الرسوم السنوية − رسوم العملات الأجنبية)";

export type CurrentCardStatus = "valued" | "miles" | "unknown";
/**
 * best     — the visitor's card is the top card for this spending (or beats it).
 * close    — another card is ahead by no more than ALREADY_BEST_MARGIN_SAR a year.
 * gap      — another card is ahead by more than the margin.
 * unvalued — the visitor's card has no riyal net value (miles, or unpublished facts).
 * compared_unvalued — the card the visitor chose to compare with has no riyal net value.
 * no_best  — no card in the catalogue can be ranked for this spending.
 *
 * With a chosen comparison card, "best" and "close" are relative to that card.
 */
export type CurrentCardVerdict = "best" | "close" | "gap" | "unvalued" | "compared_unvalued" | "no_best";

/** The card the visitor's card is measured against, with its place in best-card's ranking (null when unranked). */
export type ComparedEstimate = CardEstimate & { rank: number | null };

export interface GapReason {
  kind: "category" | "annual_fee" | "fx";
  category: SpendCategory | null;
  labelAr: string;
  /** Yearly riyals on the visitor's card (rewards for a category, cost for fees). */
  current: number;
  /** The same figure on the best card. */
  best: number;
  currentRatePercent: number | null;
  bestRatePercent: number | null;
  /** How much this item adds to the gap; negative when the visitor's card does better here. */
  impact: number;
}

export interface CurrentCardComparison {
  current: CardEstimate & { status: CurrentCardStatus; missingAr: string[] };
  /** best-card's first result for this spending. */
  best: RankedCard | null;
  /** What the gap is measured against: the chosen card, or the best card when none was chosen. */
  compared: ComparedEstimate | null;
  mode: "best" | "chosen";
  isCurrentBest: boolean;
  gap: number | null;
  verdict: CurrentCardVerdict;
  marginSar: number;
  reasons: GapReason[];
}

const round = (n: number) => Math.round(n * 100) / 100;

/** What is missing for a card the engine cannot put a riyal net value on. */
function missingFacts(card: ScorableCard, estimate: CardEstimate): string[] {
  if (card.milesProgram != null) return ["قيمة الميل بالريال غير منشورة، ولا نحوّل الأميال إلى ريالات."];
  const missing: string[] = [];
  if (estimate.yearlyRewards == null) missing.push("معدل المكافآت أو قيمة النقطة بالريال غير معلن");
  if (estimate.annualFee == null) missing.push("الرسوم السنوية غير معلنة");
  if (estimate.fxCost == null) missing.push("رسوم المشتريات الدولية غير معلنة");
  return missing;
}

/** Itemise the gap: per-category rewards, the annual fee and the FX cost. The impacts add up to the gap. */
export function explainGap(current: CardEstimate, best: CardEstimate): GapReason[] {
  const reasons: GapReason[] = [];
  const categories = new Set<SpendCategory>([
    ...current.breakdown.map((b) => b.category),
    ...best.breakdown.map((b) => b.category),
  ]);
  for (const category of categories) {
    const mine = current.breakdown.find((b) => b.category === category);
    const theirs = best.breakdown.find((b) => b.category === category);
    const impact = round((theirs?.yearlyValue ?? 0) - (mine?.yearlyValue ?? 0));
    if (impact === 0) continue;
    reasons.push({
      kind: "category",
      category,
      labelAr: SPEND_CATEGORY_LABELS_AR[category],
      current: mine?.yearlyValue ?? 0,
      best: theirs?.yearlyValue ?? 0,
      currentRatePercent: mine?.ratePercent ?? null,
      bestRatePercent: theirs?.ratePercent ?? null,
      impact,
    });
  }
  const fee = round((current.annualFee ?? 0) - (best.annualFee ?? 0));
  if (fee !== 0) {
    reasons.push({
      kind: "annual_fee", category: null, labelAr: "الرسوم السنوية",
      current: current.annualFee ?? 0, best: best.annualFee ?? 0,
      currentRatePercent: null, bestRatePercent: null, impact: fee,
    });
  }
  const fx = round((current.fxCost ?? 0) - (best.fxCost ?? 0));
  if (fx !== 0) {
    reasons.push({
      kind: "fx", category: null, labelAr: "رسوم المشتريات الدولية",
      current: current.fxCost ?? 0, best: best.fxCost ?? 0,
      currentRatePercent: null, bestRatePercent: null, impact: fx,
    });
  }
  return reasons.sort((a, b) => b.impact - a.impact);
}

export function compareCurrentCard(
  cards: ScorableCard[],
  currentCard: ScorableCard,
  profile: SpendingProfileInput,
  against: ScorableCard | null = null,
): CurrentCardComparison {
  const estimate = estimateCard(currentCard, profile);
  const status: CurrentCardStatus =
    currentCard.milesProgram != null ? "miles" : estimate.netValue == null ? "unknown" : "valued";
  const current = {
    ...estimate,
    status,
    missingAr: status === "valued" ? [] : missingFacts(currentCard, estimate),
  };
  const ranked = rankCards(cards, profile);
  const best = ranked[0] ?? null;
  const chosen = against != null && against.id !== currentCard.id ? against : null;
  const compared: ComparedEstimate | null = chosen
    ? { ...estimateCard(chosen, profile), rank: ranked.find((r) => r.cardId === chosen.id)?.rank ?? null }
    : best;
  const isCurrentBest = best?.cardId === currentCard.id;
  const base = { current, best, compared, mode: chosen ? "chosen" as const : "best" as const, isCurrentBest, marginSar: ALREADY_BEST_MARGIN_SAR };

  if (!compared) return { ...base, gap: null, verdict: "no_best", reasons: [] };
  if (status !== "valued") return { ...base, gap: null, verdict: "unvalued", reasons: [] };
  if (compared.netValue == null) return { ...base, gap: null, verdict: "compared_unvalued", reasons: [] };
  // A card left out of the ranking (e.g. a prepaid or business card) can still out-earn the top card,
  // and a chosen card can earn less than the visitor's: the gap is never negative.
  const gap = compared.cardId === currentCard.id ? 0 : Math.max(0, round(compared.netValue - estimate.netValue!));
  const verdict: CurrentCardVerdict = gap === 0 ? "best" : gap <= ALREADY_BEST_MARGIN_SAR ? "close" : "gap";
  return {
    ...base,
    gap,
    verdict,
    reasons: compared.cardId === currentCard.id ? [] : explainGap(estimate, compared),
  };
}
