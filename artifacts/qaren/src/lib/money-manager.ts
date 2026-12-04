import { MONTHS_AR, analyse, catLabel, cycleBefore, cycleLabel, cycleOf, inCycle, merchantKey, moneyAr, opsAr, spentUntil, wholeParts, type Cycle, type DailyCat, type DailyTx, type MonthAnalysis } from "./daily";
import { activeFirst, addDays, amountOf, dateAr, daysBetween, totals, upcoming, type Commitment, type Upcoming } from "./commitments";

/**
 * «مديرك المالي» on «صرفي» (2 Dec 2026). The owner, of the personal-finance board he saw on his phone: «he is not
 * asking anything, please use it as source to design it». The page had promised it under «قريباً»: «مديرك المالي
 * الذكي يعطيك نصايح من أرقامك أنت».
 *
 * A board he opens and reads: what he spent and on what, week by week, against the month before, what looks odd,
 * what his commitments take and what is due next, and which card paid. It is filled from what «صرفي» already holds
 * (his statement's purchases and the ones he recorded) and from «التزاماتي». The rules:
 *  - it asks him nothing: no budget, no answers, no setup. With nothing to read, it says what to give it, once;
 *  - every figure is a sum or a count of what he holds. Nothing is estimated and no language model writes a number;
 *    nothing leaves his device for it;
 *  - it reads and says. It moves no money and cancels nothing;
 *  - what looks odd is put to him as something to check, never as a verdict: two equal payments on one day may be
 *    two coffees;
 *  - one month is never set against another unless his purchases cover both (a statement that starts mid-month is
 *    not a small month);
 *  - a month his purchases only partly cover says so beside its name, its weeks out of their reach carry no number
 *    (unknown is not zero), and the board does not open on it when a better covered month is there;
 *  - the notes were tried on the owner's two real statements (2 Dec 2026, read on this machine only, nothing of them
 *    kept): a service charged by use is not a double charge, and a restaurant visited once a month is not a price
 *    that rose. `twiceOf` and `risesOf` say how each is told apart.
 */

const cents = (n: number): number => Math.round(n * 100) / 100;
const dayOf = (t: Pick<DailyTx, "at">): string => t.at.slice(0, 10);

export interface ManagerData {
  txs: DailyTx[];
  startDay: number;
  /** Riyadh's date today, «2026-12-02». */
  today: string;
  commitments: Commitment[];
}

export interface ManagerMonth {
  cycle: Cycle;
  /** «نوفمبر 2026», or the two ends of a month that does not start on the 1st. */
  label: string;
  /** A month of the calendar: it starts on the 1st. */
  calendar: boolean;
  /** The word on its chip: «نوفمبر»; «من 27 أكتوبر» for a month that does not start on the 1st. */
  short: string;
  /** Today's month, still running. */
  current: boolean;
  /** What its purchases came to, with what came back taken off. */
  total: number;
  /** How many purchases. */
  count: number;
  /** The first and the last day he has a purchase on. */
  first: string;
  last: string;
  /** His purchases reach the month's start (within `EDGE_DAYS`), so it can be read from its first day. */
  fromStart: boolean;
  /** They reach its end (within `EDGE_DAYS`); never so for today's month, which has not ended. */
  toEnd: boolean;
  /** They reach both ends, and the month has ended: it can be set whole against another. */
  whole: boolean;
}

/** How far from a month's end a first or last purchase may be for the month to count as covered there. */
export const EDGE_DAYS = 9;
/** The most months the board offers, the latest first. */
export const MONTHS_SHOWN = 3;

