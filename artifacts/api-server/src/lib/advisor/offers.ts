/**
 * «عروض على بطاقاتك» — the offers a bank publishes for the cards a visitor holds.
 *
 * Only what is in data/official-offers.ts: offers read from the bank's own pages, each confirmed by its own
 * terms page, with the day they were read. An offer whose last day has passed is not shown, so a snapshot
 * that grows old loses offers instead of showing expired ones. Banks we have not read are named as such.
 */
import { OFFICIAL_OFFERS, OFFICIAL_OFFER_SOURCES, type OfficialOffer } from "../../data/official-offers";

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
    if (cardIds.length > 0) offers.push({ ...o, cardIds });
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
