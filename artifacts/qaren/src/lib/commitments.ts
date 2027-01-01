import { noteSaved } from "./saved-sync";
import { merchantKey } from "./daily";
import { ALTS, BILL_TYPES, MOBILE_BRANDS, MOBILE_PLANS, NET_SPEEDS, READ_ON, READ_ON_3, SERVICES, altRows, TIER_AR, cheaperMatches, everyOfPlan, mapsSearch, joinNoteOf, money, nextDue, perOfPlan, planLineOf, readOnOfPlan, serviceTips, wholeRiyals, yearOfPlan, type AltBill } from "./subs-catalog";

/**
 * «التزاماتي» (26 Nov 2026, the owner's brief): everything he pays again and again (subscriptions, the phone, the
 * gym, domestic help, rent…), what it comes to a month and a year, and what falls due in the next 14 days. It takes
 * the place of «خفّض فواتيرك» and uses its catalogue (lib/subs-catalog.ts): the published plans are the ready list,
 * and the cheaper alternatives are the hint under a row.
 *
 * The rules of the brief, kept here:
 *  - no bank link, no card number, no password of any service;
 *  - never a salary; for domestic help the amount and the dates only, never a name or an ID;
 *  - insurance and instalments are followed (amount and date) and nothing is ever suggested for them;
 *  - the same for electricity, water and the rent (the owner, 29 Nov 2026: they cannot be brought down, so the page
 *    follows them and offers nothing for them; BILL_TYPES marks them `followOnly`);
 *  - we cancel nothing for him: the page shows the steps and asks whether he did;
 *  - until accounts open, all of it lives in this browser only (COMMIT_KEY), in one object that can move to an
 *    account as it is.
 */

// 28 Nov 2026 (the owner: «stc يتجدد كل 28 يوم، مو يوم ثابت بالشهر»): «four», every four weeks, for prepaid lines and
// the subscriptions that renew by days and not by the month.
export type Every = "week" | "four" | "month" | "quarter" | "half" | "year";
export const EVERY: { key: Every; label: string; perYear: number; months: number }[] = [
  { key: "week", label: "أسبوعي", perYear: 52, months: 0 },
  { key: "four", label: "كل 28 يوم", perYear: 365 / 28, months: 0 },
  { key: "month", label: "شهري", perYear: 12, months: 1 },
  { key: "quarter", label: "كل 3 أشهر", perYear: 4, months: 3 },
  { key: "half", label: "كل 6 أشهر", perYear: 2, months: 6 },
  { key: "year", label: "سنوي", perYear: 1, months: 12 },
];
const everyOf = (e: Every) => EVERY.find((x) => x.key === e) ?? EVERY[1]!;
export const everyLabel = (e: Every): string => everyOf(e).label;

export type Status = "active" | "paused" | "cancelled";

/**
 * How he pays it: one of his cards («card:95»), the phone's store (a subscription bought inside an app is cancelled
 * in the phone's settings, not at the service), SADAD, a transfer, or cash.
 */
export type PayBy = `card:${number}` | "apple" | "google" | "sadad" | "transfer" | "cash";
export const PAY_WAYS: { key: Exclude<PayBy, `card:${number}`>; label: string }[] = [
  { key: "apple", label: "متجر أبل" },
  { key: "google", label: "قوقل بلاي" },
  { key: "sadad", label: "سداد" },
  { key: "transfer", label: "تحويل" },
  { key: "cash", label: "كاش" },
];
const isPay = (v: unknown): v is PayBy => typeof v === "string" && (/^card:[1-9]\d*$/.test(v) || PAY_WAYS.some((p) => p.key === v));
export const payCardId = (p: PayBy | null): number | null => (p && p.startsWith("card:") ? Number(p.slice(5)) : null);

/** Where a commitment came from, when not typed: a published plan, a home bill's type, or a card's yearly fee. */
export type Ref = { type: "mobile"; plan: string } | { type: "service"; service: string; plan: string } | { type: "bill"; bill: string } | { type: "card"; cardId: number };

export interface Commitment {
  id: string;
  name: string;
  ref?: Ref;
  /** Riyals each time it is paid. For a changing amount, see `history`. */
  amount: number;
  /** The amount changes (electricity): he enters each month's, and the sums use the average of the last three. */
  variable: boolean;
  history: { month: string; amount: number }[];
  every: Every;
  /** The next payment's day, or null until he says. */
  next: string | null;
  pay: PayBy | null;
  /** When a free trial or a contract ends, if he said. */
  endsOn: string | null;
  status: Status;
  /** Riyals a year he keeps since he moved this to a cheaper alternative here. */
  switched: number;
  /** The internet he needs a month, for a phone plan's cheaper alternatives; null: unlimited; absent: the plan's own. */
  needGb?: number | null;
  /** The speed that is enough for him at home, megabits a second, for home internet's published prices; absent until he says. */
  needMbps?: number;
  /**
   * An instalment plan (تابي، تمارا، قسط جهاز): how many payments are left, the next one counted. Absent: it has no
   * end. Each payment marked paid takes one off; at 0 the plan is paid up, and the commitment is over: it counts for
   * nothing and is listed with the ones that are not active (30 Nov 2026, the owner: «دفعات تابي وتمارا اللي تنتهي
   * بعد كم شهر، وخلّه يحط كم باقي له دفعة»).
   */
  left?: number;
}

