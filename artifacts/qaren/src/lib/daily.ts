import { noteSaved } from "./saved-sync";
import { WALLET_CATS, answersFrom, foldName, type CatKey, type WalletChoice } from "./my-wallet";
import { placeCategory } from "./pay-here";

/**
 * «صرفي اليومي» (26 Nov 2026, the owner's brief): one number that answers «كم باقي لي أصرف؟», and for each purchase
 * whether he paid with the best of his own cards.
 *
 * The rules of the brief, kept here:
 *  - we ask for a monthly spending budget, never a salary;
 *  - no card number: at most the last four digits a bank's message shows, kept only to know which of his cards it is;
 *  - no bank link; no account balance and no message text are ever kept. A purchase is its amount, store, date, kind
 *    of spending and card, and nothing else (the same for a purchase taken from his statement: never the row's text,
 *    never a transfer, never a balance);
 *  - until accounts open, all of it lives in this browser only (KEY below), in one object that can be moved to an
 *    account as it is.
 *
 * This file holds what is kept and the month's arithmetic. What a card returns on a purchase is the engine's answer
 * (/api/purchase-values), never worked out here.
 */

export type DailyCat = CatKey | "other";

/** The wallet's kinds of spending, and «أخرى» for what they leave (the wallet's own «باقي مصاريفك»). */
export const DAILY_CATS: { key: DailyCat; label: string }[] = [...WALLET_CATS, { key: "other", label: "أخرى" }];
export const catLabel = (cat: DailyCat): string => DAILY_CATS.find((c) => c.key === cat)?.label ?? "أخرى";
const isCat = (v: unknown): v is DailyCat => DAILY_CATS.some((c) => c.key === v);

export interface DailyTx {
  id: string;
  /** Riyals. A refund is negative and brings the month's spending down. */
  amount: number;
  /** The store as the bank's message or he wrote it. */
  merchant: string;
  /** Riyadh's date and time, «2026-11-26T13:05». */
  at: string;
  cat: DailyCat;
  /** One of his cards in «محفظتي», or null when he did not say. */
  cardId: number | null;
  /**
   * Paid with a card that returns nothing: his account's own card (mada), as a statement of that account shows. He
   * said so when he added the statement's purchases. Such a purchase has a «lost riyal» too: what the best of his
   * cards would have returned on it. Never set beside a card of his.
   */
  debit?: boolean;
  /** Where it came from: a bank's message he pasted, his own hand, or his statement's rows (lib/statement-ops.ts). */
  src: "paste" | "manual" | "statement";
  /**
   * A pasted message's fingerprint (amount, store, card digits, time), so the same message twice is one purchase;
   * for a statement's row, its day, amount, store and place among the rows that are the same («st|…»).
   */
  key?: string;
}

export interface DailyState {
  v: 1;
  /** He has confirmed a budget. */
  set: boolean;
  /** Each kind's monthly limit. Their sum is the month's budget. */
  limits: Record<DailyCat, number>;
  /** The day his month starts on, 1 to 31. */
  startDay: number;
  txs: DailyTx[];
  /** What he answered once for a store we did not know: its folded name → the kind. */
  merchantCats: Record<string, DailyCat>;
  /**
   * The month's budget as it stood in each of his months (the month's first day → riyals), so a past month is read
   * against the budget he had then, not today's.
   */
  budgets: Record<string, number>;
  /** The last four digits a bank's message showed → which of his cards it is (0: none of them, a debit card say). He says so once. */
  last4: Record<string, number>;
}

export const DAILY_KEY = "rp-daily";
export const DAILY_MAX_AMOUNT = 1_000_000;
export const DAILY_MAX_TXS = 5000;

const noLimits = (): Record<DailyCat, number> => ({ dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, travel: 0, international: 0, other: 0 });
export const emptyDaily = (): DailyState => ({ v: 1, set: false, limits: noLimits(), startDay: 1, txs: [], merchantCats: {}, last4: {}, budgets: {} });

