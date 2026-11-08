import type { SpendCategory } from "@workspace/api-client-react";

/**
 * «وين أدفع اليوم؟» page state that lives outside React: the link format
 * (`?store=slug&amount=200&online=1` or `?category=dining&amount=200`) used by
 * card and offer pages to deep-link, and the signed-out card choice kept on
 * this device only. Card ids never go into the URL.
 */
export type PayTarget = { kind: "store"; slug: string } | { kind: "category"; category: SpendCategory } | null;

export interface PayLinkState {
  target: PayTarget;
  amount: number;
  online: boolean;
  /** `?add=<cardId>` from a card page: put that card in the visitor's selection (never re-serialised). */
  addCard?: number | null;
}

export const PAY_DEFAULT_AMOUNT = 200;
export const PAY_AMOUNT_MAX = 1_000_000;
export const PAY_AMOUNT_PRESETS = [50, 100, 200, 500, 1000] as const;
const CATEGORIES: readonly SpendCategory[] = ["dining", "travel", "groceries", "fuel", "online", "shopping", "international", "other"];
const SLUG = /^[\p{L}\p{N}-]{1,120}$/u;
export const PAY_CARDS_KEY = "rp-where-to-pay-cards";

export function parsePayLink(search: string): PayLinkState {
  const params = new URLSearchParams(search);
  const store = params.get("store")?.trim() ?? "";
  const category = params.get("category") as SpendCategory | null;
  const amountRaw = Number(params.get("amount"));
  const amount = params.has("amount") && Number.isFinite(amountRaw) && amountRaw >= 1 && amountRaw <= PAY_AMOUNT_MAX
    ? Math.round(amountRaw * 100) / 100
    : PAY_DEFAULT_AMOUNT;
  // A store wins over a category; an unknown category is ignored rather than guessed.
  const target: PayTarget = store && SLUG.test(store)
    ? { kind: "store", slug: store }
    : category && CATEGORIES.includes(category)
      ? { kind: "category", category }
      : null;
  const add = Number(params.get("add"));
  return {
    target,
    amount,
    online: target?.kind === "store" && params.get("online") === "1",
    addCard: Number.isInteger(add) && add > 0 ? add : null,
  };
}

export function serializePayLink(state: PayLinkState): string {
  const params = new URLSearchParams();
  if (state.target?.kind === "store") params.set("store", state.target.slug);
  if (state.target?.kind === "category") params.set("category", state.target.category);
  if (state.amount !== PAY_DEFAULT_AMOUNT) params.set("amount", String(state.amount));
  if (state.target?.kind === "store" && state.online) params.set("online", "1");
  return params.toString();
}

/** Link to the tool for a store (card/offer pages) or a category. */
export function payHref(target: PayTarget, addCard?: number): string {
  const params = new URLSearchParams(serializePayLink({ target, amount: PAY_DEFAULT_AMOUNT, online: false }));
  if (addCard) params.set("add", String(addCard));
  const query = params.toString();
  return query ? `/where-to-pay?${query}` : "/where-to-pay";
}

export function parseStoredCards(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return [...new Set(value.filter((v): v is number => Number.isInteger(v) && v > 0))].slice(0, 30);
  } catch {
    return [];
  }
}

export function loadPayCards(): number[] {
  try {
    return parseStoredCards(window.localStorage.getItem(PAY_CARDS_KEY));
  } catch {
    return [];
  }
}

export function savePayCards(ids: number[]): void {
  try {
    window.localStorage.setItem(PAY_CARDS_KEY, JSON.stringify(ids.slice(0, 30)));
  } catch {
    // Private mode or full storage: the choice simply lasts for this visit.
  }
}
