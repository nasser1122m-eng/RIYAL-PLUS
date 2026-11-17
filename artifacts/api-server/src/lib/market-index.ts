import type {
  CreditCard,
  MarketGroup,
  MarketIndexCardChange,
  MarketIndexChangeField,
  MarketIndexChanges,
  MarketIndexContent,
  MarketItem,
  MarketTile,
  Offer,
} from "@workspace/api-zod";
import { estimateCard, SPEND_CATEGORY_LABELS_AR, type SpendingProfileInput } from "./scoring";
import { isCashbackOnly, marketTile, topCashbackRate } from "./market-snapshot";
import { toScorable } from "../routes/cards";

/**
 * «مؤشر ريال+» monthly edition builder. Pure: it reads the catalogue passed in
 * and the previous edition's baseline, and returns the frozen content plus the
 * baseline the next edition will diff against. Same rules as «السوق اليوم»:
 * every "best" names its criterion and unit, unknowns are skipped, ties are
 * named, riyal cashback is never mixed with miles or points.
 */

const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
export const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function monthLabelAr(month: string): string {
  const m = MONTH_PATTERN.exec(month);
  if (!m) throw new Error(`invalid month ${month}`);
  return `${MONTHS_AR[Number(m[2]) - 1]} ${m[1]}`;
}
export const editionTitleAr = (month: string) => `مؤشر ريال+ — ${monthLabelAr(month)}`;

let clock: () => Date = () => new Date();
/** Route tests pin "today" so their fixture months are never in the future; production never calls this. */
export function setMarketIndexClockForTests(fn: (() => Date) | null): void {
  clock = fn ?? (() => new Date());
}

