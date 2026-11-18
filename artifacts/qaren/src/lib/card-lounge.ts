import type { CreditCard } from "@workspace/api-client-react";
import { COUNT, countAr } from "./names";

type LoungeFacts = Pick<CreditCard, "loungeAccess" | "loungeVisitsPerYear"> & Partial<Pick<CreditCard, "benefitsAr" | "travelBenefitsAr">>;

/**
 * True only when the bank itself says the lounge access is unlimited. A null visit count means the bank
 * did not publish a number, which is not the same as unlimited — so the word has to appear in the card's
 * published benefits («دخول غير محدود…») before the site claims it.
 */
export function loungeUnlimited(card: LoungeFacts): boolean {
  if (!card.loungeAccess || card.loungeVisitsPerYear !== null) return false;
  return [...(card.benefitsAr ?? []), ...(card.travelBenefitsAr ?? [])].some((t) => /غير محدود/.test(t));
}

/** «غير محدود» / «12 زيارة / سنة» / «متاح — العدد غير معلن» / «غير متاح». */
export function loungeText(card: LoungeFacts): string {
  if (!card.loungeAccess) return "غير متاح";
  if (loungeUnlimited(card)) return "غير محدود";
  if (card.loungeVisitsPerYear === null) return "متاح — العدد غير معلن";
  return `${countAr(card.loungeVisitsPerYear, COUNT.visit)} بالسنة`;
}
