import type { CreditCard, Offer, InvestmentPlatform, MarketItem, MarketTile, MarketSnapshot } from "@workspace/api-zod";
import { SPEND_CATEGORY_LABELS_AR, type SpendCategory } from "./scoring";

const SPEND_CATEGORIES = Object.keys(SPEND_CATEGORY_LABELS_AR) as SpendCategory[];

/**
 * A card's highest published cashback rate across spending categories, using the engine's own
 * fallback (category rate, else the headline rate). The headline field alone is not what issuers
 * advertise (e.g. 2% headline with 4% on dining and groceries), so it is not compared on its own.
 */
export function topCashbackRate(card: CreditCard): number | null {
  const rates = SPEND_CATEGORIES.map((category) => card.earnRates?.[category] ?? card.cashbackRate)
    .filter((rate): rate is number => rate != null && Number.isFinite(rate) && rate >= 0);
  return rates.length ? Math.max(...rates) : null;
}

/** Riyal cashback cards only: reward currencies are not interchangeable, even when a numeric cashback field exists. */
export function isCashbackOnly(c: CreditCard): boolean {
  return c.milesProgram == null && c.pointsProgram == null &&
    c.pointsPerRiyal == null && c.pointValueSar == null && c.cashbackRate != null;
}

type Observation = { value: number | null; item: MarketItem; updatedAt: Date };

/** Each caller supplies a single declared unit; unknown observations never enter the mean. */
export function marketTile(
  key: string, labelAr: string, unit: MarketTile["unit"],
  direction: MarketTile["direction"], averageLabelAr: string, observations: Observation[],
): MarketTile | null {
  const known = observations.filter((o): o is Observation & { value: number } =>
    o.value != null && Number.isFinite(o.value) && o.value >= 0);
  if (!known.length) return null;
  const bestValue = direction === "higher"
    ? Math.max(...known.map((o) => o.value))
    : Math.min(...known.map((o) => o.value));
  // Ties are common (several free cards): name the most recently updated one and say how many share the value.
  const tied = known.filter((o) => o.value === bestValue)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime() || a.item.id - b.item.id);
  const best = tied[0];
  return {
    key, labelAr, unit, direction, averageLabelAr,
    best: { value: best.value, item: best.item, tiedCount: tied.length - 1 },
    average: known.length < 2 ? null : {
      value: known.reduce((sum, o) => sum + o.value, 0) / known.length,
      sampleSize: known.length,
    },
  };
}

export function buildMarketSnapshot(cards: CreditCard[], offers: Offer[], platforms: InvestmentPlatform[]): MarketSnapshot {
  let updatedAt: Date | null = null;
  const observe = (value: number | null, item: MarketItem, stamp: Date): Observation => {
    if (value != null && Number.isFinite(value) && value >= 0 &&
        Number.isFinite(stamp.getTime()) && (!updatedAt || stamp > updatedAt)) updatedAt = stamp;
    return { value, item, updatedAt: stamp };
  };
  const cardItem = (c: CreditCard): MarketItem => ({
    kind: "card", id: c.id, slug: c.slug, nameAr: c.nameAr,
    subtitleAr: c.bank.nameAr, imageUrl: c.imageUrl, href: `/cards/${c.slug}`,
  });
  const cashback = cards.filter(isCashbackOnly);
  const cardTiles = [
    marketTile("cashback_rate", "أعلى نسبة كاش باك منشورة لفئة إنفاق", "percent", "higher",
      "متوسط أعلى نسبة فئة لكل بطاقة كاش باك في ريال+",
      cashback.map((c) => observe(topCashbackRate(c), cardItem(c), c.updatedAt))),
    marketTile("annual_fee", "أقل رسوم سنوية منشورة لبطاقات الكاش باك", "sar", "lower",
      "متوسط الرسوم السنوية المعلنة لبطاقات الكاش باك في ريال+",
      cashback.map((c) => observe(c.annualFee, cardItem(c), c.updatedAt))),
    marketTile("foreign_fee", "أقل نسبة رسوم مشتريات دولية منشورة", "percent", "lower",
      "متوسط نسب رسوم المشتريات الدولية المعلنة في ريال+",
      cards.map((c) => observe(c.foreignTxFee, cardItem(c), c.updatedAt))),
  ].filter((t): t is MarketTile => t != null);
  const offerTiles = [
    marketTile("discount_percent", "أعلى نسبة خصم منشورة للعروض النشطة", "percent", "higher",
      "متوسط نسب الخصم المعلنة للعروض النشطة في ريال+",
      offers.filter((o) => o.discountType === "percent").map((o) => observe(o.discountPercent, {
        kind: "offer", id: o.id, slug: null, nameAr: o.titleAr, subtitleAr: o.company.nameAr,
        imageUrl: o.company.logoUrl, href: `/offers/${o.id}`,
      }, o.updatedAt))),
  ].filter((t): t is MarketTile => t != null);
  const investmentTiles = [
    marketTile("minimum_investment", "أقل حد أدنى معلن للاستثمار بالريال", "sar", "lower",
      "متوسط الحدود الدنيا المعلنة للاستثمار في ريال+",
      platforms.map((p) => observe(p.minInvestment, {
        kind: "platform", id: p.id, slug: p.slug, nameAr: p.nameAr,
        subtitleAr: p.companyAr, imageUrl: p.logoUrl, href: `/investments/${p.slug}`,
      }, p.updatedAt))),
  ].filter((t): t is MarketTile => t != null);
  // publishedReturnMin/Max have no structured annual-period/unit discriminator.
  // Do not compare targeted, cumulative and annual returns as if they were identical.
  return {
    updatedAt,
    groups: [
      { key: "cards", labelAr: "البطاقات", tiles: cardTiles },
      { key: "offers", labelAr: "العروض", tiles: offerTiles },
      { key: "investments", labelAr: "الاستثمار", tiles: investmentTiles },
    ],
  };
}
