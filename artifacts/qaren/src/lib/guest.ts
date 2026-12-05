import { ACCOUNTS_OPEN } from "./features";

/**
 * A visitor without an account (26 Nov 2026, the owner's word): he may try «محفظتي» as often as he likes, but
 * nothing he answers is kept: each visit starts from the questions again. «احفظ بطاقاتي» under his result opens the
 * sign-up page; with an account his wallet is kept, and the bar shows «محفظتي», «التزاماتي», «صرفي» and «عروضي».
 *
 * Where sign-in is not set up at all (ACCOUNTS_OPEN is false: the friends' link, the demo address) none of this
 * applies: the bar and the pages stay as they were, since nobody there could ever sign in.
 */
export const GATED = ACCOUNTS_OPEN;

/**
 * Where what he entered is kept, said as it is (2 Dec 2026, before the first test with real people): in his account
 * only when he is signed in to one. A visitor without an account, and everyone on an address where sign-in is not set
 * up, has it in this browser only. «صرفي» and «التزاماتي» said «محفوظة في حسابك» to all of them.
 */
export const keptInAccount = (isSignedIn: boolean | null | undefined): boolean => ACCOUNTS_OPEN && isSignedIn === true;

const VISIT = "rp-guest-visit";
const SIGNED = "rp-signed";
const WORKS = "rp-auth-ok";
/** What a guest's try leaves in this browser: his wallet's answers, the bubbles he has closed, and the box of «صرفي» he left open. */
const GUEST_KEYS = ["rp-my-wallet", "rp-my-wallet-asked", "rp-my-wallet-estimate", "rp-my-wallet-draft", "rp-my-wallet-saved-at", "rp-guide-spend", "rp-guide-wallet", "rp-tour-wallet", "rp-daily-tab"];
/**
 * 29 Nov 2026: a visitor's bank statement is the first step of «بطاقاتي», and it also fills «التزاماتي» and the
 * budget of «صرفي» on this device, so they are in his account the moment he makes one. Until then they are part of
 * his try: when the try goes (a new visit, or starting again from the home page) they go with it, so the next person
 * on this browser, or the next account that signs in here, never meets them. The mark is set only when nothing was
 * kept in either before his statement (lib/saved-sync.ts keeps a member's unsent work there, and that is never ours
 * to clear), and it is dropped when he signs in: from then on they are his account's.
 */
const STATEMENT = "rp-guest-statement";
const STATEMENT_KEYS = ["rp-commitments", "rp-commitments-at", "rp-commitments-unsent", "rp-daily", "rp-daily-at", "rp-daily-unsent", "rp-daily-added"];
/** Set while the statement for trying fills «بطاقاتي», «التزاماتي» and «صرفي» here (5 Dec 2026; see `noteSampleFill`). */
const SAMPLE = "rp-sample-fill";

/** Whether this browser was signed in the last time we knew: the answer before the sign-in service has loaded. */
export function wasSignedIn(): boolean {
  try {
    return window.localStorage.getItem(SIGNED) === "1";
  } catch {
    return false;
  }
}

/**
 * Whether the sign-in service has ever answered in this browser. Until it has, nothing is closed and nothing is
 * cleared: on an address where sign-in is not working (its keys are missing, say), every visitor would otherwise be a
 * guest for ever, with no way in and nothing kept.
 */
export function authWorks(): boolean {
  try {
    return window.localStorage.getItem(WORKS) === "1";
  } catch {
    return false;
  }
}

/**
 * Whether to treat him as a visitor without an account: the service's own answer once it has loaded; before that,
 * what this browser last knew, and only if the service has ever answered here.
 */
export function isGuest(isLoaded: boolean | undefined, isSignedIn: boolean | null | undefined): boolean {
  if (!GATED) return false;
  if (isLoaded) return !isSignedIn;
  return authWorks() && !wasSignedIn();
}

