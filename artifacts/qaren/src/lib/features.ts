/**
 * Site-wide switches. Flip here, rebuild, done.
 *
 * POINTS_ENABLED — «نجوم ريال+» (the loyalty points program). Off since 5 Nov 2026 by the owner's decision:
 * no chips on products, no pill in the header, no «نقاطي» / «خزنة النقاط» / «سوق النقاط» links or pages, no
 * points box on the card page, and no program request from the browser. The server, the admin pages and
 * the data stay as they are, so turning it back on is this one constant.
 */
export const POINTS_ENABLED = false;

/**
 * INSURANCE_ENABLED — the insurance section (/insurance, its compare and plan pages). Off since 5 Nov 2026 by the
 * owner's decision: the menu entry stays in place with a yellow «قريباً» ribbon and does not open, the home tile and
 * the footer say the same, search skips the plans, and the three routes show a «قريباً» page. The server, the admin
 * page and the data stay as they are, so turning it back on is this one constant.
 */
export const INSURANCE_ENABLED = false;
/**
 * BUSINESS_ENABLED — «ريال+ الأعمال» (/business). Off since 5 Nov 2026 by the owner's decision, the same way as
 * insurance: the menu entry shows the «قريباً» ribbon and does not open, and the route shows the «قريباً» page.
 */
export const BUSINESS_ENABLED = false;
/**
 * Riyal+ is a cards website since 13 Nov 2026 (the owner's decision). Everything below is off, the same way as
 * insurance: nothing is deleted, the server and the data stay, and each section comes back by flipping its constant.
 * A section that is off is not shown in the menu, the footer, the home page or search at all (no «قريباً» ribbon),
 * and a direct link to it lands on the closed page (pages/coming-soon.tsx).
 *
 * OFFERS_ENABLED      — bank offers (/offers), the companies directory (/companies), «وين أدفع اليوم؟» (/where-to-pay,
 *                       it counts those offers into its answer) and «عروض بطاقاتي». The offers in the database are
 *                       still examples under real company names.
 * CASHBACK_ENABLED    — shop cashback (/offers/cashback, the shop dashboard and the approval page). It is becoming a
 *                       separate business with its own name. Its API is closed too (CASHBACK_OPEN in the server's
 *                       routes/cashback.ts).
 * INVESTMENTS_ENABLED — /investments, the platform comparison, and the two investment calculators.
 * LOANS_ENABLED       — /loans and its comparison.
 */
export const OFFERS_ENABLED = false;
/**
 * SALARY_QUESTIONS — asking the visitor for their salary or situation (salary transfer, employer, residency). Off by
 * the owner's decision of 8 Nov 2026: cards are recommended from spending only and no credit information is collected.
 * While off: «أفضل بطاقة لإنفاقك» (/best-card), the old wallet planner (/wallet) and «هل بطاقتك تخسّرك؟»
 * (/current-card) are closed, because their form starts with the salary and their engine filters by it (Rayyan does
 * the same job from spending alone); the cards list has no salary filter; «حدّد وضعك» is not offered; and the spending
 * sheet does not ask it. A card's published minimum salary is still shown as the bank's own condition.
 */
export const SALARY_QUESTIONS = false;
export const CASHBACK_ENABLED = false;
export const INVESTMENTS_ENABLED = false;
export const LOANS_ENABLED = false;
/**
 * TOOLS_ENABLED — the tools section: the calculators page (/calculators), the trip tool (/travel) and the comparison
 * hub (/compare). Off since 14 Nov 2026 by the owner's decision («شيل سالفة الأدوات كاملة»): the site had become
 * crowded, and Rayyan answers the same questions from one box. The header has no «الأدوات» menu, and an old link to
 * one of the three pages is sent to the page that does its job now (MOVED below). Comparing two cards side by side
 * (/cards/compare) is part of the cards section and stays.
 */
