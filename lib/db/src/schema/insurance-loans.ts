import {
  pgTable,
  serial,
  text,
  boolean,
  integer,
  doublePrecision,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { banksTable } from "./banks";

export type InsuranceType =
  | "motor_comprehensive"
  | "motor_tpl"
  | "medical"
  | "travel"
  | "home";

export type LoanType = "personal" | "auto" | "home";

/**
 * Insurance plans. The provider (insurer) is stored inline: insurers are not
 * banks and not offer merchants, so they have no table of their own yet.
 *
 * Estimate inputs (see the public estimate module for the formula):
 * - value-based types (comprehensive motor, home) use `ratePercent` of the
 *   insured value with `basePremium` as the minimum premium;
 * - other types use `basePremium` as the reference yearly (or weekly, for
 *   travel) premium.
 */
export const insurancePlansTable = pgTable(
  "insurance_plans",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    type: text("type").$type<InsuranceType>().notNull(),
    nameAr: text("name_ar").notNull(),
    providerNameAr: text("provider_name_ar").notNull(),
    providerNameEn: text("provider_name_en").notNull().default(""),
    brandColor: text("brand_color").notNull().default("#0F172A"),
    logoUrl: text("logo_url"),
    website: text("website"),
    basePremium: doublePrecision("base_premium"),
    ratePercent: doublePrecision("rate_percent"),
    deductible: doublePrecision("deductible"),
    coverageLimit: doublePrecision("coverage_limit"),
    networkSize: integer("network_size"),
    coverageAr: text("coverage_ar").array().notNull().default([]),
    exclusionsAr: text("exclusions_ar").array().notNull().default([]),
    isShariaCompliant: boolean("is_sharia_compliant"),
    summaryAr: text("summary_ar").notNull().default(""),
    prosAr: text("pros_ar").array().notNull().default([]),
    consAr: text("cons_ar").array().notNull().default([]),
    /** Placeholder records seeded before real data exists; one admin action removes them all. */
    isSample: boolean("is_sample").notNull().default(false),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("insurance_plans_type_idx").on(t.type)],
);

/**
 * Finance (loan) products. `bankId` links bank products to the banks table;
 * finance companies leave it null and use the inline provider fields.
 */
export const loanProductsTable = pgTable(
  "loan_products",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    type: text("type").$type<LoanType>().notNull(),
    nameAr: text("name_ar").notNull(),
    bankId: integer("bank_id").references(() => banksTable.id, { onDelete: "set null" }),
    providerNameAr: text("provider_name_ar").notNull(),
    providerNameEn: text("provider_name_en").notNull().default(""),
    brandColor: text("brand_color").notNull().default("#0F172A"),
    logoUrl: text("logo_url"),
    website: text("website"),
    aprMin: doublePrecision("apr_min"),
    aprMax: doublePrecision("apr_max"),
    adminFeePercent: doublePrecision("admin_fee_percent"),
    adminFeeMax: doublePrecision("admin_fee_max"),
    minSalary: doublePrecision("min_salary"),
    minAmount: doublePrecision("min_amount"),
    maxAmount: doublePrecision("max_amount"),
    minTermMonths: integer("min_term_months"),
    maxTermMonths: integer("max_term_months"),
    /** Highest share of salary the monthly instalment may take (debt-burden ratio). */
    maxDsrPercent: doublePrecision("max_dsr_percent"),
    salaryTransferRequired: boolean("salary_transfer_required").notNull().default(false),
    isShariaCompliant: boolean("is_sharia_compliant"),
    featuresAr: text("features_ar").array().notNull().default([]),
    summaryAr: text("summary_ar").notNull().default(""),
    prosAr: text("pros_ar").array().notNull().default([]),
    consAr: text("cons_ar").array().notNull().default([]),
    isSample: boolean("is_sample").notNull().default(false),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("loan_products_type_idx").on(t.type)],
);

export type InsurancePlanRow = typeof insurancePlansTable.$inferSelect;
export type LoanProductRow = typeof loanProductsTable.$inferSelect;

/**
 * Remembers that the owner removed the placeholder catalogue, so the sample
 * seed (which runs after every merge) never puts invented offers back.
 */
export const sampleDataStateTable = pgTable("sample_data_state", {
  scope: text("scope").primaryKey(),
  purgedAt: timestamp("purged_at", { withTimezone: true }).notNull().defaultNow(),
});

export const INSURANCE_LOANS_SAMPLE_SCOPE = "insurance_loans";
