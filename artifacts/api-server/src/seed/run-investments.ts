import { eq, inArray } from "drizzle-orm";
import { db, pool, investmentPlatformsTable, investmentProductsTable, platformMetricsTable } from "@workspace/db";
import { realPlatforms } from "./investments-real";
import { DEMO_SOURCE } from "./helpers";

/**
 * Replaces the sample investment platforms with the real Saudi list (seed/investments-real.ts).
 * - Sample rows (source = DEMO_SOURCE) are removed with their sample products and metrics.
 * - Real platforms are upserted by slug: an existing slug keeps its id (favourites, links) and gets the new facts;
 *   a new slug is inserted. Nothing else in the database is touched.
 * Run from artifacts/api-server with DATABASE_URL set:  pnpm seed:investments
 */
async function main(): Promise<void> {
  const sample = await db.select({ id: investmentPlatformsTable.id, slug: investmentPlatformsTable.slug }).from(investmentPlatformsTable).where(eq(investmentPlatformsTable.source, DEMO_SOURCE));
  const realSlugs = new Set(realPlatforms.map((p) => p.slug));
  const toDelete = sample.filter((s) => !realSlugs.has(s.slug)).map((s) => s.id);
  let removed = 0;
  if (toDelete.length > 0) {
    await db.delete(investmentProductsTable).where(inArray(investmentProductsTable.platformId, toDelete));
    await db.delete(platformMetricsTable).where(inArray(platformMetricsTable.platformId, toDelete));
    const gone = await db.delete(investmentPlatformsTable).where(inArray(investmentPlatformsTable.id, toDelete)).returning({ id: investmentPlatformsTable.id });
    removed = gone.length;
  }
  // Sample products/metrics attached to a slug we keep (derayah, sahm, …) are sample figures too: drop them.
  const keptSampleIds = sample.filter((s) => realSlugs.has(s.slug)).map((s) => s.id);
  if (keptSampleIds.length > 0) {
    await db.delete(investmentProductsTable).where(inArray(investmentProductsTable.platformId, keptSampleIds));
    await db.delete(platformMetricsTable).where(inArray(platformMetricsTable.platformId, keptSampleIds));
  }

  let inserted = 0;
  let updated = 0;
  const now = new Date();
  for (const p of realPlatforms) {
    const [existing] = await db.select({ id: investmentPlatformsTable.id }).from(investmentPlatformsTable).where(eq(investmentPlatformsTable.slug, p.slug));
    if (existing) {
      await db.update(investmentPlatformsTable).set({ ...p, archivedAt: null, updatedAt: now }).where(eq(investmentPlatformsTable.id, existing.id));
      updated++;
    } else {
      await db.insert(investmentPlatformsTable).values({ ...p, createdAt: now, updatedAt: now });
      inserted++;
    }
  }
  console.log(`Investment platforms — sample removed: ${removed}; real inserted: ${inserted}; real updated: ${updated}.`);
  await pool.end();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