const money = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= DAILY_MAX_AMOUNT ? Math.round(v * 100) / 100 : null);
const AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** Whatever was stored, made safe. Anything that is not one of the kept fields is dropped. */
export function cleanDaily(raw: unknown): DailyState {
  const out = emptyDaily();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, unknown>;
  out.set = r.set === true;
  const day = typeof r.startDay === "number" && Number.isInteger(r.startDay) && r.startDay >= 1 && r.startDay <= 31 ? r.startDay : 1;
  out.startDay = day;
  if (r.limits && typeof r.limits === "object") {
    for (const { key } of DAILY_CATS) {
      const v = money((r.limits as Record<string, unknown>)[key]);
      if (v != null && v > 0) out.limits[key] = Math.round(v);
    }
  }
  if (Array.isArray(r.txs)) {
    const seen = new Set<string>();
    for (const t of r.txs.slice(-DAILY_MAX_TXS)) {
      if (!t || typeof t !== "object") continue;
      const x = t as Record<string, unknown>;
      const amount = money(x.amount);
      if (amount == null || amount === 0 || typeof x.id !== "string" || seen.has(x.id) || typeof x.at !== "string" || !AT.test(x.at)) continue;
      seen.add(x.id);
      out.txs.push({
        id: x.id,
        amount,
        merchant: typeof x.merchant === "string" ? x.merchant.slice(0, 60) : "",
        at: x.at,
        cat: isCat(x.cat) ? x.cat : "other",
        cardId: typeof x.cardId === "number" && Number.isInteger(x.cardId) && x.cardId > 0 ? x.cardId : null,
        ...(x.debit === true && !(typeof x.cardId === "number" && x.cardId > 0) ? { debit: true } : {}),
        src: x.src === "paste" ? "paste" : x.src === "statement" ? "statement" : "manual",
        ...(typeof x.key === "string" ? { key: x.key.slice(0, 120) } : {}),
      });
    }
  }
  if (r.merchantCats && typeof r.merchantCats === "object") {
    for (const [k, v] of Object.entries(r.merchantCats as Record<string, unknown>)) if (k && k.length <= 60 && isCat(v)) out.merchantCats[k] = v;
  }
  if (r.budgets && typeof r.budgets === "object") {
    for (const [k, v] of Object.entries(r.budgets as Record<string, unknown>)) {
      const b = money(v);
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && b != null && b > 0) out.budgets[k] = Math.round(b);
    }
  }
  if (r.last4 && typeof r.last4 === "object") {
    for (const [k, v] of Object.entries(r.last4 as Record<string, unknown>)) if (/^\d{4}$/.test(k) && typeof v === "number" && Number.isInteger(v) && v >= 0) out.last4[k] = v;
  }
  return out;
}

export function loadDaily(): DailyState {
  try {
    const text = window.localStorage.getItem(DAILY_KEY);
    return text ? cleanDaily(JSON.parse(text)) : emptyDaily();
  } catch {
    return emptyDaily();
  }
}

/** False when the browser would not keep it (private window, storage full or blocked): the page then says so. */
export function saveDaily(state: DailyState): boolean {
  try {
    const text = JSON.stringify(cleanDaily(state));
    // Only a real change counts as one (lib/saved-sync.ts).
    const changed = window.localStorage.getItem(DAILY_KEY) !== text;
    window.localStorage.setItem(DAILY_KEY, text);
    if (changed) noteSaved("daily");
    return true;
  } catch {
    return false;
  }
}

/** The limits «محفظتي» suggests: the amounts he entered there, and what they leave of his total as «أخرى». */
export function limitsFromWallet(choice: Pick<WalletChoice, "total" | "amounts">, hasWallet: boolean): Record<DailyCat, number> {
  const out = noLimits();
  if (!hasWallet) return out;
  const answers = answersFrom(choice);
  for (const { key } of DAILY_CATS) out[key] = Math.max(0, Math.round(answers[key] ?? 0));
  return out;
}

export const budgetOf = (limits: Record<DailyCat, number>): number => DAILY_CATS.reduce((t, { key }) => t + (limits[key] ?? 0), 0);

// ------------------------------------------------------------------ his month

const pad = (n: number): string => String(n).padStart(2, "0");
const daysIn = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();
const dayNumber = (y: number, m: number, d: number): number => Math.round(Date.UTC(y, m - 1, d) / 86_400_000);

