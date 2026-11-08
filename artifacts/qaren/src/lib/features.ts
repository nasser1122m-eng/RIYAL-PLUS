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
const under = (href: string, root: string) => href === root || href.startsWith(`${root}?`) || href.startsWith(`${root}/`);
/** Is this public link part of a section that is switched off for now? */
export const isComingSoon = (href: string): boolean => (!INSURANCE_ENABLED && under(href, "/insurance")) || (!BUSINESS_ENABLED && under(href, "/business"));

/**
 * The temporary link for friends (riyal-plus-share.command opens a Cloudflare quick tunnel to the owner's Mac) and the
 * investor demo on Render (*.onrender.com). On those
 * link only, a yellow «نسخة تجريبية» bar sits above the header (offers and loans still hold example numbers under real
 * company names) and search engines are told not to index. Never true on localhost or on the real domain.
 */
export const isFriendsPreview = (): boolean =>
  typeof window !== "undefined" && /\.(trycloudflare\.com|onrender\.com)$/i.test(window.location.hostname);