export interface CommitState {
  v: 1;
  items: Commitment[];
  /** What «خفّض فواتيرك» kept on this device has been brought over. */
  migrated: boolean;
  /** Cards whose yearly fee he removed from the list: not added again. */
  noFee: number[];
  /** Bank messages already counted as a payment (their fingerprints), so the same message is not counted twice. */
  paidKeys: string[];
}

export const COMMIT_KEY = "rp-commitments";
export const COMMIT_MAX = 200;
/** The most payments an instalment plan may have left: ten years of months. */
export const LEFT_MAX = 120;
export const AMOUNT_MAX = 999_999;
export const emptyCommit = (): CommitState => ({ v: 1, items: [], migrated: false, noFee: [], paidKeys: [] });

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const amountOk = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0 && v <= AMOUNT_MAX;
const round2 = (n: number): number => Math.round(n * 100) / 100;

function cleanRef(v: unknown): Ref | undefined {
  if (!v || typeof v !== "object") return undefined;
  const r = v as Record<string, unknown>;
  if (r.type === "mobile" && MOBILE_PLANS.some((p) => p.id === r.plan)) return { type: "mobile", plan: r.plan as string };
  if (r.type === "service" && SERVICES.some((s) => s.id === r.service && s.plans.some((p) => p.id === r.plan))) return { type: "service", service: r.service as string, plan: r.plan as string };
  if (r.type === "bill" && BILL_TYPES.some((b) => b.id === r.bill)) return { type: "bill", bill: r.bill as string };
  if (r.type === "card" && typeof r.cardId === "number" && Number.isInteger(r.cardId) && r.cardId > 0) return { type: "card", cardId: r.cardId };
  return undefined;
}

/** Whatever was stored, made safe. Only the fields above survive: no name of a person, no ID, nothing else. */
export function cleanCommit(raw: unknown): CommitState {
  const out = emptyCommit();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, unknown>;
  out.migrated = r.migrated === true;
  if (Array.isArray(r.noFee)) out.noFee = [...new Set(r.noFee.filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n > 0))].slice(0, 50);
  if (Array.isArray(r.paidKeys)) out.paidKeys = r.paidKeys.filter((k): k is string => typeof k === "string" && k.length <= 120).slice(-300);
  if (Array.isArray(r.items)) {
    const seen = new Set<string>();
    for (const it of r.items.slice(0, COMMIT_MAX)) {
      if (!it || typeof it !== "object") continue;
      const x = it as Record<string, unknown>;
      if (typeof x.id !== "string" || seen.has(x.id) || typeof x.name !== "string" || !x.name.trim() || !amountOk(x.amount)) continue;
      seen.add(x.id);
      const ref = cleanRef(x.ref);
      out.items.push({
        id: x.id,
        name: x.name.trim().slice(0, 60),
        ...(ref ? { ref } : {}),
        amount: round2(x.amount),
        variable: x.variable === true,
        history: Array.isArray(x.history)
          ? x.history
              .filter((h): h is { month: string; amount: number } => !!h && typeof h === "object" && /^\d{4}-\d{2}$/.test(String((h as { month?: unknown }).month)) && amountOk((h as { amount?: unknown }).amount))
              .map((h) => ({ month: h.month, amount: round2(h.amount) }))
              .slice(-24)
          : [],
        every: EVERY.some((e) => e.key === x.every) ? (x.every as Every) : "month",
        next: typeof x.next === "string" && ISO.test(x.next) ? x.next : null,
        pay: isPay(x.pay) ? x.pay : null,
        endsOn: typeof x.endsOn === "string" && ISO.test(x.endsOn) ? x.endsOn : null,
        status: x.status === "paused" || x.status === "cancelled" ? x.status : "active",
        switched: typeof x.switched === "number" && Number.isFinite(x.switched) && x.switched > 0 ? round2(x.switched) : 0,
        ...(x.needGb === null || (typeof x.needGb === "number" && x.needGb > 0) ? { needGb: x.needGb as number | null } : {}),
        ...(typeof x.needMbps === "number" && NET_SPEEDS.includes(x.needMbps) ? { needMbps: x.needMbps } : {}),
        ...(typeof x.left === "number" && Number.isInteger(x.left) && x.left >= 0 && x.left <= LEFT_MAX ? { left: x.left } : {}),
      });
    }
  }
  return out;
}

export function loadCommit(): CommitState {
  try {
    const text = window.localStorage.getItem(COMMIT_KEY);
    return text ? cleanCommit(JSON.parse(text)) : emptyCommit();
  } catch {
    return emptyCommit();
  }
}

export function saveCommit(state: CommitState): boolean {
  try {
    const text = JSON.stringify(cleanCommit(state));
    // Only a real change counts as one: the page saves again on opening, and that must not look newer than the account.
    const changed = window.localStorage.getItem(COMMIT_KEY) !== text;
    window.localStorage.setItem(COMMIT_KEY, text);
    if (changed) noteSaved("commitments");
    return true;
  } catch {
    return false;
  }
}