export const TOOLS_ENABLED = false;
/**
 * HOME_EXTRAS — the home page sections that repeat what the hero and the menu already do: the logos strip, «أرقام
 * هذا الأسبوع», the three tool bands and the guides row. Off since 14 Nov 2026 with the tools, for the same reason.
 * The home page is the box, the kinds of card, the top cards, why the number can be trusted, and the questions.
 */
export const HOME_EXTRAS = false;
/**
 * REWARDS_PUBLIC — /points («نقاطي») and /rewards (the rewards shop). Hidden since 18 Nov 2026 (Architect): they
 * published a commission share, a welcome bonus and tiers before any store deal, and the plan has changed since.
 * Their links go to the home page until points are approved; the terms are checked with a professional first.
 */
export const REWARDS_PUBLIC = false;
/**
 * REWARDS_SHOP_PUBLIC — /rewards alone, as «بدّل نقاطك» (pages/rewards-shop.tsx): Nasser, 18 Nov 2026, 21:05 («حط لنا
 * صفحة لاستبدال النقاط»). Every reward is an example and nothing can be taken yet; no welcome bonus or levels. /points
 * («نقاطي», which needs an account) stays under REWARDS_PUBLIC.
 */
// 20 Nov 2026 (Nasser's builder prompt, «Hide until real»): a page that says «قريباً» is a dead end. «بدّل نقاطك» leaves
// every tab, list and footer, and its address opens the library, until points are real.
export const REWARDS_SHOP_PUBLIC = false;
/**
 * POINTS_SHOWN — every «نقاط ريال+» line and block on the public pages (the gold line on the offers, the points band
 * on the stores, the wallet's points card, the pill under a card). Off since 20 Nov 2026 by the same rule: the points
 * are an example until the program is real. One switch brings them all back.
 */
export const POINTS_SHOWN = false;
/** True while cards are the only open section: pages word themselves for a cards website. */
export const CARDS_ONLY = !OFFERS_ENABLED && !CASHBACK_ENABLED && !INVESTMENTS_ENABLED && !LOANS_ENABLED && !INSURANCE_ENABLED && !BUSINESS_ENABLED;
/** «مؤشر ريال+» reports offers and investment platforms next to cards, so it needs both. */
export const MARKET_INDEX_ENABLED = OFFERS_ENABLED && INVESTMENTS_ENABLED;

const under = (href: string, root: string) => href === root || href.startsWith(`${root}?`) || href.startsWith(`${root}/`) || href.startsWith(`${root}#`);
const CLOSED_ROOTS: [boolean, string[]][] = [
  [!CASHBACK_ENABLED, ["/offers/cashback"]],
  [!OFFERS_ENABLED, ["/offers", "/companies", "/where-to-pay", "/account/offers"]],
  [!INVESTMENTS_ENABLED, ["/investments", "/calculators#investment-return", "/calculators#compound-interest"]],
  [!LOANS_ENABLED, ["/loans"]],
  [!SALARY_QUESTIONS, ["/best-card", "/wallet", "/current-card"]],
  [!INSURANCE_ENABLED, ["/insurance"]],
  [!BUSINESS_ENABLED, ["/business"]],
  [!MARKET_INDEX_ENABLED, ["/market-index"]],
  // /points is «نقاطي» of «نقاط ريال+» since 17 Nov 2026 (pages/rewards.tsx); only the old account page stays closed.
  [!POINTS_ENABLED, ["/account/points", "/points/market"]],
  [!TOOLS_ENABLED, ["/calculators", "/travel", "/compare"]],
  [!REWARDS_PUBLIC, ["/points"]],
  [!REWARDS_SHOP_PUBLIC, ["/rewards"]],
];
/**
 * Old links to a removed page, and the page that does its job now. Since 15 Nov 2026 (product review) a switched-off
 * page never shows «مقفل الحين»: the spending tools go to «محفظتي», loans and investments to the cards. The server
 * answers the same addresses with a 301 (api-server/src/app.ts).
 */
