import { loadCommit, saveCommit, type Commitment } from "@/lib/commitments";
import { loadDaily, riyadhNow, saveDaily, type DailyCat, type DailyTx } from "@/lib/daily";
import { WALLET_CATS, WALLET_MIN_TOTAL, loadChoice, saveAsked, saveChoice, saveEstimate, type WalletChoice } from "@/lib/my-wallet";
import type { Recurring } from "@/lib/statement";
import { commitmentsFrom } from "@/lib/statement-commitments";
import { guestStatementKept, sampleFilled } from "@/lib/guest";

/**
 * One statement, three places (28 Nov 2026, the owner: «كشف الحساب يطلّع البيانات للفئات عشان البطاقات، والاشتراكات
 * لالتزاماتي، والصرف للوحة التحكم بصرفي، وهو حر يضيفها بأي مرحلة»). What the statement sheet reads is put where each
 * page keeps its own: the kinds of spending in his wallet's answers, the repeating payments in «التزاماتي», and the
 * month's budget on the board of «صرفي». Everything stays in his browser, as the pages themselves keep it.
 *
 * 30 Nov 2026 (the owner: «كشف الحساب… ما يطلع العمليات في صرفي»): and his purchases themselves, one by one, among
 * the operations of «صرفي», where each is valued against his cards.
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

/**
 * His statement's purchases into «صرفي» as it is kept on this device (lib/statement-ops.ts makes them: the amount,
 * the shop, the day, the kind and the card, and nothing else of the row). Returns how many were added.
 */
export function applyOps(ops: DailyTx[]): number {
  if (ops.length === 0) return 0;
  const state = loadDaily();
  saveDaily({ ...state, txs: [...state.txs, ...ops] });
  noteAdded(ops.map((t) => t.id));
  return ops.length;
}

/**
 * Which purchases a statement added while he was on another page («بطاقاتي», «التزاماتي»): «صرفي» shows them to him
 * once, each with its lost riyal, the next time he opens it. Their ids only, on this device; the purchases themselves
 * are where «صرفي» keeps its own.
 */
const ADDED = "rp-daily-added";
export function noteAdded(ids: string[]): void {
  try {
    window.localStorage.setItem(ADDED, JSON.stringify([...new Set([...loadAdded(), ...ids])].slice(-2000)));
  } catch {
    // A browser that keeps nothing: he finds them in their months all the same.
  }
}
export function loadAdded(): string[] {
  try {
    const got: unknown = JSON.parse(window.localStorage.getItem(ADDED) ?? "[]");
    return Array.isArray(got) ? got.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
export function clearAdded(): void {
  try {
    window.localStorage.removeItem(ADDED);
  } catch {
    // Nothing was kept.
  }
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

/**
 * 6 Dec 2026 (Renad: «كشف الحساب يُرفع مرة واحدة»): whether this visitor's own statement has already been read here
 * (its mark, or a purchase it added). The statement for trying does not count. Where it has, no page asks for the
 * statement again; a quiet line stays for a newer one.
 */
export function statementRead(): boolean {
  if (typeof window === "undefined" || sampleFilled()) return false;
  return guestStatementKept() || loadDaily().txs.some((t) => t.src === "statement");
}
