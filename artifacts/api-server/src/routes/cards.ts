import { Router, type IRouter } from "express";
import { categoryCapsFor, spendTiersFor } from "../lib/advisor/programs";
import {
  ListCardsQueryParams,
  ListCardsResponse,
  CompareCardsResponse,
  GetCardResponse,
  ListCardOffersResponse,
  EstimateCardValueBody,
  EstimateCardValueResponse,
  RecommendCardsBody,
  RecommendCardsResponse,
  ValueCardsBody,
  ValueCardsResponse,
  RecommendPurchaseBody,
  RecommendPurchaseResponse,
  CheckCurrentCardBody,
  CheckCurrentCardResponse,
  CheckCardEligibilityBody,
  CheckCardEligibilityResponse,
  type CreditCard,
} from "@workspace/api-zod";
import { isPersonalCreditCard, loadCatalog, matches, offerAppliesToCard, offersForCard } from "../lib/catalog";
import { cleanQuery, notFound, paramString, parseIdList, HttpError } from "../lib/http";
import {
  DISCLAIMER_AR,
  ENGINE_ID,
  catalogObjectiveValue,
  describeProfileAr,
  estimateCard,
  rankCards,
  compareRankedCards,
  SPEND_CATEGORY_LABELS_AR,
  type ScorableCard,
} from "../lib/scoring";
import {
  PURCHASE_DISCLAIMER_AR,
  PURCHASE_ENGINE_ID,
  rankPurchase,
  spendCategoryForCompany,
} from "../lib/scoring/purchase";
import { qualifyCards, rankCardsForSituation } from "../lib/scoring/eligibility";
import {
  CURRENT_CARD_CRITERION_AR,
  CURRENT_CARD_ENGINE_ID,
  compareCurrentCard,
} from "../lib/scoring/current-card";

const router: IRouter = Router();

export const toScorable = (c: CreditCard): ScorableCard => ({
  id: c.id,
  nameAr: c.nameAr,
  annualFee: c.annualFee,
  firstYearFree: c.firstYearFree,
  minSalary: c.minSalary,
  cashbackRate: c.cashbackRate,
  cashbackMaxMonthly: c.cashbackMaxMonthly,
  pointsProgram: c.pointsProgram,
  pointsPerRiyal: c.pointsPerRiyal,
  pointValueSar: c.pointValueSar,
  milesProgram: c.milesProgram,
  milesPerRiyal: c.milesPerRiyal,
  loungeAccess: c.loungeAccess,
  foreignTxFee: c.foreignTxFee,
  earnRates: c.earnRates,
  categories: c.categories,
  welcomeBonusAr: c.welcomeBonusAr,
  // Monthly caps per category (Mazeed) so every page values a card the same way the advisor does.
  categoryCapsMonthly: categoryCapsFor(c.nameAr),
  // The bank's spend tiers (SAB, Riyad Bank, SAIB and SNB cashback), wherever a month's spend is what is valued.
  spendTiers: spendTiersFor(c.nameAr),
});

/** Generic "best" ordering uses the same fixed-profile net SAR objective as rating. */
const bestScore = (c: CreditCard): number => {
  return catalogObjectiveValue(toScorable(c)) ?? Number.NEGATIVE_INFINITY;
};

export function sortCards(cards: CreditCard[], sort: string | undefined): CreditCard[] {
  const list = [...cards];
  switch (sort) {
    case "cashback":
      list.sort((a, b) => (b.cashbackRate ?? 0) - (a.cashbackRate ?? 0) || bestScore(b) - bestScore(a));
      break;
    case "lowest_fee":
      list.sort(
        (a, b) =>
          (a.annualFee == null ? Number.POSITIVE_INFINITY : a.annualFee) -
            (b.annualFee == null ? Number.POSITIVE_INFINITY : b.annualFee) ||
          bestScore(b) - bestScore(a),
      );
      break;
    case "popular":
      list.sort((a, b) => b.popularityScore - a.popularityScore);
      break;
    case "newest":
      list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      break;
    default:
      list.sort((a, b) => bestScore(b) - bestScore(a));
  }
  return list;
}