/** His months that hold purchases, the latest first. */
export function managerMonths(d: Pick<ManagerData, "txs" | "startDay" | "today">): ManagerMonth[] {
  const now = cycleOf(d.today, d.startDay).start;
  const byStart = new Map<string, { cycle: Cycle; txs: DailyTx[] }>();
  for (const t of d.txs) {
    const c = cycleOf(dayOf(t), d.startDay);
    const m = byStart.get(c.start) ?? { cycle: c.start === now ? cycleOf(d.today, d.startDay) : { ...c, dayNo: c.days }, txs: [] };
    m.txs.push(t);
    byStart.set(c.start, m);
  }
  return [...byStart.values()]
    .map(({ cycle, txs }) => {
      const bought = txs.filter((t) => t.amount > 0);
      const days = bought.map(dayOf).sort();
      const first = days[0] ?? cycle.start;
      const last = days[days.length - 1] ?? cycle.start;
      const label = cycleLabel(cycle);
      const [, startMonth, startDate] = cycle.start.split("-").map(Number) as [number, number, number];
      const calendar = startDate === 1 && cycle.end.slice(0, 7) === cycle.start.slice(0, 7);
      const name = MONTHS_AR[startMonth - 1]!;
      const current = cycle.start === now;
      const fromStart = daysBetween(cycle.start, first) <= EDGE_DAYS;
      const toEnd = !current && daysBetween(last, cycle.end) <= EDGE_DAYS;
      return {
        cycle,
        label,
        calendar,
        short: calendar ? name : `من ${startDate} ${name}`,
        current,
        total: cents(txs.reduce((s, t) => s + t.amount, 0)),
        count: bought.length,
        first,
        last,
        fromStart,
        toEnd,
        whole: fromStart && toEnd,
      };
    })
    .filter((m) => m.count > 0)
    .sort((a, b) => (a.cycle.start < b.cycle.start ? 1 : -1));
}

/** Today's month is the one to open on once it is this many days in; before that it holds too little to read. */
export const OPEN_AFTER = 7;

/**
 * The month the board opens on. A statement nearly always ends with a few days of a month (the day he took it from
 * his bank), and a board opened on those few days says little. So: today's month once it is past its first week, or
 * when it is all he holds; a month that ended, when his purchases cover it whole; and otherwise the month before,
 * when that one is covered better. He can still pick any of them.
 */
export function openingOf(months: ManagerMonth[]): ManagerMonth | null {
  const [latest, before] = months;
  if (!latest) return null;
  if (!before) return latest;
  if (latest.current) return latest.cycle.dayNo > OPEN_AFTER ? latest : before;
  return latest.whole || !before.whole ? latest : before;
}

// ------------------------------------------------------------------ week by week

export interface Week {
  from: string;
  to: string;
  /**
   * The day it starts on, «8/11». Not «8–14»: in a line that reads from the right the two numbers change places, and
   * «14–8» can be read either way.
   */
  label: string;
  /** What the week's purchases came to; never below zero (a week of refunds draws no bar). */
  sum: number;
  /** It has not begun: a week of today's month that is still ahead. */
  ahead: boolean;
  /** His purchases do not reach it (a statement that starts or ends inside the month): nothing is known of it, which is not the same as nothing spent. */
  outside: boolean;
}

/**
 * A month cut into seven-day weeks from its first day; the last one takes what is left (one to seven days).
 * `covered` is the stretch of the month his purchases reach, when that is not all of it.
 */
export function weeksOf(txs: DailyTx[], cycle: Cycle, today: string, covered?: { from: string; to: string }): Week[] {
  const weeks: Week[] = [];
  for (let from = cycle.start; from <= cycle.end; from = addDays(from, 7)) {
    const end = addDays(from, 6);
    const to = end > cycle.end ? cycle.end : end;
    const sum = cents(txs.filter((t) => dayOf(t) >= from && dayOf(t) <= to).reduce((s, t) => s + t.amount, 0));
    const ahead = from > today;
    weeks.push({ from, to, label: dateAr(from), sum: Math.max(0, sum), ahead, outside: !ahead && covered != null && (to < covered.from || from > covered.to) });
  }
  return weeks;
}

// ------------------------------------------------------------------ against the month before

