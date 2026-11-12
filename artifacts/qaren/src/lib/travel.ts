import { loungeUnlimited } from "./card-lounge";
import type {
  CardRecommendation,
  Company,
  CreditCard,
  Offer,
  OfferCategory,
  SpendingProfile,
} from "@workspace/api-client-react";
import { SALARY_QUESTIONS } from "./features";
import { SALARY_NOT_ASKED } from "./spending";

/**
 * «جاهز للسفر» — pure helpers for the travel hub. Everything here is simple
 * arithmetic on stored card facts; the recommendation itself comes from the
 * server scoring engine, never from this file.
 */

export type Trip = {
  /** Spend outside the Kingdom per trip, in SAR. */
  abroadSpend: number;
  tripsPerYear: number;
  /** Flights and hotels booked in a year (travel category spend), in SAR. */
  flightsHotelsPerYear: number;
  monthlySalary: number;
  usesLounges: boolean;
  collectsMiles: boolean;
};

export const DEFAULT_TRIP: Trip = {
  abroadSpend: 8000,
  tripsPerYear: 2,
  flightsHotelsPerYear: 6000,
  monthlySalary: 15000,
  usesLounges: false,
  collectsMiles: false,
};

export const TRAVEL_OFFER_CATEGORIES: readonly OfferCategory[] = ["flights", "hotels", "travel"];

export function isTravelCategory(category: OfferCategory): boolean {
  return TRAVEL_OFFER_CATEGORIES.includes(category);
}

/**
 * The engine thinks in monthly spend per category. A trip pattern maps onto two
 * of them: foreign spend → «international» (which also carries the FX charge in
 * the engine), flights and hotels → «travel». Everything else is zero so the
 * ranking reflects travel alone.
 */
export function tripToProfile(trip: Trip): SpendingProfile {
  const international = Math.round((trip.abroadSpend * trip.tripsPerYear) / 12);
  const travel = Math.round(trip.flightsHotelsPerYear / 12);
  return {
    monthlySalary: SALARY_QUESTIONS ? trip.monthlySalary : SALARY_NOT_ASKED,
    monthlySpend: international + travel,
    dining: 0,
    travel,
    groceries: 0,
    fuel: 0,
    online: 0,
    shopping: 0,
    international,
  };
}

/** FX cost of one trip in SAR, or null when the card has not published a fee. */
export function fxCostPerTrip(card: Pick<CreditCard, "foreignTxFee">, abroadSpend: number): number | null {
  if (card.foreignTxFee === null || card.foreignTxFee === undefined) return null;
  return Math.round((abroadSpend * card.foreignTxFee) / 100);
}

export type FxRanked = { card: CreditCard; perTrip: number; perYear: number };

/** Cards ranked by the FX cost of the entered trip; unknown fees are excluded. */
export function rankByFxCost(cards: CreditCard[], trip: Pick<Trip, "abroadSpend" | "tripsPerYear">): {
  ranked: FxRanked[];
  unknown: CreditCard[];
} {
  const ranked: FxRanked[] = [];
  const unknown: CreditCard[] = [];
  for (const card of cards) {
    const perTrip = fxCostPerTrip(card, trip.abroadSpend);
    if (perTrip === null) unknown.push(card);
    else ranked.push({ card, perTrip, perYear: perTrip * trip.tripsPerYear });
  }
  ranked.sort(
    (a, b) =>
      a.perTrip - b.perTrip ||
      (a.card.annualFee ?? Number.POSITIVE_INFINITY) - (b.card.annualFee ?? Number.POSITIVE_INFINITY) ||
      a.card.nameAr.localeCompare(b.card.nameAr, "ar"),
  );
  return { ranked, unknown };
}

/** Lounge cards: unlimited access first, then by visits, then by annual fee. */
export function loungeCards(cards: CreditCard[]): CreditCard[] {
  // Unlimited (as published) first; a card whose visit count the bank did not state sorts after any known count.
  const visits = (card: CreditCard) =>
    loungeUnlimited(card) ? Number.POSITIVE_INFINITY : card.loungeVisitsPerYear === null ? -1 : card.loungeVisitsPerYear;
  return cards
    .filter((card) => card.loungeAccess)
    .sort(
      (a, b) =>
        visits(b) - visits(a) ||
        (a.annualFee ?? Number.POSITIVE_INFINITY) - (b.annualFee ?? Number.POSITIVE_INFINITY),
    );
}

export type TripVerdict = {
  /** The card we put on the boarding pass (null when nothing can be ranked). */
  best: CardRecommendation | null;
  runnersUp: CardRecommendation[];
  /** True when «أستخدم صالات المطارات» moved a lower-ranked lounge card to the top. */
  loungePreferred: boolean;
  /** True when the lounge preference could not be honoured. */
  loungeUnavailable: boolean;
};

/**
 * Split the engine's ranked results into the boarding pass and two runners-up.
 * Miles cards are excluded here (they are shown as a facts-only group sourced
 * from the catalogue, so a short result list can never hide them). The engine
 * order is preserved; the only adjustment is the visitor's own lounge
 * preference, and even that is reported back.
 */
export function splitVerdict(results: CardRecommendation[], usesLounges: boolean): TripVerdict {
  const cash = results.filter((r) => !r.card.milesProgram && r.netValue !== null);
  let bestIndex = cash.length ? 0 : -1;
  let loungePreferred = false;
  let loungeUnavailable = false;
  if (usesLounges && cash.length) {
    const idx = cash.findIndex((r) => r.card.loungeAccess);
    if (idx === -1) loungeUnavailable = true;
    else if (idx > 0) {
      bestIndex = idx;
      loungePreferred = true;
    }
  }
  const best = bestIndex >= 0 ? cash[bestIndex] : null;
  const runnersUp = cash.filter((_, i) => i !== bestIndex).slice(0, 2);
  return { best, runnersUp, loungePreferred, loungeUnavailable };
}

export function travelOffers(offers: Offer[], onlyIds?: Set<number>): Offer[] {
  return offers.filter(
    (offer) => isTravelCategory(offer.category) && (onlyIds ? onlyIds.has(offer.id) : true),
  );
}

export function travelPartners(companies: Company[]): Company[] {
  return companies
    .filter((company) => isTravelCategory(company.category))
    .sort((a, b) => b.offersCount - a.offersCount || a.nameAr.localeCompare(b.nameAr, "ar"));
}

/** Latest «آخر تحديث» among the cards actually shown on the page. */
export function latestUpdate(cards: Pick<CreditCard, "updatedAt">[]): string | null {
  let latest: string | null = null;
  for (const card of cards) {
    if (!latest || card.updatedAt > latest) latest = card.updatedAt;
  }
  return latest;
}
