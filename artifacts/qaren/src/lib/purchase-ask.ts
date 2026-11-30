import { cycleOf, type DailyTx } from "./daily";

/** One purchase as the engine is asked about it: no shop, no date. `g` is the number of its month among the ones asked. */
export interface AskedPurchase {
  id: string;
  amount: number;
  category: DailyTx["cat"];
  paid: number;
  g: number;
}

/**
 * What to ask the engine about a list of purchases (pure: purchase-ask.test.ts). A purchase paid with one
 * of his cards is shown a figure when he holds two or more (with one there is nothing to compare it with); a purchase
 * paid from his account (mada, which returns nothing) with one card or more (30 Nov 2026: his statement's purchases).
 *
 * A card's monthly cap is counted once in a month (api-server/src/lib/purchase-value.ts), so the purchases go the
 * oldest first, each with the number of its month (his own months, from his start day), and a month is kept whole
 * in one request where it fits. For the same reason a purchase really paid with his one card is asked about beside
 * the ones from his account, though it is shown nothing (`quiet`): it used some of that card's cap.
 */
const PER_ASK = 400;
const MOST_ASKS = 6;
export function askFor(txs: DailyTx[], ids: number[], startDay: number): { parts: AskedPurchase[][]; quiet: Set<string> } {
  const mine = (t: DailyTx) => t.cardId != null && ids.includes(t.cardId);
  const shown = (t: DailyTx) => t.amount > 0 && (t.debit ? ids.length >= 1 : ids.length >= 2 && mine(t));
  const quiet = new Set<string>();
  let list = txs.filter(shown);
  if (ids.length === 1 && list.length > 0) {
    const used = txs.filter((t) => t.amount > 0 && !t.debit && mine(t));
    for (const t of used) quiet.add(t.id);
    list = [...list, ...used];
  }
  list.sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : x.id < y.id ? -1 : 1));
  const startOf = (t: DailyTx) => cycleOf(t.at.slice(0, 10), startDay).start;
  const starts = [...new Set(list.map(startOf))].sort();
  const months = starts.map((start, g) => list.filter((t) => startOf(t) === start).map((t) => ({ id: t.id, amount: t.amount, category: t.cat, paid: t.debit ? 0 : (t.cardId as number), g })));
  // Whole months to a request; a month too long for one is cut (its later part then starts the cap again: a month of
  // more than four hundred purchases).
  const parts: AskedPurchase[][] = [];
  for (const month of months) {
    for (let at = 0; at < month.length; at += PER_ASK) {
      const piece = month.slice(at, at + PER_ASK);
      const last = parts[parts.length - 1];
      if (last && last.length + piece.length <= PER_ASK) last.push(...piece);
      else parts.push([...piece]);
    }
  }
  return { parts: parts.slice(0, MOST_ASKS), quiet };
}