/**
 * 28 Nov 2026 (the owner: «حوّل روابطها، وإذا احتجنا نرجّع شي»): the pages the new path replaced. Their addresses lead
 * to the page that does their job now; their code stays, so one line here brings a page back. «حصادي» and the old
 * «بطاقاتي» became «محفظتي», the settings are on «حسابي», and «اسأل ريال+» and the old trial home are closed.
 */
const RETIRED: [string, string][] = [
  ["/harvest", "/my-wallet"],
  ["/account/cards", "/my-wallet"],
  ["/account/settings", "/account"],
  ["/favorites", "/my-wallet"],
  ["/account/favorites", "/my-wallet"],
  ["/rayyan", "/my-wallet"],
  ["/v2", "/"],
];
const MOVED: [string, string][] = [
  ...RETIRED,
  ...(TOOLS_ENABLED
    ? []
    : ([
        ["/calculators", "/my-wallet"],
        ["/travel", "/my-wallet"],
        ["/compare", "/cards/compare"],
      ] as [string, string][])),
  ...(SALARY_QUESTIONS ? [] : ([["/best-card", "/my-wallet"], ["/wallet", "/my-wallet"], ["/current-card", "/my-wallet"]] as [string, string][])),
  ...(OFFERS_ENABLED ? [] : ([["/where-to-pay", "/my-wallet"]] as [string, string][])),
  ...(LOANS_ENABLED ? [] : ([["/loans", "/cards"]] as [string, string][])),
  ...(INVESTMENTS_ENABLED ? [] : ([["/investments", "/cards"]] as [string, string][])),
  ...(REWARDS_PUBLIC ? [] : ([["/points", "/browse"]] as [string, string][])),
  ...(REWARDS_SHOP_PUBLIC ? [] : ([["/rewards", "/browse"]] as [string, string][])),
  // «Hide until real» (20 Nov 2026): the pages that read «مقفل الحين» or «الحسابات قريباً» open the library instead.
  ...(INSURANCE_ENABLED ? [] : ([["/insurance", "/browse"]] as [string, string][])),
  ...(BUSINESS_ENABLED ? [] : ([["/business", "/browse"]] as [string, string][])),
  ...(OFFERS_ENABLED ? [] : ([["/companies", "/browse"]] as [string, string][])),
  ...(MARKET_INDEX_ENABLED ? [] : ([["/market-index", "/browse"]] as [string, string][])),
];
/** Where an old link to a removed page should land, or null. */
export const movedTo = (href: string): string | null =>
  MOVED.find(([root]) => under(href, root))?.[1] ??
  // Where sign-in is not set up, the account pages read «الحسابات قريباً»: they open the library instead (20 Nov 2026).
  (!ACCOUNTS_OPEN && ACCOUNT_ROOTS.some((root) => under(href, root)) ? "/browse" : null);
/** Sign-in, the account pages and favourites: closed where sign-in is not set up (ACCOUNTS_OPEN below). */
const ACCOUNT_ROOTS = ["/account", "/favorites", "/sign-in", "/sign-up"];
/** Is this public link part of a section that is switched off? Menus, footers and tool rows drop such links. */
export const isClosed = (href: string): boolean => {
  // Shop cashback lives under /offers but has its own switch.
  if (under(href, "/offers/cashback")) return !CASHBACK_ENABLED;
  // «عروض البطاقات» (/offers itself): the banks' own offers, open since 15 Nov 2026 while the old offers section
  // (its offer pages, companies, «وين أدفع اليوم؟») stays off.
  if (href === "/offers" || href.startsWith("/offers?") || href.startsWith("/offers#")) return false;
  if (!ACCOUNTS_OPEN && ACCOUNT_ROOTS.some((root) => under(href, root))) return true;
  return CLOSED_ROOTS.some(([off, roots]) => off && roots.some((root) => under(href, root)));
};
/** The name used before the other sections were switched off; same meaning. */
export const isComingSoon = isClosed;
/** Keep only the links that lead somewhere open. Works on [label, href] pairs and on bare hrefs. */
/**
 * ASK_PUBLIC — «اسأل ريال+» (/rayyan). Its links are hidden since 18 Nov 2026 (Architect and Critic): the chat still
 * tells visitors «أنصحك», with figures that aren't the engine's. The page stays open by its address; the menu, the
 * footer, the cards list, the card pages and the wallet don't link to it until its wording is fixed with Compliance
 * and the Copywriter.
 */
