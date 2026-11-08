import {
  pgTable,
  serial,
  text,
  boolean,
  integer,
  doublePrecision,
  date,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import type {
  InvestmentType,
  Liquidity,
  MetricType,
  MetricUnit,
  ProductStatus,
  Regulator,
  RiskLevel,
} from "./shared";

export const investmentPlatformsTable = pgTable("investment_platforms", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  nameAr: text("name_ar").notNull(),
  nameEn: text("name_en").notNull(),
  brandColor: text("brand_color").notNull().default("#0F172A"),
  logoUrl: text("logo_url"),
  logoAltAr: text("logo_alt_ar"),
  website: text("website"),
  types: text("types").array().$type<InvestmentType[]>().notNull().default([]),
  minInvestment: doublePrecision("min_investment"),
  feesAr: text("fees_ar").notNull().default("غير معلن"),
  feePercent: doublePrecision("fee_percent"),
  publishedReturnAr: text("published_return_ar").notNull().default("غير معلن"),
  publishedReturnMin: doublePrecision("published_return_min"),
  publishedReturnMax: doublePrecision("published_return_max"),
  defaultRateAr: text("default_rate_ar").notNull().default("غير معلن"),
  defaultRatePercent: doublePrecision("default_rate_percent"),
  riskLevel: text("risk_level").$type<RiskLevel>().notNull().default("medium"),
  liquidity: text("liquidity").$type<Liquidity>().notNull().default("medium"),
  liquidityAr: text("liquidity_ar").notNull().default("متوسطة"),
  termAr: text("term_ar").notNull().default("غير محدد"),
  termMonthsMin: integer("term_months_min"),
  termMonthsMax: integer("term_months_max"),
  isLicensed: boolean("is_licensed").notNull().default(false),
  regulator: text("regulator").$type<Regulator>().notNull().default("none"),
  licenseAr: text("license_ar").notNull().default("غير معلن"),
  opportunitiesCount: integer("opportunities_count"),
  isShariaCompliant: boolean("is_sharia_compliant"),
  summaryAr: text("summary_ar").notNull().default(""),
  prosAr: text("pros_ar").array().notNull().default([]),
  consAr: text("cons_ar").array().notNull().default([]),
  rating: doublePrecision("rating").notNull().default(4),
  popularityScore: integer("popularity_score").notNull().default(0),
  source: text("source"),
  // --- extended tracking fields (AI team) ---
  companyAr: text("company_ar"),
  marketsAr: text("markets_ar").array().notNull().default([]),
  supportsSaudi: boolean("supports_saudi"),
  supportsUs: boolean("supports_us"),
  supportsInternational: boolean("supports_international"),
  accountOpeningAr: text("account_opening_ar"),
  depositMethodsAr: text("deposit_methods_ar").array().notNull().default([]),
  withdrawalMethodsAr: text("withdrawal_methods_ar").array().notNull().default([]),
  promotionsAr: text("promotions_ar"),
  riskNotesAr: text("risk_notes_ar"),
  sourceUrl: text("source_url"),
  /** Stable normalized identity used to prevent aliases and URL variants. */
  identityKey: text("identity_key"),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}, (t) => [index("investment_platforms_identity_idx").on(t.identityKey)]);

export const platformMetricsTable = pgTable(
  "platform_metrics",
  {
    id: serial("id").primaryKey(),
    platformId: integer("platform_id")
      .notNull()
      .references(() => investmentPlatformsTable.id, { onDelete: "cascade" }),
    metricType: text("metric_type").$type<MetricType>().notNull(),
    period: text("period").notNull(),
    value: doublePrecision("value").notNull(),
    unit: text("unit").$type<MetricUnit>().notNull().default("percent"),
    isDemo: boolean("is_demo").notNull().default(true),
    source: text("source"),
  },
  (t) => [index("platform_metrics_platform_idx").on(t.platformId)],
);

export const investmentProductsTable = pgTable(
  "investment_products",
  {
    id: serial("id").primaryKey(),
    // Products are catalog content in their own right. The database refuses
    // to drop them along with a platform, so the only way to remove a
    // platform with products is to archive or move the products first.
    platformId: integer("platform_id")
      .notNull()
      .references(() => investmentPlatformsTable.id, { onDelete: "restrict" }),
    nameAr: text("name_ar").notNull(),
    type: text("type").$type<InvestmentType>().notNull(),
    descriptionAr: text("description_ar"),
    feesAr: text("fees_ar"),
    feePercent: doublePrecision("fee_percent"),
    liquidity: text("liquidity").$type<Liquidity>(),
    liquidityAr: text("liquidity_ar"),
    prosAr: text("pros_ar").array().notNull().default([]),
    consAr: text("cons_ar").array().notNull().default([]),
    imageUrl: text("image_url"),
    expectedReturnAr: text("expected_return_ar").notNull().default("غير معلن"),
    expectedReturnPercent: doublePrecision("expected_return_percent"),
    termMonths: integer("term_months"),
    minInvestment: doublePrecision("min_investment"),
    riskLevel: text("risk_level").$type<RiskLevel>().notNull().default("medium"),
    status: text("status").$type<ProductStatus>().notNull().default("open"),
    fundedPercent: doublePrecision("funded_percent"),
    closesAt: date("closes_at"),
    isShariaCompliant: boolean("is_sharia_compliant"),
    source: text("source"),
    sourceUrl: text("source_url"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("investment_products_platform_idx").on(t.platformId)],
);

export const insertInvestmentPlatformSchema = createInsertSchema(
  investmentPlatformsTable,
).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertInvestmentPlatform = z.infer<
  typeof insertInvestmentPlatformSchema
>;
export const insertInvestmentProductSchema = createInsertSchema(
  investmentProductsTable,
).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertInvestmentProduct = z.infer<
  typeof insertInvestmentProductSchema
>;
export type InvestmentPlatformRow = typeof investmentPlatformsTable.$inferSelect;
export type PlatformMetricRow = typeof platformMetricsTable.$inferSelect;
export type InvestmentProductRow = typeof investmentProductsTable.$inferSelect;
