import { Router, type IRouter, type Request } from "express";
import { eq, isNull } from "drizzle-orm";
import {
  db,
  insurancePlansTable,
  loanProductsTable,
  marketIndexEditionsTable,
} from "@workspace/db";
import { loadCatalog } from "../lib/catalog";
import { loadPlatforms } from "../lib/investments";
import { isClosedPath, renderRobots, renderSitemap, sitemapEntries } from "../lib/sitemap";

/** Served at the site root (/sitemap.xml, /robots.txt), not under /api. */
const router: IRouter = Router();

/** The address the visitor (or crawler) used, so the sitemap is right on any connected domain. */
export function siteOrigin(req: Request): string {
  const explicit = process.env.PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  const host = req.get("x-forwarded-host")?.split(",")[0]?.trim() || req.get("host") || "localhost";
  return `${req.protocol}://${host}`;
}

router.get("/robots.txt", (req, res) => {
  res.type("text/plain").set("Cache-Control", "public, max-age=3600").send(renderRobots(siteOrigin(req)));
});

router.get("/sitemap.xml", async (req, res): Promise<void> => {
  const [catalog, platforms, insurance, loans, editions] = await Promise.all([
    loadCatalog(),
    loadPlatforms(),
    db.select({ slug: insurancePlansTable.slug, updatedAt: insurancePlansTable.updatedAt })
      .from(insurancePlansTable).where(isNull(insurancePlansTable.archivedAt)),
    db.select({ slug: loanProductsTable.slug, updatedAt: loanProductsTable.updatedAt })
      .from(loanProductsTable).where(isNull(loanProductsTable.archivedAt)),
    db.select({ month: marketIndexEditionsTable.month, publishedAt: marketIndexEditionsTable.publishedAt })
      .from(marketIndexEditionsTable).where(eq(marketIndexEditionsTable.status, "published")),
  ]);
  const entries = sitemapEntries({
    cards: catalog.cards,
    offers: catalog.activeOffers,
    companies: catalog.companies,
    platforms,
    insurance,
    loans,
    marketIndexMonths: editions,
  }).filter((entry) => !isClosedPath(entry.path));
  res.type("application/xml").set("Cache-Control", "public, max-age=3600").send(renderSitemap(siteOrigin(req), entries));
});

export default router;
