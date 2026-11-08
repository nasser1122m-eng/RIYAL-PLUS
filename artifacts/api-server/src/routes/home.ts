import { Router, type IRouter } from "express";
import { desc, sql } from "drizzle-orm";
import { db, searchTermsTable } from "@workspace/db";
import { GetHomeResponse, GetMarketSnapshotResponse, SearchQueryParams, SearchResponse } from "@workspace/api-zod";
import { buildMarketSnapshot } from "../lib/market-snapshot";
import { parseSearchIntent } from "../lib/search-intent";
import { loadCatalog, matches } from "../lib/catalog";
import { loadPlatforms } from "../lib/investments";
import { estimateCard } from "../lib/scoring";
import { cleanQuery, HttpError } from "../lib/http";
import { sortCards } from "./cards";
import { sortOffers } from "./offers";
import { sortPlatforms } from "./platforms";

const router: IRouter = Router();

router.get("/market/snapshot", async (_req, res): Promise<void> => {
  const [catalog, platforms] = await Promise.all([loadCatalog(), loadPlatforms()]);
  res.json(GetMarketSnapshotResponse.parse(buildMarketSnapshot(catalog.cards, catalog.activeOffers, platforms)));
});

router.get("/home", async (_req, res): Promise<void> => {
  const [catalog, platforms, popular] = await Promise.all([
    loadCatalog(),
    loadPlatforms(),
    db
      .select({ term: searchTermsTable.term, count: searchTermsTable.count })
      .from(searchTermsTable)
      .orderBy(desc(searchTermsTable.count))
      .limit(8),
  ]);

  const homepageCards = catalog.cards;
  const homepageOffers = catalog.activeOffers;

  if (homepageCards.length === 0 || homepageOffers.length === 0) {
    throw new HttpError(503, "لا توجد بيانات كافية لعرض الصفحة الرئيسية");
  }

  const rankedCashback = sortCards(
    homepageCards.filter(
      (card) => card.cashbackRate != null && Number.isFinite(card.cashbackRate) && card.cashbackRate > 0,
    ),
    "cashback",
  );
  if (rankedCashback.length === 0) {
    throw new HttpError(503, "لا توجد بيانات كافية لترشيح بطاقة كاش باك");
  }
  const travelProfile = {
    monthlySalary: 15_000,
    monthlySpend: 8_000,
    dining: 0,
    travel: 8_000,
    groceries: 0,
    fuel: 0,
    online: 0,
    shopping: 0,
    international: 0,
  };
  const rankedTravel = homepageCards
    .map((card) => ({
      card,
      netValue: estimateCard(card, travelProfile).netValue,
    }))
    .filter((candidate) => candidate.netValue != null)
    .sort((a, b) => b.netValue! - a.netValue!);
  if (rankedTravel.length === 0) {
    throw new HttpError(503, "لا توجد بيانات كافية لتقدير قيمة بطاقات السفر");
  }
  const rankedOffers = sortOffers(
    homepageOffers.filter(
      (offer) =>
        offer.discountPercent != null &&
        Number.isFinite(offer.discountPercent) &&
        offer.discountPercent > 0,
    ),
    "highest_discount",
  );
  if (rankedOffers.length === 0) {
    throw new HttpError(503, "لا توجد بيانات كافية لترشيح عرض");
  }
  const popularOffers = sortOffers(homepageOffers, "popular");
  const rankedPlatforms = sortPlatforms(platforms, "best");
  // Re-rank from the freshly loaded catalog on every request. Persisting only
  // IDs for a weekly window would keep stale "best" claims after edits.
  const topCashbackCard = rankedCashback[0]!;
  const bestTravelCard = rankedTravel[0]!.card;
  const bestOffer = rankedOffers[0]!;
  const mostViewedOffer = popularOffers[0]!;
  const featuredPlatform = rankedPlatforms[0] ?? null;
  const endingSoon = sortOffers(
    homepageOffers.filter((o) => o.daysLeft != null && o.daysLeft <= 14),
    "expiring_soon",
  ).slice(0, 8);
  const trending = sortOffers(homepageOffers, "popular").slice(0, 8);
  const newestOffers = sortOffers(homepageOffers, "newest").slice(0, 8);
  // Newest edit across the public catalogue, so the hero can show a real "last updated" date.
  let lastUpdatedAt: Date | null = null;
  for (const record of [...homepageCards, ...homepageOffers]) {
    const stamp = record.updatedAt ? new Date(record.updatedAt) : null;
    if (stamp && Number.isFinite(stamp.getTime()) && (!lastUpdatedAt || stamp > lastUpdatedAt)) {
      lastUpdatedAt = stamp;
    }
  }
  const topCompanies = [...catalog.companies]
    .filter((company) => company.offersCount > 0)
    .sort((a, b) => b.offersCount - a.offersCount)
    .slice(0, 12);

  res.json(
    GetHomeResponse.parse({
      topCashbackCard,
      bestTravelCard,
      bestOffer,
      featuredPlatform,
      mostViewedOffer,
      endingSoon,
      trending,
      newestOffers,
      topCompanies,
      popularSearches: popular,
      stats: {
        cardsCount: homepageCards.length,
        offersCount: homepageOffers.length,
        // Counted from the records shown, so «N عرضاً لدى M شركة» and «N بطاقة من M بنوك» stay consistent.
        companiesCount: new Set(homepageOffers.map((offer) => offer.companyId)).size,
        platformsCount: platforms.length,
        banksCount: new Set(homepageCards.map((card) => card.bankId)).size,
        lastUpdatedAt,
      },
    }),
  );
});

