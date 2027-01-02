/**
 * ريال+: the days a commitment is paid (24 Dec 2026).
 *
 * The owner's word: a month's calendar on the commitments page, with each commitment on the day it is paid, and
 * what is coming under it. A commitment carries one date, `next_renewal` ("YYYY-MM-DD"), the next time he said it
 * is paid; from it and its cycle the calendar works out every day it falls on, in any month:
 *
 *   monthly  the same day of every month (the 31st falls on a short month's last day)
 *   yearly   that day, in that month, every year
 *   weekly   that weekday, every week
 *   four     every 28 days from the renewal date
 *
 * A commitment with no date is on no day: the page asks him for it and guesses nothing.
 * Dates are plain "YYYY-MM-DD" strings throughout, so a phone's time zone never moves a payment by a day.
 */

import { monthsOf } from "./cycle";

export interface Paid {
  cycle?: string | null;
  /** With cycle "months": the number of months between two payments (lib/cycle.ts). */
  every_months?: number | null;
  next_renewal?: string | null;
  /** Absent for a manually assigned day. False means the message gave this date. */
  renewalEstimated?: boolean;
  /** Original day before clamping a renewal to a short month. */
  renewalAnchorDay?: number;
}

export interface Cell {
  iso: string;
  day: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" from a year, a month (0 to 11) and a day. */
export const isoOf = (year: number, month: number, day: number): string => `${year}-${pad(month + 1)}-${pad(day)}`;

/** How many days a month has. */
export const daysIn = (year: number, month: number): number => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/** The weekday of a date, 0 for Sunday. */
export const weekdayOf = (year: number, month: number, day: number): number => new Date(Date.UTC(year, month, day)).getUTCDay();

/** A stored date taken apart, or null when it is not one. */
export function parts(value: string | null | undefined): { year: number; month: number; day: number } | null {
  const found = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ""));
  if (!found) return null;
  const year = Number(found[1]);
  const month = Number(found[2]) - 1;
  const day = Number(found[3]);
  if (month < 0 || month > 11 || day < 1 || day > daysIn(year, month)) return null;
  return { year, month, day };
}

/** Today on the visitor's own clock, as "YYYY-MM-DD". */
export const todayIso = (now: Date = new Date()): string => isoOf(now.getFullYear(), now.getMonth(), now.getDate());

/** Only use a saved billing day if it agrees with the first renewal after clamping. */
export function renewalDay(sub: Paid, anchor: NonNullable<ReturnType<typeof parts>>): number {
  const day = sub.renewalAnchorDay;
  if (day == null || !Number.isInteger(day) || day < 1 || day > 31) return anchor.day;
  if (sub.cycle === "yearly" && day > daysIn(2000, anchor.month)) return anchor.day;
  return Math.min(day, daysIn(anchor.year, anchor.month)) === anchor.day ? day : anchor.day;
}

export function estimatedRenewal(sub: Paid, date: string): boolean {
  return typeof sub.renewalEstimated === "boolean" && (sub.renewalEstimated || date !== sub.next_renewal);
}

/** The days of one month on which a commitment is paid, earliest first. */
export function payDatesIn(sub: Paid, year: number, month: number): string[] {
  const anchor = parts(sub.next_renewal);
  if (!anchor) return [];
  // A parsed next charge is a lower bound. Keep manual recurring calendars bidirectional.
  const imported = typeof sub.renewalEstimated === "boolean";
  if (imported && (year < anchor.year || (year === anchor.year && month < anchor.month))) return [];
  const last = daysIn(year, month);
  const billingDay = Math.min(renewalDay(sub, anchor), last);
  if (sub.cycle === "yearly") return anchor.month === month ? [isoOf(year, month, billingDay)] : [];
  // 25 Dec 2026: «كل N شهور» falls on its day in every Nth month counted from the day he gave, before it and after.
  const every = monthsOf(sub);
  if (every) {
    const apart = (year - anchor.year) * 12 + (month - anchor.month);
    return ((apart % every) + every) % every === 0 ? [isoOf(year, month, billingDay)] : [];
  }
  if (sub.cycle === "weekly" || sub.cycle === "four") {
    const interval = sub.cycle === "four" ? 28 : 7;
    const apart = daysBetween(isoOf(year, month, 1), isoOf(anchor.year, anchor.month, anchor.day));
    const first = 1 + ((apart % interval) + interval) % interval;
    const out: string[] = [];
    for (let day = first; day <= last; day += interval) {
      const date = isoOf(year, month, day);
      if (!imported || date >= sub.next_renewal!) out.push(date);
    }
    return out;
  }
  return [isoOf(year, month, billingDay)];
}

/** The next day a commitment is paid, on `today` or after it; null when it has no date. */
export function nextPayDate(sub: Paid, today: string): string | null {
  const from = parts(today);
  if (!from || !parts(sub.next_renewal)) return null;
  if (typeof sub.renewalEstimated === "boolean" && sub.next_renewal! >= today) return sub.next_renewal!;
  // thirteen months reach a yearly payment whichever month it falls in
  for (let step = 0; step <= Math.max(13, (monthsOf(sub) ?? 0) + 1); step++) {
    const month = (from.month + step) % 12;
    const year = from.year + Math.floor((from.month + step) / 12);
    const found = payDatesIn(sub, year, month).find((date) => date >= today);
    if (found) return found;
  }
  return null;
}

/** Whole days from one date to another (negative when the second is earlier). */
export function daysBetween(from: string, to: string): number {
  const a = parts(from);
  const b = parts(to);
  if (!a || !b) return 0;
  return Math.round((Date.UTC(b.year, b.month, b.day) - Date.UTC(a.year, a.month, a.day)) / 86400000);
}

/**
 * A month laid out for a grid whose week starts on Sunday, as the Saudi week does: null for the empty cells before
 * its first day and after its last, so every row has seven.
 */
export function monthGrid(year: number, month: number): (Cell | null)[] {
  const cells: (Cell | null)[] = [];
  for (let i = 0; i < weekdayOf(year, month, 1); i++) cells.push(null);
  for (let day = 1; day <= daysIn(year, month); day++) cells.push({ iso: isoOf(year, month, day), day });
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** The month before or after, as a year and a month. */
export function shiftMonth(year: number, month: number, by: number): { year: number; month: number } {
  const index = year * 12 + month + by;
  return { year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 };
}