export interface Cycle {
  /** First and last day of his month, «2026-11-27» and «2026-12-26». */
  start: string;
  end: string;
  /** How many days it has, and which of them today is (1 on the first). */
  days: number;
  dayNo: number;
}

/**
 * His month for a day: from his start day to the day before the next one. A start day the month does not have (31 in
 * a 30-day month) falls on that month's last day.
 */
export function cycleOf(today: string, startDay: number): Cycle {
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const startIn = (yy: number, mm: number) => Math.min(startDay, daysIn(yy, mm));
  let sy = y;
  let sm = m;
  if (d < startIn(y, m)) {
    sm = m === 1 ? 12 : m - 1;
    sy = m === 1 ? y - 1 : y;
  }
  const ny = sm === 12 ? sy + 1 : sy;
  const nm = sm === 12 ? 1 : sm + 1;
  const first = dayNumber(sy, sm, startIn(sy, sm));
  const next = dayNumber(ny, nm, startIn(ny, nm));
  const last = new Date((next - 1) * 86_400_000);
  return {
    start: `${sy}-${pad(sm)}-${pad(startIn(sy, sm))}`,
    end: `${last.getUTCFullYear()}-${pad(last.getUTCMonth() + 1)}-${pad(last.getUTCDate())}`,
    days: next - first,
    dayNo: dayNumber(y, m, d) - first + 1,
  };
}

export const inCycle = (t: Pick<DailyTx, "at">, c: Cycle): boolean => t.at.slice(0, 10) >= c.start && t.at.slice(0, 10) <= c.end;

export type Pace = "ok" | "near" | "over";

export interface MonthPlan {
  budget: number;
  spent: number;
  /** Budget minus spent. Negative once he is past his budget; never hidden. */
  left: number;
  daysLeft: number;
  /** What is left, a day, until the month ends. Rounded down, so it never promises a riyal he does not have. */
  perDay: number;
  /** What the plan had him at by the end of today. */
  due: number;
  /** Spent minus due: above zero he is ahead of the plan. */
  gap: number;
  /** Green at or under the plan, yellow up to a tenth of the budget over it, red beyond. */
  pace: Pace;
}

/** The brief's arithmetic. Its own example: 4,000 a month, 30 days, day 12, 1,900 spent → 2,100 left, 110 a day, 300 over. */
export function monthPlan(budget: number, spent: number, days: number, dayNo: number): MonthPlan {
  const left = Math.round((budget - spent) * 100) / 100;
  const daysLeft = Math.max(1, days - dayNo + 1);
  const due = Math.round((budget * dayNo) / days);
  const gap = Math.round((spent - due) * 100) / 100;
  return {
    budget,
    spent,
    left,
    daysLeft,
    perDay: left > 0 ? Math.floor(left / daysLeft) : 0,
    due,
    gap,
    pace: gap <= 0 ? "ok" : gap <= budget * 0.1 ? "near" : "over",
  };
}

export const spentIn = (txs: DailyTx[], c: Cycle): number => Math.round(txs.filter((t) => inCycle(t, c)).reduce((s, t) => s + t.amount, 0) * 100) / 100;

export function spentByCat(txs: DailyTx[], c: Cycle): Record<DailyCat, number> {
  const out = noLimits();
  for (const t of txs) if (inCycle(t, c)) out[t.cat] = Math.round((out[t.cat] + t.amount) * 100) / 100;
  return out;
}

// ------------------------------------------------------------------ his months, one after another

export const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/** A month's name: «نوفمبر 2026» when his month is the calendar's, else its two ends, «27 أكتوبر إلى 26 نوفمبر». */
export function cycleLabel(c: Cycle): string {
  const [sy, sm, sd] = c.start.split("-").map(Number) as [number, number, number];
  const [, em, ed] = c.end.split("-").map(Number) as [number, number, number];
  if (sd === 1 && sm === em) return `${MONTHS_AR[sm - 1]} ${sy}`;
  return `${sd} ${MONTHS_AR[sm - 1]} إلى ${ed} ${MONTHS_AR[em - 1]}`;
}

