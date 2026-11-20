/**
 * The walk through the plan (Nasser's builder prompt, 20 Nov 2026): «ابدأ بالخطوة 1» on «حصادي» opens the first step,
 * and «الخطوة الجاية» on each step's page opens the next, so every step is visited once. The plan is kept for the
 * session; a step's page knows its place from `?step=N` in its address, so the same page opened from a tab shows no
 * walk bar.
 */
export interface WalkStep {
  name: string;
  href: string;
}
export interface Walk {
  steps: WalkStep[];
  /** «حصادي», where the back link leads. */
  home: string;
  /** What follows the last step, when it is not the way back (the demo's guard). */
  end?: WalkStep;
}
const KEY = "rp-walk";
export const pathOf = (href: string): string => href.split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
/** A step's address with its place in the walk. */
export const stepHref = (href: string, at: number): string => `${href}${href.includes("?") ? "&" : "?"}step=${at + 1}`;

export function saveWalk(walk: Walk): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(walk));
  } catch {
    // Without session storage the steps still open; only the walk bar is missing.
  }
}
export function readWalk(): Walk | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    const w = raw ? (JSON.parse(raw) as Walk) : null;
    return w && Array.isArray(w.steps) && typeof w.home === "string" ? w : null;
  } catch {
    return null;
  }
}
