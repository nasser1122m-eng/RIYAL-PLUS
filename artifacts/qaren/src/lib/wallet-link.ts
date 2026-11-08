import type { SpendCategory, WalletSize } from "@workspace/api-client-react";
import { CATEGORY_MAX, DEFAULT_SALARY, DEFAULT_SPEND, SALARY_MAX, SPEND_CATEGORIES } from "./spending";

/**
 * «صمّم محفظتك» keeps the designed wallet in the query string
 * (`/wallet?salary=20000&dining=3000&size=two`) so a visitor can bookmark it,
 * share it, or come back to it after signing in.
 *
 * Writing always emits the whole profile, so a shared link reproduces the same
 * plan even if the planner's starting figures change later. Reading tolerates
 * partial or hand-edited links: every missing or invalid value falls back to
 * the planner default and amounts are clamped to the slider ranges, so the
 * restored form always shows exactly what gets planned.
 */
export interface WalletLinkState {
  salary: number;
  spend: Record<SpendCategory, number>;
  size: WalletSize;
}

export const WALLET_SIZES: readonly WalletSize[] = ["auto", "two", "three"];

/**
 * What the planner starts from: the site-wide default spending, so a card shows the same
 * yearly value on best-card, the wallet, card pages and the current-card check.
 */
export const WALLET_DEFAULTS: WalletLinkState = {
  salary: DEFAULT_SALARY,
  spend: { ...DEFAULT_SPEND },
  size: "auto",
};

const SALARY_PARAM = "salary";
const SIZE_PARAM = "size";

function readAmount(params: URLSearchParams, key: string, max: number, fallback: number): number {
  const raw = params.get(key);
  if (raw == null || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(0, Math.round(value)));
}

function isWalletSize(value: string | null): value is WalletSize {
  return value != null && WALLET_SIZES.includes(value as WalletSize);
}

/** Restore a planner state from a query string (with or without the leading `?`). */
export function parseWalletLink(search: string, defaults: WalletLinkState = WALLET_DEFAULTS): WalletLinkState {
  const params = new URLSearchParams(search);
  const spend = { ...defaults.spend };
  for (const category of SPEND_CATEGORIES) {
    spend[category] = readAmount(params, category, CATEGORY_MAX, defaults.spend[category]);
  }
  const size = params.get(SIZE_PARAM);
  return {
    salary: readAmount(params, SALARY_PARAM, SALARY_MAX, defaults.salary),
    spend,
    size: isWalletSize(size) ? size : defaults.size,
  };
}

/** The canonical query string (without `?`) for a planner state. */
export function serializeWalletLink(state: WalletLinkState): string {
  const params = new URLSearchParams();
  params.set(SALARY_PARAM, String(state.salary));
  for (const category of SPEND_CATEGORIES) params.set(category, String(state.spend[category]));
  params.set(SIZE_PARAM, state.size);
  return params.toString();
}