export const newCommitId = (): string => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const blank = (over: Partial<Commitment> & Pick<Commitment, "name" | "amount">): Commitment => ({
  id: newCommitId(),
  variable: false,
  history: [],
  every: "month",
  next: null,
  pay: null,
  endsOn: null,
  status: "active",
  switched: 0,
  ...over,
});

// ------------------------------------------------------------------ the sums

/** What one payment comes to: the amount, or for a changing one the average of the last three months he entered. */
export function amountOf(c: Pick<Commitment, "amount" | "variable" | "history">): number {
  if (!c.variable || c.history.length === 0) return c.amount;
  const last = [...c.history].sort((a, b) => (a.month < b.month ? -1 : 1)).slice(-3);
  return round2(last.reduce((s, h) => s + h.amount, 0) / last.length);
}

/** The brief's «المعادل الشهري»: the amount × how many times a year ÷ 12. */
export const monthlyOf = (c: Pick<Commitment, "amount" | "variable" | "history" | "every">): number => (amountOf(c) * everyOf(c.every).perYear) / 12;
export const yearlyOf = (c: Pick<Commitment, "amount" | "variable" | "history" | "every">): number => amountOf(c) * everyOf(c.every).perYear;

/** An instalment plan whose last payment is paid: over, though nobody cancelled it. */
export const isOver = (c: Pick<Commitment, "left">): boolean => c.left === 0;
/** Still counted: active, and not a plan that is paid up. */
const live = (c: Commitment): boolean => c.status === "active" && !isOver(c);

/**
 * The month's and the year's sums: commitments still counted only. The year is the month × 12; an instalment plan
 * adds to the year only the payments it has left, so three payments of a purchase do not read as twelve.
 */
export function totals(items: Commitment[]): { month: number; year: number } {
  const counted = items.filter(live);
  const month = round2(counted.reduce((s, c) => s + monthlyOf(c), 0));
  const ending = counted.filter((c) => c.left != null);
  if (ending.length === 0) return { month, year: round2(month * 12) };
  const lasting = round2(counted.filter((c) => c.left == null).reduce((s, c) => s + monthlyOf(c), 0));
  const rest = ending.reduce((s, c) => s + amountOf(c) * Math.min(c.left ?? 0, everyOf(c.every).perYear), 0);
  return { month, year: round2(lasting * 12 + rest) };
}

/** The ones still counted, the dearest a month first; then the paused, the cancelled, and the plans that are paid up. */
export const activeFirst = (items: Commitment[]): Commitment[] => items.filter(live).sort((a, b) => monthlyOf(b) - monthlyOf(a));
export const inactive = (items: Commitment[]): Commitment[] => items.filter((c) => !live(c));

/** The day of the last of `left` payments, the first of them on `next`. */
export function lastFrom(next: string, every: Every, left: number): string {
  let day = next;
  for (let i = 1; i < Math.min(Math.max(1, Math.round(left)), LEFT_MAX); i++) day = advance(day, every);
  return day;
}

/** «باقي دفعة وحدة», «باقي دفعتين», «باقي 3 دفعات», «باقي 11 دفعة». */
export function leftAr(n: number): string {
  if (n <= 0) return "خلصت دفعاته";
  if (n === 1) return "باقي دفعة وحدة";
  if (n === 2) return "باقي دفعتين";
  return n <= 10 ? `باقي ${n} دفعات` : `باقي ${n} دفعة`;
}

/**
 * «وفّرت مع ريال+», riyals a year: a cancelled commitment's yearly amount, and what a move to a cheaper alternative
 * keeps. A pause adds nothing. It is read from how things stand, so taking a cancellation back takes its riyals back.
 */
export const savedOf = (items: Commitment[]): number => round2(items.reduce((s, c) => s + (c.status === "cancelled" ? yearlyOf(c) : 0) + c.switched, 0));

// ------------------------------------------------------------------ dates

const dayMs = 86_400_000;
const utc = (iso: string): number => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const isoOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
export const addDays = (iso: string, days: number): string => isoOf(utc(iso) + days * dayMs);
export const daysBetween = (from: string, to: string): number => Math.round((utc(to) - utc(from)) / dayMs);

/** The payment after a payment: a week on, or the same day so many months on (the month's last day when it has none). */
export function advance(date: string, every: Every): string {
  const e = everyOf(every);
  if (e.months === 0) return addDays(date, every === "four" ? 28 : 7);
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7)) - 1 + e.months;
  const d = Number(date.slice(8, 10));
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return isoOf(Date.UTC(y, m, Math.min(d, last)));
}

/** «علّمه مدفوع»: the next payment moves on by its repeat (from today when it had no day). A changing amount is noted. */
export function markPaid(c: Commitment, today: string, paid?: number): Commitment {
  const next = advance(c.next ?? today, c.every);
  // An instalment plan has one payment fewer left; the last one paid ends it (isOver).
  const left = c.left != null ? { left: Math.max(0, c.left - 1) } : {};
  if (!c.variable || paid == null || !(paid > 0)) return { ...c, next, ...left };
  const month = (c.next ?? today).slice(0, 7);
  return { ...c, next, ...left, history: [...c.history.filter((h) => h.month !== month), { month, amount: round2(paid) }] };
}

/**
 * A bank message that is this commitment's payment. The day moves on, unless that payment was already marked paid:
 * the next day then sits more than half a repeat after the message, and marking again would skip a payment.
 */