/** The month before a month. */
export const cycleBefore = (c: Cycle, startDay: number): Cycle => {
  const [y, m, d] = c.start.split("-").map(Number) as [number, number, number];
  const before = new Date((dayNumber(y, m, d) - 1) * 86_400_000);
  const day = `${before.getUTCFullYear()}-${pad(before.getUTCMonth() + 1)}-${pad(before.getUTCDate())}`;
  const prev = cycleOf(day, startDay);
  // Read on its last day, so «today» there is the whole month.
  return { ...prev, dayNo: prev.days };
};

/** What he had spent in a month by the end of its n-th day. */
export function spentUntil(txs: DailyTx[], c: Cycle, dayNo: number): number {
  const [y, m, d] = c.start.split("-").map(Number) as [number, number, number];
  const last = new Date((dayNumber(y, m, d) + Math.min(dayNo, c.days) - 1) * 86_400_000);
  const until = `${last.getUTCFullYear()}-${pad(last.getUTCMonth() + 1)}-${pad(last.getUTCDate())}`;
  return Math.round(txs.filter((t) => t.at.slice(0, 10) >= c.start && t.at.slice(0, 10) <= until).reduce((s, t) => s + t.amount, 0) * 100) / 100;
}

export interface MonthSummary {
  cycle: Cycle;
  label: string;
  /** The budget he had that month; today's when that month's was not kept. */
  budget: number;
  spent: number;
  /** Budget minus spent: above zero he ended the month under his budget. */
  left: number;
  count: number;
}

/** The months that have ended and have purchases in them, the latest first. */
export function pastMonths(state: Pick<DailyState, "txs" | "startDay" | "budgets" | "limits">, today: string): MonthSummary[] {
  const now = cycleOf(today, state.startDay).start;
  const starts = new Map<string, Cycle>();
  for (const t of state.txs) {
    const c = cycleOf(t.at.slice(0, 10), state.startDay);
    if (c.start < now && !starts.has(c.start)) starts.set(c.start, { ...c, dayNo: c.days });
  }
  return [...starts.values()]
    .sort((a, b) => (a.start < b.start ? 1 : -1))
    .map((cycle) => {
      const budget = state.budgets[cycle.start] ?? budgetOf(state.limits);
      const spent = spentIn(state.txs, cycle);
      return { cycle, label: cycleLabel(cycle), budget, spent, left: Math.round((budget - spent) * 100) / 100, count: state.txs.filter((t) => inCycle(t, cycle)).length };
    });
}

export interface Progress {
  /** This month against the last one, up to the same day of each; null when last month has nothing in it. */
  sameDay: { dayNo: number; now: number; before: number; label: string } | null;
  /** Of the months that have ended (the latest six), how many ended within their budget. */
  ended: number;
  within: number;
}

export function progressOf(state: Pick<DailyState, "txs" | "startDay" | "budgets" | "limits">, today: string): Progress {
  const cycle = cycleOf(today, state.startDay);
  const prev = cycleBefore(cycle, state.startDay);
  const months = pastMonths(state, today).slice(0, 6);
  // Last month counts only when he was already recording in it by this day; a month he started late in says nothing.
  const [py, pm, pd] = prev.start.split("-").map(Number) as [number, number, number];
  const last = new Date((dayNumber(py, pm, pd) + Math.min(cycle.dayNo, prev.days) - 1) * 86_400_000);
  const until = `${last.getUTCFullYear()}-${pad(last.getUTCMonth() + 1)}-${pad(last.getUTCDate())}`;
  const had = state.txs.some((t) => t.at.slice(0, 10) >= prev.start && t.at.slice(0, 10) <= until);
  return {
    sameDay: had ? { dayNo: cycle.dayNo, now: spentUntil(state.txs, cycle, cycle.dayNo), before: spentUntil(state.txs, prev, cycle.dayNo), label: cycleLabel(prev) } : null,
    ended: months.length,
    within: months.filter((m) => m.left >= 0).length,
  };
}

// ------------------------------------------------------------------ the plan, and the months his statements added

