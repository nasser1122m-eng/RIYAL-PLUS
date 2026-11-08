import {
  pgTable,
  serial,
  text,
  integer,
  doublePrecision,
  date,
  timestamp,
  index,
  primaryKey,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { companiesTable } from "./companies";
import { banksTable } from "./banks";
import { creditCardsTable } from "./credit-cards";
import type {
  DiscountType,
  OfferBadge,
  OfferCategory,
  OfferStatus,
} from "./shared";

export const offersTable = pgTable(
  "offers",
  {
    id: serial("id").primaryKey(),
    companyId: integer("company_id")
      .notNull()
      .references(() => companiesTable.id),
    titleAr: text("title_ar").notNull(),
    imageUrl: text("image_url"),
    imageAltAr: text("image_alt_ar"),
    descriptionAr: text("description_ar").notNull().default(""),
    category: text("category").$type<OfferCategory>().notNull(),
    discountType: text("discount_type").$type<DiscountType>().notNull(),
    discountPercent: doublePrecision("discount_percent"),
    discountValueAr: text("discount_value_ar").notNull(),
    // Eligible bank (any of its cards) when no specific cards are linked.
    bankId: integer("bank_id").references(() => banksTable.id),
    eligibilityAr: text("eligibility_ar").notNull().default("جميع العملاء"),
    promoCode: text("promo_code"),
    minSpend: doublePrecision("min_spend"),
    maxDiscount: doublePrecision("max_discount"),
    startsAt: date("starts_at"),
    expiresAt: date("expires_at"),
    termsAr: text("terms_ar"),
    badges: text("badges").array().$type<OfferBadge[]>().notNull().default([]),
    status: text("status").$type<OfferStatus>().notNull().default("active"),
    viewsCount: integer("views_count").notNull().default(0),
    source: text("source"),
    // --- extended tracking fields (AI team) ---
    cashbackPercent: doublePrecision("cashback_percent"),
    maxUses: integer("max_uses"),
    regionsAr: text("regions_ar"),
    sourceUrl: text("source_url"),
    /** Stable merchant/card/benefit/period/terms identity used by direct runs. */
    identityKey: text("identity_key"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("offers_company_idx").on(t.companyId),
    index("offers_status_idx").on(t.status),
    index("offers_expires_idx").on(t.expiresAt),
    uniqueIndex("offers_identity_key_unique").on(t.identityKey),
  ],
);

// Many-to-many: which specific cards an offer applies to.
export const offerCardsTable = pgTable(
  "offer_cards",
  {
    offerId: integer("offer_id")
      .notNull()
      .references(() => offersTable.id, { onDelete: "cascade" }),
    cardId: integer("card_id")
      .notNull()
      .references(() => creditCardsTable.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.offerId, t.cardId] }),
    index("offer_cards_card_idx").on(t.cardId),
  ],
);

export const insertOfferSchema = createInsertSchema(offersTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  viewsCount: true,
});
export type InsertOffer = z.infer<typeof insertOfferSchema>;
export type OfferRow = typeof offersTable.$inferSelect;
export type OfferCardRow = typeof offerCardsTable.$inferSelect;