export function paidByMessage(c: Commitment, messageDay: string, paid?: number): Commitment {
  const half: Record<Every, number> = { week: 3, four: 14, month: 15, quarter: 45, half: 90, year: 180 };
  if (c.next && daysBetween(messageDay, c.next) > half[c.every]) return c;
  return markPaid(c, messageDay, paid);
}

export const UPCOMING_DAYS = 14;
export const TRIAL_NOTICE_DAYS = 3;

export interface Upcoming {
  key: string;
  item: Commitment;
  /** A payment, or the end of a free trial or contract. */
  kind: "payment" | "ends";
  /** The payment's day, or the day the trial ends. */
  date: string;
  /** Days from today: below zero, a payment whose day passed without «مدفوع». */
  daysLeft: number;
  /** The day it is marked on in the 14-day calendar. */
  markOn: string;
}

/**
 * «قادم»: payments that fall in the 14 days from today, by date; a payment whose day passed and was not marked paid
 * stays at the top; and the end of a trial or contract, shown from three days before it.
 */
export function upcoming(items: Commitment[], today: string, days = UPCOMING_DAYS): Upcoming[] {
  const end = addDays(today, days - 1);
  const rows: Upcoming[] = [];
  for (const item of items) {
    if (item.status !== "active" || isOver(item)) continue;
    if (item.next && item.next <= end) rows.push({ key: `${item.id}:p`, item, kind: "payment", date: item.next, daysLeft: daysBetween(today, item.next), markOn: item.next < today ? today : item.next });
    if (item.endsOn && item.endsOn >= today) {
      const from = addDays(item.endsOn, -TRIAL_NOTICE_DAYS);
      if (from <= today) rows.push({ key: `${item.id}:e`, item, kind: "ends", date: item.endsOn, daysLeft: daysBetween(today, item.endsOn), markOn: item.endsOn });
    }
  }
  return rows.sort((a, b) => a.daysLeft - b.daysLeft || (a.kind === b.kind ? 0 : a.kind === "ends" ? -1 : 1));
}

const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
/** The 14 days from today, each with how many rows of «قادم» are marked on it. */
export function calendar(items: Commitment[], today: string, days = UPCOMING_DAYS): { date: string; day: number; weekday: string; count: number }[] {
  const rows = upcoming(items, today, days);
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i);
    return { date, day: Number(date.slice(8, 10)), weekday: WEEKDAYS[new Date(utc(date)).getUTCDay()]!, count: rows.filter((r) => r.markOn === date).length };
  });
}

/** «باقي 5 أيام», «بكرة», «اليوم», «فات موعده بـ3 أيام». */
export function daysAr(n: number): string {
  const count = (d: number) => (d === 1 ? "يوم" : d === 2 ? "يومين" : d <= 10 ? `${d} أيام` : `${d} يوم`);
  if (n === 0) return "اليوم";
  if (n === 1) return "بكرة";
  return n > 0 ? `باقي ${count(n)}` : `فات موعده بـ${count(-n)}`;
}

export const dateAr = (iso: string): string => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

// ------------------------------------------------------------------ the calendar file

const RRULE: Record<Every, string> = { week: "FREQ=WEEKLY", four: "FREQ=DAILY;INTERVAL=28", month: "FREQ=MONTHLY", quarter: "FREQ=MONTHLY;INTERVAL=3", half: "FREQ=MONTHLY;INTERVAL=6", year: "FREQ=YEARLY" };
const icsText = (t: string): string => t.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, " ");

/**
 * «أضف للتقويم»: a calendar file for his own phone, with the payment repeating as the commitment does and an alert
 * three days ahead. No amount of a person's pay and no name of a person is written: only what he named it.
 */
