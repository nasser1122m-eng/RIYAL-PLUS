/**
 * Search-engine sitemap and robots.txt for the public site.
 * Only public pages are listed; admin, account, favourites, search and email pages stay out
 * (the web app also marks them not-for-indexing).
 */

/** Public pages without a database record. Compare pages are left out: they are empty until the visitor picks items. */
export const STATIC_PUBLIC_PATHS = [
  "/",
  "/cards",
  "/my-wallet",
  "/banks",
  "/offers",
  "/companies",
  "/investments",
  "/insurance",
  "/loans",
  "/compare",
  "/calculators",
  "/best-card",
  "/wallet",
  "/where-to-pay",
  "/current-card",
  "/travel",
  "/how-we-compare",
  "/market-index",
  "/learn",
  "/about",
  "/contact",
  "/privacy",
  "/terms",
] as const;

/**
 * «تعلم» article slugs. The articles themselves live in the web app (artifacts/qaren/src/lib/articles.ts);
 * a test fails if this list drifts from that file.
 */
export const ARTICLE_SLUGS = [
  "travel-card-guide",
  "choose-cashback-card",
  "annual-fee-worth-it",
  "points-vs-cashback",
  "real-return",
  "default-rate",
  "stack-offers",
  "car-insurance-basics",
  "personal-finance-true-cost",
] as const;

/**
 * Sections switched off in the web app (artifacts/qaren/src/lib/features.ts, 13 Nov 2026: Riyal+ is a cards
 * website). Their addresses show a closed page, so they stay out of the sitemap. Keep this list in step with that
 * file; emptying it brings everything back.
 */
export const CLOSED_PATH_PREFIXES = [
  "/companies",
  "/where-to-pay",
  "/investments",
  "/insurance",
  "/loans",
  "/business",
  "/market-index",
  "/best-card",
  "/wallet",
  "/current-card",
  // The tools section, off since 14 Nov 2026 (TOOLS_ENABLED). «/cards/compare» is not under «/compare» and stays.
  "/calculators",
  "/travel",
  "/compare",
  // «نقاط ريال+» and its rewards shop, hidden until points are approved (18 Nov 2026, Architect).
  "/points",
  "/rewards",
];
/** The articles written for those sections; the web app holds them back with their section. */
export const CLOSED_ARTICLE_SLUGS = ["real-return", "default-rate", "car-insurance-basics", "personal-finance-true-cost"];

/**
 * Sections whose own page is open but whose pages under it are not: «/offers» lists the banks' offers since
 * 15 Nov 2026, while «/offers/…» (the old offer pages and shop cashback) stays off.
 */
export const CLOSED_SUBPATH_PREFIXES = ["/offers"];

export function isClosedPath(path: string): boolean {
  if (CLOSED_SUBPATH_PREFIXES.some((p) => path.startsWith(`${p}/`))) return true;
  return CLOSED_PATH_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`)) || CLOSED_ARTICLE_SLUGS.some((slug) => path === `/learn/${slug}`);
}

/** Prefixes that must never appear in the sitemap. */
export const PRIVATE_PATH_PREFIXES = ["/admin", "/account", "/favorites", "/email", "/sign-in", "/sign-up", "/search", "/api"];

export interface SitemapEntry {
  path: string;
  lastmod?: Date | string | null;
}

export interface SitemapRecords {
  cards: { slug: string; updatedAt?: Date | string | null }[];
  offers: { id: number; updatedAt?: Date | string | null }[];
  companies: { slug: string; updatedAt?: Date | string | null }[];
  platforms: { slug: string; updatedAt?: Date | string | null }[];
  insurance: { slug: string; updatedAt?: Date | string | null }[];
  loans: { slug: string; updatedAt?: Date | string | null }[];
  marketIndexMonths: { month: string; publishedAt?: Date | string | null }[];
}

const NEW_SITE = true;

export function isPrivatePath(path: string): boolean {
  return PRIVATE_PATH_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

export function sitemapEntries(records: SitemapRecords): SitemapEntry[] {
  // 9 Dec 2026: the new site has a front page, the app, and its two legal pages. The older site's pages are gone.
  if (NEW_SITE) return ["/", "/app/cards", "/app/subscriptions", "/privacy", "/terms"].map((path) => ({ path }));
  const seg = (s: string | number) => encodeURIComponent(String(s));
  const entries: SitemapEntry[] = [
    ...STATIC_PUBLIC_PATHS.map((path) => ({ path })),
    ...ARTICLE_SLUGS.map((slug) => ({ path: `/learn/${seg(slug)}` })),
    ...records.cards.map((c) => ({ path: `/cards/${seg(c.slug)}`, lastmod: c.updatedAt })),
    ...records.offers.map((o) => ({ path: `/offers/${seg(o.id)}`, lastmod: o.updatedAt })),
    ...records.companies.map((c) => ({ path: `/companies/${seg(c.slug)}`, lastmod: c.updatedAt })),
    ...records.platforms.map((p) => ({ path: `/investments/${seg(p.slug)}`, lastmod: p.updatedAt })),
    ...records.insurance.map((p) => ({ path: `/insurance/${seg(p.slug)}`, lastmod: p.updatedAt })),
    ...records.loans.map((p) => ({ path: `/loans/${seg(p.slug)}`, lastmod: p.updatedAt })),
    ...records.marketIndexMonths.map((m) => ({ path: `/market-index/${seg(m.month)}`, lastmod: m.publishedAt })),
  ];
  const seen = new Set<string>();
  return entries.filter((e) => {
    if (!e.path || isPrivatePath(e.path) || seen.has(e.path)) return false;
    seen.add(e.path);
    return true;
  });
}

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

function isoDate(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

export function renderSitemap(origin: string, entries: SitemapEntry[]): string {
  const base = origin.replace(/\/$/, "");
  const urls = entries.map((e) => {
    const lastmod = isoDate(e.lastmod);
    return `  <url><loc>${escapeXml(base + e.path)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

/** Private pages carry a noindex mark instead of a Disallow, so search engines can still read that mark. */
export function renderRobots(origin: string): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${origin.replace(/\/$/, "")}/sitemap.xml\n`;
}
