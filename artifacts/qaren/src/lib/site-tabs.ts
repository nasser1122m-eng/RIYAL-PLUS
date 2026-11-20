/**
 * The site's order (Nasser's builder prompt, 20 Nov 2026): one path and three tabs. «حصادي» is the number and the
 * plan, «محفظتي» is his cards and where to use each, «تصفّح» is the library. The same three, in this order, on every
 * page: the bottom bar on a phone, the top bar on a wide screen. The demo has the same three; its first two open the
 * demo's own pages, and «تصفّح» opens the live library.
 */
export type SiteTab = "harvest" | "wallet" | "browse";
export const TAB_LABEL: Record<SiteTab, string> = { harvest: "حصادي", wallet: "محفظتي", browse: "تصفّح" };
export const HARVEST = "/harvest";
export const WALLET = "/my-wallet";
export const BROWSE = "/browse";
export const SUBS = "/my-wallet/subscriptions";

const clean = (loc: string): string => loc.split("?")[0].replace(/\/+$/, "") || "/";
export const onDemo = (loc: string): boolean => clean(loc) === "/demo" || clean(loc).startsWith("/demo/");
const LIBRARY = ["/browse", "/cards", "/offers", "/shops", "/banks", "/learn", "/search", "/compare"];

/** The three tabs for this address, with where each leads. */
export function siteTabs(loc: string): { tab: SiteTab; label: string; href: string }[] {
  const demo = onDemo(loc);
  return [
    { tab: "harvest", label: TAB_LABEL.harvest, href: demo ? "/demo/harvest" : HARVEST },
    { tab: "wallet", label: TAB_LABEL.wallet, href: demo ? "/demo/cards" : WALLET },
    { tab: "browse", label: TAB_LABEL.browse, href: BROWSE },
  ];
}

/** The tab an address belongs to; none on the home page, the questions' own pages and the legal pages. */
export function tabOf(loc: string): SiteTab | null {
  const path = clean(loc);
  if (onDemo(path)) return path === "/demo/cards" ? "wallet" : path === "/demo" || path === "/demo/question" || path === "/demo/reading" ? null : "harvest";
  if (path === HARVEST || path === "/my-wallet/spending" || path === SUBS) return "harvest";
  if (path === WALLET) return "wallet";
  if (LIBRARY.some((root) => path === root || path.startsWith(`${root}/`))) return "browse";
  return null;
}