export function commitIcs(c: Commitment, today: string): string | null {
  const start = c.next ?? null;
  if (!start) return null;
  const stamp = `${today.replace(/-/g, "")}T000000Z`;
  const summary = icsText(`${c.name}: ${money(amountOf(c))} ريال (ريال+)`);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Riyal+//Commitments//AR",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:rp-commit-${c.id}@riyal-plus`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${start.replace(/-/g, "")}`,
    `DTEND;VALUE=DATE:${addDays(start, 1).replace(/-/g, "")}`,
    // An instalment plan stops with its last payment.
    `RRULE:${RRULE[c.every]}${c.left != null && c.left > 0 ? `;COUNT=${c.left}` : ""}`,
    `SUMMARY:${summary}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${summary}`,
    `TRIGGER:-P${TRIAL_NOTICE_DAYS}D`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

// ------------------------------------------------------------------ the ready list

export interface Ready {
  key: string;
  group: string;
  groupAr: string;
  brand: string;
  name: string;
  price: number;
  from: boolean;
  ref: Ref;
}

const brandName = (id: string): string => MOBILE_BRANDS.find((b) => b.id === id)?.nameAr ?? id;

/** Every published plan of «خفّض فواتيرك», with its price: one tap adds it. */
export function readyList(): Ready[] {
  const mobile: Ready[] = MOBILE_PLANS.map((p) => ({ key: `m:${p.id}`, group: "mobile", groupAr: "الجوال", brand: brandName(p.brand), name: `${brandName(p.brand)} ${p.name}`, price: p.price, from: false, ref: { type: "mobile", plan: p.id } }));
  const KIND_AR: Record<string, string> = { video: "المشاهدة", music: "الموسيقى", cloud: "التخزين", games: "الألعاب", delivery: "التوصيل", apps: "البرامج" };
  const services: Ready[] = SERVICES.flatMap((s) => s.plans.map((p) => ({ key: `s:${s.id}:${p.id}`, group: s.kind, groupAr: KIND_AR[s.kind] ?? s.kind, brand: s.nameAr, name: `${s.nameAr} ${p.name}`, price: p.price, from: p.from === true, ref: { type: "service" as const, service: s.id, plan: p.id } })));
  return [...mobile, ...services];
}

export const fromReady = (r: Ready): Commitment => blank({ name: r.name, amount: r.price, ref: r.ref });

/** Names he may tap instead of typing. A home bill among them carries its type, for the ways to pay less. */
export const QUICK_NAMES: { name: string; bill?: string; every?: Every; variable?: boolean }[] = [
  { name: "إنترنت البيت" },
  { name: "النادي", bill: "gym" },
  { name: "العمالة المنزلية", bill: "help" },
  { name: "الإيجار", bill: "rent", every: "half" },
  { name: "الكهرباء", bill: "power", variable: true },
  { name: "الماء", bill: "water", variable: true },
  { name: "تأمين السيارة", every: "year" },
  { name: "قسط" },
];

// ------------------------------------------------------------------ from «خفّض فواتيرك» and from his cards

/** What «خفّض فواتيرك» kept (its key rp-my-subs), as far as it is read here. */
export interface OldPicks {
  example?: boolean;
  plan?: string;
  needGb?: number | null;
  streams?: Record<string, string>;
  bills?: Record<string, number>;
  due?: Record<string, string>;
}

/**
 * His answers on «خفّض فواتيرك», as commitments. The plan the old page opened with as an example is not his and is
 * left out; a bill's day of the month becomes its next payment, and a lease's end its contract end.
 */
export function fromOldPicks(old: OldPicks | null | undefined, today: string): Commitment[] {
  if (!old || typeof old !== "object") return [];
  const out: Commitment[] = [];
  const plan = MOBILE_PLANS.find((p) => p.id === old.plan);
  if (plan && old.example !== true) out.push(blank({ name: `${brandName(plan.brand)} ${plan.name}`, amount: plan.price, ref: { type: "mobile", plan: plan.id }, ...(old.needGb === null || typeof old.needGb === "number" ? { needGb: old.needGb } : {}) }));
  for (const [service, planId] of Object.entries(old.streams ?? {})) {
    const s = SERVICES.find((x) => x.id === service);
    const p = s?.plans.find((x) => x.id === planId);
    if (s && p) out.push(blank({ name: `${s.nameAr} ${p.name}`, amount: p.price, ref: { type: "service", service: s.id, plan: p.id } }));
  }
  for (const [id, amount] of Object.entries(old.bills ?? {})) {
    const bill = BILL_TYPES.find((b) => b.id === id);
    if (!bill || !amountOk(amount)) continue;
    const due = old.due?.[id];
    const monthly = bill.per === "month";
    const changing = id === "power" || id === "water";
    out.push(
      blank({
        name: bill.nameAr,
        amount,
        ref: { type: "bill", bill: id },
        every: monthly ? "month" : "year",
        variable: changing,
        history: changing ? [{ month: today.slice(0, 7), amount }] : [],
        next: monthly && due && /^([1-9]|1\d|2[0-8])$/.test(due) ? nextDue(Number(due), today) : null,
        endsOn: !monthly && due && ISO.test(due) ? due : null,
      }),
    );
  }
  return out;
}

export interface FeeCard {
  id: number;
  name: string;
  annualFee: number | null;
}

/** Each card he holds that has a yearly fee is a yearly commitment by its name, unless it is there or he removed it. */
export function withCardFees(state: CommitState, cards: FeeCard[]): CommitState {
  const have = new Set(state.items.flatMap((c) => (c.ref?.type === "card" ? [c.ref.cardId] : [])));
  const add = cards.filter((c) => c.annualFee != null && c.annualFee > 0 && !have.has(c.id) && !state.noFee.includes(c.id));
  if (add.length === 0) return state;
  return { ...state, items: [...state.items, ...add.map((c) => blank({ name: `رسوم ${c.name}`, amount: c.annualFee as number, every: "year", ref: { type: "card", cardId: c.id }, pay: `card:${c.id}` as PayBy }))] };
}

// ------------------------------------------------------------------ the one hint under a row

export interface Alternative {
  key: string;
  titleAr: string;
  lineAr: string;
  /** Riyals a year he would keep; null when the company gives no price to work it out from. */
  yearly: number | null;
  source: string;
  /** How it is paid, for «بدون التزام طويل»: a year at once is a long commitment; a month or a visit is not. */
  term?: "short" | "long";
  /** What the commitment becomes when he says he moved to it; absent when it is advice with nothing to move to. */
  apply?: Partial<Pick<Commitment, "name" | "amount" | "every" | "ref">>;
  /** The day this alternative's price was read from its company's page. */
  readOn?: string;
  /** A gym only: a Google Maps search that lists its branches from the nearest to him. */
  mapsUrl?: string;
  /** The company words this price as where it starts («from»): the page says «من», and the saving «لغاية». */
  from?: boolean;
  /** A phone plan only: how near it is to his own (lib/subs-catalog.ts, planMatch), as the page names it, and what differs. */
  tier?: "same" | "near" | "close";
  tierAr?: string;
  differsAr?: string[];
  /**
   * It leaves him what he has: his plan or more, nearly it, the same plan paid by the year, or the company's own
   * plan that carries his product for less. Absent or false: he gives something up for the saving (a smaller plan,
   * the plan under his, another gym), so the page shows that saving apart from the ones that cost him nothing.
   */
  keeps?: boolean;
}

/**
 * What an option costs by the calendar month: its own monthly price where it carries one, else his year less the
 * saving, over twelve.
 *
 * 1 Jan 2027, the check of every sum: the page printed his payment less a twelfth of the saving, and his payment
 * is not a month's when his plan is sold by 28 or 30 days. On «ياقوت 3X» (175 every 28 days, 2,281.25 a year) the
 * row printed 134.40 beside «ليبارا إيزي 130», whose page prints 149.50 a month and whose own line said so.
 */
export const optionMonthly = (hisYear: number, yearly: number, monthly?: number | null): number => Math.max(0, round2(monthly ?? (hisYear - yearly) / 12));

/** The cheaper ways «خفّض فواتيرك» knows for a commitment, the biggest saving first. All prices are the companies' own. */
export function alternativesOf(c: Commitment, all: Commitment[], today: string, paidYear?: number): Alternative[] {
  const out: Alternative[] = [];
  if (c.ref?.type === "mobile") {
    const now = MOBILE_PLANS.find((p) => p.id === (c.ref as { plan: string }).plan);
    if (now) {
      // 23 Dec 2026: weighed on internet, minutes and what his page lists besides, in three levels the page names.
      for (const match of cheaperMatches(now, c.needGb, 3, paidYear)) {
        const p = match.plan;
        const brand = MOBILE_BRANDS.find((b) => b.id === p.brand);
        out.push({
          tier: match.tier,
          tierAr: TIER_AR[match.tier],
          differsAr: match.differsAr,
          keeps: match.tier === "same" || match.tier === "near",
          key: p.id,
          titleAr: `${brandName(p.brand)} ${p.name}`,
          lineAr: `${money(p.price)} ر.س ${perOfPlan(p)} بدل ${money(now.price)} ر.س. ${planLineOf(p)}.${p.was ? ` سعر مخفّض من ${money(p.was)} حسب صفحة الشركة.` : ""}${joinNoteOf(p) ? ` ${joinNoteOf(p)}.` : ""}`,
          // Over a year as each is sold: a plan by thirty days is paid 365/30 times, not twelve (lib/subs-catalog.ts).
          yearly: match.yearly,
          term: "short",
          source: p.source ?? brand?.source ?? "",
          readOn: readOnOfPlan(p),
          apply: { name: `${brandName(p.brand)} ${p.name}`, amount: p.price, every: everyOfPlan(p), ref: { type: "mobile", plan: p.id } },
        });
      }
    }
  } else if (c.ref?.type === "service") {
    const ref = c.ref;
    const picked = Object.fromEntries(all.filter((x) => x.status === "active" && x.ref?.type === "service").map((x) => [(x.ref as { service: string }).service, (x.ref as { plan: string }).plan]));
    const s = SERVICES.find((x) => x.id === ref.service);
    const now = s?.plans.find((p) => p.id === ref.plan);
    // The catalogue's price is by the month; a plan he already moved to yearly has nothing more to offer here.
    if (s && now && c.every === "month") {
      for (const tip of serviceTips(picked).filter((t) => t.service === ref.service)) {
        const yearlyPay = now.yearly != null && tip.yearly != null && Math.abs(tip.yearly - (now.price * 12 - now.yearly)) < 0.01;
        const to = !yearlyPay ? [now.swap?.to, now.down?.to].map((id) => s.plans.find((p) => p.id === id)).find((p) => p && tip.yearly != null && Math.abs((now.price - p.price) * 12 - tip.yearly) < 0.01) : undefined;
        out.push({
          key: `${ref.service}:${tip.titleAr}`,
          titleAr: tip.titleAr,
          lineAr: tip.lineAr,
          yearly: tip.yearly,
          term: yearlyPay ? "long" : "short",
          // The same plan paid by the year, or the plan its company says carries his product: he gives nothing up.
          keeps: yearlyPay || (!!to && to.id === now.swap?.to),
          source: tip.source,
          readOn: s.readOn ?? READ_ON,
          ...(yearlyPay ? { apply: { amount: now.yearly as number, every: "year" as Every } } : to ? { apply: { name: `${s.nameAr} ${to.name}`, amount: to.price, ref: { type: "service" as const, service: s.id, plan: to.id } } } : {}),
        });
      }
    }
  } else if (c.ref?.type === "bill") {
    const bill = BILL_TYPES.find((b) => b.id === (c.ref as { bill: string }).bill);
    if (bill?.alts) {
      for (const r of altRows(bill.alts as AltBill, monthlyOf(c), today).slice(0, 5)) {
        const perAr = r.plan.per === "month" ? "بالشهر" : r.plan.per === "year" ? "بالسنة" : "للزيارة";
        out.push({
          key: `${r.alt.id}:${r.plan.id}`,
          titleAr: `${r.alt.nameAr}: ${r.plan.nameAr}`,
          lineAr: `${r.plan.from ? "من " : ""}${money(r.price)} ر.س ${perAr}${r.plan.per === "visit" ? "، محسوبة زيارتين بالأسبوع" : ""}${r.onOffer ? `. ${r.plan.offer?.ar ?? ""}` : ""}${r.plan.lineAr ? `. ${r.plan.lineAr}` : ""}`,
          yearly: r.saves,
          term: r.plan.per === "year" ? "long" : "short",
          source: r.alt.source,
          readOn: r.alt.readOn ?? READ_ON_3,
          ...(r.alt.mapsQuery ? { mapsUrl: mapsSearch(r.alt.mapsQuery) } : {}),
          ...(r.plan.from ? { from: true } : {}),
          apply: r.plan.per === "visit" ? { name: `${r.alt.nameAr}: ${r.plan.nameAr}`, amount: r.price * 2, every: "week" } : { name: `${r.alt.nameAr}: ${r.plan.nameAr}`, amount: r.price, every: r.plan.per === "year" ? "year" : "month" },
        });
      }
    }
  }
  return out.sort((a, b) => (b.yearly ?? -1) - (a.yearly ?? -1));
}

/** The day a commitment's own prices were read. */
export function readOnOf(c: Commitment): string | null {
  if (c.ref?.type === "mobile") {
    const plan = MOBILE_PLANS.find((p) => p.id === (c.ref as { plan: string }).plan);
    return plan ? readOnOfPlan(plan) : READ_ON;
  }
  if (c.ref?.type === "service") return SERVICES.find((s) => s.id === (c.ref as { service: string }).service)?.readOn ?? READ_ON;
  if (c.ref?.type === "bill") return ALTS.find((a) => a.bill === BILL_TYPES.find((b) => b.id === (c.ref as { bill: string }).bill)?.alts)?.readOn ?? READ_ON_3;
  return null;
}

/**
 * The day to show beside a list of alternatives: the oldest reading among them, so the line never claims a day
 * newer than the oldest price it stands beside (29 Nov 2026: the companies are no longer all read on one day).
 */
export function oldestRead(list: Pick<Alternative, "readOn">[]): string | null {
  const days = list.map((a) => a.readOn).filter((d): d is string => !!d);
  return days.length === 0 ? null : days.reduce((a, b) => (a < b ? a : b));
}

/** The best of his cards for subscriptions paid online, with the rate the wallet's engine gives it. */
export interface PayCard {
  cardId: number;
  name: string;
  ratePct: number | null;
}

export interface Hint {
  kind: "alt" | "card";
  textAr: string;
  yearly: number;
}

/**
 * The one hint under a row: of «بديل أرخص» and «ادفعه ببطاقة كذا», whichever keeps more a year. The card is suggested
 * only for a published subscription he does not already pay with that card and does not pay by SADAD, transfer or
 * cash: those are the payments a card's reward is known to count on.
 */
export function hintOf(c: Commitment, all: Commitment[], pay: PayCard | null, today: string): Hint | null {
  if (c.status !== "active") return null;
  const alt = alternativesOf(c, all, today).find((a) => a.yearly != null && a.yearly >= 1);
  const byCard = pay && pay.ratePct != null && pay.ratePct > 0 && c.ref?.type === "service" && payCardId(c.pay) !== pay.cardId && c.pay !== "sadad" && c.pay !== "transfer" && c.pay !== "cash" ? round2((yearlyOf(c) * pay.ratePct) / 100) : 0;
  const altHint: Hint | null = alt ? { kind: "alt", textAr: `بديل أرخص: وفّر ${money(wholeRiyals(alt.yearly as number))} ريال بالسنة`, yearly: alt.yearly as number } : null;
  const cardHint: Hint | null = byCard >= 1 && pay ? { kind: "card", textAr: `ادفعه بـ${pay.name}: يرجع لك ${money(Math.round(byCard))} ريال بالسنة`, yearly: byCard } : null;
  if (altHint && cardHint) return altHint.yearly >= cardHint.yearly ? altHint : cardHint;
  return altHint ?? cardHint;
}

// ------------------------------------------------------------------ a bank message that is one of these

/** The names a bank's message may carry for a commitment: what he called it, and the company's own name and address. */
function namesOf(c: Commitment): string[] {
  const names = [c.name];
  if (c.ref?.type === "service") {
    const s = SERVICES.find((x) => x.id === (c.ref as { service: string }).service);
    if (s) names.push(s.nameAr, s.id.replace(/-/g, " "));
  }
  if (c.ref?.type === "mobile") {
    const brand = MOBILE_PLANS.find((p) => p.id === (c.ref as { plan: string }).plan)?.brand;
    if (brand) names.push(brand, brandName(brand));
  }
  return names.map(merchantKey).filter((n) => n.length >= 3);
}

/**
 * The brief's one link with «صرفي اليومي»: a bank message whose store is a commitment's and whose amount is within a
 * tenth of it is that commitment's payment. Only an active one, and the nearest in amount when two fit.
 */
export function matchCommitment(items: Commitment[], merchant: string, amount: number): Commitment | null {
  const key = ` ${merchantKey(merchant)} `;
  if (key.trim().length < 3 || !(amount > 0)) return null;
  const fits = items
    .filter((c) => c.status === "active")
    .filter((c) => namesOf(c).some((n) => key.includes(` ${n} `) || (n.includes(" ") === false && key.trim().split(" ").some((w) => w === n))))
    .filter((c) => Math.abs(amount - amountOf(c)) <= amountOf(c) * 0.1);
  return fits.sort((a, b) => Math.abs(amount - amountOf(a)) - Math.abs(amount - amountOf(b)))[0] ?? null;
}

/**
 * What matters to him in an alternative (28 Nov 2026, the owner's pick: «وش يهمك؟» then the order). Two can be read
 * from what the companies publish: the price, and how long he is tied. «قريب مني» and «نفس مستوى اشتراكي» need the
 * branches' places and a grade for each plan, which we do not hold, so they are named and not offered yet.
 */
export type AltWant = "cheap" | "free";
/** The alternatives in his order: the ones that match all he asked for first, the bigger saving first inside each. */
export function orderAlternatives(list: Alternative[], wants: AltWant[]): { alt: Alternative; match: boolean }[] {
  const fits = (a: Alternative) => !wants.includes("free") || a.term !== "long";
  const saving = (a: Alternative) => a.yearly ?? -1;
  return list
    // «يطابق اختيارك» only when he asked for something that tells the alternatives apart; the price orders them all.
    .map((alt) => ({ alt, match: wants.includes("free") && fits(alt) }))
    .sort((x, y) => Number(fits(y.alt)) - Number(fits(x.alt)) || saving(y.alt) - saving(x.alt));
}

/**
 * The next payment's day from what he remembers (28 Nov 2026, «حدّد المواعيد»): the day of the month it is taken, how
 * often, and, for one that is not monthly, the month it was last taken. Without the month it is taken as due on that
 * day's next coming. A day the month does not have falls on its last day.
 */
export function nextFromLast(day: number, lastMonth: string | null, every: Every, today: string): string {
  const d = Math.min(31, Math.max(1, Math.round(day)));
  const on = (y: number, m: number): string => isoOf(Date.UTC(y, m, Math.min(d, new Date(Date.UTC(y, m + 1, 0)).getUTCDate())));
  const ty = Number(today.slice(0, 4));
  const tm = Number(today.slice(5, 7)) - 1;
  if (every === "week") return addDays(today, 7);
  if (every === "four") return addDays(today, 28);
  if (every === "month" || !lastMonth) {
    const here = on(ty, tm);
    return here >= today ? here : on(ty, tm + 1);
  }
  const step = everyOf(every).months;
  const y = Number(lastMonth.slice(0, 4));
  let m = Number(lastMonth.slice(5, 7)) - 1;
  let next = on(y, m);
  // From the month it began (or was last taken) forward, a repeat at a time, to the first one that has not passed.
  for (let i = 0; i < 240 && next < today; i += 1) {
    m += step;
    next = on(y, m);
  }
  return next;
}

/**
 * The next payment after the last one that was taken, by how often it comes: the first of them that has not passed.
 * It keeps the last one's own day of the month (the month's last day when it has none), so a payment taken on the
 * 31st falls on the 30th in a month of thirty days and on the 31st again after it.
 */
export function nextAfterLast(last: string, every: Every, today: string): string {
  const e = everyOf(every);
  if (e.months === 0) {
    let next = advance(last, every);
    for (let i = 0; i < 800 && next < today; i += 1) next = advance(next, every);
    return next;
  }
  const y = Number(last.slice(0, 4));
  const m = Number(last.slice(5, 7)) - 1;
  const d = Number(last.slice(8, 10));
  for (let k = 1; k < 600; k += 1) {
    const month = m + k * e.months;
    const date = isoOf(Date.UTC(y, month, Math.min(d, new Date(Date.UTC(y, month + 1, 0)).getUTCDate())));
    if (date >= today) return date;
  }
  return today;
}

/** A payment that renews by days («كل 28 يوم», weekly): from the last day it was taken to the first one not passed. */
export function nextFromDate(last: string, every: Every, today: string): string {
  let next = last;
  for (let i = 0; i < 400 && next < today; i += 1) next = advance(next, every);
  return next;
}

/** The payment after `date` on the same day of the month (the month's last day when it has none). */
export const paymentAfter = (date: string, every: Every): string => advance(date, every);

/**
 * «ذكّرني قبل التجديد» (6 Dec 2026, a team member: «خلي يربطه بالكالندر حق جواله»): one calendar file for his own
 * phone with every active commitment that has a day, each repeating as it does and alerting three days ahead. Null
 * when none has a day yet.
 */
export function commitsIcs(items: Commitment[], today: string): string | null {
  const events = items
    .filter((c) => c.status === "active" && !isOver(c))
    .map((c) => commitIcs(c, today))
    .filter((t): t is string => t != null)
    .map((t) => t.slice(t.indexOf("BEGIN:VEVENT"), t.indexOf("END:VCALENDAR")).trimEnd());
  if (events.length === 0) return null;
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Riyal+//Commitments//AR", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR"].join("\r\n");
}