export interface Compare {
  /** The month before as a sentence names it after «من»: «أكتوبر», or «الشهر اللي قبله» when months do not start on the 1st. */
  before: string;
  now: number;
  then: number;
  /** now − then: above zero he spent more. */
  by: number;
  /** Today's month is read against the same number of days of the month before, not against its whole. */
  sameDay: boolean;
  /** The kind of spending that moved most the same way, when one did. */
  kind: { key: DailyCat; by: number } | null;
}

/**
 * A month against the one before it, when his purchases cover both: a month that ended against a whole month, and
 * today's month against the same days of the last one. Null when either is not covered, so a statement that starts
 * on the 15th never makes that month look cheap.
 */
export function compareOf(d: Pick<ManagerData, "txs" | "startDay" | "today">, month: ManagerMonth, months: ManagerMonth[] = managerMonths(d)): Compare | null {
  const prev = cycleBefore(month.cycle, d.startDay);
  const before = months.find((m) => m.cycle.start === prev.start);
  if (!before || !before.fromStart || !month.fromStart) return null;
  const sameDay = month.current;
  if (!sameDay && !(month.whole && before.whole)) return null;
  // Today's month: both read to the same day. The month before must reach that far.
  const dayNo = sameDay ? month.cycle.dayNo : month.cycle.days;
  if (sameDay && daysBetween(before.cycle.start, before.last) + 1 < Math.min(dayNo, before.cycle.days) - EDGE_DAYS) return null;
  const until = (c: Cycle, n: number, txs: DailyTx[]) => (sameDay ? spentUntil(txs, c, n) : cents(txs.filter((t) => inCycle(t, c)).reduce((s, t) => s + t.amount, 0)));
  const now = until(month.cycle, dayNo, d.txs);
  const then = until(before.cycle, dayNo, d.txs);
  const by = cents(now - then);
  let kind: Compare["kind"] = null;
  for (const key of new Set(d.txs.map((t) => t.cat))) {
    const of = d.txs.filter((t) => t.cat === key);
    const moved = cents(until(month.cycle, dayNo, of) - until(before.cycle, dayNo, of));
    if (Math.sign(moved) === Math.sign(by) && Math.abs(moved) >= 1 && (kind == null || Math.abs(moved) > Math.abs(kind.by))) kind = { key, by: moved };
  }
  return { before: before.calendar ? before.short : "الشهر اللي قبله", now, then, by, sameDay, kind };
}

// ------------------------------------------------------------------ what looks odd

/** Below this a repeated amount is everyday life (a coffee, a parking ticket), not something to check. */
export const TWICE_MIN = 50;
/** Past this many on one day, the same amount is how the shop is paid (tickets, top-ups), not a slip. */
export const TWICE_MOST = 3;

export interface Twice {
  day: string;
  /** The shop as his purchase wrote it. */
  merchant: string;
  amount: number;
  times: number;
}

/**
 * The same amount at the same shop on the same day, twice or three times: the dearest first. `all` is everything he
 * holds, read for the shop's habit: one that takes an equal amount more than once a day on more days than one is
 * paid that way (a service charged by use, a top-up of a fixed sum), so none of its days is put to him. His real
 * statements showed it: without this, such a service filled the note every month.
 */
export function twiceOf(txs: DailyTx[], all: DailyTx[] = txs): Twice[] {
  const repeatDays = new Map<string, Set<string>>();
  const seen = new Map<string, number>();
  for (const t of all) {
    const shop = merchantKey(t.merchant);
    if (!shop || t.amount <= 0) continue;
    const key = `${dayOf(t)}|${shop}|${t.amount.toFixed(2)}`;
    const times = (seen.get(key) ?? 0) + 1;
    seen.set(key, times);
    if (times === 2) repeatDays.set(shop, (repeatDays.get(shop) ?? new Set<string>()).add(dayOf(t)));
  }
  const groups = new Map<string, Twice & { shop: string }>();
  for (const t of txs) {
    const shop = merchantKey(t.merchant);
    if (!shop || t.amount < TWICE_MIN) continue;
    const key = `${dayOf(t)}|${shop}|${t.amount.toFixed(2)}`;
    const g = groups.get(key);
    if (g) g.times += 1;
    else groups.set(key, { day: dayOf(t), merchant: t.merchant.trim(), amount: t.amount, times: 1, shop });
  }
  return [...groups.values()]
    .filter((g) => g.times > 1 && g.times <= TWICE_MOST && (repeatDays.get(g.shop)?.size ?? 0) <= 1)
    .sort((a, b) => b.amount - a.amount || (a.day < b.day ? 1 : -1))
    .map(({ shop: _shop, ...g }) => g);
}

