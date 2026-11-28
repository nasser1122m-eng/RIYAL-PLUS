import { blank, loadCommit, saveCommit, type Commitment } from "@/lib/commitments";
import { loadDaily, riyadhNow, saveDaily, type DailyCat } from "@/lib/daily";
import { WALLET_CATS, loadChoice, saveChoice, type WalletChoice } from "@/lib/my-wallet";
import type { Recurring } from "@/lib/statement";
import { nextDue } from "@/lib/subs-catalog";

/**
 * One statement, three places (28 Nov 2026, the owner: «كشف الحساب يطلّع البيانات للفئات عشان البطاقات، والاشتراكات
 * لالتزاماتي، والصرف للوحة التحكم بصرفي، وهو حر يضيفها بأي مرحلة»). What the statement sheet reads is put where each
 * page keeps its own: the kinds of spending in his wallet's answers, the repeating payments in «التزاماتي», and the
 * month's budget on the board of «صرفي». Everything stays in his browser, as the pages themselves keep it.
 */

/** The repeating payments he ticked, as commitments; the ones he already has (by name) are left out. */
export function recurringToItems(list: Recurring[], have: Commitment[], today: string): Commitment[] {
  const names = new Set(have.map((c) => c.name));
  const nameOf = (r: Recurring) => (r.kind === "loan" ? `قسط: ${r.name}` : r.kind === "rent" ? `الإيجار: ${r.name}` : r.name);
  return list
    .filter((r) => !names.has(nameOf(r)) && !names.has(r.name))
    .map((r) => blank({ name: nameOf(r), amount: r.amount, every: r.every, next: nextDue(Math.min(28, Math.max(1, r.day)), today), ...(r.kind === "rent" ? { ref: { type: "bill" as const, bill: "rent" } } : {}) }));
}

/** Into «التزاماتي» as it is kept on this device; returns how many were added. */
export function applyCommitments(list: Recurring[]): number {
  const state = loadCommit();
  const added = recurringToItems(list, state.items, riyadhNow().slice(0, 10));
  if (added.length > 0) saveCommit({ ...state, items: [...state.items, ...added] });
  return added.length;
}

/** The month's budget on the board of «صرفي». */
export function applyBudget(limits: Record<DailyCat, number>): void {
  saveDaily({ ...loadDaily(), set: true, limits });
}

/** What he spends a month on each kind, as the wallet's questions keep it: the named kinds, and the month's total. */
export function walletSpend(monthly: Record<DailyCat, number>): Pick<WalletChoice, "total" | "amounts"> {
  const amounts: WalletChoice["amounts"] = {};
  for (const { key } of WALLET_CATS) if ((monthly[key] ?? 0) > 0) amounts[key] = Math.round(monthly[key]);
  const total = Object.values(monthly).reduce((t, v) => t + (v ?? 0), 0);
  return { total: Math.round(total), amounts };
}

/** Into his wallet's answers on this device (his cards and the rest of his answers stay as they are). */
export function applyWallet(monthly: Record<DailyCat, number>): void {
  const spend = walletSpend(monthly);
  if (spend.total <= 0) return;
  saveChoice({ ...loadChoice(), ...spend });
}
