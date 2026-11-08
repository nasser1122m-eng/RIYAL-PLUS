import type { Offer } from "@workspace/api-client-react";

/**
 * «وش بطاقتك؟» — the visitor's answer on the offers page, kept on the device (no account needed).
 * Either «ما عندي بطاقة» or a bank, optionally narrowed to one card of that bank.
 */
export type MyBankAnswer =
  | { none: true; at: string; bankId?: undefined; bankSlug?: undefined; cardId?: undefined }
  | { bankId: number; bankSlug: string; cardId?: number; at: string; none?: undefined };

const KEY = "rp.myBank.v1";

export function validMyBankAnswer(value: unknown): value is MyBankAnswer {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  if (typeof v.at !== "string" || !Number.isFinite(Date.parse(v.at))) return false;
  if (v.none === true) return true;
  const id = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n > 0;
  return id(v.bankId) && typeof v.bankSlug === "string" && v.bankSlug.length > 0 && (v.cardId == null || id(v.cardId));
}

function read(): MyBankAnswer | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) || "null");
    return validMyBankAnswer(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

let state: MyBankAnswer | null = typeof window === "undefined" ? null : read();
const listeners = new Set<() => void>();
function emit() {
  listeners.forEach((fn) => fn());
}

/** `useSyncExternalStore`-shaped store; the snapshot is the answer itself (null when unanswered). */
export const myBankStore = {
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  getSnapshot: (): MyBankAnswer | null => state,
  set(next: MyBankAnswer | null) {
    state = next;
    try {
      if (next) localStorage.setItem(KEY, JSON.stringify(next));
      else localStorage.removeItem(KEY);
    } catch {
      // Private mode or a full store: the answer still holds for this page view.
    }
    emit();
  },
};

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY || e.key === null) {
      state = read();
      emit();
    }
  });
}

/* ------------------------------------------------------------------ */
/* «على بطاقتك» — the one matching rule the page, the rows and the sheet share */
/* ------------------------------------------------------------------ */

export interface MyCardContext {
  /** Ids returned by `/api/me/offers` for a signed-in visitor (empty for everyone else). */
  myOfferIds: ReadonlySet<number>;
  /** The chosen bank (also the bank of the chosen card). */
  bankId: number | null;
  /** The chosen card, when the visitor named one. */
  cardId: number | null;
}

type OfferBinding = Pick<Offer, "bankId" | "eligibleCards">;

/** True when the offer is tied to a bank or to named cards (as opposed to «جميع العملاء»). */
export function offerIsBound(offer: OfferBinding): boolean {
  return offer.bankId != null || offer.eligibleCards.length > 0;
}

/** The bank an offer is tied to: its own bank, or the one bank every named card belongs to. Null when open or mixed. */
export function offerBankId(offer: OfferBinding): number | null {
  if (offer.bankId != null) return offer.bankId;
  const first = offer.eligibleCards[0];
  if (!first) return null;
  return offer.eligibleCards.every((c) => c.bankId === first.bankId) ? first.bankId : null;
}

/**
 * On the visitor's card when: the account says so (my-offers), or the offer is bank-wide for the
 * chosen bank (no card chosen), or it names the chosen card, or (card chosen) it is bank-wide for
 * that card's bank. Offers open to everyone are not claimed as «على بطاقتك».
 */
export function offerOnMyCard(offer: Pick<Offer, "id" | "bankId" | "eligibleCards">, ctx: MyCardContext): boolean {
  if (ctx.myOfferIds.has(offer.id)) return true;
  if (ctx.cardId != null) {
    if (offer.eligibleCards.some((c) => c.id === ctx.cardId)) return true;
    return offer.eligibleCards.length === 0 && offer.bankId != null && offer.bankId === ctx.bankId;
  }
  if (ctx.bankId != null) return offer.bankId === ctx.bankId;
  return false;
}

/** How many of the loaded offers a given card opens: named on it, or bank-wide for its bank. */
export function countOffersForCard(offers: readonly Pick<Offer, "bankId" | "eligibleCards">[], card: { id: number; bankId: number }): number {
  let n = 0;
  for (const o of offers) {
    if (o.eligibleCards.some((c) => c.id === card.id) || (o.eligibleCards.length === 0 && o.bankId === card.bankId)) n++;
  }
  return n;
}

/** Ending within a week (server-computed Riyadh days). */
function endingSoon(o: Pick<Offer, "daysLeft">): boolean {
  return o.daysLeft != null && o.daysLeft >= 0 && o.daysLeft <= 7;
}

/**
 * The honest default order: on your card first, then the ones ending within a week (soonest first),
 * then the newest. Nothing else — no views, no payments.
 */
export function honestOrder<T extends Pick<Offer, "daysLeft" | "createdAt">>(offers: readonly T[], onMine: (o: T) => boolean): T[] {
  return [...offers].sort((a, b) => {
    const mine = Number(onMine(b)) - Number(onMine(a));
    if (mine) return mine;
    const soonA = endingSoon(a);
    const soonB = endingSoon(b);
    if (soonA !== soonB) return soonA ? -1 : 1;
    if (soonA && soonB && a.daysLeft !== b.daysLeft) return (a.daysLeft ?? 0) - (b.daysLeft ?? 0);
    return b.createdAt.localeCompare(a.createdAt);
  });
}