/**
 * 30 Nov 2026 (the owner: «الشهر اللي يضيفه العميل يدخل في شهوري، مع تحليل لكل العمليات وكم إجمالي الإنفاق، ويكون
 * مفصول عن الخطة حقت الشهر حقه»). A month's plan is his budget and what he records himself as the month goes: his
 * own hand, a bank's message, an invoice. A statement is a look back. Its purchases are filed under his months,
 * each month with its analysis, and are no part of any month's plan: not what is left to spend, not the pace, not
 * a month ended «within budget», not one month set against another.
 */
export const fromStatement = (t: Pick<DailyTx, "src">): boolean => t.src === "statement";
/** What the plan counts: everything he recorded himself. */
export const planTxs = (txs: DailyTx[]): DailyTx[] => txs.filter((t) => !fromStatement(t));

export interface FiledMonth {
  cycle: Cycle;
  label: string;
  /** His month of today: it is still running, and the statement may hold more of it later. */
  current: boolean;
  /** What all the month's purchases came to, whoever recorded them: what its analysis is of. */
  total: number;
  count: number;
}

/** His months that hold purchases from a statement, the latest first; today's month among them when it holds some. */
export function filedMonths(state: Pick<DailyState, "txs" | "startDay">, today: string): FiledMonth[] {
  const now = cycleOf(today, state.startDay).start;
  const starts = new Map<string, Cycle>();
  for (const t of state.txs) {
    if (!fromStatement(t)) continue;
    const c = cycleOf(t.at.slice(0, 10), state.startDay);
    if (!starts.has(c.start)) starts.set(c.start, { ...c, dayNo: c.days });
  }
  return [...starts.values()]
    .sort((a, b) => (a.start < b.start ? 1 : -1))
    .map((cycle) => ({ cycle, label: cycleLabel(cycle), current: cycle.start === now, total: spentIn(state.txs, cycle), count: state.txs.filter((t) => inCycle(t, cycle)).length }));
}

export interface MonthAnalysis {
  /** What the purchases came to, with what came back taken off. */
  total: number;
  /** How many purchases; money that came back is not one. */
  count: number;
  /** A purchase's average, to the riyal. */
  average: number;
  /**
   * Each kind he spent on, the largest first: its sum, its purchases, its share in whole per cent, and its sum in whole
   * riyals. The shares add up to 100 and the whole riyals to the whole of the kinds' sum (wholeParts), so what the
   * page lists adds up to what it shows above the list.
   */
  kinds: { key: DailyCat; sum: number; count: number; share: number; whole: number }[];
  /** The shops he spent most at, five at most: what each came to, and how many times. */
  shops: { name: string; sum: number; count: number }[];
  /** The largest single purchase. */
  biggest: DailyTx | null;
}

