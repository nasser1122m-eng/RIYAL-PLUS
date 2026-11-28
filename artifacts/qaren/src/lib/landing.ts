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

/*
 * 28 Nov 2026 (the owner): a signed-in member does not open on the home page. He opens where he stopped on the
 * path: the questions if he has not answered them, «التزاماتي» if he has added none, and «صرفي», his board, once
 * both are filled. This holds at the start of a visit when he is signed in, and at the moment he signs in. A member
 * who is not signed in sees the home page like anyone else.
 */
let arrivedAt = 0;
let trusted: string | null = null;

/** He has just signed in, in this tab: when the sign-in form sends him to the home address, he goes to his place. */
export function markArrival(): void {
  arrivedAt = Date.now();
}

/** Whether he signed in a moment ago. It lapses by itself, so a later tap on the logo opens the home page. */
export function justArrived(): boolean {
  return arrivedAt > 0 && Date.now() - arrivedAt < 15000;
}

/** He is on his page: the arrival is spent. */
export function endArrival(): void {
  arrivedAt = 0;
}

/** The page he was sent to on trust (the sign-in service had not answered yet); null when there is none. */
export function markTrustedLanding(to: string | null): void {
  trusted = to;
}

export function trustedLanding(): string | null {
  return trusted;
}
