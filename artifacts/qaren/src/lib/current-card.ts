import type { CurrentCardVerdict, SpendCategory } from "@workspace/api-client-react";
import { WALLET_DEFAULTS, parseWalletLink } from "./wallet-link";
import { SPEND_CATEGORIES } from "./spending";

/**
 * «هل بطاقتك الحالية تخسّرك؟» keeps its inputs in the query string
 * (`/current-card?card=<slug>&salary=15000&dining=1000…`) so the result can be
 * shared and restored like the wallet. Spending uses the wallet link format
 * and the site-wide defaults; the card is identified by its public slug.
 */
export interface CurrentCardLinkState {
  cardSlug: string | null;
  /** `vs=<slug>` from a card page: compare with that card instead of the best one. */
  vsSlug: string | null;
  salary: number;
  spend: Record<SpendCategory, number>;
}

const SLUG = /^[\p{L}\p{N}-]{1,120}$/u;

export function parseCurrentCardLink(search: string): CurrentCardLinkState {
  const params = new URLSearchParams(search);
  const slug = (key: string) => {
    const raw = params.get(key)?.trim() ?? "";
    return raw && SLUG.test(raw) ? raw : null;
  };
  const { salary, spend } = parseWalletLink(search, WALLET_DEFAULTS);
  const cardSlug = slug("card");
  const vsSlug = slug("vs");
  return { cardSlug, vsSlug: vsSlug === cardSlug ? null : vsSlug, salary, spend };
}

/** The canonical query string (without `?`); spending is written in full so a shared link reproduces the result. */
export function serializeCurrentCardLink(state: CurrentCardLinkState): string {
  const params = new URLSearchParams();
  if (state.cardSlug) params.set("card", state.cardSlug);
  if (state.vsSlug && state.vsSlug !== state.cardSlug) params.set("vs", state.vsSlug);
  params.set("salary", String(state.salary));
  for (const category of SPEND_CATEGORIES) params.set(category, String(state.spend[category]));
  return params.toString();
}

/** «قارن بطاقتك الحالية بهذه» from a card page: the visitor picks their card, compared with this one. */
export function currentCardVsHref(cardSlug: string): string {
  return `/current-card?vs=${encodeURIComponent(cardSlug)}`;
}

export type GapBucket = "best" | "close" | "under_500" | "500_1000" | "1000_2000" | "2000_plus" | "unvalued" | "compared_unvalued" | "no_best";

/** Analytics carry a coarse bucket, never the visitor's exact amounts. */
export function gapBucket(verdict: CurrentCardVerdict, gap: number | null): GapBucket {
  if (verdict !== "gap") return verdict;
  if (gap == null) return "unvalued";
  if (gap < 500) return "under_500";
  if (gap < 1000) return "500_1000";
  if (gap < 2000) return "1000_2000";
  return "2000_plus";
}
