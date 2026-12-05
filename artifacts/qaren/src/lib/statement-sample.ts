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
 * The same rows every time, on the three months before `today`, so the reading is the same for everyone and the
 * months he can choose all have something in them.
 */
/** What repeats: the same day and the same amount every month, as a subscription or a bill does. */
const REPEATS: [day: number, name: string, amount: number][] = [
  [1, "NETFLIX.COM", 49],
  [2, "ZAIN KSA BILL PAYMENT", 225],
  [3, "SPOTIFY", 23.99],
  [5, "ANGHAMI", 29.99],
  [6, "OSN STREAMING", 48.99],
  [9, "TABBY", 137.5],
];
/** What he buys: the same shops, on other days and for other sums each month, as shopping is. */
const BUYS: [day: number, name: string, amount: number][] = [
  [4, "HYPERPANDA 1123 RIYADH", 415.75],
  [11, "DANUBE RIYADH", 292.25],
  [18, "HYPERPANDA 1123 RIYADH", 372.95],
  [25, "ALOTHAIM MARKETS", 200.8],
  [3, "ALDREES RIYADH", 124.6],
  [14, "SASCO", 141.3],
  [24, "ALDREES RIYADH", 118.15],
  [7, "ALBAIK RIYADH", 73.45],
  [12, "HERFY", 48.85],
  [16, "KUDU", 69.8],
  [21, "MCDONALDS", 63.8],
  [27, "ALBAIK RIYADH", 83.25],
  [8, "HUNGERSTATION", 92.25],
  [15, "AMAZON.SA", 250.5],
  [20, "NOON.COM", 186.65],
  [26, "JAHEZ", 78.4],
  [10, "JARIR BOOKSTORE", 324.6],
  [22, "EXTRA STORES", 195.3],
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
    const times = [1, 1.12, 0.87][back - 1]!;
    const month: [number, string, number][] = [...REPEATS, ...BUYS.map(([day, name, amount]): [number, string, number] => [Math.min(28, Math.max(1, day + shift)), name, Math.round(amount * times * 100) / 100])];
    // And in the last month one purchase is on the statement twice, the same day and the same sum: what «صرفي» tells
    // him to check («نفس المبلغ مرتين في يوم واحد»).
    if (back === 1) month.push(TWICE);
    for (const [day, name, amount] of month.sort((a, b) => a[0] - b[0])) rows.push([`${ym}-${pad(day)}`, name, `-${amount.toFixed(2)}`]);
  }
  return rows;
}
