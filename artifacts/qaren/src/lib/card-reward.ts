import type { CreditCard } from "@workspace/api-client-react";
import { formatNumber, formatPercent } from "./format";

export type RewardKind = "cashback" | "points" | "miles" | "none";

/**
 * A published earn rate as people say it: «نقطة لكل 6 ريال», «7.5 نقطة لكل 100 ريال», «3 نقاط لكل ريال»,
 * «ميل لكل 3 ريال». Never «0.17 نقطة / ر.س». `rate` is the bank's units per riyal.
 */
export function perRiyalText(rate: number | null | undefined, unit: "نقطة" | "ميل"): string | null {
  if (rate == null || !Number.isFinite(rate) || rate <= 0) return null;
  const plural = unit === "نقطة" ? "نقاط" : "أميال";
  const dual = unit === "نقطة" ? "نقطتان" : "ميلان";
  if (rate >= 1) {
    if (rate === 1) return `${unit} لكل ريال`;
    if (rate === 2) return `${dual} لكل ريال`;
    const n = Math.round(rate * 100) / 100;
    const noun = Number.isInteger(n) && n >= 3 && n <= 10 ? plural : unit;
    return `${formatNumber(n)} ${noun} لكل ريال`;
  }
  const inv = 1 / rate;
  if (Math.abs(inv - Math.round(inv)) < 0.06) return `${unit} لكل ${formatNumber(Math.round(inv))} ريال`;
  // «ميل لكل 4.25 ريال» reads well; «نقطة لكل 1.67 ريال» does not, so quarter fractions only.
  const quarter = Math.round(inv * 4) / 4;
  if (inv < 10 && Math.abs(inv - quarter) < 0.02) return `${unit} لكل ${formatNumber(quarter)} ريال`;
  if (rate >= 0.5) return `${formatNumber(Math.round(rate * 100) / 100)} ${unit} لكل ريال`;
  return `${formatNumber(Math.round(rate * 10000) / 100)} ${unit} لكل 100 ريال`;
}

/** Value-equivalent percent of a points card whose point value the bank publishes; null otherwise. */
export function pointsValuePercent(card: Pick<CreditCard, "pointsPerRiyal" | "pointValueSar">): number | null {
  const { pointsPerRiyal: p, pointValueSar: v } = card;
  if (p == null || v == null || !Number.isFinite(p) || !Number.isFinite(v) || p <= 0 || v <= 0) return null;
  return Math.round(p * v * 10000) / 100;
}

/**
 * The «المكافآت» cell of the cards boxes and tables: the published rate and the reward type under it.
 * Cashback: the base rate, or a «0.5%–10%» range when a category earns more (and «حتى 5%» when the base is 0,
 * i.e. the cashback is only on named categories). Points and miles: the bank's own per-riyal figure in plain words.
 * Miles are never described as a riyal or percent value. A points card whose point value the bank publishes also
 * says what that is worth («≈ 1% قيمة»).
 */
export function rewardSummary(
  card: Pick<CreditCard, "cashbackRate" | "earnRates" | "pointsProgram" | "pointsPerRiyal" | "milesProgram" | "milesPerRiyal"> &
    Partial<Pick<CreditCard, "pointValueSar">>,
): { kind: RewardKind; value: string | null; type: string } {
  if (card.milesProgram) {
    return { kind: "miles", value: perRiyalText(card.milesPerRiyal, "ميل"), type: "أميال" };
  }
  if (card.cashbackRate !== null && card.cashbackRate !== undefined) {
    const rates = Object.values(card.earnRates ?? {}).filter((r): r is number => typeof r === "number" && r > 0);
    const max = rates.length ? Math.max(card.cashbackRate, ...rates) : card.cashbackRate;
    const value = max > card.cashbackRate
      ? card.cashbackRate > 0
        ? `${formatPercent(card.cashbackRate)}–${formatPercent(max)}`
        : `حتى ${formatPercent(max)}`
      : formatPercent(card.cashbackRate);
    return { kind: "cashback", value, type: "كاش باك" };
  }
  if (card.pointsProgram) {
    const pct = pointsValuePercent({ pointsPerRiyal: card.pointsPerRiyal, pointValueSar: card.pointValueSar ?? null });
    return {
      kind: "points",
      value: perRiyalText(card.pointsPerRiyal, "نقطة"),
      type: pct != null ? `نقاط ≈ ${formatPercent(pct)} قيمة` : "نقاط",
    };
  }
  return { kind: "none", value: null, type: "" };
}