router.get("/cards", async (req, res): Promise<void> => {
  const q = ListCardsQueryParams.parse(cleanQuery(req.query));
  const catalog = await loadCatalog();
  let cards = catalog.cards;

  if (q.q) cards = cards.filter((c) => matches(q.q!, c.nameAr, c.nameEn, c.bank.nameAr, c.bank.nameEn, c.summaryAr));
  if (q.category) cards = cards.filter((c) => c.categories.includes(q.category!));
  if (q.bankId != null) cards = cards.filter((c) => c.bankId === q.bankId);
  if (q.maxAnnualFee != null)
    cards = cards.filter((c) => c.annualFee != null && c.annualFee <= q.maxAnnualFee!);
  if (q.maxMinSalary != null)
    cards = cards.filter((c) => c.minSalary != null && c.minSalary <= q.maxMinSalary!);
  if (q.minCashback != null) cards = cards.filter((c) => (c.cashbackRate ?? 0) >= q.minCashback!);
  // A card whose cashback is only on named categories has a base of 0 but is still a cashback card.
  if (q.rewardType === "cashback") cards = cards.filter((c) => c.cashbackRate != null && (c.cashbackRate > 0 || Object.values(c.earnRates ?? {}).some((r) => r > 0)));
  if (q.rewardType === "points") cards = cards.filter((c) => c.pointsProgram != null);
  if (q.rewardType === "miles") cards = cards.filter((c) => c.milesProgram != null);
  if (q.hasLounge != null) cards = cards.filter((c) => c.loungeAccess === q.hasLounge);
  if (q.maxForeignFee != null)
    cards = cards.filter((c) => c.foreignTxFee != null && c.foreignTxFee <= q.maxForeignFee!);
  if (q.isIslamic != null) cards = cards.filter((c) => c.isIslamic === q.isIslamic);

  cards = sortCards(cards, q.sort);
  if (q.limit) cards = cards.slice(0, q.limit);
  res.json(ListCardsResponse.parse(cards));
});

router.get("/cards/compare", async (req, res): Promise<void> => {
  const ids = parseIdList(req.query.ids, 4);
  if (ids.length < 2) throw new HttpError(400, "Provide between 2 and 4 card ids");
  const catalog = await loadCatalog();
  const cards = ids
    .map((id) => catalog.cardById.get(id))
    .filter((c): c is CreditCard => Boolean(c));
  if (cards.length < 2) throw new HttpError(404, "Some cards were not found");

  const pick = (score: (c: CreditCard) => number | null, lowerIsBetter = false): number | null => {
    let best: CreditCard | null = null;
    let bestVal = lowerIsBetter ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
    for (const c of cards) {
      const v = score(c);
      if (v == null) continue;
      if (lowerIsBetter ? v < bestVal : v > bestVal) {
        bestVal = v;
        best = c;
      }
    }
    if (!best) return null;
    if (!lowerIsBetter && bestVal <= 0) return null;
    return best.id;
  };

  const highlights = {
    bestCashback: pick((c) => c.cashbackRate ?? 0),
    bestTravel: pick((c) =>
      c.earnRates == null ? null : c.earnRates.travel + (c.loungeAccess ? 1 : 0),
    ),
    lowestFee: pick((c) => c.annualFee, true),
    bestDining: pick((c) => c.earnRates?.dining ?? null),
    bestInternational: pick((c) =>
      c.earnRates == null || c.foreignTxFee == null
        ? null
        : c.earnRates.international - c.foreignTxFee,
    ),
  };
  res.json(CompareCardsResponse.parse({ cards, highlights }));
});

router.post("/recommendations/cards", async (req, res): Promise<void> => {
  const profile = RecommendCardsBody.parse(req.body);
  const catalog = await loadCatalog();
  // «أتأهل لها»: cards a published condition excludes are removed before ranking and the top-10 slice.
  const { ranked, hidden, hiddenCount } = rankCardsForSituation(catalog.cards.filter(isPersonalCreditCard), toScorable, profile, profile.eligibility);
  const toResult = (r: (typeof ranked)[number]) => ({
    rank: r.rank,
    card: catalog.cardById.get(r.cardId)!,
    score: r.score,
    yearlyRewards: r.yearlyRewards,
    annualFee: r.annualFee,
    fxCost: r.fxCost,
    netValue: r.netValue,
    eligible: r.eligible,
    qualification: r.qualification,
    breakdown: r.breakdown,
    reasonsAr: r.reasonsAr,
  });
  res.json(
    RecommendCardsResponse.parse({
      results: ranked.slice(0, 10).map(toResult),
      hiddenResults: hidden.map(toResult),
      hiddenCount,
      profileSummaryAr: describeProfileAr(profile),
      disclaimerAr: DISCLAIMER_AR,
      engine: ENGINE_ID,
    }),
  );
});

router.post("/recommendations/purchase", async (req, res): Promise<void> => {
  const body = RecommendPurchaseBody.parse(req.body);
  const catalog = await loadCatalog();
  const company = body.companySlug
    ? catalog.companies.find((c) => c.slug === body.companySlug) ?? null
    : null;
  if (body.companySlug && !company) throw notFound("Company");
  // An explicit category (e.g. paying a store online) overrides the store's default mapping.
  const category = body.category ?? (company ? spendCategoryForCompany(company.category) : undefined);
  if (!category) throw new HttpError(400, "Provide a companySlug or a category");
  // Keep the visitor's order, drop unknown or duplicate ids.
  const cards = [...new Set(body.cardIds)]
    .map((id) => catalog.cardById.get(id))
    .filter((c): c is CreditCard => Boolean(c));
  const storeOffers = company ? catalog.activeOffers.filter((o) => o.companyId === company.id) : [];
  const ranked = rankPurchase(cards.map(toScorable), category, body.amount, (card) => {
    const full = catalog.cardById.get(card.id)!;
    return storeOffers.filter((o) => offerAppliesToCard(o, catalog.offerCardIds.get(o.id) ?? [], full));
  });
  res.json(
    RecommendPurchaseResponse.parse({
      amount: body.amount,
      category,
      categoryLabelAr: SPEND_CATEGORY_LABELS_AR[category],
      categorySource: body.category ? "chosen" : "company",
      company,
      results: ranked.map((r) => ({ ...r, card: catalog.cardById.get(r.cardId)! })),
      disclaimerAr: PURCHASE_DISCLAIMER_AR,
      engine: PURCHASE_ENGINE_ID,
    }),
  );
});

