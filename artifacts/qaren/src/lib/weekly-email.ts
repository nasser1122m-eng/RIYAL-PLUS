/** Fired after a card is saved to «بطاقاتي», so the one-time weekly-email invitation can appear. */
export const CARD_SAVED_EVENT = "rp:card-saved";

export function notifyCardSaved(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CARD_SAVED_EVENT));
}
