import { riyadhDay, type WalletOffer } from "./advisor/offers";

/**
 * Alerts for the banks' offers on the cards a member holds (28 Nov 2026, the owner: «ليش ما يجيب تنبيهات العروض اللي
 * على البطاقة، اللي توها نازلة إلى خمس أيام»).
 *
 * The alerts used to read the old offers section (switched off) against the old «بطاقاتي» list, so a member with a
 * wallet never had one. They now read the banks' own offers (data/official-offers.ts) against the cards in his wallet.
 *
 * Two kinds, both for five days:
 *  - «عرض جديد على بطاقتك»: the offer first appeared in our list in the last five days. The banks' pages give no
 *    day an offer began, so the server keeps the day it first saw each offer (lib/offer-first-seen.ts). The offers that
 *    are there the first time the table is filled are the starting point: none of them counts as new.
 *  - «عرض على بطاقتك ينتهي»: its last day, which the bank does give, is within five days.
 */
export const ALERT_DAYS = 5;
const MAX_EACH = 10;
const DAY_MS = 86_400_000;

export interface OfferAlert {
  id: string;
  type: "new_offer_on_card" | "offer_expiring";
  titleAr: string;
  bodyAr: string;
  href: string;
  createdAt: Date;
}

const dayStart = (day: string): number => Date.parse(`${day}T00:00:00Z`);
/** Whole days from today (Riyadh) to the offer's last day; 0 is today. */
export const daysToEnd = (endsAt: string, now: Date): number => Math.round((dayStart(endsAt) - dayStart(riyadhDay(now))) / DAY_MS);

function endsAr(left: number): string {
  if (left <= 0) return "ينتهي اليوم";
  if (left === 1) return "ينتهي بكرة";
  if (left === 2) return "ينتهي بعد يومين";
  return `ينتهي بعد ${left} أيام`;
}

/**
 * The alerts for one member. `offers` are the live offers on his cards; `firstSeen` holds, for an offer that came
 * after the starting point, the moment the server first saw it. Pure: no database, no clock of its own.
 */
export function offerAlerts(offers: WalletOffer[], firstSeen: Map<string, Date>, now: Date): OfferAlert[] {
  const fresh: OfferAlert[] = [];
  const ending: OfferAlert[] = [];
  for (const o of offers) {
    const left = daysToEnd(o.endsAt, now);
    if (left < 0) continue;
    const seen = firstSeen.get(o.id);
    if (seen && now.getTime() - seen.getTime() <= ALERT_DAYS * DAY_MS && now.getTime() >= seen.getTime()) {
      fresh.push({ id: `bank-new-${o.id}`, type: "new_offer_on_card", titleAr: `عرض جديد على بطاقتك: ${o.merchantAr}`, bodyAr: `${o.titleAr}، ${endsAr(left)}.`, href: "/offers", createdAt: seen });
    } else if (left <= ALERT_DAYS) {
      ending.push({ id: `bank-ending-${o.id}`, type: "offer_expiring", titleAr: `عرض على بطاقتك ${endsAr(left)}: ${o.merchantAr}`, bodyAr: `${o.titleAr}.`, href: "/offers", createdAt: now });
    }
  }
  fresh.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  ending.sort((a, b) => a.titleAr.localeCompare(b.titleAr, "ar"));
  return [...fresh.slice(0, MAX_EACH), ...ending.slice(0, MAX_EACH)];
}
