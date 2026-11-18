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
const OWN_LOG = new Set(["wallet_finish", "store_open", "store_click", "upgrade_click", "apply_click", "member_home_view", "bank_outbound_click", "offer_click"]);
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

function logOwn(name: string, data?: AnalyticsData): void {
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

export function trackEvent(name: string, data?: AnalyticsData): void {
  if (typeof window === "undefined") return;

  try {
    window.umami?.track(name, data);
  } catch {
    // Measurement must never interrupt a user's financial comparison.
  }
  if (OWN_LOG.has(name)) logOwn(name, data);
}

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