export const ASK_PUBLIC = false;
/** A link that stays out of menus and pages while its page is open by address only. */
export const isHiddenLink = (href: string): boolean => !ASK_PUBLIC && under(href, "/rayyan");

export const openLinks = <T extends string | readonly [string, string, ...unknown[]]>(links: readonly T[]): T[] =>
  links.filter((link) => {
    const href = typeof link === "string" ? link : link[1];
    return !isClosed(href) && !isHiddenLink(href);
  });

/**
 * The temporary link for friends (riyal-plus-share.command opens a Cloudflare quick tunnel to the owner's Mac) and the
 * investor demo on Render (*.onrender.com). On those
 * links only, search engines are told not to index, and sign-in shows the closed page. While offers or loans are
 * switched on there, a yellow «نسخة تجريبية» bar sits above the header (they still hold example numbers under real
 * company names). Never true on localhost or on the real domain.
 */
export const isFriendsPreview = (): boolean =>
  typeof window !== "undefined" && /\.(trycloudflare\.com|onrender\.com)$/i.test(window.location.hostname);

/**
 * ACCOUNTS_OPEN — sign-in is not set up on the friends link or on the Render demo, so there the account pages and
 * favourites show the «قريباً» page. Since 14 Nov 2026 the buttons that led to that page (sign in, create account,
 * the heart, «حسابي») are not drawn there either: a button that opens nothing is clutter. On the real domain they
 * are all back, with no change here.
 */
export const ACCOUNTS_OPEN = !isFriendsPreview();

/**
 * 5 Dec 2026 (the owner, the day of the first session with testers: «ابي الكشف الحساب التجريبي هو بس الموجود اليوم، مع
 * خيار اضافي صغير تحته اذا يبي يجرب حقه»): the statement for trying (lib/statement-sample.ts) is what the statement's
 * step offers, with his own statement as a small choice under it. False puts his own statement first again, with the
 * statement for trying as the second button, as it was on 4 Dec.
 * 6 Dec 2026 (the owner: «ابي تشيل الكشف الحساب التجريبي»): off. His own statement is the start, and the statement for
 * trying is no longer offered anywhere (SAMPLE_OFFERED); testers get a made-up statement file to upload instead.
 */
export const SAMPLE_FIRST = false;
/** Whether any page offers the statement for trying. */
export const SAMPLE_OFFERED = false;

/**
 * V4 (5 Dec 2026): the design the owner picked in Figma («الهجين»), built as new pages under src/v4, apart from the
 * older pages (his word: «implement the new design completely, don't implement on the old one»). He looked at the new
 * home and the new cards page on the live site at /v4, then gave the word («badl», 15:31): the new home is the site's
 * home for everyone. The older home page is kept in the code and has no address while this is on; turning this off
 * brings it back to `/` and sends the new one back to /v4. The cards page stays at /v4/cards until the other new
 * pages are built and the addresses are swapped together.
 */
export const V4_HOME = true;

/**
 * 6 Dec 2026 (Renad: «اخفي عروضي اللي فيها خريطة ومتاجر، هذا بعدين بننزله؛ بنعتمد الثلاث خدمات حالياً»): the shops
 * and «عروضي» (the map, the trial shops, the invoice) wait. While this is on they are in no menu, their addresses
 * open the home page, and no window offers the invoice. Nothing of theirs is removed: switch it off to bring them back.
 */
export const SHOPS_LATER = true;
