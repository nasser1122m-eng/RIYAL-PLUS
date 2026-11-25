/**
 * The site's order (Nasser's builder prompt, 20 Nov 2026): one path and three tabs. «حصادي» is the number and the
 * plan, «محفظتي» is his cards and where to use each, «تصفّح» is the library. The same three, in this order, on every
 * page: the bottom bar on a phone, the top bar on a wide screen. The demo has the same three; its first two open the
 * demo's own pages, and «تصفّح» opens the live library.
 */
/**
 * 26 Nov 2026 (the owner): the bar reads «الرئيسية», «محفظتي», «تواصل معنا». «حصادي» and «تصفّح» left the bar and
 * keep their pages: «حصادي» is reached from «محفظتي» and the plan, the library from the home page and the footer.
 */
export type SiteTab = "home" | "wallet" | "contact";
export const TAB_LABEL: Record<SiteTab, string> = { home: "الرئيسية", wallet: "محفظتي", contact: "تواصل معنا" };
export const CONTACT = "/contact";
export const HARVEST = "/harvest";
export const WALLET = "/my-wallet";
export const BROWSE = "/browse";
export const SUBS = "/my-wallet/subscriptions";

const clean = (loc: string): string => loc.split("?")[0].replace(/\/+$/, "") || "/";
export const onDemo = (loc: string): boolean => clean(loc) === "/demo" || clean(loc).startsWith("/demo/");

/** The three tabs for this address, with where each leads. */
export function siteTabs(loc: string): { tab: SiteTab; label: string; href: string }[] {
  const demo = onDemo(loc);
  return [
    { tab: "home", label: TAB_LABEL.home, href: "/" },
    { tab: "wallet", label: TAB_LABEL.wallet, href: demo ? "/demo/cards" : WALLET },
    { tab: "contact", label: TAB_LABEL.contact, href: CONTACT },
  ];
}

/** The tab an address belongs to; none on the library, the legal pages and the questions' own demo pages. */
export function tabOf(loc: string): SiteTab | null {
  const path = clean(loc);
  if (onDemo(path)) return path === "/demo/cards" || path === "/demo/harvest" ? "wallet" : null;
  if (path === "/") return "home";
  // «حصادي» and the subscriptions are parts of his wallet.
  if (path === WALLET || path.startsWith(`${WALLET}/`) || path === HARVEST) return "wallet";
  if (path === CONTACT || path.startsWith(`${CONTACT}/`)) return "contact";
  return null;
}
