import type { CreditCard } from "@workspace/api-client-react";
import { BANK_SHORT_AR } from "./card-names";
import { MADA_BANKS } from "./mada";

/**
 * Which card paid each purchase, when the statement prints it in a column of its own («البطاقة», «Card»): 6 Dec 2026,
 * the owner: «كل عملية تبيّن بأي بطاقة» (so a statement tells the site the cards he pays with, and the advice is on
 * them). The column's words are set against the catalogue's cards by their Arabic names, the longest name that the
 * words hold winning, and the bank's short name settling two cards of the same name. «مدى» with a bank's short name is
 * that bank's mada card, which returns nothing. Words that name no card are left unread: the statement is then taken
 * as the site took it before (one card, or the account's own, asked once).
 */
export type PaidBy = { cardId: number } | { mada: string | null };

const norm = (s: string): string =>
  s.toLowerCase().replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[^\p{L}\p{N}]+/gu, "");

export function paidByOf(text: string, cards: Pick<CreditCard, "id" | "nameAr" | "bank">[]): PaidBy | null {
  const t = norm(text);
  if (t.length < 3) return null;
  const bankIn = (slug: string | undefined): boolean => { const s = slug ? BANK_SHORT_AR[slug] : undefined; return !!s && t.includes(norm(s)); };
  if (/مدى|mada/i.test(text)) return { mada: MADA_BANKS.find((slug) => bankIn(slug)) ?? null };
  let best: { id: number; len: number; bank: boolean } | null = null;
  for (const c of cards) {
    if (c.id < 0) continue;
    const n = norm(c.nameAr ?? "");
    if (n.length < 6 || !t.includes(n)) continue;
    const bank = bankIn(c.bank?.slug);
    if (!best || n.length > best.len || (n.length === best.len && bank && !best.bank)) best = { id: c.id, len: n.length, bank };
  }
  return best ? { cardId: best.id } : null;
}

/** Each distinct card text of a statement, read once: what paid, by its words. */
export function paidMap(texts: (string | undefined)[], cards: Pick<CreditCard, "id" | "nameAr" | "bank">[]): Map<string, PaidBy> {
  const out = new Map<string, PaidBy>();
  for (const x of new Set(texts.filter((s): s is string => !!s && s.trim().length > 0))) {
    const p = paidByOf(x, cards);
    if (p) out.set(x, p);
  }
  return out;
}
