import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import {
  db,
  investmentPlatformsTable,
  investmentProductsTable,
  platformMetricsTable,
  type InvestmentPlatformRow,
  type InvestmentProductRow,
  type PlatformMetricRow,
  type ProductStatus,
} from "@workspace/db";
import type {
  AdminInvestmentProduct,
  InvestmentPlatform,
  InvestmentProduct,
  PlatformMetric,
} from "@workspace/api-zod";
import { toDate } from "./catalog";

/** The platform fields a product needs for its public shape. */
export type ProductPlatformContext = {
  nameAr: string;
  slug: string;
  website: string | null;
};

export function serializePlatform(row: InvestmentPlatformRow): InvestmentPlatform {
  return {
    id: row.id,
    slug: row.slug,
    nameAr: row.nameAr,
    nameEn: row.nameEn,
    brandColor: row.brandColor,
    logoUrl: row.logoUrl,
    logoAltAr: row.logoAltAr,
    website: row.website,
    types: row.types,
    minInvestment: row.minInvestment,
    feesAr: row.feesAr,
    feePercent: row.feePercent,
    publishedReturnAr: row.publishedReturnAr,
    publishedReturnMin: row.publishedReturnMin,
    publishedReturnMax: row.publishedReturnMax,
    defaultRateAr: row.defaultRateAr,
    defaultRatePercent: row.defaultRatePercent,
    riskLevel: row.riskLevel,
    liquidity: row.liquidity,
    liquidityAr: row.liquidityAr,
    termAr: row.termAr,
    termMonthsMin: row.termMonthsMin,
    termMonthsMax: row.termMonthsMax,
    isLicensed: row.isLicensed,
    regulator: row.regulator,
    licenseAr: row.licenseAr,
    opportunitiesCount: row.opportunitiesCount,
    isShariaCompliant: row.isShariaCompliant,
    summaryAr: row.summaryAr,
    prosAr: row.prosAr,
    consAr: row.consAr,
    rating: row.rating,
    popularityScore: row.popularityScore,
    companyAr: row.companyAr,
    marketsAr: row.marketsAr,
    supportsSaudi: row.supportsSaudi,
    supportsUs: row.supportsUs,
    supportsInternational: row.supportsInternational,
    accountOpeningAr: row.accountOpeningAr,
    depositMethodsAr: row.depositMethodsAr,
    withdrawalMethodsAr: row.withdrawalMethodsAr,
    promotionsAr: row.promotionsAr,
    riskNotesAr: row.riskNotesAr,
    source: row.source,
    sourceUrl: row.sourceUrl,
    archivedAt: row.archivedAt,
    updatedAt: row.updatedAt,
    createdAt: row.createdAt,
  };
}

export function serializeMetric(row: PlatformMetricRow): PlatformMetric {
  return {
    id: row.id,
    platformId: row.platformId,
    metricType: row.metricType,
    period: row.period,
    value: row.value,
    unit: row.unit,
    isDemo: row.isDemo,
    source: row.source,
  };
}

export function serializeProduct(
  row: InvestmentProductRow,
  platform: ProductPlatformContext,
): InvestmentProduct {
  return {
    id: row.id,
    platformId: row.platformId,
    platformNameAr: platform.nameAr,
    platformSlug: platform.slug,
    nameAr: row.nameAr,
    type: row.type,
    descriptionAr: row.descriptionAr,
    feesAr: row.feesAr,
    feePercent: row.feePercent,
    liquidity: row.liquidity,
    liquidityAr: row.liquidityAr,
    prosAr: row.prosAr,
    consAr: row.consAr,
    imageUrl: row.imageUrl,
    expectedReturnAr: row.expectedReturnAr,
    expectedReturnPercent: row.expectedReturnPercent,
    termMonths: row.termMonths,
    minInvestment: row.minInvestment,
    riskLevel: row.riskLevel,
    status: row.status,
    fundedPercent: row.fundedPercent,
    closesAt: toDate(row.closesAt),
    isShariaCompliant: row.isShariaCompliant,
    updatedAt: row.updatedAt,
  };
}

