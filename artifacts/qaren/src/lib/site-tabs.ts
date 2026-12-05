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
/**
 * 26 Nov 2026 («صرفي اليومي», the owner's brief): a fourth tab, «صرفي», between «محفظتي» and «تواصل معنا». The name and
 * the place are the builder's proposal and wait for the owner's word.
 */
/**
 * 26 Nov 2026 (the owner: «خلها قسم لحالها تماما»): «التزاماتي» is a section of its own, the fifth tab, on its own
 * address. It was inside «محفظتي» for a few hours, where he could not find it; the old address leads here.
 */
/**
 * 26 Nov 2026 («عروضي», a trial, with the owner's word): the bar's fifth place is «عروضي». «تواصل معنا» left the bar
 * (a phone's bar holds five) and keeps its page, reached from the foot of every page.
 */
/**
 * 26 Nov 2026 (the owner): a visitor without an account sees «الرئيسية» and «تسجيل الدخول» only; the four sections
 * join the bar once he signs in (lib/guest.ts says where this applies).
 */
export type SiteTab = "home" | "wallet" | "daily" | "commit" | "deals" | "signin" | "signup";
export const TAB_LABEL: Record<SiteTab, string> = { home: "الرئيسية", wallet: "بطاقاتي", daily: "صرفي", commit: "التزاماتي", deals: "عروضي", signin: "تسجيل الدخول", signup: "أنشئ حساب" };
export const DEALS = "/deals";
export const DAILY = "/daily";
export const CONTACT = "/contact";
export const HARVEST = "/harvest";
export const WALLET = "/my-wallet";
export const BROWSE = "/browse";
export const SUBS = "/commitments";
/** Where «خفّض فواتيرك», then «التزاماتي», lived until 26 Nov 2026. Links people kept still work: it leads to SUBS. */
export const SUBS_OLD = "/my-wallet/subscriptions";

const clean = (loc: string): string => loc.split("?")[0].replace(/\/+$/, "") || "/";
export const onDemo = (loc: string): boolean => clean(loc) === "/demo" || clean(loc).startsWith("/demo/");

/** The three tabs for this address, with where each leads. */
export function siteTabs(loc: string, member = true): { tab: SiteTab; label: string; href: string }[] {
  const demo = onDemo(loc);
  // 4 Dec 2026 (the owner: «كل الفيتشرز تكون مفتوحة»، تسجيل الدخول «عشان يحفظ المحفظة» فقط): a visitor without an
  // account has the same sections in the bar, and «تسجيل الدخول» after them, where an account is offered.
  const signin = !member && !demo ? [{ tab: "signin" as const, label: TAB_LABEL.signin, href: "/sign-in" }] : [];
  return [
    { tab: "home", label: TAB_LABEL.home, href: "/" },
    { tab: "wallet", label: TAB_LABEL.wallet, href: demo ? "/demo/cards" : WALLET },
    // 26 Nov 2026 (the owner: one path): the bar follows the path, his wallet, then his commitments, then «صرفي»,
    // the board that gathers both.
    { tab: "commit", label: TAB_LABEL.commit, href: SUBS },
    { tab: "daily", label: TAB_LABEL.daily, href: DAILY },
    { tab: "deals", label: TAB_LABEL.deals, href: DEALS },
    ...signin,
  ];
}

/** The tab an address belongs to; none on the library, the legal pages and the questions' own demo pages. */
export function tabOf(loc: string): SiteTab | null {
  const path = clean(loc);
  if (onDemo(path)) return path === "/demo/cards" || path === "/demo/harvest" ? "wallet" : null;
  if (path === "/") return "home";
  if (path === SUBS || path === SUBS_OLD) return "commit";
  // «حصادي» is a part of his wallet.
  if (path === WALLET || path.startsWith(`${WALLET}/`) || path === HARVEST) return "wallet";
  if (path === DAILY) return "daily";
  if (path === DEALS) return "deals";
  return null;
}

/**
 * 6 Dec 2026 (Renad: «حوّل الصفحات القديمة إلى الجديدة»): the plain addresses of «التزاماتي», «صرفي», «عروضي» and
 * the shops open the new pages (App.tsx). What the new pages cannot do yet (add, edit, upload an invoice) is still
 * on the older ones, reached by these addresses, which the redirect leaves alone.
 */
export const OLD_OF: Record<string, string> = { [SUBS]: "/v4/subscriptions", [DAILY]: "/v4/dashboard", [WALLET]: "/v4/dashboard", "/account": "/v4/profile", "/v4/insights": "/v4/dashboard" };
/** The shops and «عروضي», while they wait (lib/features.ts SHOPS_LATER): these addresses open the home page. */
export const SHOPS_PAGES = [DEALS, "/shops", "/v4/shops"];
export const editOf = (href: string) => `${href}?edit=1`;
