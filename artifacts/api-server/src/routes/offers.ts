import { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import { db, offersTable } from "@workspace/db";
import {
  ListBanksResponse,
  ListCompaniesQueryParams,
  ListCompaniesResponse,
  GetCompanyResponse,
  ListCompanyOffersResponse,
  ListOffersQueryParams,
  ListOffersResponse,
  GetOfferResponse,
  type Offer,
} from "@workspace/api-zod";
import { loadCatalog, matches, offerAppliesToCard } from "../lib/catalog";
import { cleanQuery, notFound, paramInt, paramString } from "../lib/http";

const router: IRouter = Router();

export function sortOffers(offers: Offer[], sort: string | undefined): Offer[] {
  const list = [...offers];
  const far = Number.MAX_SAFE_INTEGER;
  switch (sort) {
    case "highest_discount":
      list.sort((a, b) => (b.discountPercent ?? 0) - (a.discountPercent ?? 0));
      break;
    case "expiring_soon":
      list.sort((a, b) => (a.daysLeft ?? far) - (b.daysLeft ?? far));
      break;
    case "popular":
      list.sort((a, b) => b.viewsCount - a.viewsCount);
      break;
    case "lowest_min_spend":
      list.sort((a, b) => (a.minSpend ?? 0) - (b.minSpend ?? 0));
      break;
    default:
      list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
  return list;
}

router.get("/banks", async (_req, res): Promise<void> => {
  const catalog = await loadCatalog();
  const banks = [...catalog.banks].sort((a, b) => b.cardsCount - a.cardsCount);
  res.json(ListBanksResponse.parse(banks));
});

router.get("/companies", async (req, res): Promise<void> => {
  const q = ListCompaniesQueryParams.parse(cleanQuery(req.query));
  const catalog = await loadCatalog();
  let companies = catalog.companies;
  if (q.q) companies = companies.filter((c) => matches(q.q!, c.nameAr, c.nameEn, c.descriptionAr));
  if (q.category) companies = companies.filter((c) => c.category === q.category);
  companies = [...companies].sort(
    (a, b) => b.offersCount - a.offersCount || (b.maxDiscountPercent ?? 0) - (a.maxDiscountPercent ?? 0),
  );
  if (q.limit) companies = companies.slice(0, q.limit);
  res.json(ListCompaniesResponse.parse(companies));
});

router.get("/companies/:slug", async (req, res): Promise<void> => {
  const slug = paramString(req.params.slug);
  const catalog = await loadCatalog();
  const company = catalog.companies.find((c) => c.slug === slug);
  if (!company) throw notFound("Company");
  res.json(GetCompanyResponse.parse(company));
});

router.get("/companies/:slug/offers", async (req, res): Promise<void> => {
  const slug = paramString(req.params.slug);
  const catalog = await loadCatalog();
  const company = catalog.companies.find((c) => c.slug === slug);
  if (!company) throw notFound("Company");
  const offers = sortOffers(
    catalog.activeOffers.filter((o) => o.companyId === company.id),
    "highest_discount",
  );
  res.json(ListCompanyOffersResponse.parse(offers));
});

router.get("/offers", async (req, res): Promise<void> => {
  const q = ListOffersQueryParams.parse(cleanQuery(req.query));
  const catalog = await loadCatalog();
  const status = q.status ?? "active";
  let offers =
    status === "active"
      ? catalog.activeOffers
      : catalog.offers.filter(
          (o) => status === "all" || o.status === status,
        );

  if (q.q) {
    offers = offers.filter((o) =>
      matches(q.q!, o.titleAr, o.descriptionAr, o.company.nameAr, o.company.nameEn, o.promoCode),
    );
  }
  if (q.category) offers = offers.filter((o) => o.category === q.category);
  if (q.companyId != null) offers = offers.filter((o) => o.companyId === q.companyId);
  if (q.bankId != null) {
    offers = offers.filter(
      (o) =>
        o.bankId === q.bankId ||
        o.eligibleCards.some((c) => c.bankId === q.bankId) ||
        (o.bankId == null && o.eligibleCards.length === 0),
    );
  }
  if (q.cardId != null) {
    const card = catalog.cards.find((item) => item.id === q.cardId);
    if (!card) throw notFound("Card");
    offers = offers.filter((o) =>
      offerAppliesToCard(o, catalog.offerCardIds.get(o.id) ?? [], card),
    );
  }
  if (q.badge) offers = offers.filter((o) => o.badges.includes(q.badge!));

  offers = sortOffers(offers, q.sort);
  if (q.limit) offers = offers.slice(0, q.limit);
  res.json(ListOffersResponse.parse(offers));
});

router.get("/offers/:id", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const catalog = await loadCatalog();
  const offer = catalog.offerById.get(id);
  if (!offer) throw notFound("Offer");
  res.json(GetOfferResponse.parse(offer));
});

router.post("/offers/:id/view", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const updated = await db
    .update(offersTable)
    .set({ viewsCount: sql`${offersTable.viewsCount} + 1` })
    .where(eq(offersTable.id, id))
    .returning({ id: offersTable.id });
  if (updated.length === 0) throw notFound("Offer");
  res.status(204).end();
});

export default router;
