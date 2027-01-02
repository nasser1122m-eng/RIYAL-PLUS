/**
 * How often a commitment is paid, in words and in money.
 *
 * 25 Dec 2026: a gym is paid every three or six months, and the page only knew a week, a month and a year. A
 * commitment can now say «كل N شهور» in his own number: `cycle` is "months" and `every_months` is that number.
 */

export interface Cycled {
  cycle?: string | null;
  every_months?: number | null;
  amount?: number | string | null;
}

export const EVERY_MONTHS = "months";
const FOUR_WEEKS = "كل 28 يوم";
export const MIN_MONTHS = 2;
export const MAX_MONTHS = 36;

/** The number of months between two payments of a «كل N شهور» commitment; null for any other. */
export function monthsOf(sub: Cycled | null | undefined): number | null {
  if (sub?.cycle !== EVERY_MONTHS) return null;
  const n = Math.round(Number(sub.every_months));
  return Number.isFinite(n) && n >= MIN_MONTHS && n <= MAX_MONTHS ? n : null;
}

/** A typed number of months, as the page keeps it; null when it is not one it can keep. */
export function cleanMonths(typed: unknown): number | null {
  if (typed === "" || typed == null) return null;
  const n = Number(typed);
  return Number.isInteger(n) && n >= MIN_MONTHS && n <= MAX_MONTHS ? n : null;
}

/** What it comes to in a month, whatever its cycle. */
export function perMonth(sub: Cycled | null | undefined): number {
  const amount = Number(sub?.amount || 0);
  const n = monthsOf(sub);
  if (n) return amount / n;
  if (sub?.cycle === "yearly") return amount / 12;
  // 52 weeks over 12 months, the count the comparison itself uses for a weekly payment (app/lib/our-engine.js).
  // Until 1 Jan 2027 this was 4.33, so a weekly payment came to 51.96 weeks here and 52 there.
  if (sub?.cycle === "weekly") return (amount * 52) / 12;
  if (sub?.cycle === "four") return (amount * 13) / 12;
  return amount;
}

/** «كل 3 شهور», in the Arabic count: two, three to ten, eleven and over. */
export function everyMonthsWords(n: number): string {
  if (n === 2) return "كل شهرين";
  return n <= 10 ? `كل ${n} شهور` : `كل ${n} شهر`;
}

/** The cycle as a name: «شهري», «سنوي», «كل 3 شهور». */
export function cycleName(sub: Cycled | null | undefined): string {
  if (sub?.cycle === "four") return FOUR_WEEKS;
  const n = monthsOf(sub);
  if (n) return everyMonthsWords(n);
  return sub?.cycle === "yearly" ? "سنوي" : sub?.cycle === "weekly" ? "أسبوعي" : "شهري";
}

/** After a price: «بالشهر», «بالسنة», «كل 3 شهور». */
export function cyclePer(sub: Cycled | null | undefined): string {
  if (sub?.cycle === "four") return FOUR_WEEKS;
  const n = monthsOf(sub);
  if (n) return everyMonthsWords(n);
  return sub?.cycle === "yearly" ? "بالسنة" : sub?.cycle === "weekly" ? "بالأسبوع" : "بالشهر";
}

/** As an adverb: «شهرياً», «سنوياً», «كل 3 شهور». */
export function cycleAdverb(sub: Cycled | null | undefined): string {
  if (sub?.cycle === "four") return FOUR_WEEKS;
  const n = monthsOf(sub);
  if (n) return everyMonthsWords(n);
  return sub?.cycle === "yearly" ? "سنوياً" : sub?.cycle === "weekly" ? "أسبوعياً" : "شهرياً";
}