export function serializeAdminProduct(
  row: InvestmentProductRow,
  platform: ProductPlatformContext,
): AdminInvestmentProduct {
  return {
    ...serializeProduct(row, platform),
    source: row.source,
    sourceUrl: row.sourceUrl,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
  };
}

type PlatformLoadOptions = {
  includeArchived?: boolean;
};

export async function loadPlatforms(options: PlatformLoadOptions = {}): Promise<InvestmentPlatform[]> {
  const rows = await db
    .select()
    .from(investmentPlatformsTable)
    .where(options.includeArchived ? undefined : isNull(investmentPlatformsTable.archivedAt));
  const platforms = rows.map(serializePlatform);
  return platforms;
}

/** Public lookup — archived platforms are invisible on the site. */
export async function findPlatformBySlug(
  slug: string,
): Promise<InvestmentPlatform | null> {
  const [row] = await db
    .select()
    .from(investmentPlatformsTable)
    .where(and(eq(investmentPlatformsTable.slug, slug), isNull(investmentPlatformsTable.archivedAt)))
    .limit(1);
  return row ? serializePlatform(row) : null;
}

export async function loadPlatformsByIds(
  ids: number[],
): Promise<InvestmentPlatform[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select()
    .from(investmentPlatformsTable)
    .where(and(inArray(investmentPlatformsTable.id, ids), isNull(investmentPlatformsTable.archivedAt)));
  const byId = new Map(rows.map((r) => [r.id, serializePlatform(r)]));
  return ids
    .map((id) => byId.get(id))
    .filter((p): p is InvestmentPlatform => Boolean(p));
}

export async function loadMetrics(platformId: number): Promise<PlatformMetric[]> {
  const rows = await db
    .select()
    .from(platformMetricsTable)
    .where(eq(platformMetricsTable.platformId, platformId))
    .orderBy(asc(platformMetricsTable.period));
  return rows.map(serializeMetric);
}

export async function loadProducts(filter?: {
  platformId?: number;
  platformIds?: number[];
  type?: string;
  risk?: string;
  status?: ProductStatus;
  limit?: number;
}): Promise<InvestmentProduct[]> {
  if (filter?.platformIds && filter.platformIds.length === 0) return [];
  const rows = await db
    .select({
      product: investmentProductsTable,
      platformNameAr: investmentPlatformsTable.nameAr,
      platformSlug: investmentPlatformsTable.slug,
      platformWebsite: investmentPlatformsTable.website,
    })
    .from(investmentProductsTable)
    .innerJoin(
      investmentPlatformsTable,
      eq(investmentProductsTable.platformId, investmentPlatformsTable.id),
    )
    .where(
      and(
        isNull(investmentProductsTable.archivedAt),
        isNull(investmentPlatformsTable.archivedAt),
        filter?.platformId != null
          ? eq(investmentProductsTable.platformId, filter.platformId)
          : undefined,
        filter?.platformIds
          ? inArray(investmentProductsTable.platformId, filter.platformIds)
          : undefined,
        filter?.status ? eq(investmentProductsTable.status, filter.status) : undefined,
      ),
    );
  let items = rows.map((r) =>
    serializeProduct(r.product, {
      nameAr: r.platformNameAr,
      slug: r.platformSlug,
      website: r.platformWebsite,
    }),
  );
  if (filter?.type) items = items.filter((p) => p.type === filter.type);
  if (filter?.risk) items = items.filter((p) => p.riskLevel === filter.risk);
  // Open opportunities first, then by closing date.
  const order = { open: 0, funded: 1, closed: 2 } as const;
  items.sort((a, b) => {
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    const ad = a.closesAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const bd = b.closesAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
    return ad - bd;
  });
  if (filter?.limit) items = items.slice(0, filter.limit);
  return items;
}