/** A payment counts as risen from this much: five riyals and a twentieth of what it was. */
export const RISE_MIN = 5;
export const RISE_SHARE = 0.05;
const risen = (from: number, to: number): boolean => to - from >= Math.max(RISE_MIN, from * RISE_SHARE);
/** At a shop, past half as much again it is another purchase, not the same one grown dearer. */
export const RISE_MOST = 0.5;
/**
 * The kinds a monthly payment lives in: subscriptions and bills. A restaurant or a supermarket he went to once in each
 * of two months is a different basket each time (his real statements showed such a «rise»), so those kinds are left out.
 */
export const RISE_KINDS: readonly DailyCat[] = ["online", "international", "other"];

export interface Rise {
  name: string;
  from: number;
  to: number;
  by: number;
  /** The month it rose in, by its first day: the later of the two. */
  month: string;
  /** That month's name. */
  when: string;
}

/**
 * What he pays once a month and paid more for than the month before: a shop with one purchase in each of two months
 * that follow each other, of a kind a subscription or a bill is filed under, dearer by `RISE_MOST` at most; and a
 * commitment of «التزاماتي» whose amount changes and whose last two months he entered (a bill's own history: any
 * rise). The largest rise first.
 */
export function risesOf(d: Pick<ManagerData, "txs" | "startDay" | "commitments">): Rise[] {
  const out: Rise[] = [];
  const shops = new Map<string, Map<string, DailyTx[]>>();
  for (const t of d.txs) {
    const shop = merchantKey(t.merchant);
    if (!shop || t.amount <= 0) continue;
    const start = cycleOf(dayOf(t), d.startDay).start;
    const months = shops.get(shop) ?? new Map<string, DailyTx[]>();
    months.set(start, [...(months.get(start) ?? []), t]);
    shops.set(shop, months);
  }
  for (const months of shops.values()) {
    const once = [...months.entries()].filter(([, list]) => list.length === 1).sort((a, b) => (a[0] < b[0] ? 1 : -1));
    const [late, early] = once;
    if (!late || !early) continue;
    const lateCycle = cycleOf(late[0], d.startDay);
    if (cycleBefore(lateCycle, d.startDay).start !== early[0]) continue;
    const to = late[1][0]!;
    const from = early[1][0]!;
    if (RISE_KINDS.includes(to.cat) && risen(from.amount, to.amount) && cents(to.amount) <= cents(from.amount * (1 + RISE_MOST))) out.push({ name: to.merchant.trim(), from: from.amount, to: to.amount, by: cents(to.amount - from.amount), month: late[0], when: cycleLabel({ ...lateCycle, dayNo: lateCycle.days }) });
  }
  for (const c of activeFirst(d.commitments)) {
    if (!c.variable || c.history.length < 2) continue;
    const [early, late] = [...c.history].sort((a, b) => (a.month < b.month ? -1 : 1)).slice(-2);
    if (!early || !late || !risen(early.amount, late.amount)) continue;
    const [y, m] = late.month.split("-").map(Number) as [number, number];
    const follows = early.month === `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, "0")}`;
    if (follows) out.push({ name: c.name, from: early.amount, to: late.amount, by: cents(late.amount - early.amount), month: `${late.month}-01`, when: `${MONTHS_AR[m - 1]} ${y}` });
  }
  return out.sort((a, b) => b.by - a.by);
}

