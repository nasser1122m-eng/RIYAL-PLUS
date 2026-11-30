/**
 * One purchase valued on his own cards: what the card he paid with returned, what the best of his cards would have
 * returned, and the difference («الريال الضائع», src/routes/purchase-values.ts). Pure: faces in, a verdict out.
 */

export interface PurchaseFace {
  cardId: number;
  /** Riyals back on this purchase; null when the card's reward has no stated riyal value (or its foreign fee is unknown). */
  sar: number | null;
  /** The figure counts points or miles in riyals («≈»). */
  approx: boolean;
}

export interface PurchaseValue {
  id: string;
  paid: PurchaseFace | null;
  /** The best of his cards on this purchase. The card he paid with, when nothing beats it. */
  best: PurchaseFace | null;
  /** best − paid, never below zero; null when either has no figure. */
  lostSar: number | null;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * A card that returns nothing: his account's own card (mada). 30 Nov 2026 (the owner: his statement's purchases in
 * «صرفي», with the loss on each): a purchase paid from the account has a lost riyal too, and it is the whole of
 * what the best of his cards would have returned. It is asked for with `paid: 0`, and is no card of the catalogue.
 */
export const NO_RETURN: PurchaseFace = { cardId: 0, sar: 0, approx: false };
/**
 * The same card abroad. A purchase in another country's money costs him a fee on his account's card too, and what
 * his bank takes for it is nowhere in our data: so what the purchase really came to on that card has no figure, and
 * neither has a lost riyal on it. (His cards' figures abroad are what they return less their own published fee:
 * set against a nought that is no nought, they would say «nothing lost» of a purchase that may well have lost.)
 */
export const NO_FIGURE: PurchaseFace = { cardId: 0, sar: null, approx: false };

/**
 * `faces` are his cards on this purchase (the ones the calculator can read); `paidId` is one of them, or 0 for his
 * account's own card; `abroad` says the purchase was in another country's money.
 */
export function valueFaces(id: string, faces: PurchaseFace[], paidId: number, abroad = false): PurchaseValue {
  const paid = paidId === 0 ? (abroad ? NO_FIGURE : NO_RETURN) : (faces.find((f) => f.cardId === paidId) ?? null);
  const known = faces.filter((f) => f.sar != null).sort((a, b) => (b.sar ?? 0) - (a.sar ?? 0));
  // A tie goes to the card he paid with: it was as good as any. (Abroad a card's fee may leave it under nothing.)
  const top = known[0] ?? null;
  const best = top && paid && paid.sar != null && paid.sar >= (top.sar ?? 0) ? paid : top;
  const lostSar = paid?.sar != null && best?.sar != null ? Math.max(0, round1(best.sar - paid.sar)) : null;
  return { id, paid, best, lostSar };
}

export type SpendKind = "dining" | "groceries" | "fuel" | "online" | "shopping" | "travel" | "international" | "other";
export type MonthSpend = Record<SpendKind, number>;

/** One of his cards, as a month's valuing needs it. */
export interface MonthCard {
  id: number;
  /** One purchase on its own, at the card's own rate; null when the calculator cannot read the card. */
  face(category: SpendKind, amount: number): PurchaseFace | null;
  /**
   * What a month of this spending on the card returns in riyals, the bank's monthly caps applied; null when it has
   * no figure. Absent for a card whose bank publishes no monthly cap: each purchase on it is then worth its own rate.
   */
  month?(spend: MonthSpend): number | null;
}

export interface MonthItem {
  id: string;
  amount: number;
  category: SpendKind;
  /** One of his cards, or 0 for his account's own card. */
  paid: number;
}

const noSpend = (): MonthSpend => ({ dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, travel: 0, international: 0, other: 0 });
/**
 * How far two figures of the same purchase may differ and still be the same figure: the calculator works in whole
 * riyals a year, so a month's figure is right to a twelfth of a riyal, and a difference of two of them to a sixth.
 */
const SAME = 0.2;

/**
 * One month's purchases, the oldest first, each valued as above. What this adds (30 Nov 2026: a statement brings a
 * whole month of purchases at once, and their lost riyals are added up): a card's monthly cap is counted once. A
 * purchase is worth its card's own rate until the month's purchases before it have filled that card's cap, in its
 * kind of spending or in all; after that it is worth what is left under the cap, and then nothing. So the lost
 * riyals of a month come to no more than his cards could have paid in that month (each row is rounded to a tenth of
 * a riyal, and a long month's sum may differ from the calculator's own by a riyal or so).
 *
 * Two tallies are kept for each card. `real` is what he really paid with it: the card he paid with is valued against
 * it. `would` is that, and with it each purchase paid from his account on the card that was best for it: the other
 * cards are valued against it, so ten purchases from his account do not each count the same cap from its start.
 * Where no cap is reached, every figure is the single purchase's own, as before.
 */
export function valueMonth(items: MonthItem[], cards: MonthCard[]): PurchaseValue[] {
  const real = new Map(cards.map((c) => [c.id, noSpend()]));
  const would = new Map(cards.map((c) => [c.id, noSpend()]));
  const under = (card: MonthCard, so: MonthSpend, item: MonthItem, face: PurchaseFace): PurchaseFace => {
    if (!card.month || face.sar == null || face.sar <= 0) return face;
    const before = card.month(so);
    const after = card.month({ ...so, [item.category]: so[item.category] + item.amount });
    if (before == null || after == null) return face;
    const more = after - before;
    return more < face.sar - SAME ? { ...face, sar: Math.max(0, round1(more)) } : face;
  };
  const put = (tally: Map<number, MonthSpend>, id: number, item: MonthItem) => {
    const so = tally.get(id);
    if (so) so[item.category] += item.amount;
  };
  return items.map((item) => {
    const faces: PurchaseFace[] = [];
    for (const card of cards) {
      const face = card.face(item.category, item.amount);
      if (face) faces.push(under(card, (card.id === item.paid ? real : would).get(card.id)!, item, face));
    }
    const value = valueFaces(item.id, faces, item.paid, item.category === "international");
    if (item.paid !== 0 && value.paid) {
      put(real, item.paid, item);
      put(would, item.paid, item);
    } else if (item.paid === 0 && value.best && (value.lostSar ?? 0) > 0) put(would, value.best.cardId, item);
    return value;
  });
}

/**
 * A request's purchases, each with the number of its month (`g`; one month when none is given): the months are
 * valued one by one, each from its own start, and the answers keep the request's order.
 */
export function valueByMonth(items: (MonthItem & { g?: number })[], cards: MonthCard[]): PurchaseValue[] {
  const months = new Map<number, MonthItem[]>();
  for (const item of items) months.set(item.g ?? 0, [...(months.get(item.g ?? 0) ?? []), item]);
  const out = new Map<string, PurchaseValue>();
  for (const list of months.values()) for (const v of valueMonth(list, cards)) out.set(v.id, v);
  return items.map((item) => out.get(item.id)!);
}