/** The Gregorian month in Riyadh (UTC+3, no daylight saving). */
export function currentMonthRiyadh(now: Date = clock()): string {
  const riyadh = new Date(now.getTime() + 3 * 3_600_000);
  return `${riyadh.getUTCFullYear()}-${String(riyadh.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Typical spending the «أعلى صافي قيمة» line is computed for; frozen into each edition. */
export const TYPICAL_PROFILE: SpendingProfileInput & { monthlySpend: number } = {
  monthlySalary: 15_000,
  monthlySpend: 6_000,
  groceries: 2_000,
  dining: 1_000,
  shopping: 1_000,
  online: 800,
  fuel: 600,
  travel: 300,
  international: 300,
};

export interface CardFingerprint {
  id: number;
  slug: string;
  nameAr: string;
  bankNameAr: string;
  imageUrl: string | null;
  annualFee: number | null;
  foreignTxFee: number | null;
  topCashbackRate: number | null;
  minSalary: number | null;
}
export interface OfferFingerprint {
  id: number;
  titleAr: string;
  companyNameAr: string;
  logoUrl: string | null;
}
export interface MarketIndexBaseline {
  cards: CardFingerprint[];
  offers: OfferFingerprint[];
}

const known = (n: number | null | undefined): number | null =>
  n != null && Number.isFinite(n) && n >= 0 ? n : null;

export function buildBaseline(cards: CreditCard[], activeOffers: Offer[]): MarketIndexBaseline {
  return {
    cards: cards.map((c) => ({
      id: c.id,
      slug: c.slug,
      nameAr: c.nameAr,
      bankNameAr: c.bank.nameAr,
      imageUrl: c.imageUrl ?? null,
      annualFee: known(c.annualFee),
      foreignTxFee: known(c.foreignTxFee),
      // Only riyal cashback is tracked as a rate; miles/points cards have none.
      topCashbackRate: isCashbackOnly(c) ? topCashbackRate(c) : null,
      minSalary: known(c.minSalary),
    })),
    offers: activeOffers.map((o) => ({
      id: o.id,
      titleAr: o.titleAr,
      companyNameAr: o.company.nameAr,
      logoUrl: o.company.logoUrl ?? null,
    })),
  };
}

const cardItemOf = (c: CardFingerprint): MarketItem => ({
  kind: "card", id: c.id, slug: c.slug, nameAr: c.nameAr,
  subtitleAr: c.bankNameAr, imageUrl: c.imageUrl, href: `/cards/${c.slug}`,
});
const offerItemOf = (o: OfferFingerprint): MarketItem => ({
  kind: "offer", id: o.id, slug: null, nameAr: o.titleAr,
  subtitleAr: o.companyNameAr, imageUrl: o.logoUrl, href: `/offers/${o.id}`,
});

const FEE_FIELDS = [
  { key: "annual_fee", labelAr: "الرسوم السنوية", unit: "sar", read: (c: CardFingerprint) => c.annualFee },
  { key: "foreign_fee", labelAr: "رسوم المشتريات الدولية", unit: "percent", read: (c: CardFingerprint) => c.foreignTxFee },
] as const;
const OTHER_FIELDS = [
  { key: "top_cashback_rate", labelAr: "أعلى نسبة كاش باك منشورة", unit: "percent", read: (c: CardFingerprint) => c.topCashbackRate },
  { key: "min_salary", labelAr: "الحد الأدنى للراتب", unit: "sar", read: (c: CardFingerprint) => c.minSalary },
] as const;

function fieldChanges(
  before: CardFingerprint,
  after: CardFingerprint,
  fields: typeof FEE_FIELDS | typeof OTHER_FIELDS,
): MarketIndexChangeField[] {
  return fields.flatMap((f) => {
    const a = f.read(before);
    const b = f.read(after);
    return a === b ? [] : [{ key: f.key, labelAr: f.labelAr, unit: f.unit, before: a, after: b }];
  });
}

/** What changed between two baselines, by record id. Names follow the newer baseline. */
export function diffBaselines(previous: MarketIndexBaseline, current: MarketIndexBaseline, previousMonth: string): MarketIndexChanges {
  const prevCards = new Map(previous.cards.map((c) => [c.id, c]));
  const nextCards = new Map(current.cards.map((c) => [c.id, c]));
  const prevOffers = new Set(previous.offers.map((o) => o.id));
  const nextOffers = new Set(current.offers.map((o) => o.id));
  const byName = (a: MarketItem, b: MarketItem) => a.nameAr.localeCompare(b.nameAr, "ar") || a.id - b.id;
  const feeChanges: MarketIndexCardChange[] = [];
  const cardsChanged: MarketIndexCardChange[] = [];
  for (const card of current.cards) {
    const before = prevCards.get(card.id);
    if (!before) continue;
    const fees = fieldChanges(before, card, FEE_FIELDS);
    const other = fieldChanges(before, card, OTHER_FIELDS);
    if (fees.length) feeChanges.push({ item: cardItemOf(card), fields: fees });
    if (other.length) cardsChanged.push({ item: cardItemOf(card), fields: other });
  }
  const byItem = (a: MarketIndexCardChange, b: MarketIndexCardChange) => byName(a.item, b.item);
  return {
    previousMonth,
    previousMonthLabelAr: monthLabelAr(previousMonth),
    cardsAdded: current.cards.filter((c) => !prevCards.has(c.id)).map(cardItemOf).sort(byName),
    cardsRemoved: previous.cards.filter((c) => !nextCards.has(c.id)).map(cardItemOf).sort(byName),
    feeChanges: feeChanges.sort(byItem),
    cardsChanged: cardsChanged.sort(byItem),
    offersStarted: current.offers.filter((o) => !prevOffers.has(o.id)).map(offerItemOf).sort(byName),
    offersEnded: previous.offers.filter((o) => !nextOffers.has(o.id)).map(offerItemOf).sort(byName),
  };
}

const LRI = "\u2066";
const PDI = "\u2069";
const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;
/** Plain-text figure for the shareable summary; Latin figures are isolated so they read correctly in RTL. */
export function figureText(value: number, unit: MarketTile["unit"]): string {
  if (unit === "sar") return `${LRI}${Math.round(value).toLocaleString("en-US")}${PDI} ريال`;
  if (unit === "percent") return `${LRI}${round(value, 3)}%${PDI}`;
  return `${LRI}${value.toLocaleString("en-US")}${PDI}`;
}

const OTHERS_AR = {
  card: ["بطاقة أخرى", "بطاقتان أخريان", "بطاقات أخرى", "بطاقة أخرى"],
  offer: ["عرض آخر", "عرضان آخران", "عروض أخرى", "عرضاً آخر"],
  platform: ["منصة أخرى", "منصتان أخريان", "منصات أخرى", "منصة أخرى"],
} as const;
/** «بطاقة أخرى» / «بطاقتان أخريان» / «3 بطاقات أخرى» / «11 بطاقة أخرى». */
export function othersAr(count: number, kind: MarketItem["kind"]): string {
  const [one, two, few, many] = OTHERS_AR[kind];
  if (count === 1) return one;
  if (count === 2) return two;
  return `${LRI}${count}${PDI} ${count <= 10 ? few : many}`;
}

function summaryLine(tile: MarketTile): string {
  const { value, item, tiedCount } = tile.best;
  const who = item.subtitleAr ? `${item.nameAr} (${item.subtitleAr})` : item.nameAr;
  const ties = tiedCount > 0 ? `، وبالقيمة نفسها ${othersAr(tiedCount, item.kind)}` : "";
  return `${tile.labelAr}: ${figureText(value, tile.unit)} — ${who}${ties}.`;
}

export interface BuildMarketIndexInput {
  month: string;
  cards: CreditCard[];
  activeOffers: Offer[];
  previous: { month: string; baseline: MarketIndexBaseline } | null;
}

export function buildMarketIndex(input: BuildMarketIndexInput): { content: MarketIndexContent; baseline: MarketIndexBaseline } {
  const { month, cards, activeOffers, previous } = input;
  const label = monthLabelAr(month);
  const cashback = cards.filter(isCashbackOnly);
  const cardItem = (c: CreditCard): MarketItem => ({
    kind: "card", id: c.id, slug: c.slug, nameAr: c.nameAr,
    subtitleAr: c.bank.nameAr, imageUrl: c.imageUrl ?? null, href: `/cards/${c.slug}`,
  });
  const observe = (value: number | null, item: MarketItem, updatedAt: Date) => ({ value, item, updatedAt });

  // Net value for the typical profile: cashback cards only, salary must meet a published minimum.
  const typical = marketTile(
    "typical_net_value",
    `أعلى صافي قيمة سنوية بعد الرسوم لإنفاق نموذجي (${figureText(TYPICAL_PROFILE.monthlySpend, "sar")} شهرياً)`,
    "sar", "higher", "",
    cashback.map((c) => {
      const est = estimateCard(toScorable(c), TYPICAL_PROFILE);
      return observe(est.eligible === true ? est.netValue : null, cardItem(c), c.updatedAt);
    }),
  );
  // Negative net values are skipped by the tile rules, so an average would be biased upwards: none is shown.
  const typicalTile = typical ? { ...typical, average: null } : null;
  const cardTiles = [
    typicalTile,
    marketTile("cashback_rate", "أعلى نسبة كاش باك منشورة لفئة إنفاق", "percent", "higher",
      "متوسط أعلى نسبة فئة لكل بطاقة كاش باك",
      cashback.map((c) => observe(topCashbackRate(c), cardItem(c), c.updatedAt))),
    marketTile("no_fee_cashback_rate", "أعلى نسبة كاش باك منشورة لبطاقة بلا رسوم سنوية", "percent", "higher",
      "متوسط أعلى نسبة فئة لبطاقات الكاش باك بلا رسوم سنوية",
      cashback.filter((c) => c.annualFee === 0).map((c) => observe(topCashbackRate(c), cardItem(c), c.updatedAt))),
    marketTile("foreign_fee", "أقل نسبة رسوم مشتريات دولية منشورة", "percent", "lower",
      "متوسط نسب رسوم المشتريات الدولية المعلنة",
      cards.map((c) => observe(c.foreignTxFee, cardItem(c), c.updatedAt))),
  ].filter((t): t is MarketTile => t != null);
  const offerTiles = [
    marketTile("discount_percent", "أعلى نسبة خصم منشورة للعروض النشطة", "percent", "higher",
      "متوسط نسب الخصم المعلنة للعروض النشطة",
      activeOffers.filter((o) => o.discountType === "percent").map((o) => observe(o.discountPercent, {
        kind: "offer", id: o.id, slug: null, nameAr: o.titleAr, subtitleAr: o.company.nameAr,
        imageUrl: o.company.logoUrl ?? null, href: `/offers/${o.id}`,
      }, o.updatedAt))),
  ].filter((t): t is MarketTile => t != null);
  const groups: MarketGroup[] = [
    { key: "cards", labelAr: "البطاقات", tiles: cardTiles },
    { key: "offers", labelAr: "العروض", tiles: offerTiles },
  ];

  let dataUpdatedAt: Date | null = null;
  for (const record of [...cards, ...activeOffers]) {
    const stamp = record.updatedAt;
    if (Number.isFinite(stamp.getTime()) && (!dataUpdatedAt || stamp > dataUpdatedAt)) dataUpdatedAt = stamp;
  }
  const baseline = buildBaseline(cards, activeOffers);
  const spendCategories = ["groceries", "dining", "shopping", "online", "fuel", "travel", "international"] as const;
  const content: MarketIndexContent = {
    month,
    monthLabelAr: label,
    dataUpdatedAt,
    typicalSpending: {
      monthlySalary: TYPICAL_PROFILE.monthlySalary,
      monthlySpend: TYPICAL_PROFILE.monthlySpend,
      lines: spendCategories
        .filter((k) => TYPICAL_PROFILE[k] > 0)
        .map((k) => ({ labelAr: SPEND_CATEGORY_LABELS_AR[k], monthly: TYPICAL_PROFILE[k] })),
    },
    totals: {
      cards: cards.length,
      cashbackCards: cashback.length,
      activeOffers: activeOffers.length,
      banks: new Set(cards.map((c) => c.bankId)).size,
      companies: new Set(activeOffers.map((o) => o.companyId)).size,
    },
    groups,
    summaryLinesAr: groups.flatMap((g) => g.tiles.map(summaryLine)),
    citationAr: `المصدر: مؤشر ريال+، ${label}`,
    changes: previous ? diffBaselines(previous.baseline, baseline, previous.month) : null,
  };
  return { content, baseline };
}
