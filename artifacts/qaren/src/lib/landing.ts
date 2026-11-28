/**
 * «يهبط على حصادي» once a visit.
 *
 * Nasser's builder prompt (20 Nov 2026) sends a visitor with a saved result from `/` to «حصادي», and makes the logo
 * open `/`. Together they hid the home page from everyone who had answered the questions: the logo could only ever
 * open «حصادي» (Nasser, 22 Nov 2026: «we can't see the home page when we click Riyal+»).
 *
 * So the landing rule applies to the first page this tab opens, and only then. Once the visit has begun, `/` is the
 * home page itself: the logo shows it, and a refresh keeps it. A new tab is a new visit and lands on «حصادي» again.
 *
 * The visit lives in sessionStorage (one tab, kept across a refresh); in a window that refuses storage it lives in
 * memory, which a refresh clears. Its key is its own: «rp-visit» is the visit counter's (lib/analytics.ts), which is
 * written before the first page is drawn.
 */
const KEY = "rp-landed";
let begun = false;

/** Whether this tab has already shown a page of the site in this visit. */
export function visitBegun(): boolean {
  if (begun) return true;
  try {
    return window.sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** The first page is on screen: the visit has begun. */
export function beginVisit(): void {
  begun = true;
  try {
    window.sessionStorage.setItem(KEY, "1");
  } catch {
    // No storage here: the visit is kept in memory.
  }
}
