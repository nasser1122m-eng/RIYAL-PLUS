import { merchantKey, newId, type DailyCat, type DailyTx, type KnownStore } from "./daily";
import { catOf, instalmentOf, type StatementTx, type Verdict } from "./statement";
import type { PaidBy } from "./statement-cards";

/**
 * A statement's purchases as operations of «صرفي» (30 Nov 2026, the owner: «كشف الحساب في صرفي ما يطلع العمليات
 * والخسارة لكل عملية»). Until now the statement gave «صرفي» a month's budget and nothing else, though the page
 * itself offered it «بدل ما تسجّل كل عملية بيدك».
 *
 * What is kept of a row is what «صرفي» keeps of any purchase: its amount, the shop's name, its day, its kind of
 * spending and the card. Never the row's own text, never a balance, never an account's number. And never a
 * transfer or a payment through SADAD: its text may name a person, no card returns anything on it, and it is no
 * purchase. A payment he follows as a commitment is left to «التزاماتي», as a bank's message for one is.
 *
 * A statement is one card's, or one account's: he says which once, for all its rows.
 *  - one of his cards: each purchase can then be valued against his other cards («الريال الضائع»);
 *  - the account's own card (mada): it returns nothing, and the lost riyal is what the best of his cards would have
 *    returned;
 *  - a card that is not in his wallet: no card is noted, and nothing is said about a lost riyal.
 */
export type PaidWith = { cardId: number } | "debit" | null;

/** A row's fingerprint: its day, its amount in halalas, the shop, and its place among the rows that are the same. */
const rowKey = (t: StatementTx, nth: number): string => `st|${t.date}|${Math.round(t.amount * 100)}|${merchantKey(t.merchant).slice(0, 40)}|${nth}`;

/** Two names of one shop: the same once folded, or one carried whole inside the other («PANDA» and «PANDA RIYADH 12»). */
const sameShop = (a: string, b: string): boolean => {
  const x = merchantKey(a);
  const y = merchantKey(b);
  return x.length >= 3 && y.length >= 3 && (x === y || ` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `));
};

export interface OpsOptions {
  answered: Record<string, DailyCat>;
  stores: KnownStore[];
  verdicts: Record<string, Verdict>;
  paid: PaidWith;
  /** The names (as lib/daily's merchantKey folds them) of the payments he follows as commitments: left to «التزاماتي». */
  leave: Set<string>;
  /** What «صرفي» holds already. */
  have: DailyTx[];
  /** Each card text the statement prints, as read against the catalogue (lib/statement-cards.ts paidMap). */
  byCard?: Map<string, PaidBy>;
}

export interface OpsPlan {
  /** The purchases to add. */
  add: DailyTx[];
  /** Purchases of the statement that «صرفي» holds already: the same statement read twice, or a message he pasted for the same purchase. */
  held: number;
  /** Purchases left to «التزاماتي». */
  left: number;
}

export function opsFrom(txs: StatementTx[], o: OpsOptions): OpsPlan {
  const keys = new Set(o.have.map((t) => t.key).filter((k): k is string => typeof k === "string"));
  // What he recorded himself (a pasted message, his own hand, an invoice): by its day and its amount to the halala.
  const mine = new Map<string, DailyTx[]>();
  for (const t of o.have) {
    if (t.src === "statement") continue;
    const k = `${t.at.slice(0, 10)}|${Math.round(t.amount * 100)}`;
    mine.set(k, [...(mine.get(k) ?? []), t]);
  }
  const used = new Set<string>();
  const nths = new Map<string, number>();
  const plan: OpsPlan = { add: [], held: 0, left: 0 };
  for (const t of txs) {
    if (t.move || t.person || !(t.amount > 0)) continue;
    const name = merchantKey(t.merchant);
    // An instalment is followed in «التزاماتي» (amount and date), ticked or not: it is no purchase of the month.
    if (o.leave.has(name) || instalmentOf(t.merchant)) {
      plan.left++;
      continue;
    }
    const same = `${t.date}|${Math.round(t.amount * 100)}|${name}`;
    const nth = nths.get(same) ?? 0;
    nths.set(same, nth + 1);
    const key = rowKey(t, nth);
    if (keys.has(key)) {
      plan.held++;
      continue;
    }
    // One he recorded himself for the same purchase: each of his is matched to one row at most.
    const twin = (mine.get(`${t.date}|${Math.round(t.amount * 100)}`) ?? []).find((m) => !used.has(m.id) && (m.merchant.trim() === "" || sameShop(m.merchant, t.merchant)));
    if (twin) {
      used.add(twin.id);
      plan.held++;
      continue;
    }
    // The row's own card, when the statement names it (lib/statement-cards.ts), before the one said for all its rows.
    const own = t.card ? o.byCard?.get(t.card) : undefined;
    const debit = own ? "mada" in own : o.paid === "debit";
    const cardId = own ? ("cardId" in own ? own.cardId : null) : o.paid && o.paid !== "debit" ? o.paid.cardId : null;
    plan.add.push({
      id: newId(),
      // With the bank's own fee on it, when the statement printed one: that is what the purchase cost him.
      amount: Math.round((t.amount + (t.fee ?? 0)) * 100) / 100,
      merchant: t.merchant.trim().slice(0, 60),
      // A statement gives a day and no hour: noon, so the day is the same wherever it is read.
      at: `${t.date}T12:00`,
      cat: catOf(t, o.answered, o.stores, o.verdicts) ?? "other",
      cardId,
      ...(debit ? { debit: true } : {}),
      src: "statement",
      key,
    });
  }
  return plan;
}

/** How many of a list fall in each of his months, by the month's first day; the latest month first. */
export function opsByMonth(ops: Pick<DailyTx, "at">[], startOf: (day: string) => string): { start: string; count: number }[] {
  const by = new Map<string, number>();
  for (const t of ops) {
    const start = startOf(t.at.slice(0, 10));
    by.set(start, (by.get(start) ?? 0) + 1);
  }
  return [...by.entries()].map(([start, count]) => ({ start, count })).sort((a, b) => (a.start < b.start ? 1 : -1));
}
