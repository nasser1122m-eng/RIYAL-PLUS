/**
 * The cashback rules, as pure functions: nothing here reads a clock, a database or a request.
 *
 * The agreed model (12 Nov 2026):
 *  - A shop sets two numbers: the cashback it starts at and the highest it goes.
 *  - Every customer gets the same cashback; it rises with how many bills they brought to that shop in the
 *    last 90 days (ضيف → زبون → زبون الدار).
 *  - Who brought the customer is read from their path, once, on their first bill at the shop: they activated
 *    the cashback in Riyal+ before going (we brought them), or they did not (the shop's own customer).
 *  - Only our commission differs between the two, and only on that first bill.
 */

export const WINDOW_DAYS = 90;
export const ACTIVATION_HOURS = 48;
/** An activation counts as "before the visit" only if it is at least this long before the invoice. */
export const LEAD_MINUTES = 15;
/** A table scan this recently before an activation means the customer was already inside the shop. */
export const IN_STORE_HOURS = 12;
/** The shop has this long to say a bill is not its own; after that the cashback is confirmed by itself. */
export const CONFIRM_DAYS = 7;
export const CLAIM_MAX_AGE_HOURS = 72;
export const MIN_BILL_SAR = 5;
export const COMMISSION = { acquired: 10, standard: 3 } as const;
export const LIMITS = { perShopPerDay: 3, perDay: 10, activeActivations: 10, demoPerShopPerDay: 15, demoPerDay: 40 } as const;

export const LEVELS = [
  { level: 1, key: "guest", nameAr: "ضيف", from: 1 },
  { level: 2, key: "regular", nameAr: "زبون", from: 4 },
  { level: 3, key: "house", nameAr: "زبون الدار", from: 10 },
] as const;
export type Level = 1 | 2 | 3;

const DAY = 86_400_000;
export const round2 = (n: number) => Math.round(n * 100) / 100;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** The level of the customer's Nth bill at a shop inside the window. */
export function levelFor(visit: number): Level {
  return visit >= LEVELS[2].from ? 3 : visit >= LEVELS[1].from ? 2 : 1;
}

/** Cashback percent at a level, between the shop's two numbers: 5 → 7 → 10 for a shop that set 5 and 10. */
export function percentFor(level: Level, base: number, max: number): number {
  const top = Math.max(base, max);
  if (level === 1 || top === base) return round1(base);
  return level === 3 ? round1(top) : round1(base + (top - base) * 0.4);
}

export function levelsOf(base: number, max: number) {
  return LEVELS.map((l) => ({ level: l.level, nameAr: l.nameAr, from: l.from, percent: percentFor(l.level, base, max) }));
}

export function cashbackFor(amount: number, percent: number, capSar: number | null): number {
  return round2(Math.min(capSar ?? Infinity, (amount * percent) / 100));
}

export interface Standing {
  /** Bills at the shop inside the window. */
  bills: number;
  /** The level the next bill will be paid at, and its percent. */
  level: Level;
  levelNameAr: string;
  /** Bills still needed, the next one included, before the level after this one applies; null at the top. */
  toNext: number | null;
  nextLevelNameAr: string | null;
  /** When the level falls back if no new bill arrives; null at the first level. */
  dropsAt: Date | null;
}

/** Where a customer stands at one shop, from the times of their bills there. */
export function standing(billTimes: Date[], now: Date): Standing {
  const since = now.getTime() - WINDOW_DAYS * DAY;
  const inWindow = billTimes.map((t) => t.getTime()).filter((t) => t > since).sort((a, b) => a - b);
  const bills = inWindow.length;
  const level = levelFor(bills + 1);
  const next = LEVELS.find((l) => l.level === level + 1) ?? null;
  // The level holds while bills + 1 >= its threshold; it falls when enough of the oldest bills leave the window.
  const threshold = LEVELS[level - 1].from;
  const leaving = level === 1 ? null : inWindow[bills - threshold + 1];
  return {
    bills,
    level,
    levelNameAr: LEVELS[level - 1].nameAr,
    toNext: next ? next.from - (bills + 1) : null,
    nextLevelNameAr: next?.nameAr ?? null,
    dropsAt: leaving == null ? null : new Date(leaving + WINDOW_DAYS * DAY),
  };
}

export type InvoiceClock = "unknown" | "local";
const KSA_OFFSET_MS = 3 * 3_600_000;
const SKEW_MS = 2 * 60_000;

/**
 * The instant an invoice was issued. Many tills print Riyadh time but label it UTC, which puts the stamp three
 * hours ahead. A stamp later than the moment we received the bill can only be that case, and the shop is
 * remembered as such from then on.
 */
export function invoiceInstant(stamp: Date, receivedAt: Date, clock: InvoiceClock): { at: Date; clock: InvoiceClock; valid: boolean } {
  const ahead = stamp.getTime() > receivedAt.getTime() + SKEW_MS;
  const local = clock === "local" || ahead;
  const at = new Date(stamp.getTime() - (local ? KSA_OFFSET_MS : 0));
  return { at, clock: local ? "local" : "unknown", valid: at.getTime() <= receivedAt.getTime() + SKEW_MS };
}

export interface PathEvent {
  kind: "activate" | "table";
  shopId: number;
  createdAt: Date;
  expiresAt: Date | null;
}

/**
 * The activation that shows Riyal+ sent the customer: made early enough before the invoice, still valid at the
 * invoice, and not made from inside the shop (no table scan there shortly before it). Returns null otherwise.
 */
export function qualifyingActivation(events: PathEvent[], shopId: number, invoiceAt: Date, leadMinutes = LEAD_MINUTES): PathEvent | null {
  const here = events.filter((e) => e.shopId === shopId);
  const tables = here.filter((e) => e.kind === "table").map((e) => e.createdAt.getTime());
  const latest = invoiceAt.getTime() - leadMinutes * 60_000;
  return (
    here
      .filter((e) => e.kind === "activate")
      .filter((e) => e.createdAt.getTime() <= latest && (e.expiresAt == null || e.expiresAt.getTime() >= invoiceAt.getTime()))
      .filter((e) => !tables.some((t) => t <= e.createdAt.getTime() && t >= e.createdAt.getTime() - IN_STORE_HOURS * 3_600_000))
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0] ?? null
  );
}

export function commissionFor(amount: number, acquiredFirstBill: boolean): { percent: number; sar: number } {
  const percent = acquiredFirstBill ? COMMISSION.acquired : COMMISSION.standard;
  return { percent, sar: round2((amount * percent) / 100) };
}
