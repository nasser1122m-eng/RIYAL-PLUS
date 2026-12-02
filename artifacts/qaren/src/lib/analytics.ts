type AnalyticsData = Record<string, string | number | boolean>;

declare global {
  interface Window {
    umami?: {
      track(name: string, data?: AnalyticsData): void;
    };
  }
}

/**
 * Riyal+'s own event log (17 Nov 2026, loop 1; bank clicks 18 Nov 2026): these events also go to our own database
 * (/api/events), with an anonymous random id kept in this browser, the page, and the event's small data. Nothing else
 * is sent.
 */
// 2 Dec 2026, before the first test with real people: whether a statement was read (the file's kind, and why not when
// it was not) and a press on «اشترك». The visit counter is not loaded on the address the site is on now, so without
// these the two things the test is for would be counted nowhere. Nothing of a statement's contents is in them.
const OWN_LOG = new Set(["wallet_finish", "store_open", "store_click", "upgrade_click", "apply_click", "member_home_view", "bank_outbound_click", "offer_click", "visit_start", "statement_ok", "statement_failed", "plus_offer_tap"]);
const VISITOR_KEY = "rp-vid";
/**
 * The team marks its own browsers with a link ending in `?team=1` (and `?team=0` to undo): their events are still
 * sent, marked, and the admin counts leave them out.
 */
const TEAM_KEY = "rp-team";

function teamBrowser(): boolean {
  try {
    const q = new URLSearchParams(window.location.search).get("team");
    if (q === "1") window.localStorage.setItem(TEAM_KEY, "1");
    else if (q === "0") window.localStorage.removeItem(TEAM_KEY);
    return window.localStorage.getItem(TEAM_KEY) === "1";
  } catch {
    return false;
  }
}
// The first page a team link opens may log nothing, so the mark is taken as soon as the site loads.
if (typeof window !== "undefined") teamBrowser();

/**
 * Release A3 (19 Nov 2026, Growth's channels): our posts' links end in `?src=x`, `?src=tt`, `?src=wa`. The source of
 * this visit is kept for the tab (sessionStorage), and the first source this browser ever came with is kept
 * (localStorage), so a wallet saved days later still says where the visitor first came from. A visit with no source is
 * «direct». Nothing else about the link is kept.
 */
const SRC_VISIT_KEY = "rp-src";
const SRC_FIRST_KEY = "rp-src-first";
const VISIT_KEY = "rp-visit";

/** A source name from a link: letters, digits, «-» and «_», at most 24, in lower case; anything else is no source. */
export function cleanSource(raw: string | null | undefined): string | null {
  const s = (raw ?? "").trim().toLowerCase();
  return /^[a-z0-9_-]{1,24}$/.test(s) ? s : null;
}

/** This visit's source and the first source this browser came with («direct» when there was none). */
export function visitSource(): { src: string; first: string } {
  try {
    const fromLink = cleanSource(new URLSearchParams(window.location.search).get("src"));
    if (fromLink) window.sessionStorage.setItem(SRC_VISIT_KEY, fromLink);
    const src = window.sessionStorage.getItem(SRC_VISIT_KEY) ?? "direct";
    if (!window.localStorage.getItem(SRC_FIRST_KEY)) window.localStorage.setItem(SRC_FIRST_KEY, src);
    return { src, first: window.localStorage.getItem(SRC_FIRST_KEY) ?? src };
  } catch {
    return { src: "direct", first: "direct" };
  }
}

/** One «visit_start» per tab: the first page it opens, with the visit's source. */
function startVisit(): void {
  try {
    const { src, first } = visitSource();
    if (window.sessionStorage.getItem(VISIT_KEY)) return;
    window.sessionStorage.setItem(VISIT_KEY, "1");
    logOwn("visit_start", { src, first });
  } catch {
    // Never in the visitor's way.
  }
}