router.get("/search", async (req, res): Promise<void> => {
  const q = SearchQueryParams.parse(cleanQuery(req.query));
  const term = q.q.trim();
  const limit = q.limit ?? 6;
  const intent = parseSearchIntent(term);
  if (term.length === 0) {
    res.json(SearchResponse.parse({ query: "", cards: [], offers: [], companies: [], platforms: [], totalCount: 0, intent: null }));
    return;
  }
  const [catalog, platforms] = await Promise.all([
    loadCatalog(),
    loadPlatforms(),
  ]);

  const cards = sortCards(
    catalog.cards.filter((c) => intent ? intent.kind === "cards" &&
      (!intent.filters.category || c.categories.some((category) => category === intent.filters.category)) &&
      (intent.filters.maxFee == null || (c.annualFee != null && c.annualFee <= intent.filters.maxFee)) &&
      (intent.filters.hasLounge == null || c.loungeAccess === intent.filters.hasLounge) &&
      (intent.filters.isIslamic == null || c.isIslamic === intent.filters.isIslamic) :
      matches(term, c.nameAr, c.nameEn, c.bank.nameAr, c.bank.nameEn, c.summaryAr, ...c.categories)),
    intent?.kind === "cards" ? intent.filters.sort : "best",
  );
  const offers = sortOffers(
    catalog.activeOffers.filter((o) => intent ? intent.kind === "offers" &&
      (!intent.filters.category || o.category === intent.filters.category) :
      matches(term, o.titleAr, o.descriptionAr, o.company.nameAr, o.company.nameEn, o.promoCode, o.category),
    ),
    intent?.kind === "offers" ? intent.filters.sort ?? "highest_discount" : "highest_discount",
  );
  const companies = catalog.companies.filter((c) => intent ? intent.kind === "offers" &&
    (!intent.filters.category || c.category === intent.filters.category) : matches(term, c.nameAr, c.nameEn, c.descriptionAr, c.category));
  const foundPlatforms = sortPlatforms(
    platforms.filter((p) => intent ? intent.kind === "investments" &&
      (!intent.filters.type || p.types.some((type) => type === intent.filters.type)) :
      matches(term, p.nameAr, p.nameEn, p.summaryAr, ...p.types)),
    intent?.kind === "investments" ? intent.filters.sort : "best",
  );
  const totalCount = cards.length + offers.length + companies.length + foundPlatforms.length;

  // Record the term for "الأكثر بحثاً" (only meaningful queries with results).
  if (term.length >= 2 && term.length <= 60 && totalCount > 0) {
    const normalized = term.toLowerCase();
    await db
      .insert(searchTermsTable)
      .values({ term: normalized, count: 1 })
      .onConflictDoUpdate({
        target: searchTermsTable.term,
        set: { count: sql`${searchTermsTable.count} + 1`, lastSearchedAt: new Date() },
      });
  }

  res.json(
    SearchResponse.parse({
      query: term,
      intent,
      cards: cards.slice(0, limit),
      offers: offers.slice(0, limit),
      companies: companies.slice(0, limit),
      platforms: foundPlatforms.slice(0, limit),
      totalCount,
    }),
  );
});

export default router;
