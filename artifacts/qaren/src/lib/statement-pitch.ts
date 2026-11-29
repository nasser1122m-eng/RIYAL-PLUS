import { alternativesOf, fromReady, matchCommitment, readyList, type Commitment } from "./commitments";
import type { HoldingsReply } from "./my-wallet";
import type { Recurring } from "./statement";

/**
 * After his statement is read: what the same spending would have brought back, and the subscription beside it
 * (the owner, 29 Nov 2026: «after he reads it we put something to sell… you have spent 7000, you could have saved 600
 * monthly and 7200 yearly, without changing your life style, sub for 15 riyals»).
 *
 * No figure here is ours to choose. What comes back on cards is the wallet engine's own answer for his spending
 * (/api/advisor/holdings, the answer «بطاقاتي» shows), asked for money back only, after the cards' yearly fees. What
 * his subscriptions could cost less is «التزاماتي»'s own answer, and only for a payment that is a company's published
 * plan at its published price. A statement the engine finds nothing for gets no figure and no offer.
 */

/** Riyals a month for the subscription: the owner's figure. One place, so a new price is one change. */
export const PLUS_PRICE = 15;

export interface CardsBack {
  /** Riyals a year, after the cards' fees; never rounded up. */
  yearly: number;
  monthly: number;
  /** He holds cards: the figure is what the suggested wallet returns over what his own return on this spending. */
  over: boolean;
}

/** What the suggested wallet returns on his spending: over his own cards when he holds some, from nothing when he holds none. */
export function cardsBack(reply: Pick<HoldingsReply, "suggested"> | null | undefined, held: number): CardsBack | null {
  const s = reply?.suggested;
  if (!s) return null;
  const yearly = Math.floor(held > 0 ? (s.gap ?? 0) : s.net);
  const monthly = Math.floor(yearly / 12);
  return monthly >= 1 ? { yearly, monthly, over: held > 0 } : null;
}

export interface BillsBack {
  yearly: number;
  count: number;
}

/**
 * What he would keep a year on the payments that repeat. Only a payment that carries a company's name and is, to
 * the half riyal, one of that company's published plans counts: anything looser would be a guess at what he
 * subscribes to. The saving is the first way down «التزاماتي» knows for that plan (the yearly price, a cheaper plan
 * with the same product, the plan under it), which is why the page says «لغاية».
 */
export function billsBack(recurring: Recurring[], today: string): BillsBack {
  const ready = readyList().filter((p) => !p.from);
  const found: Commitment[] = [];
  for (const r of recurring) {
    if (r.person || r.varies || r.every !== "month") continue;
    const plans = ready.filter((p) => Math.abs(p.price - r.amount) <= 0.5).map(fromReady);
    const hit = matchCommitment(plans, r.name, r.amount) ?? (r.label ? matchCommitment(plans, r.label, r.amount) : null);
    // One payment, one plan; a second payment to the same plan is another line of his, and counts again.
    if (hit) found.push({ ...hit, id: `${hit.id}-${found.length}` });
  }
  let yearly = 0;
  let count = 0;
  for (const c of found) {
    const best = alternativesOf(c, found, today).find((a) => a.yearly != null && a.yearly >= 1);
    if (!best) continue;
    yearly += best.yearly as number;
    count++;
  }
  return { yearly: Math.floor(yearly), count };
}

/**
 * The offer is made only where it pays him: what comes back each month is at least twice what the subscription
 * costs. Under that, he is shown the figure and asked for nothing.
 */
export const worthOffering = (monthlyBack: number): boolean => monthlyBack >= PLUS_PRICE * 2;