/** A purchase under this is a small one. */
export const SMALL_UNDER = 30;

/** The small purchases of a list: how many, and what they came to. */
export function smallOf(txs: DailyTx[]): { count: number; sum: number } {
  const small = txs.filter((t) => t.amount > 0 && t.amount < SMALL_UNDER);
  return { count: small.length, sum: cents(small.reduce((s, t) => s + t.amount, 0)) };
}

// ------------------------------------------------------------------ which card paid

export interface CardShare {
  /** «card:42», «debit» (his account's own card) or «none» (he did not say). */
  key: string;
  cardId: number | null;
  debit: boolean;
  sum: number;
  count: number;
  /** Whole per cent of the list; the shares add up to 100. */
  share: number;
}

/** A list of purchases by what paid for them, the largest first. */
export function byCardOf(txs: DailyTx[]): CardShare[] {
  const groups = new Map<string, { cardId: number | null; debit: boolean; sum: number; count: number }>();
  for (const t of txs) {
    const key = t.cardId != null ? `card:${t.cardId}` : t.debit ? "debit" : "none";
    const g = groups.get(key) ?? { cardId: t.cardId, debit: t.debit === true && t.cardId == null, sum: 0, count: 0 };
    groups.set(key, { ...g, sum: g.sum + t.amount, count: g.count + (t.amount > 0 ? 1 : 0) });
  }
  const rows = [...groups.entries()].map(([key, g]) => ({ key, ...g, sum: cents(g.sum) })).filter((g) => g.sum > 0).sort((a, b) => b.sum - a.sum);
  const all = rows.reduce((s, g) => s + g.sum, 0);
  const shares = wholeParts(rows.map((g) => (g.sum / all) * 100), rows.length > 0 ? 100 : 0);
  return rows.map((g, i) => ({ ...g, share: shares[i] ?? 0 }));
}

// ------------------------------------------------------------------ the short notes

export interface Insight {
  key: "twice" | "rise" | "more" | "less" | "top" | "small";
  title: string;
  text: string;
}

/** A month against the one before is worth a note from a twentieth of it and a hundred riyals. */
export const MOVE_MIN = 100;
export const MOVE_SHARE = 0.05;
/** One kind of spending is worth a note when it took this share of the month. */
export const TOP_SHARE = 40;
/** Small purchases are worth a note from this many, and from this sum. */
export const SMALL_COUNT = 10;
export const SMALL_SUM = 200;
export const INSIGHTS_MAX = 3;

const riyals = (n: number): string => moneyAr(Math.round(Math.abs(n)));

/**
 * The notes of a month, three at most, the ones to act on first: an amount taken twice, a payment that rose, the
 * kind of spending that moved most against the month before, the kind that took most of the month, the small purchases.
 */
