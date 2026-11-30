import { amountOf, daysAr, totals, upcoming, type CommitState, type Upcoming } from "./commitments";
import { budgetOf, cycleOf, inCycle, monthPlan, planTxs, spentIn, type DailyState, type Pace } from "./daily";
import { balanceOf, type DealsState } from "./deals";
import { UPGRADE_MIN_GAIN, daysLeft, num, type HeldLine, type HeldResult, type ResultState, type SuggestedWallet, type WalletOffer } from "./my-wallet";

/**
 * «محفظتي» as a dashboard (27 Nov 2026, the owner: «make it super smart dashboard, not like this boring»).
 *
 * Nothing here is a new figure. Every number is one the page already holds: the wallet engine's reply (his cards, the
 * wallet we suggest, the gap between them), the offers on his cards, and what he keeps on this device in «صرفي»,
 * «التزاماتي» and «عروضي». This file only chooses which of them to say first, and how the bars are cut.
 */

// ------------------------------------------------------------------ how much of the possible his cards take

/**
 * His cards' yearly return as a share of the suggested wallet's, 0 to 100. The criterion is the wallet we suggest for
 * the same spend, after fees; the page says so beside the figure. Null when there is nothing to measure against.
 */
export function reachOf(heldNet: number | null, sugNet: number | null): number | null {
  if (heldNet == null || sugNet == null || sugNet <= 0) return null;
  if (heldNet >= sugNet) return 100;
  return Math.max(0, Math.min(100, Math.round((heldNet / sugNet) * 100)));
}

// ------------------------------------------------------------------ who carries the spend, who brings the return

export interface CardShare {
  cardId: number;
  /** Riyals a month this card carries, and its share of the spend the cards carry. */
  monthly: number;
  spendPct: number;
  /** Its rewards a year, and its share of the wallet's rewards. */
  rewards: number;
  backPct: number;
}