function visitorId(): string | null {
  try {
    let id = window.localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      window.localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

/**
 * The investor's tour of the money agent (/demo?tour=1) is a presentation: nothing it does is counted, here or in umami.
 * Since 20 Nov 2026 the same screens are rooms of the site («صرفك», «اشتراكاتك», «الاشتراك»), and a visitor's own
 * visit to them is counted like any other page.
 */
const onDemo = (): boolean => {
  // No address to read (a test's bare window): nothing is the tour.
  if (typeof window === "undefined" || !window.location) return false;
  if (window.location.pathname !== "/demo" && !window.location.pathname.startsWith("/demo/")) return false;
  try {
    return window.sessionStorage.getItem("rp-demo-tour") === "1" || new URLSearchParams(window.location.search).get("tour") === "1";
  } catch {
    return true;
  }
};

function logOwn(name: string, data?: AnalyticsData): void {
  if (onDemo()) return;
  const visitor = visitorId();
  if (!visitor) return;
  const team = teamBrowser();
  const body = JSON.stringify({ name, visitor, page: window.location.pathname, data: data ?? {}, ...(team ? { team: true } : {}) });
  let sent = false;
  try {
    // A string goes as text/plain: no preflight, and it survives leaving the page (the store link).
    sent = typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/events", body);
  } catch {
    sent = false;
  }
  if (sent) return;
  try {
    void fetch("/api/events", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {
    // Never in the visitor's way.
  }
}

/**
 * 18 Nov 2026 (Head of Product's words §7): the cards a finished wallet says he holds, added to each card's weekly count
 * on our server. Only the card ids go: no visitor id, no page. A team browser sends nothing.
 */
export function countHeldCards(cardIds: number[]): void {
  if (typeof window === "undefined" || cardIds.length === 0 || teamBrowser()) return;
  const body = JSON.stringify({ cardIds: cardIds.slice(0, 12) });
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/held-cards", body)) return;
  } catch {
    // fall through to fetch
  }
  try {
    void fetch("/api/held-cards", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {
    // Never in the visitor's way.
  }
}

/**
 * 30 Nov 2026 (the owner: «ضيف العداد»): a subscription he named by hand for a payment through a store adds one to
 * that name's weekly count on our server, so we know which subscriptions to read a price for next. Only the store
 * and the name go: no visitor id, no page, no amount. Each name once a page load; a team browser sends nothing.
 */
const viaSent = new Set<string>();
export function countViaName(store: string, name: string): void {
  // Made plain before it leaves: no run of digits (a phone, a card), no marks but the few a name uses. The server
  // does the same again (lib/via-names.ts).
  const plain = name
    .replace(/\d{4,}/g, " ")
    .replace(/[^\p{L}\p{N}\s.&'’+-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40)
    .trim();
  if (typeof window === "undefined" || plain.length < 2 || onDemo() || teamBrowser()) return;
  const key = `${store}|${plain.toLowerCase()}`;
  if (viaSent.has(key)) return;
  viaSent.add(key);
  const body = JSON.stringify({ store, name: plain });
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/via-names", body)) return;
  } catch {
    // fall through to fetch
  }
  try {
    void fetch("/api/via-names", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {
    // Never in the visitor's way.
  }
}

export function trackEvent(name: string, data?: AnalyticsData): void {
  if (typeof window === "undefined") return;
  if (onDemo()) return;

  try {
    window.umami?.track(name, data);
  } catch {
    // Measurement must never interrupt a user's financial comparison.
  }
  if (!OWN_LOG.has(name)) return;
  // A saved wallet says which channel it came from: this visit's source, and the first one (release A3).
  if (name === "wallet_finish") {
    const { src, first } = visitSource();
    logOwn(name, { src, first, ...data });
    return;
  }
  logOwn(name, data);
}

// Last, once everything above exists: the visit is logged as soon as the site loads.
if (typeof window !== "undefined") startVisit();

/** The page the visitor came from to `here` (this tab), for «from» on a store page; «direct» for a first page. */
export function cameFrom(here: string): string {
  try {
    const cur = window.sessionStorage.getItem("rp-cur-path");
    const prev = window.sessionStorage.getItem("rp-prev-path");
    return (cur === here ? prev : cur) ?? "direct";
  } catch {
    return "direct";
  }
}

/** Called on every route change: keeps the current and previous page for this tab. */
export function rememberPath(path: string): void {
  try {
    const cur = window.sessionStorage.getItem("rp-cur-path");
    if (cur === path) return;
    if (cur) window.sessionStorage.setItem("rp-prev-path", cur);
    window.sessionStorage.setItem("rp-cur-path", path);
  } catch {
    // Blocked storage: «from» says «direct».
  }
}