/** Whole numbers that add up to `whole` (largest remainder), in place of parts that each round on their own and may end a riyal off. */
export function wholeParts(values: number[], whole: number = Math.round(values.reduce((t, v) => t + v, 0))): number[] {
  const floors = values.map((v) => Math.floor(v));
  let rest = whole - floors.reduce((t, v) => t + v, 0);
  const order = values.map((v, i) => ({ i, frac: v - Math.floor(v) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (rest <= 0) break;
    floors[i] = (floors[i] ?? 0) + 1;
    rest -= 1;
  }
  return floors;
}

/** A list of purchases read as a whole: every figure is a sum or a count of what he holds, and nothing is estimated. */
export function analyse(txs: DailyTx[]): MonthAnalysis {
  const cents = (n: number): number => Math.round(n * 100) / 100;
  const bought = txs.filter((t) => t.amount > 0);
  const total = cents(txs.reduce((s, t) => s + t.amount, 0));
  const byKind = new Map<DailyCat, { sum: number; count: number }>();
  const byShop = new Map<string, { name: string; sum: number; count: number; at: string }>();
  for (const t of txs) {
    const k = byKind.get(t.cat) ?? { sum: 0, count: 0 };
    byKind.set(t.cat, { sum: k.sum + t.amount, count: k.count + (t.amount > 0 ? 1 : 0) });
    const key = merchantKey(t.merchant);
    if (!key) continue;
    const shop = byShop.get(key) ?? { name: t.merchant.trim(), sum: 0, count: 0, at: "" };
    // The name as the latest purchase there wrote it.
    byShop.set(key, { name: t.at >= shop.at ? t.merchant.trim() : shop.name, sum: shop.sum + t.amount, count: shop.count + (t.amount > 0 ? 1 : 0), at: t.at >= shop.at ? t.at : shop.at });
  }
  const spent = [...byKind.entries()]
    .map(([key, v]) => ({ key, sum: cents(v.sum), count: v.count }))
    .filter((k) => k.sum > 0)
    .sort((a, b) => b.sum - a.sum);
  const kindsSum = spent.reduce((t, k) => t + k.sum, 0);
  const shares = wholeParts(spent.map((k) => (k.sum / kindsSum) * 100), spent.length > 0 ? 100 : 0);
  const wholes = wholeParts(spent.map((k) => k.sum));
  const kinds = spent.map((k, i) => ({ ...k, share: shares[i] ?? 0, whole: wholes[i] ?? 0 }));
  const shops = [...byShop.values()]
    .map((v) => ({ name: v.name, sum: cents(v.sum), count: v.count }))
    .filter((v) => v.sum > 0 && v.count > 0)
    .sort((a, b) => b.sum - a.sum || b.count - a.count)
    .slice(0, 5);
  const biggest = bought.reduce<DailyTx | null>((top, t) => (top == null || t.amount > top.amount ? t : top), null);
  return { total, count: bought.length, average: bought.length > 0 ? Math.round(bought.reduce((s, t) => s + t.amount, 0) / bought.length) : 0, kinds, shops, biggest };
}

// ------------------------------------------------------------------ words and small tools

/** Riyals with at most two decimals, and only when there are some: «85.5», «1,900». */
/** A count of purchases as Arabic says it: «عملية واحدة», «عمليتين», «5 عمليات», «102 عملية». */
export const opsAr = (n: number): string => (n === 1 ? "عملية واحدة" : n === 2 ? "عمليتين" : n <= 10 ? `${n} عمليات` : `${n} عملية`);

export const moneyAr = (n: number): string => (Math.round(Math.abs(n) * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });

/** Riyadh's date and time now, «2026-11-26T13:05». */
export function riyadhNow(now: Date = new Date()): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** A store's name as we look it up: folded, without digits, branch numbers and punctuation. «PANDA RIYADH 12» → «panda riyadh». */
export const merchantKey = (name: string): string =>
  foldName(name)
    .replace(/[0-9٠-٩#*_.\-،,/\\|()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);

/** A store of «المكتبة» as far as a purchase needs it. */
export interface KnownStore {
  slug: string;
  nameAr: string;
  nameEn?: string | null;
  category: string;
}

/**
 * The kind of spending a store belongs to, or null when we cannot tell and he is asked, once. In order: what he
 * answered for this store before; a store of «المكتبة» named in it; the names «وين بتدفع؟» reads (lib/pay-here.ts).
 */
export function categoryOf(merchant: string, answered: Record<string, DailyCat>, stores: KnownStore[]): DailyCat | null {
  const key = merchantKey(merchant);
  if (!key) return null;
  if (answered[key]) return answered[key];
  const padded = ` ${key} `;
  const named = (name: string | null | undefined): boolean => {
    const n = name ? merchantKey(name) : "";
    return n.length >= 3 && padded.includes(` ${n} `);
  };
  const store = stores.find((s) => named(s.nameAr) || named(s.nameEn) || named(s.slug));
  if (store && isCat(store.category)) return store.category;
  // A store's whole name, never one he is still typing: whole words only.
  return placeCategory(key, false);
}

export const newId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** The pace against the plan, in his words. Past the whole budget, the big number says so itself («تجاوزت ميزانيتك بـ…»). */
export function paceAr(p: MonthPlan): string {
  if (p.gap > 0) return `زايد ${moneyAr(Math.round(p.gap))} ر.س عن خطتك`;
  if (p.gap < 0) return `أقل من خطتك بـ${moneyAr(Math.round(-p.gap))} ر.س`;
  return "ماشي على خطتك";
}