router.post("/recommendations/current-card", async (req, res): Promise<void> => {
  const { profile, cardId, compareCardId } = CheckCurrentCardBody.parse(req.body);
  const catalog = await loadCatalog();
  const card = catalog.cardById.get(cardId);
  if (!card) throw notFound("Card");
  const against = compareCardId == null ? null : catalog.cardById.get(compareCardId);
  if (against === undefined) throw notFound("Card");
  const result = compareCurrentCard(
    catalog.cards.filter(isPersonalCreditCard).map(toScorable),
    toScorable(card),
    profile,
    against ? toScorable(against) : null,
  );
  const withCard = <T extends { cardId: number }>(estimate: T) => {
    const { cardId: id, ...rest } = estimate;
    return { ...rest, card: catalog.cardById.get(id)! };
  };
  const summary = (e: NonNullable<typeof result.compared>) => ({
    card: catalog.cardById.get(e.cardId)!,
    rank: e.rank,
    yearlyRewards: e.yearlyRewards,
    annualFee: e.annualFee,
    fxCost: e.fxCost,
    netValue: e.netValue,
    eligible: e.eligible,
    breakdown: e.breakdown,
    reasonsAr: e.reasonsAr,
  });
  res.json(
    CheckCurrentCardResponse.parse({
      ...result,
      current: withCard(result.current),
      best: result.best ? summary(result.best) : null,
      compared: result.compared ? summary(result.compared) : null,
      criterionAr: CURRENT_CARD_CRITERION_AR,
      profileSummaryAr: describeProfileAr(profile),
      disclaimerAr: DISCLAIMER_AR,
      engine: CURRENT_CARD_ENGINE_ID,
    }),
  );
});

router.post("/cards/eligibility", async (req, res): Promise<void> => {
  const situation = CheckCardEligibilityBody.parse(req.body);
  const catalog = await loadCatalog();
  const q = qualifyCards(catalog.cards, situation);
  res.json(CheckCardEligibilityResponse.parse({ results: q.results, hiddenCount: q.hiddenIds.size, answered: q.answered }));
});

router.post("/cards/values", async (req, res): Promise<void> => {
  const profile = ValueCardsBody.parse(req.body);
  const catalog = await loadCatalog();
  const results = catalog.cards.map((card) => {
    const estimate = estimateCard(toScorable(card), profile);
    return {
      cardId: card.id,
      slug: card.slug,
      status: card.milesProgram != null ? "miles" as const :
        estimate.netValue == null ? "unknown" as const : "valued" as const,
      netValue: estimate.netValue,
      yearlyRewards: estimate.yearlyRewards,
      annualFee: estimate.annualFee,
      fxCost: estimate.fxCost,
      eligible: estimate.eligible,
      rank: null as number | null,
    };
  });
  const valued = results.filter((r) => r.status === "valued");
  valued.sort((a, b) => b.netValue! - a.netValue! || compareRankedCards(a, b));
  valued.forEach((r, i) => { r.rank = i + 1; });
  res.json(ValueCardsResponse.parse({
    results,
    profileSummaryAr: describeProfileAr(profile),
    disclaimerAr: DISCLAIMER_AR,
    engine: ENGINE_ID,
    computedAt: new Date(),
  }));
});

router.get("/cards/:slug", async (req, res): Promise<void> => {
  const slug = paramString(req.params.slug);
  const catalog = await loadCatalog();
  const card = catalog.cards.find((c) => c.slug === slug);
  if (!card) throw notFound("Card");
  res.json(GetCardResponse.parse(card));
});

router.get("/cards/:slug/offers", async (req, res): Promise<void> => {
  const slug = paramString(req.params.slug);
  const catalog = await loadCatalog();
  const card = catalog.cards.find((c) => c.slug === slug);
  if (!card) throw notFound("Card");
  const offers = offersForCard(catalog, card).sort(
    (a, b) => (b.discountPercent ?? 0) - (a.discountPercent ?? 0),
  );
  res.json(ListCardOffersResponse.parse(offers));
});

router.post("/cards/:slug/estimate", async (req, res): Promise<void> => {
  const slug = paramString(req.params.slug);
  const profile = EstimateCardValueBody.parse(req.body);
  const catalog = await loadCatalog();
  const card = catalog.cards.find((c) => c.slug === slug);
  if (!card) throw notFound("Card");
  const est = estimateCard(toScorable(card), profile);
  res.json(
    EstimateCardValueResponse.parse({
      ...est,
      disclaimerAr: DISCLAIMER_AR,
      engine: ENGINE_ID,
    }),
  );
});

export default router;