export function insightsOf(d: Pick<ManagerData, "txs" | "startDay" | "today" | "commitments">, month: ManagerMonth, analysis: MonthAnalysis, compare: Compare | null): Insight[] {
  const inMonth = d.txs.filter((t) => inCycle(t, month.cycle));
  const out: Insight[] = [];
  const twice = twiceOf(inMonth, d.txs);
  if (twice[0]) {
    const t = twice[0];
    out.push({
      key: "twice",
      title: "نفس المبلغ مرتين في يوم واحد",
      text: `${moneyAr(t.amount)} ريال عند ${t.merchant} يوم ${dateAr(t.day)}${t.times > 2 ? `، ${t.times} مرات` : ""}. تأكد إنه مو خصم مكرر.${twice.length > 1 ? ` ومثله ${twice.length - 1} غيره.` : ""}`,
    });
  }
  const rise = risesOf(d).find((r) => r.month === month.cycle.start);
  if (rise) out.push({ key: "rise", title: "مبلغ زاد عليك", text: `${rise.name}: كان ${moneyAr(rise.from)} وصار ${moneyAr(rise.to)} ريال.` });
  // The month against the one before is on the board's plate already; the note adds what the plate does not say: the
  // kind of spending behind it. With no such kind there is nothing to add.
  if (compare && compare.kind && Math.abs(compare.by) >= Math.max(MOVE_MIN, compare.then * MOVE_SHARE)) {
    const more = compare.by > 0;
    const span = compare.sameDay ? `نفس الأيام من ${compare.before}` : compare.before;
    out.push({
      key: more ? "more" : "less",
      title: `${more ? "أكبر زيادة" : "أكبر نزول"}: ${catLabel(compare.kind.key)}`,
      text: `${more ? "زاد" : "نزل"} ${riyals(compare.kind.by)} ريال عن ${span}.`,
    });
  }
  const top = analysis.kinds[0];
  if (top && top.key !== "other" && top.share >= TOP_SHARE) out.push({ key: "top", title: `${top.share}% من صرفك على ${catLabel(top.key)}`, text: `${moneyAr(top.whole)} ريال في ${opsAr(top.count)}.` });
  const small = smallOf(inMonth);
  if (small.count >= SMALL_COUNT && small.sum >= SMALL_SUM) out.push({ key: "small", title: `${opsAr(small.count)} صغيرة، مجموعها ${riyals(small.sum)} ريال`, text: `كل وحدة منها أقل من ${SMALL_UNDER} ريال.` });
  return out.slice(0, INSIGHTS_MAX);
}

// ------------------------------------------------------------------ the board

/** How far ahead the board looks for payments. */
export const DUE_DAYS = 30;
/** The payments it lists; the rest are in «التزاماتي». */
export const DUE_SHOWN = 3;

export interface Board {
  /** His months that hold purchases, the latest first, `MONTHS_SHOWN` at most. Empty: nothing to read yet. */
  months: ManagerMonth[];
  /** The month the board opens on when he has picked none (`openingOf`), or null with no purchases. */
  opening: ManagerMonth | null;
  /** The month on the board, or null with no purchases. */
  month: ManagerMonth | null;
  /** That month's purchases. */
  txs: DailyTx[];
  analysis: MonthAnalysis | null;
  weeks: Week[];
  compare: Compare | null;
  insights: Insight[];
  cards: CardShare[];
  /** «التزاماتي»: how many he still pays, and what they take a month. */
  subs: { count: number; month: number };
  /** Payments in the `DUE_DAYS` from today, the nearest first, and what they come to. */
  due: { rows: Upcoming[]; sum: number };
}

/** The stretch of a month his purchases reach: from its first day or his first purchase, to its last day, today, or his last purchase. */
const coveredOf = (m: ManagerMonth, today: string): { from: string; to: string } => ({ from: m.fromStart ? m.cycle.start : m.first, to: m.current ? today : m.toEnd ? m.cycle.end : m.last });

/** The board for one of his months (by its first day), or for the one it opens on (`openingOf`). */
export function boardOf(d: ManagerData, start?: string | null): Board {
  const all = managerMonths(d);
  const months = all.slice(0, MONTHS_SHOWN);
  const opening = openingOf(months);
  const month = months.find((m) => m.cycle.start === start) ?? opening;
  const live = activeFirst(d.commitments);
  const rows = upcoming(d.commitments, d.today, DUE_DAYS).filter((r) => r.kind === "payment");
  const subs = { count: live.length, month: totals(d.commitments).month };
  const due = { rows, sum: cents(rows.reduce((s, r) => s + amountOf(r.item), 0)) };
  if (!month) return { months, opening, month: null, txs: [], analysis: null, weeks: [], compare: null, insights: [], cards: [], subs, due };
  const txs = d.txs.filter((t) => inCycle(t, month.cycle));
  const analysis = analyse(txs);
  const compare = compareOf(d, month, all);
  return { months, opening, month, txs, analysis, weeks: weeksOf(txs, month.cycle, d.today, coveredOf(month, d.today)), compare, insights: insightsOf(d, month, analysis, compare), cards: byCardOf(txs), subs, due };
}
