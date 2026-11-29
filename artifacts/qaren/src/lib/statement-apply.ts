import { loadCommit, saveCommit, type Commitment } from "@/lib/commitments";
import { loadDaily, riyadhNow, saveDaily, type DailyCat } from "@/lib/daily";
import { WALLET_CATS, WALLET_MIN_TOTAL, loadChoice, saveAsked, saveChoice, saveEstimate, type WalletChoice } from "@/lib/my-wallet";
import type { Recurring } from "@/lib/statement";
import { commitmentsFrom } from "@/lib/statement-commitments";

/**
 * One statement, three places (28 Nov 2026, the owner: «كشف الحساب يطلّع البيانات للفئات عشان البطاقات، والاشتراكات
 * لالتزاماتي، والصرف للوحة التحكم بصرفي، وهو حر يضيفها بأي مرحلة»). What the statement sheet reads is put where each
 * page keeps its own: the kinds of spending in his wallet's answers, the repeating payments in «التزاماتي», and the
 * month's budget on the board of «صرفي». Everything stays in his browser, as the pages themselves keep it.
 */

/**
 * The repeating payments he ticked, as commitments; the ones he already follows are left out. The name kept is the
 * company's as people know it, «الإيجار» for a rent and «قسط: …» for an instalment; a transfer's own text may name
 * a person, and is never kept (lib/statement-commitments.ts).
 */
export function recurringToItems(list: Recurring[], have: Commitment[], today: string): Commitment[] {
  return commitmentsFrom(list, have, today);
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

/**
 * Into his wallet's answers on this device (his cards and the rest of his answers stay as they are). His statement
 * has then answered what «بطاقاتي» asks about his spending, and with his own numbers: the page opens on its result
 * (29 Nov 2026, «ورّني كيف» after the offer), where «أضف بطاقاتي اللي معي» takes the cards he holds. A month under
 * what the page works on leaves its questions as they were.
 */
export function applyWallet(monthly: Record<DailyCat, number>): void {
  const spend = walletSpend(monthly);
  if (spend.total <= 0) return;
  saveChoice({ ...loadChoice(), ...spend });
  if (spend.total < WALLET_MIN_TOTAL) return;
  saveAsked();
  saveEstimate(false);
}
