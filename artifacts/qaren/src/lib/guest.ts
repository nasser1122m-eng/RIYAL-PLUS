import { ACCOUNTS_OPEN } from "@/lib/features";

/**
 * A visitor without an account (26 Nov 2026, the owner's word): he may try «محفظتي» as often as he likes, but
 * nothing he answers is kept: each visit starts from the questions again. «احفظ بطاقاتي» under his result opens the
 * sign-up page; with an account his wallet is kept, and the bar shows «محفظتي», «التزاماتي», «صرفي» and «عروضي».
 *
 * Where sign-in is not set up at all (ACCOUNTS_OPEN is false: the friends' link, the demo address) none of this
 * applies: the bar and the pages stay as they were, since nobody there could ever sign in.
 */
export const GATED = ACCOUNTS_OPEN;

const VISIT = "rp-guest-visit";
const SIGNED = "rp-signed";
/** What a guest's try leaves in this browser: his wallet's answers and the bubbles he has closed. */
const GUEST_KEYS = ["rp-my-wallet", "rp-my-wallet-asked", "rp-my-wallet-estimate", "rp-my-wallet-draft", "rp-my-wallet-saved-at", "rp-guide-spend", "rp-guide-wallet"];

/** Whether this browser was signed in the last time we knew: the answer before the sign-in service has loaded. */
export function wasSignedIn(): boolean {
  try {
    return window.localStorage.getItem(SIGNED) === "1";
  } catch {
    return false;
  }
}

/** The sign-in service has answered: remember it for the next page load. */
export function markSignedIn(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(SIGNED, "1");
    else window.localStorage.removeItem(SIGNED);
  } catch {
    // No storage here: every visit is a guest's.
  }
}

/**
 * Run once before the first page is drawn. A guest's new visit (a new tab) starts clean; within the visit his try
 * stays, so a refresh, or coming back from the sign-up page, keeps it.
 */
export function startGuestVisit(): void {
  if (!GATED || typeof window === "undefined") return;
  try {
    if (window.sessionStorage.getItem(VISIT) === "1") return;
    window.sessionStorage.setItem(VISIT, "1");
    if (wasSignedIn()) return;
    for (const key of GUEST_KEYS) window.localStorage.removeItem(key);
  } catch {
    // Storage refused: nothing was kept anyway.
  }
}

/** The pages that open with an account only. */
const MEMBER_PAGES = ["/commitments", "/daily", "/deals"];
export const isMemberPage = (path: string): boolean => MEMBER_PAGES.some((root) => path === root || path.startsWith(`${root}/`) || path.startsWith(`${root}?`));
