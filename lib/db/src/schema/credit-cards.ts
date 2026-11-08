import {
  pgTable,
  serial,
  text,
  boolean,
  integer,
  doublePrecision,
  jsonb,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { banksTable } from "./banks";
import type {
  CardStatus,
  CardType,
  CardCategory,
  CardNetwork,
  CardTier,
  EarnRates,
  ApplicantResidency,
  EmployerType,
} from "./shared";

export const creditCardsTable = pgTable(
  "credit_cards",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    bankId: integer("bank_id")
      .notNull()
      .references(() => banksTable.id),
    nameAr: text("name_ar").notNull(),
    nameEn: text("name_en"),
    imageUrl: text("image_url"),
    imageAltAr: text("image_alt_ar"),
    network: text("network").$type<CardNetwork>(),
    tier: text("tier").$type<CardTier>(),
    cardArtColor: text("card_art_color").notNull().default("#1E293B"),
    annualFee: doublePrecision("annual_fee"),
    firstYearFree: boolean("first_year_free").notNull().default(false),
    minSalary: doublePrecision("min_salary"),
    cashbackRate: doublePrecision("cashback_rate"),
    cashbackMaxMonthly: doublePrecision("cashback_max_monthly"),
    pointsProgram: text("points_program"),
    pointsPerRiyal: doublePrecision("points_per_riyal"),
    pointValueSar: doublePrecision("point_value_sar"),
    milesProgram: text("miles_program"),
    milesPerRiyal: doublePrecision("miles_per_riyal"),
    loungeAccess: boolean("lounge_access").notNull().default(false),
    loungeVisitsPerYear: integer("lounge_visits_per_year"),
    foreignTxFee: doublePrecision("foreign_tx_fee"),
    benefitsAr: text("benefits_ar").array().notNull().default([]),
    travelBenefitsAr: text("travel_benefits_ar").array().notNull().default([]),
    insuranceBenefitsAr: text("insurance_benefits_ar")
      .array()
      .notNull()
      .default([]),
    welcomeBonusAr: text("welcome_bonus_ar"),
    currentOfferAr: text("current_offer_ar"),
    categories: text("categories")
      .array()
      .$type<CardCategory[]>()
      .notNull()
      .default([]),
    isIslamic: boolean("is_islamic").notNull().default(false),
    summaryAr: text("summary_ar"),
    prosAr: text("pros_ar").array().notNull().default([]),
    consAr: text("cons_ar").array().notNull().default([]),
    earnRates: jsonb("earn_rates").$type<EarnRates>(),
    rating: doublePrecision("rating").notNull().default(4),
    popularityScore: integer("popularity_score").notNull().default(0),
    source: text("source"),
    // --- extended tracking fields (AI team) ---
    cardType: text("card_type").$type<CardType>().notNull().default("credit"),
    status: text("status").$type<CardStatus>().notNull().default("active"),
    additionalCardFee: doublePrecision("additional_card_fee"),
    cashWithdrawalFeeAr: text("cash_withdrawal_fee_ar"),
    installmentAr: text("installment_ar"),
    purchaseProtectionAr: text("purchase_protection_ar"),
    travelInsuranceAr: text("travel_insurance_ar"),
    applePay: boolean("apple_pay"),
    samsungPay: boolean("samsung_pay"),
    digitalWalletsAr: text("digital_wallets_ar").array().notNull().default([]),
    eligibilityAr: text("eligibility_ar"),
    // Structured eligibility. null = «غير معلن»; never guessed, never treated as a pass or a fail.
    salaryTransferRequired: boolean("salary_transfer_required"),
    applicantResidency: text("applicant_residency").$type<ApplicantResidency>(),
    employerTypes: text("employer_types").array().$type<EmployerType[]>(),
    limitationsAr: text("limitations_ar").array().notNull().default([]),
    termsUrl: text("terms_url"),
    applyUrl: text("apply_url"),
    sourceUrl: text("source_url"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("credit_cards_bank_idx").on(t.bankId)],
);

export const insertCreditCardSchema = createInsertSchema(creditCardsTable).omit(
  { id: true, createdAt: true, updatedAt: true },
);
export type InsertCreditCard = z.infer<typeof insertCreditCardSchema>;
export type CreditCardRow = typeof creditCardsTable.$inferSelect;
