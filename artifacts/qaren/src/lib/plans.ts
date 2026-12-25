/**
 * His plan for what he spends (25 Dec 2026): a ceiling on a kind of spending, or a goal to bring one down.
 *
 * Both end as one figure for the kind, a month: the ceiling. A goal to bring a kind down keeps what he spent when
 * he set it (`base`) and by how much (`pct`), so the page can say what it saves him. The figures it is weighed
 * against are the month's spending he typed or his statement gave, not a count of this month's days.
 */

export type PlanKind = "cap" | "cut";
export interface Plan {
  kind: PlanKind;
  cap: number;
  base?: number;
  pct?: number;
}
export type Plans = Record<string, Plan>;
/** "goal": a goal to bring a kind down that he has not reached yet. It is where he started, not a ceiling he broke. */
export type PlanState = "ok" | "near" | "over" | "goal";

export const CUT_CHOICES = [10, 20, 30];
/** From this share of the ceiling on, the row says he is close to it. */
export const NEAR_FROM = 0.85;

const whole = (value: unknown): number | null => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 && n <= 999_999 ? n : null;
};

/** The ceiling a goal of «قلّلها بـ pct%» comes to; null when it is not a goal the page can keep. */
export function capFromCut(base: unknown, pct: unknown): number | null {
  const from = whole(base);
  const by = Number(pct);
  if (!from || !Number.isFinite(by) || by < 1 || by > 90) return null;
  return Math.max(1, Math.round(from * (1 - by / 100)));
}

/** What is kept on the device, read back: only the kinds the site knows, only figures it can use. */
export function cleanPlans(raw: unknown, keys: readonly string[]): Plans {
  const out: Plans = {};
  if (!raw || typeof raw !== "object") return out;
  for (const key of keys) {
    const row = (raw as Record<string, unknown>)[key];
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const cap = whole(r.cap);
    if (!cap) continue;
    const base = whole(r.base);
    const pct = Number(r.pct);
    out[key] = r.kind === "cut" && base && pct >= 1 && pct <= 90 ? { kind: "cut", cap, base, pct: Math.round(pct) } : { kind: "cap", cap };
  }
  return out;
}

export interface PlanRow {
  key: string;
  spent: number;
  plan: Plan | null;
  /** cap − spent: what is left under the ceiling, negative once he is over it. */
  left: number | null;
  /** spent over the ceiling, as a share (1 = at the ceiling). */
  ratio: number | null;
  state: PlanState | null;
}

/**
 * One row for each kind he spends on or has a plan for. Those with a plan come first, the one nearest its ceiling
 * (or furthest over it) at the top; the rest follow, biggest spending first.
 */
export function planRows(spend: Record<string, unknown> | null | undefined, plans: Plans, keys: readonly string[]): PlanRow[] {
  const rows: PlanRow[] = [];
  for (const key of keys) {
    const spent = Math.max(0, Math.round(Number(spend?.[key]) || 0));
    const plan = plans[key] ?? null;
    if (!plan && spent <= 0) continue;
    if (!plan) {
      rows.push({ key, spent, plan: null, left: null, ratio: null, state: null });
      continue;
    }
    const ratio = spent / plan.cap;
    rows.push({ key, spent, plan, left: plan.cap - spent, ratio, state: spent > plan.cap ? (plan.kind === "cut" ? "goal" : "over") : ratio >= NEAR_FROM ? "near" : "ok" });
  }
  return rows.sort((a, b) => {
    if (a.plan && b.plan) return (b.ratio ?? 0) - (a.ratio ?? 0);
    if (a.plan) return -1;
    if (b.plan) return 1;
    return b.spent - a.spent;
  });
}

export interface PlanSummary {
  planned: number;
  caps: number;
  spent: number;
  left: number;
  over: number;
  /** What his goals to bring a kind down save him a month, once met. */
  saving: number;
}

/** The plan as one line: the ceilings together, what he spends under them, and how many he is over. */
export function planSummary(rows: PlanRow[]): PlanSummary {
  const withPlan = rows.filter((row) => row.plan);
  const caps = withPlan.reduce((sum, row) => sum + (row.plan?.cap ?? 0), 0);
  const spent = withPlan.reduce((sum, row) => sum + row.spent, 0);
  return {
    planned: withPlan.length,
    caps,
    spent,
    left: caps - spent,
    over: withPlan.filter((row) => row.state === "over").length,
    saving: withPlan.reduce((sum, row) => sum + (row.plan?.kind === "cut" && row.plan.base ? Math.max(0, row.plan.base - row.plan.cap) : 0), 0),
  };
}

/** The share a suggested goal brings a kind down by. */
export const SUGGEST_PCT = 10;
/** Kinds a suggestion never names: a bill is not brought down by deciding to. */
const NOT_SUGGESTED = new Set(["bills"]);

export interface CutSuggestion {
  key: string;
  pct: number;
  base: number;
  cap: number;
  saving: number;
}

/**
 * The goal the page suggests when he asks for one: the kind he spends most on that has no plan yet, down by ten
 * per cent. A rule, said as one on the page: the site knows nothing of his income or his needs.
 */
export function suggestCut(spend: Record<string, unknown> | null | undefined, plans: Plans, keys: readonly string[]): CutSuggestion | null {
  let best: { key: string; base: number } | null = null;
  for (const key of keys) {
    if (plans[key] || NOT_SUGGESTED.has(key)) continue;
    const base = Math.round(Number(spend?.[key]) || 0);
    if (base > 0 && (!best || base > best.base)) best = { key, base };
  }
  if (!best) return null;
  const cap = capFromCut(best.base, SUGGEST_PCT);
  return cap && cap < best.base ? { key: best.key, pct: SUGGEST_PCT, base: best.base, cap, saving: best.base - cap } : null;
}
