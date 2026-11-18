/**
 * «عروض على بطاقاتك» — the offers a bank publishes for the cards a visitor holds.
 *
 * Only what is in data/official-offers.ts: offers read from the bank's own pages, each confirmed by its own
 * terms page, with the day they were read. An offer whose last day has passed is not shown, so a snapshot
 * that grows old loses offers instead of showing expired ones. Banks we have not read are named as such.
 */
import { OFFICIAL_OFFERS, OFFICIAL_OFFER_SOURCES, type OfficialOffer } from "../../data/official-offers";
import { withOwnPicture } from "../offer-pictures";

export interface OfferCard {
  id: number;
  bankSlug: string;
  bankNameAr: string;
  network: string | null;
  /** Personal credit or charge card: the kind the banks' card offers are written for. */
  credit: boolean;
}

export interface WalletOffer extends OfficialOffer {
  /** The held cards the offer can be used with. */
  cardIds: number[];
}

export interface WalletOffers {
  offers: WalletOffer[];
  /** The banks of the held cards whose offers page we read, with the day it was read. */
  sources: { bankSlug: string; titleAr: string; url: string; checkedAt: string; count: number }[];
  /** Banks of the held cards whose offers we have not read yet. */
  uncoveredBanksAr: string[];
}

const CATEGORY_ORDER: OfficialOffer["category"][] = ["travel", "dine", "shop", "health", "fun", "life"];

/** Today's date in Riyadh, YYYY-MM-DD. */
export const riyadhDay = (now: Date): string => new Date(now.getTime() + 3 * 3600_000).toISOString().slice(0, 10);

const eligible = (o: OfficialOffer, c: OfferCard): boolean => c.credit && c.bankSlug === o.bankSlug && (o.network == null || c.network === o.network);

export function offersForWallet(held: OfferCard[], now: Date, all: OfficialOffer[] = OFFICIAL_OFFERS): WalletOffers {
  const today = riyadhDay(now);
  const offers: WalletOffer[] = [];
  for (const o of all) {
    if (o.endsAt < today) continue;
    const cardIds = held.filter((c) => eligible(o, c)).map((c) => c.id);
    // The picture is our own copy of the bank's (lib/offer-pictures.ts), or none.
    if (cardIds.length > 0) offers.push({ ...withOwnPicture(o), cardIds });
  }
  // Biggest stated discount first inside each kind; offers with no percentage after them.
  offers.sort(
    (a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || (b.pct ?? -1) - (a.pct ?? -1) || a.merchantAr.localeCompare(b.merchantAr, "ar"),
  );
  const read = new Set<string>(OFFICIAL_OFFER_SOURCES.map((s) => s.bankSlug));
  const banks = new Map(held.map((c) => [c.bankSlug, c.bankNameAr]));
  return {
    offers,
    sources: OFFICIAL_OFFER_SOURCES.filter((s) => banks.has(s.bankSlug)).map((s) => ({
      bankSlug: s.bankSlug,
      titleAr: s.titleAr,
      url: s.url,
      checkedAt: s.checkedAt,
      count: offers.filter((o) => o.bankSlug === s.bankSlug).length,
    })),
    uncoveredBanksAr: [...banks].filter(([slug]) => !read.has(slug)).map(([, name]) => name),
  };
}

/** Every live offer, for the public offers page: the banks' offers that have not ended, soonest last day first. */
export interface PublicOffers {
  offers: OfficialOffer[];
  /** One line per bank read: its name on the site, its offers page, the day it was read, and its live offers. */
  sources: { bankSlug: string; bankNameAr: string; titleAr: string; url: string; checkedAt: string; count: number }[];
}

/**
 * Copy release (19 Nov 2026): the home offers box says «خصومات من N جهة، حسب شروط البنك». A count of the live offers
 * and the banks they come from, so the home doesn't fetch every offer for one number.
 */
export function liveOffersSummary(now: Date, all: OfficialOffer[] = OFFICIAL_OFFERS): { offers: number; banks: number } {
  const today = riyadhDay(now);
  const live = all.filter((o) => o.endsAt >= today);
  return { offers: live.length, banks: new Set(live.map((o) => o.bankSlug)).size };
}

export function liveOffers(bankNames: Map<string, string>, now: Date, all: OfficialOffer[] = OFFICIAL_OFFERS): PublicOffers {
  const today = riyadhDay(now);
  const offers = all
    .filter((o) => o.endsAt >= today)
    .map(withOwnPicture)
    .sort((a, b) => a.endsAt.localeCompare(b.endsAt) || (b.pct ?? -1) - (a.pct ?? -1) || a.merchantAr.localeCompare(b.merchantAr, "ar"));
  return {
    offers,
    sources: OFFICIAL_OFFER_SOURCES.map((s) => ({
      bankSlug: s.bankSlug,
      // A bank the catalogue has no card of keeps the name its offers page gives.
      bankNameAr: bankNames.get(s.bankSlug) ?? s.titleAr.replace(/^صفحة (جميع )?عروض (بطاقات )?/, ""),
      titleAr: s.titleAr,
      url: s.url,
      checkedAt: s.checkedAt,
      count: offers.filter((o) => o.bankSlug === s.bankSlug).length,
    })).filter((s) => s.count > 0),
  };
}

/** A card as the offers page shows it in «أفضل البطاقات للخصومات». */
export interface OfferCardFace extends OfferCard {
  slug: string;
  nameAr: string;
  imageUrl: string | null;
  cardArtColor: string | null;
  tier: string | null;
  annualFee: number | null;
  /** For the card's drawn face when it has no picture. */
  bank: { shortNameAr: string | null; logoUrl: string | null; brandColor: string | null };
}

export interface BestOfferCard extends OfferCardFace {
  /** Live offers the card can be used with, today. */
  count: number;
  /** The biggest stated percentage among them, or null when none states one. */
  topPct: number | null;
}

const feeOf = (c: OfferCardFace): number => c.annualFee ?? Number.POSITIVE_INFINITY;

/**
 * 18 Nov 2026 (Nasser: «صفحة العروض… لما حد يدخل عليها يطلع وش أفضل بطاقة تعطيه خصم»): the cards with the most live
 * offers. One card per bank, because a bank's offers mostly cover all its credit cards: the one with the most, and of
 * those the lowest annual fee. Banks by that count, then by the biggest percentage. The page states this rule.
 */
export function bestOfferCards(cards: OfferCardFace[], offers: OfficialOffer[], n = 3): BestOfferCard[] {
  const best = new Map<string, BestOfferCard>();
  for (const c of cards) {
    if (!c.credit || !c.bankSlug) continue;
    const mine = offers.filter((o) => eligible(o, c));
    if (mine.length === 0) continue;
    const pcts = mine.map((o) => o.pct).filter((p): p is number => p != null);
    const row: BestOfferCard = { ...c, count: mine.length, topPct: pcts.length ? Math.max(...pcts) : null };
    const cur = best.get(c.bankSlug);
    if (!cur || row.count > cur.count || (row.count === cur.count && feeOf(row) < feeOf(cur))) best.set(c.bankSlug, row);
  }
  return [...best.values()].sort((a, b) => b.count - a.count || (b.topPct ?? -1) - (a.topPct ?? -1)).slice(0, n);
}