/**
 * The bar's own rule (27 Nov 2026, the owner): without an account it reads «الرئيسية» and «تسجيل الدخول», whether or
 * not the sign-in service has answered. The services stay reachable from «الخدمات» at the foot of every page, and
 * their pages are closed only where isGuest says so.
 */
export function isBarGuest(isLoaded: boolean | undefined, isSignedIn: boolean | null | undefined): boolean {
  // On every address, the hosting company's own (onrender.com) included: there nobody can sign in yet, and the bar
  // is the two all the same (the owner, 27 Nov 2026: «ليش باقي الشريط ما تغير»).
  return isLoaded ? !isSignedIn : !wasSignedIn();
}

/** The sign-in service has answered: remember it for the next page load. */
export function markSignedIn(on: boolean): void {
  try {
    window.localStorage.setItem(WORKS, "1");
    if (on) window.localStorage.setItem(SIGNED, "1");
    else window.localStorage.removeItem(SIGNED);
    // What the statement for trying filled is nobody's: it leaves before anything is copied into his account.
    if (on) clearSampleFill();
    // What his statement filled as a visitor is his account's from here on (lib/saved-sync.ts copies it there).
    if (on) window.localStorage.removeItem(STATEMENT);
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
    if (wasSignedIn() || !authWorks()) return;
    clearTry();
  } catch {
    // Storage refused: nothing was kept anyway.
  }
}

/**
 * His try leaves this browser: the wallet's answers, the popups he has closed (so they greet him again), and what
 * his statement filled in «التزاماتي» and «صرفي» while he had no account.
 */
function clearTry(): void {
  try {
    for (const key of GUEST_KEYS) window.localStorage.removeItem(key);
    // What the statement for trying filled is part of the try as well, whether or not his own statement's mark is set.
    if (window.localStorage.getItem(STATEMENT) === "1" || window.localStorage.getItem(SAMPLE) === "1") for (const key of [...STATEMENT_KEYS, STATEMENT, SAMPLE]) window.localStorage.removeItem(key);
  } catch {
    // Storage refused: nothing was kept anyway.
  }
}

/**
 * A visitor without an account has just had his statement fill «التزاماتي» and «صرفي», where nothing was kept
 * before (the caller checks that): they are marked as part of his try.
 */
export function noteGuestStatement(): void {
  if (!GATED || typeof window === "undefined" || wasSignedIn()) return;
  try {
    window.localStorage.setItem(STATEMENT, "1");
  } catch {
    // Storage refused: nothing was kept anyway.
  }
}

/** Whether what is in «التزاماتي» and «صرفي» here came from this visitor's statement, and waits for his account. */
export function guestStatementKept(): boolean {
  if (!GATED || typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STATEMENT) === "1";
  } catch {
    return false;
  }
}

/**
 * 28 Nov 2026 (the owner: «إذا ما كنت مسجلة دخول، وفتحت الرئيسية وسويت إني بقارن بطاقة، يعيد من جديد كأني أول مرة»):
 * a visitor without an account who starts from the home page starts from the questions, every time, not only in a
 * new tab. A signed-in member keeps his wallet: it is his account's.
 */
export function guestStartsOver(): void {
  if (!GATED || typeof window === "undefined" || wasSignedIn()) return;
  // 6 Dec 2026 (Renad: «كشف الحساب يُرفع مرة واحدة… ما يطلب منه أكثر من مرة»): a visitor who has read his own
  // statement in this visit keeps what it filled, and the start opens his result. The statement for trying is not his.
  if (guestStatementKept() && !sampleFilled()) return;
  clearTry();
}

/**
 * He has just signed out: his wallet is in his account, so the copy in this browser goes, and whoever uses the
 * browser next starts as a visitor. (His commitments and his board are kept on the device only; they stay.)
 */
export function clearOnSignOut(): void {
  if (!GATED || typeof window === "undefined") return;
  clearTry();
}

