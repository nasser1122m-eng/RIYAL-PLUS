/**
 * «المتاجر», one number per store (Innovation Scout's brief C2 and C3, 19 Nov 2026). The big number is always one the
 * visitor can get: his own best card's, when this browser holds his cards; otherwise the most any card returns there,
 * with the card's bank named beside it. Riyals per 100, never %, with «≈» when points or miles are counted in riyals.
 * Everything else is one small line. Example Riyal+ points never join the number (Design, 17 Nov 2026).
 */
import { BANK_SHORT_AR, cardShortName } from "./card-names";

/** A card's row at a store as the list sends it (GET /api/stores). */
export interface StoreCardFace {
  nameAr: string;
  slug: string;
  bankSlug: string;
  bankNameAr: string;
  /** The bank has an offer at this store for this card. */
  offer: boolean;
  /** Its reward is points or miles, counted in riyals. */
  approx: boolean;
}

export interface StoreForOrder {
  slug: string;
  offerCount: number;
  /** The most a card returns per 100 riyals there (the bank's offer + the card's reward). */
  bestPer100: number | null;
  best?: StoreCardFace | null;
  points: { rate: number; example: boolean } | null;
  /** With his cards: his best card there. */
  mine?: (StoreCardFace & { per100: number | null; known: boolean }) | null;
}

/** Real Riyal+ points count as money back; example rates («مثال») never do. */
const realPoints = (p: StoreForOrder["points"]): number => (p && !p.example ? p.rate : 0);
export const bestTotal = (s: StoreForOrder): number | null => (s.bestPer100 == null ? null : s.bestPer100 + realPoints(s.points));
export const mineTotal = (s: StoreForOrder): number | null => (s.mine?.per100 == null ? null : s.mine.per100 + realPoints(s.points));

/** One decimal at most, and only when there is one (decision 6): «21.3», «12», «0.2». */
export const per100Ar = (n: number): string => (Math.round(n * 10) / 10).toLocaleString("en-US", { maximumFractionDigits: 1 });

/** A card's bank, short: «الأول», «الراجحي». */
const bankShort = (c: Pick<StoreCardFace, "bankSlug" | "bankNameAr">): string => BANK_SHORT_AR[c.bankSlug] ?? c.bankNameAr;

export interface StoreFace {
  /** «يرجع لك» or «يرجع لك حتى». */
  lead: string;
  /** «21.3 ريال», «≈ 0.4 ريال». */
  figure: string;
  /** «من كل 100، ببطاقتك الراجحي بلاتينيوم» or «من كل 100، ببطاقة الأول». */
  card: string;
  /** The one small line, or null: «أعلى شي هنا: …» or «وش معك؟ شوف رقمك». */
  hint: string | null;
}

/**
 * The store's one number, by the brief's three cases:
 * 1. his card has a bank offer here: his number, and no small line;
 * 2. his cards, no bank offer on them here: his number, and the most any card returns here when that is more;
 * 3. no cards on this browser: the most any card returns here, its bank named, and «وش معك؟ شوف رقمك».
 */
export function storeFace(s: StoreForOrder, withWallet: boolean): StoreFace | null {
  const best = bestTotal(s);
  const mine = mineTotal(s);
  if (withWallet && mine != null && s.mine) {
    const higher = best != null && s.best && best - mine >= 0.05 ? best : null;
    return {
      lead: "يرجع لك",
      figure: `${s.mine.approx ? "≈ " : ""}${per100Ar(mine)} ريال`,
      card: `من كل 100، ببطاقتك ${cardShortName(s.mine.nameAr, s.mine.bankSlug)}`,
      hint: !s.mine.offer && higher != null && s.best ? `أعلى شي هنا: ${per100Ar(higher)} ريال ببطاقة ${bankShort(s.best)}` : null,
    };
  }
  if (best == null || !s.best) return null;
  return {
    lead: "يرجع لك حتى",
    figure: `${s.best.approx ? "≈ " : ""}${per100Ar(best)} ريال`,
    card: `من كل 100، ببطاقة ${bankShort(s.best)}`,
    hint: withWallet ? null : "وش معك؟ شوف رقمك",
  };
}

/**
 * The order of the list (brief C3):
 * - with his cards: the stores where one of his cards has a bank offer first, highest first; then the rest by what his
 *   best card returns. When his cards return the same everywhere, no order is claimed (`same`): the stores with any
 *   bank offer come first, then the rest by the most any card returns.
 * - without: the stores with a bank offer first (Head of Product, 17 Nov 2026), then by the most any card returns.
 */
export function orderStores<T extends StoreForOrder>(stores: readonly T[], withWallet: boolean): { list: T[]; same: boolean } {
  const byBest = (a: T, b: T) => (bestTotal(b) ?? -1) - (bestTotal(a) ?? -1) || b.offerCount - a.offerCount || a.slug.localeCompare(b.slug);
  const offersFirst = (a: T, b: T) => Number(b.offerCount > 0) - Number(a.offerCount > 0) || byBest(a, b);
  if (!withWallet) return { list: [...stores].sort(offersFirst), same: false };
  const his = stores.map(mineTotal).filter((x): x is number => x != null);
  const same = his.length > 1 && his.every((x) => Math.abs(x - his[0]!) < 0.05);
  if (same) return { list: [...stores].sort(offersFirst), same: true };
  const hisOffer = (s: T) => Number(Boolean(s.mine?.offer));
  return {
    list: [...stores].sort((a, b) => hisOffer(b) - hisOffer(a) || (mineTotal(b) ?? -1) - (mineTotal(a) ?? -1) || byBest(a, b)),
    same: false,
  };
}
