import type { Grid } from "./statement";

/**
 * A statement for trying (4 Dec 2026, the owner: «سوي زر يصير فيه خيار كشف فكسد للتجربة، بحيث إنه لو ما يبي يحط كشف
 * حسابه يحط كشف حساب وهمي للتجربة… عشان يفهم الهدف من تحميل كشف الحساب»).
 *
 * A visitor who will not hand over his own statement yet sees on this one what a statement does: his month by kind,
 * the payments that repeat (two of them the kind people forget), and what the same spending could bring back. It is
 * no one's statement: the names are shops everyone knows, the amounts are made up, and the sheet says so.
 *
 * 5 Dec 2026 (the owner, of the day's session with testers: the statement for trying «ما يعبي كل الفيتشرز»): it goes
 * on as his own would, and fills «بطاقاتي», «التزاماتي» and «صرفي», so he sees every section at work. What it filled
 * is marked, said on those pages while it is there, and leaves in one go when he starts with his own statement
 * (lib/guest.ts, components/rp/sample-bar.tsx). A subscription's or a phone line's amount here is a price its company
 * publishes (lib/subs-catalog.ts), so «التزاماتي» has a plan to set it against; every other sum is made up.
 *
 * 5 Dec 2026 (a team member: «خليه كشف صرفه ٨٠٠٠ وخلي فيه صرفيات تناسب كل خدمات المنصة… وفعل كل الفيتشرز»): the
 * month «لوحتي» opens on comes to 8,138 on its ring (8,000 of purchases and the 137.50 instalment) (his purchases and the instalment; subscriptions and bills are
 * counted in «الاشتراكات»), every kind of spending has rows, and what repeats covers a plan with a cheaper one, two
 * lines to bargain on, bills, an instalment and a subscription already at a fair price.
 *
 * The same rows every time, on the three months before `today`, so the reading is the same for everyone and the
 * months he can choose all have something in them.
 */
/** What repeats: the same day and the same amount every month, as a subscription or a bill does. */
const REPEATS: [day: number, name: string, amount: number][] = [
  [1, "NETFLIX.COM", 71],
  [2, "ZAIN KSA BILL PAYMENT", 420],
  [3, "SPOTIFY", 23.99],
  [4, "STC FIBER BILL PAYMENT", 402.5],
  [5, "ANGHAMI", 29.99],
  [6, "OSN STREAMING", 69.99],
  [7, "SHAHID VIP", 89.99],
  [8, "YOUTUBE PREMIUM", 29.99],
  [9, "TABBY", 137.5],
  [10, "FITNESS TIME", 350],
  [12, "APPLE.COM/BILL ICLOUD", 12.99],
  [13, "SAUDI ELECTRICITY CO", 310],
];
/** What he buys: the same shops, on other days and for other sums each month, as shopping is. */
const BUYS: [day: number, name: string, amount: number][] = [
  [4, "HYPERPANDA 1123 RIYADH", 637.8],
  [11, "DANUBE RIYADH", 509.7],
  [18, "HYPERPANDA 1123 RIYADH", 520.3],
  [25, "ALOTHAIM MARKETS", 397.05],
  [3, "ALDREES RIYADH", 246.45],
  [14, "SASCO", 219.05],
  [24, "ALDREES RIYADH", 219.05],
  [7, "ALBAIK RIYADH", 116.4],
  [12, "HERFY", 95.85],
  [16, "KUDU", 130.05],
  [21, "MCDONALDS", 109.55],
  [27, "ALBAIK RIYADH", 123.25],
  [9, "STARBUCKS", 82.15],
  [8, "HUNGERSTATION", 191.7],
  [26, "JAHEZ", 164.3],
  [15, "AMAZON.SA", 451.15],
  [20, "NOON.COM", 397.05],
  [10, "JARIR BOOKSTORE", 409.4],
  [17, "ZARA", 473.05],
  [23, "CENTREPOINT", 356],
  [6, "FLYNAS", 806.45],
  [13, "BOOKING.COM", 677.75],
  [5, "UBER", 111],
  [28, "NAHDI PHARMACY", 150.6],
  [22, "EXTRA STORES", 314.9],
  [19, "BARNS CAFE", 45],
];

/** The purchase that is on the last month twice: the last of BUYS, as it is there. */
const TWICE = BUYS[BUYS.length - 1]!;

const pad = (n: number): string => String(n).padStart(2, "0");

export function sampleGrid(today: string): Grid {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const rows: Grid = [["Date", "Details", "Amount"]];
  for (let back = 3; back >= 1; back--) {
    const at = new Date(Date.UTC(y, m - 1 - back, 1));
    const ym = `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}`;
    // A month's own days and sums for his shopping: 0, +2, −1 days and ×1, ×1.12, ×0.87, the same for everyone. The
    // last month is the one «صرفي» opens on: it comes under the month before it, so no shop he buys from once a month
    // reads as a payment that rose.
    const shift = [0, 2, -1][back - 1]!;
    const times = [1, 1.0613, 0.95][back - 1]!;
    const month: [number, string, number][] = [...REPEATS, ...BUYS.map(([day, name, amount]): [number, string, number] => [Math.min(28, Math.max(1, day + shift)), name, Math.round(amount * times * 100) / 100])];
    // And in the last month one purchase is on the statement twice, the same day and the same sum: what «صرفي» tells
    // him to check («نفس المبلغ مرتين في يوم واحد»).
    if (back === 1) month.push(TWICE);
    for (const [day, name, amount] of month.sort((a, b) => a[0] - b[0])) rows.push([`${ym}-${pad(day)}`, name, `-${amount.toFixed(2)}`]);
  }
  return rows;
}

/**
 * This month so far (6 Dec 2026, a team member: the statement for trying «ما يعبي… الصرف التراكمي بديسمبر واللي
 * تحته»): a statement is a look back and is no part of the month's plan (lib/daily.ts planTxs), so on its own it
 * leaves the running sum and the budget by kind at zero. With the statement for trying go the purchases he would have
 * recorded himself this month up to today: the same shops, two days earlier so the month's first days have some, and
 * at half the sum so the month runs under its budget and one kind at most is ahead of its pace.
 */
export function sampleNowGrid(today: string): Grid {
  const ym = today.slice(0, 7);
  const upTo = Number(today.slice(8, 10));
  const rows: Grid = [["Date", "Details", "Amount"]];
  for (const [day, name, amount] of BUYS.map(([d, n, a]): [number, string, number] => [Math.max(1, d - 2), n, Math.round(a * 0.5 * 100) / 100]).sort((a, b) => a[0] - b[0])) {
    if (day <= upTo) rows.push([`${ym}-${pad(day)}`, name, `-${amount.toFixed(2)}`]);
  }
  return rows;
}
