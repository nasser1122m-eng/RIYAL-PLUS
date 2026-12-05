import type { Grid } from "./statement";

/**
 * A statement for trying (4 Dec 2026, the owner: «سوي زر يصير فيه خيار كشف فكسد للتجربة، بحيث إنه لو ما يبي يحط كشف
 * حسابه يحط كشف حساب وهمي للتجربة… عشان يفهم الهدف من تحميل كشف الحساب»).
 *
 * A visitor who will not hand over his own statement yet sees on this one what a statement does: his month by kind,
 * the payments that repeat (two of them the kind people forget), and what the same spending could bring back. It is
 * no one's statement: the names are shops everyone knows, the amounts are made up, and the sheet says so. Nothing of
 * it is kept or handed on to «بطاقاتي», «التزاماتي» or «صرفي» (components/rp/statement-sheet.tsx).
 *
 * The same rows every time, on the three months before `today`, so the reading is the same for everyone and the
 * months he can choose all have something in them.
 */
/** What repeats: the same day and the same amount every month, as a subscription or a bill does. */
const REPEATS: [day: number, name: string, amount: number][] = [
  [1, "NETFLIX.COM", 49],
  [2, "STC BILL PAYMENT", 230],
  [3, "SPOTIFY", 21.99],
  [5, "ANGHAMI", 19.99],
  [6, "OSN STREAMING", 35],
  [9, "TABBY", 150],
];
/** What he buys: the same shops, on other days and for other sums each month, as shopping is. */
const BUYS: [day: number, name: string, amount: number][] = [
  [4, "HYPERPANDA 1123 RIYADH", 412.5],
  [11, "DANUBE RIYADH", 286.75],
  [18, "HYPERPANDA 1123 RIYADH", 365.2],
  [25, "ALOTHAIM MARKETS", 198.4],
  [3, "ALDREES RIYADH", 120],
  [14, "SASCO", 135],
  [24, "ALDREES RIYADH", 110],
  [7, "ALBAIK RIYADH", 64],
  [12, "HERFY", 47.5],
  [16, "KUDU", 58],
  [21, "MCDONALDS", 52],
  [27, "ALBAIK RIYADH", 71],
  [8, "HUNGERSTATION", 89],
  [15, "AMAZON.SA", 245],
  [20, "NOON.COM", 178.9],
  [26, "JAHEZ", 76],
  [10, "JARIR BOOKSTORE", 320],
  [22, "EXTRA STORES", 189],
  // 5 Dec 2026: a fuller month, closer to what a household's card carries, so the cards worked out on it
  // (components/rp/statement-sample-cards.tsx) are the cards of an ordinary spender.
  [2, "KUDU", 96],
  [6, "MCDONALDS", 118],
  [9, "HERFY", 84.5],
  [13, "ALBAIK RIYADH", 132],
  [19, "KUDU", 77],
  [23, "HERFY", 109],
  [8, "DANUBE RIYADH", 164.3],
  [28, "ALOTHAIM MARKETS", 141.6],
  [17, "SASCO", 85],
  [5, "NOON.COM", 139],
  [23, "AMAZON.SA", 126.5],
  [13, "EXTRA STORES", 274],
];

const pad = (n: number): string => String(n).padStart(2, "0");

export function sampleGrid(today: string): Grid {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const rows: Grid = [["Date", "Details", "Amount"]];
  for (let back = 3; back >= 1; back--) {
    const at = new Date(Date.UTC(y, m - 1 - back, 1));
    const ym = `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}`;
    // A month's own days and sums for his shopping: 0, +2, −1 days and ×1, ×0.87, ×1.12, the same for everyone.
    const shift = [0, 2, -1][back - 1]!;
    const times = [1, 0.87, 1.12][back - 1]!;
    const month: [number, string, number][] = [...REPEATS, ...BUYS.map(([day, name, amount]): [number, string, number] => [Math.min(28, Math.max(1, day + shift)), name, Math.round(amount * times * 100) / 100])];
    for (const [day, name, amount] of month.sort((a, b) => a[0] - b[0])) rows.push([`${ym}-${pad(day)}`, name, `-${amount.toFixed(2)}`]);
  }
  return rows;
}