/** Whole percentages that add up to 100 (largest remainder), so a bar never ends short or long. */
export function wholeShares(values: number[]): number[] {
  const total = values.reduce((t, v) => t + Math.max(0, v), 0);
  if (total <= 0) return values.map(() => 0);
  const exact = values.map((v) => (Math.max(0, v) / total) * 100);
  const floors = exact.map(Math.floor);
  let rest = 100 - floors.reduce((t, v) => t + v, 0);
  const order = exact.map((v, i) => ({ i, frac: v - Math.floor(v) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (rest <= 0) break;
    floors[i] = (floors[i] ?? 0) + 1;
    rest -= 1;
  }
  return floors;
}

export function sharesOf(cards: Pick<HeldResult, "cardId" | "monthlySpend" | "rewardsSar">[]): CardShare[] {
  const spend = wholeShares(cards.map((c) => c.monthlySpend));
  const back = wholeShares(cards.map((c) => c.rewardsSar));
  return cards.map((c, i) => ({ cardId: c.cardId, monthly: c.monthlySpend, spendPct: spend[i] ?? 0, rewards: Math.max(0, c.rewardsSar), backPct: back[i] ?? 0 }));
}

// ------------------------------------------------------------------ the ring of his spend

export interface Slice {
  category: string;
  categoryAr: string;
  cardId: number;
  monthly: number;
  ratePct: number | null;
  /** Its share of the ring, in hundredths of the circle, and where it starts. */
  pct: number;
  start: number;
  /** Which of its card's kinds of spending this is (0 for the largest): the card's colour, a step lighter each time. */
  shade: number;
}

/**
 * His monthly spend as a ring: one slice for each kind of spending he wrote, the slices of one card side by side (in
 * the order the cards are shown), each card's largest first.
 */
export function slicesOf(guide: Pick<HeldLine, "category" | "categoryAr" | "cardId" | "monthly" | "ratePct">[], cardOrder: number[]): Slice[] {
  const rows = guide.filter((g) => g.monthly > 0);
  const total = rows.reduce((t, g) => t + g.monthly, 0);
  if (total <= 0) return [];
  const place = (id: number) => {
    const i = cardOrder.indexOf(id);
    return i < 0 ? cardOrder.length : i;
  };
  const sorted = [...rows].sort((a, b) => place(a.cardId) - place(b.cardId) || b.monthly - a.monthly);
  let start = 0;
  const seen = new Map<number, number>();
  return sorted.map((g) => {
    const pct = (g.monthly / total) * 100;
    const shade = seen.get(g.cardId) ?? 0;
    seen.set(g.cardId, shade + 1);
    const slice: Slice = { category: g.category, categoryAr: g.categoryAr, cardId: g.cardId, monthly: g.monthly, ratePct: g.ratePct, pct, start, shade };
    start += pct;
    return slice;
  });
}

// ------------------------------------------------------------------ his month, from this device

export interface MonthView {
  daily: { set: boolean; budget: number; spent: number; left: number; pct: number; pace: Pace; daysLeft: number; count: number };
  commit: { count: number; month: number; next: Upcoming | null };
  deals: { confirmed: number; pending: number };
}

/** What «صرفي», «التزاماتي» and «عروضي» hold on this device today. Read only. */
export function monthOf(daily: DailyState, commit: CommitState, deals: DealsState, today: string): MonthView {
  const cycle = cycleOf(today, daily.startDay);
  const budget = budgetOf(daily.limits);
  // The month's plan is what he recorded himself: a statement's purchases are filed under his months, apart from it.
  const mine = planTxs(daily.txs);
  const spent = spentIn(mine, cycle);
  const plan = monthPlan(budget, spent, cycle.days, cycle.dayNo);
  const active = commit.items.filter((c) => c.status === "active");
  return {
    daily: {
      set: daily.set && budget > 0,
      budget,
      spent,
      left: plan.left,
      pct: budget > 0 ? Math.max(0, Math.min(100, Math.round((spent / budget) * 100))) : 0,
      pace: plan.pace,
      daysLeft: plan.daysLeft,
      count: mine.filter((t) => inCycle(t, cycle)).length,
    },
    commit: { count: active.length, month: totals(commit.items).month, next: upcoming(commit.items, today)[0] ?? null },
    deals: balanceOf(deals),
  };
}

// ------------------------------------------------------------------ what to say first

export type InsightKind = "costly" | "add" | "lost" | "over" | "due" | "offer" | "idle" | "fine" | "quiet" | "empty";

export interface Insight {
  kind: InsightKind;
  /** gain: riyals he can add. cost: riyals leaving. time: a date coming. good: nothing to do. */
  tone: "gain" | "cost" | "time" | "good";
  title: string;
  line: string;
  /** «plan»: the suggested cards on this page. «pick»: the card picker. Anything else is an address. */
  go: { label: string; to: string } | null;
  /** The figure rests on a card the data team has not checked yet: it is marked «تقدير». */
  estimate?: boolean;
}

export interface InsightInput {
  heldCount: number;
  state: ResultState;
  gapFirst: boolean;
  sug: Pick<SuggestedWallet, "added" | "costly" | "gap" | "checked"> | null;
  /** His own cards' figures. */
  held: Pick<HeldResult, "cardId" | "monthlySpend" | "fee">[];
  nameOf: (cardId: number) => string;
  /** «الريال الضائع» this month in «صرفي»: riyals, and in how many purchases. */
  lost: { total: number; count: number } | null;
  month: MonthView | null;
  /** The offers on his own cards. */
  offers: Pick<WalletOffer, "merchantAr" | "pct" | "titleAr" | "endsAt" | "cardsAr">[];
  today: string;
}

export const INSIGHTS_MAX = 4;
/** An offer is worth a line once it ends within a week; a payment, within three days. */
export const OFFER_SOON_DAYS = 7;
export const DUE_SOON_DAYS = 3;

const listAr = (items: string[]): string => items.join(" و");
const purchasesAr = (n: number): string => (n === 1 ? "عملية وحدة" : n === 2 ? "عمليتين" : n <= 10 ? `${n} عمليات` : `${n} عملية`);
const endsAr = (days: number): string => (days <= 0 ? "ينتهي اليوم" : days === 1 ? "ينتهي بكرة" : days === 2 ? "ينتهي بعد يومين" : `ينتهي بعد ${days} أيام`);
const money = (n: number): string => (Number.isInteger(n) ? num(n) : n.toFixed(1));

/**
 * The lines of «وش نشوف في محفظتك», most riyals first: a card that costs him, the card that adds the most, riyals he
 * lost this month, a budget he is ahead of, a payment in three days, an offer ending this week, a card at rest, and
 * last, when his cards need no other, the good line. With nothing at all to say, one quiet line. At most four.
 */
export function insightsOf(x: InsightInput): Insight[] {
  const out: Insight[] = [];
  if (x.heldCount === 0) {
    out.push({ kind: "empty", tone: "gain", title: "أضف بطاقاتك اللي معك", line: "نحسب كم ترجع لك الحين، ونقارنها باللي نقترحه لصرفك.", go: { label: "أضف بطاقاتي", to: "pick" } });
  }
  const costly = new Set((x.sug?.costly ?? []).map((c) => c.cardId));
  if (x.heldCount > 0) {
    for (const c of x.sug?.costly ?? []) {
      if (c.costs > 0) out.push({ kind: "costly", tone: "cost", title: `${x.nameOf(c.cardId)} تكلّفك ${num(c.costs)} ريال بالسنة`, line: "المحفظة اللي نقترحها لصرفك ما فيها هذي البطاقة.", go: null, estimate: !x.sug?.checked });
    }
    const added = x.sug?.added ?? [];
    const gap = x.sug?.gap ?? 0;
    if (added.length > 0 && gap >= UPGRADE_MIN_GAIN) {
      const first = added[0]!;
      out.push(
        added.length === 1
          ? {
              kind: "add",
              tone: "gain",
              title: `+${num(gap)} ريال بالسنة لو أضفت ${x.nameOf(first.cardId)}`,
              line: first.categoriesAr.length > 0 ? `نقترحها لصرفك على ${listAr(first.categoriesAr.slice(0, 3))}.` : "نقترحها على صرفك هذا، بعد رسومها.",
              go: { label: "شوف البطاقة", to: "plan" },
              estimate: !x.sug?.checked,
            }
          : {
              kind: "add",
              tone: "gain",
              title: `+${num(gap)} ريال بالسنة بالمحفظة اللي نقترحها`,
              line: `تضيف ${listAr(added.slice(0, 3).map((a) => x.nameOf(a.cardId)))}، بعد رسومها.`,
              go: { label: "شوف البطاقات", to: "plan" },
              estimate: !x.sug?.checked,
            },
      );
    }
  }
  if (x.lost && x.lost.total >= 1 && x.lost.count > 0) {
    out.push({ kind: "lost", tone: "cost", title: `ضاع عليك ${money(x.lost.total)} ريال هالشهر`, line: `في ${purchasesAr(x.lost.count)} دفعتها ببطاقة ترجع أقل من بطاقة ثانية معك.`, go: { label: "شوف العمليات", to: "/daily" } });
  }
  const d = x.month?.daily;
  if (d?.set && d.left < 0) {
    out.push({ kind: "over", tone: "cost", title: `تعدّيت ميزانية الشهر بـ ${money(-d.left)} ريال`, line: `صرفت ${money(d.spent)} من ${num(d.budget)} ريال.`, go: { label: "افتح صرفي", to: "/daily" } });
  } else if (d?.set && d.pace === "over") {
    out.push({ kind: "over", tone: "cost", title: "صرفك هالشهر أسرع من ميزانيتك", line: `صرفت ${money(d.spent)} من ${num(d.budget)} ريال، و${daysAr(d.daysLeft)}.`, go: { label: "افتح صرفي", to: "/daily" } });
  }
  const due = x.month?.commit.next;
  if (due && due.daysLeft <= DUE_SOON_DAYS) {
    out.push({
      kind: "due",
      tone: "time",
      title: due.kind === "ends" ? `نهاية التجربة أو العقد: ${due.item.name}، ${daysAr(due.daysLeft)}` : `${due.item.name}: ${daysAr(due.daysLeft)}`,
      line: `${money(amountOf(due.item))} ريال، من «التزاماتي».`,
      go: { label: "افتح التزاماتي", to: "/commitments" },
    });
  }
  if (x.heldCount > 0) {
    const soon = x.offers
      .map((o) => ({ o, days: daysLeft(o.endsAt, x.today) }))
      .filter(({ days }) => days >= 0 && days <= OFFER_SOON_DAYS)
      .sort((a, b) => a.days - b.days)[0];
    if (soon) {
      out.push({
        kind: "offer",
        tone: "time",
        title: `عرض ${soon.o.merchantAr} ${endsAr(soon.days)}`,
        line: `${soon.o.pct != null ? `${money(soon.o.pct)}% ` : ""}على ${soon.o.cardsAr || "بطاقتك"}، حسب شروط البنك.`,
        go: { label: "شوف العروض", to: "/offers" },
      });
    }
    for (const c of x.held) {
      if (c.monthlySpend > 0 || costly.has(c.cardId)) continue;
      out.push({ kind: "idle", tone: "cost", title: `${x.nameOf(c.cardId)} ما تحتاجها على صرفك`, line: c.fee > 0 ? `ما تشيل شي من صرفك، ورسومها ${num(c.fee)} ريال بالسنة.` : "ما لها نوع صرف ترجع فيه أكثر من بطاقاتك الثانية.", go: null });
    }
  }
  if (x.heldCount > 0 && x.state === "fine" && x.gapFirst && !out.some((i) => i.kind === "costly" || i.kind === "add")) {
    out.push({ kind: "fine", tone: "good", title: x.heldCount === 1 ? "بطاقتك ممتازة لصرفك" : "بطاقاتك ممتازة لصرفك", line: `ما لقينا بطاقة تزيدها ${num(UPGRADE_MIN_GAIN)} ريال بالسنة أو أكثر.`, go: null });
  }
  // Never an empty box: with nothing to say (and a comparison we cannot yet stand behind), the page says so.
  if (out.length === 0) out.push({ kind: "quiet", tone: "good", title: "ما فيه شي يحتاج انتباهك الحين", line: "نحسب محفظتك من جديد كل ما غيّرت صرفك أو بطاقاتك.", go: null });
  return out.slice(0, INSIGHTS_MAX);
}
