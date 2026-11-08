import { Router, type IRouter } from "express";
import {
  ListPlatformsQueryParams,
  ListPlatformsResponse,
  ComparePlatformsResponse,
  GetPlatformResponse,
  ListPlatformMetricsResponse,
  ListPlatformProductsResponse,
  ListInvestmentProductsQueryParams,
  ListInvestmentProductsResponse,
  type InvestmentPlatform,
} from "@workspace/api-zod";
import { matches } from "../lib/catalog";
import { cleanQuery, notFound, paramString, parseIdList, HttpError } from "../lib/http";
import {
  findPlatformBySlug,
  loadMetrics,
  loadPlatforms,
  loadPlatformsByIds,
  loadProducts,
} from "../lib/investments";

const router: IRouter = Router();

/** "Best" = licensed first, then lower fees, better liquidity, rating. */
const bestScore = (p: InvestmentPlatform): number => {
  const liquidity = { high: 2, medium: 1, low: 0 }[p.liquidity];
  return (
    (p.isLicensed ? 100 : 0) -
    (p.feePercent ?? 2) * 10 +
    liquidity * 8 +
    p.rating * 10 +
    p.popularityScore / 10
  );
};

export function sortPlatforms(
  platforms: InvestmentPlatform[],
  sort: string | undefined,
): InvestmentPlatform[] {
  const list = [...platforms];
  const far = Number.MAX_SAFE_INTEGER;
  switch (sort) {
    case "lowest_fee":
      list.sort((a, b) => (a.feePercent ?? far) - (b.feePercent ?? far));
      break;
    case "lowest_min":
      list.sort((a, b) => (a.minInvestment ?? far) - (b.minInvestment ?? far));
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

router.get("/platforms", async (req, res): Promise<void> => {
  const q = ListPlatformsQueryParams.parse(cleanQuery(req.query));
  let platforms = await loadPlatforms();
  if (q.q) platforms = platforms.filter((p) => matches(q.q!, p.nameAr, p.nameEn, p.summaryAr));
  if (q.type) platforms = platforms.filter((p) => p.types.includes(q.type!));
  if (q.risk) platforms = platforms.filter((p) => p.riskLevel === q.risk);
  if (q.maxMinInvestment != null) {
    platforms = platforms.filter((p) => p.minInvestment != null && p.minInvestment <= q.maxMinInvestment!);
  }
  if (q.maxFeePercent != null) {
    platforms = platforms.filter((p) => p.feePercent != null && p.feePercent <= q.maxFeePercent!);
  }
  if (q.liquidity) platforms = platforms.filter((p) => p.liquidity === q.liquidity);
  if (q.regulator) platforms = platforms.filter((p) => p.regulator === q.regulator);
  if (q.maxTermMonths != null) {
    platforms = platforms.filter((p) => p.termMonthsMin == null || p.termMonthsMin <= q.maxTermMonths!);
  }
  if (q.shariaOnly) platforms = platforms.filter((p) => p.isShariaCompliant === true);
  platforms = sortPlatforms(platforms, q.sort);
  if (q.limit) platforms = platforms.slice(0, q.limit);
  res.json(ListPlatformsResponse.parse(platforms));
});

router.get("/platforms/compare", async (req, res): Promise<void> => {
  const ids = parseIdList(req.query.ids, 4);
  if (ids.length < 2) throw new HttpError(400, "Provide between 2 and 4 platform ids");
  const platforms = await loadPlatformsByIds(ids);
  if (platforms.length < 2) throw new HttpError(404, "Some platforms were not found");
  res.json(ComparePlatformsResponse.parse({ platforms }));
});

router.get("/platforms/:slug", async (req, res): Promise<void> => {
  const platform = await findPlatformBySlug(paramString(req.params.slug));
  if (!platform) throw notFound("Platform");
  res.json(GetPlatformResponse.parse(platform));
});

router.get("/platforms/:slug/metrics", async (req, res): Promise<void> => {
  const platform = await findPlatformBySlug(paramString(req.params.slug));
  if (!platform) throw notFound("Platform");
  res.json(ListPlatformMetricsResponse.parse(await loadMetrics(platform.id)));
});

router.get("/platforms/:slug/products", async (req, res): Promise<void> => {
  const platform = await findPlatformBySlug(paramString(req.params.slug));
  if (!platform) throw notFound("Platform");
  res.json(ListPlatformProductsResponse.parse(await loadProducts({ platformId: platform.id })));
});

router.get("/investment-products", async (req, res): Promise<void> => {
  const q = ListInvestmentProductsQueryParams.parse(cleanQuery(req.query));
  res.json(
    ListInvestmentProductsResponse.parse(
      await loadProducts({ type: q.type, risk: q.risk, limit: q.limit }),
    ),
  );
});

export default router;