/**
 * 5 Dec 2026 (the owner: the statement for trying «ما يعبي كل الفيتشرز»): the statement for trying fills «بطاقاتي»,
 * «التزاماتي» and «صرفي» as his own statement would, so he sees every section at work (lib/statement-sample.ts). What
 * it filled is marked here. While the mark is set the three pages say whose figures these are not
 * (components/rp/sample-bar.tsx), and his own statement is read only after they have left: `clearSampleFill` takes
 * them and his wallet's answers in one go, so made-up rows never stand beside his own.
 *
 * The statement's sheet sets the mark only in a browser that kept nothing in «التزاماتي» or «صرفي» before, and where
 * nobody is signed in: a member's own work is never ours to clear, and made-up rows never reach an account.
 */
/** Told to the window when the mark is set or dropped, for what is drawn from it. */
export const SAMPLE_EVENT = "rp-sample-fill";

export function sampleFilled(): boolean {
  try {
    return window.localStorage.getItem(SAMPLE) === "1";
  } catch {
    return false;
  }
}

export function noteSampleFill(): void {
  try {
    window.localStorage.setItem(SAMPLE, "1");
    if (typeof window.dispatchEvent === "function") window.dispatchEvent(new Event(SAMPLE_EVENT));
  } catch {
    // Storage refused: nothing was kept, so there is nothing to mark.
  }
}

/** What the statement for trying filled leaves this browser, with the mark. Without the mark nothing is touched. */
export function clearSampleFill(): void {
  try {
    if (window.localStorage.getItem(SAMPLE) !== "1") return;
    for (const key of [...GUEST_KEYS, ...STATEMENT_KEYS, STATEMENT, SAMPLE]) window.localStorage.removeItem(key);
    if (typeof window.dispatchEvent === "function") window.dispatchEvent(new Event(SAMPLE_EVENT));
  } catch {
    // Storage refused: nothing was kept anyway.
  }
}

/**
 * 5 Dec 2026 (the owner, of the statement for trying in his own browser: «ما يشتغل عندي»): a browser that keeps
 * something of his gets it only as a look, so to him it filled nothing. He is now offered, in plain words, to clear
 * what this browser keeps and start on it; the way then starts again at «بطاقاتي» with the statement for trying
 * already open. Asked for here, for this tab's next page only, and taken once.
 */
const SAMPLE_GO = "rp-sample-go";
export function askSampleStart(): void {
  try {
    window.sessionStorage.setItem(SAMPLE_GO, "1");
  } catch {
    // Storage refused: he presses the button at the start himself.
  }
}
export function takeSampleStart(): boolean {
  try {
    if (window.sessionStorage.getItem(SAMPLE_GO) !== "1") return false;
    window.sessionStorage.removeItem(SAMPLE_GO);
    return true;
  } catch {
    return false;
  }
}

/**
 * The pages that open with an account only. None since 4 Dec 2026 (the owner: «ما يحتاج تسجيل دخول للحساب عشان يكمل،
 * بس يكون تسجيل دخول عشان يحفظ المحفظة حقته، لكن كل الفيتشرز تكون مفتوحة»): «التزاماتي», «صرفي» and «عروضي» open to
 * everyone. An account is for keeping: without one his wallet's answers still go with the visit, as above.
 */
const MEMBER_PAGES: string[] = [];
export const isMemberPage = (path: string): boolean => MEMBER_PAGES.some((root) => path === root || path.startsWith(`${root}/`) || path.startsWith(`${root}?`));

/**
 * He deleted his account (28 Nov 2026): everything the site keeps in this browser goes, his wallet, his commitments,
 * his board, the popups he closed and the memory that he was signed in, so the browser is a first-time visitor's.
 */
export function forgetBrowser(): void {
  if (typeof window === "undefined") return;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try {
      const keys = Array.from({ length: store.length }, (_, i) => store.key(i)).filter((k): k is string => !!k && k.startsWith("rp-"));
      for (const key of keys) store.removeItem(key);
    } catch {
      // Storage refused: nothing was kept anyway.
    }
  }
}
