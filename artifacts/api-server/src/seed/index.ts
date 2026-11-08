import { sql } from "drizzle-orm";
import {
  db,
  banksTable,
  creditCardsTable,
  companiesTable,
  offersTable,
  offerCardsTable,
  investmentPlatformsTable,
  platformMetricsTable,
  investmentProductsTable,
  searchTermsTable,
} from "@workspace/db";
import { logger } from "../lib/logger";
import { banks } from "./banks";
import { cards } from "./cards";
import { companies } from "./companies";
import { offers } from "./offers";
import { metrics, platforms, products } from "./platforms";
import { daysAgo } from "./helpers";

const searchTerms: Array<{ term: string; count: number }> = [
  { term: "كاش باك", count: 412 },
  { term: "بدون رسوم سنوية", count: 377 },
  { term: "نمشي", count: 298 },
  { term: "صالات المطار", count: 254 },
  { term: "هنقرستيشن", count: 231 },
  { term: "أميال", count: 187 },
  { term: "استثمار منخفض المخاطر", count: 164 },
  { term: "طيران ناس", count: 152 },
  { term: "بطاقة إسلامية", count: 141 },
  { term: "تقسيط بدون رسوم", count: 120 },
];

/** Seeds demo data once, when the catalog is empty. Safe to call on every boot. */
export async function seedIfEmpty(): Promise<void> {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(banksTable);
  if ((n ?? 0) > 0) return;

  logger.info("Catalog is empty — loading demo data (بيانات تجريبية)");

  await db.transaction(async (tx) => {
    const bankRows = await tx.insert(banksTable).values(banks).returning();
    const bankId = new Map(bankRows.map((b) => [b.slug, b.id]));
    const requireBank = (slug: string): number => {
      const id = bankId.get(slug);
      if (!id) throw new Error(`Seed: unknown bank slug ${slug}`);
      return id;
    };

    const cardRows = await tx
      .insert(creditCardsTable)
      .values(cards.map(({ bankSlug, ...c }) => ({ ...c, bankId: requireBank(bankSlug) })))
      .returning();
    const cardId = new Map(cardRows.map((c) => [c.slug, c.id]));

    const companyRows = await tx.insert(companiesTable).values(companies).returning();
    const companyId = new Map(companyRows.map((c) => [c.slug, c.id]));

    for (const seed of offers) {
      const { companySlug, bankSlug, cardSlugs, createdDaysAgo, views, ...o } = seed;
      const cid = companyId.get(companySlug);
      if (!cid) throw new Error(`Seed: unknown company slug ${companySlug}`);
      const created = daysAgo(createdDaysAgo ?? 0);
      const [row] = await tx
        .insert(offersTable)
        .values({
          ...o,
          companyId: cid,
          bankId: bankSlug ? requireBank(bankSlug) : null,
          viewsCount: views ?? 0,
          createdAt: created,
          updatedAt: created,
        })
        .returning();
      if (cardSlugs && cardSlugs.length > 0) {
        await tx.insert(offerCardsTable).values(
          cardSlugs.map((slug) => {
            const id = cardId.get(slug);
            if (!id) throw new Error(`Seed: unknown card slug ${slug}`);
            return { offerId: row!.id, cardId: id };
          }),
        );
      }
    }

    const platformRows = await tx.insert(investmentPlatformsTable).values(platforms).returning();
    const platformId = new Map(platformRows.map((p) => [p.slug, p.id]));
    const requirePlatform = (slug: string): number => {
      const id = platformId.get(slug);
      if (!id) throw new Error(`Seed: unknown platform slug ${slug}`);
      return id;
    };

    await tx.insert(platformMetricsTable).values(
      metrics.map(({ platformSlug, ...m }) => ({
        ...m,
        platformId: requirePlatform(platformSlug),
        isDemo: true,
        source: "قيم توضيحية لعرض الرسوم البيانية — ليست بيانات فعلية",
      })),
    );

    await tx.insert(investmentProductsTable).values(
      products.map(({ platformSlug, ...p }) => ({
        ...p,
        platformId: requirePlatform(platformSlug),
      })),
    );

    await tx.insert(searchTermsTable).values(searchTerms);
  });

  logger.info(
    {
      banks: banks.length,
      cards: cards.length,
      companies: companies.length,
      offers: offers.length,
      platforms: platforms.length,
      products: products.length,
    },
    "Demo data loaded",
  );
}
