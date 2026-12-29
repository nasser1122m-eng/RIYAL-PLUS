// A figure that moves from one value to another on the page (29 Dec 2026, the owner chose the three moments).
// The sums live here, apart from the drawing, so they can be checked without a browser.

/** How far along a move is, from 0 to 1. A clock that reads earlier than the start is 0, never under it. */
export function progress(now: number, began: number, ms: number): number {
  if (!(ms > 0)) return 1;
  const t = (now - began) / ms;
  if (!Number.isFinite(t)) return 1;
  return Math.min(1, Math.max(0, t));
}

/** Fast at first, then settling: the move slows as it arrives.
 * A clock that cannot be read counts as arrived, so the page shows the true figure rather than nothing. */
export const settle = (t: number): number => (Number.isNaN(t) ? 1 : 1 - (1 - Math.min(1, Math.max(0, t))) ** 3);

/**
 * The whole number to show at `t` of the way from `from` to `to`. It never leaves the two ends: on 29 Dec 2026
 * the journey's last step showed «-905» for a frame on the live site, because the first frame's clock read
 * earlier than the start and nothing held the figure inside its ends.
 */
export function countAt(from: number, to: number, t: number): number {
  const a = Number.isFinite(from) ? from : 0;
  const b = Number.isFinite(to) ? to : 0;
  const at = Math.round(a + (b - a) * settle(t));
  return Math.min(Math.max(a, b), Math.max(Math.min(a, b), at));
}

/** The share of the whole, as a width from 0 to 100. */
export function shareOf(part: number, whole: number): number {
  if (!(whole > 0) || !(part > 0)) return 0;
  return Math.min(100, Math.round((part / whole) * 100));
}
