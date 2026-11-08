import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import type { OfferCategory } from "./shared";

export const companiesTable = pgTable("companies", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  nameAr: text("name_ar").notNull(),
  nameEn: text("name_en").notNull(),
  category: text("category").$type<OfferCategory>().notNull(),
  brandColor: text("brand_color").notNull().default("#0F172A"),
  logoUrl: text("logo_url"),
  logoAltAr: text("logo_alt_ar"),
  website: text("website"),
  descriptionAr: text("description_ar"),
  source: text("source"),
  sourceUrl: text("source_url"),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertCompanySchema = createInsertSchema(companiesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertCompany = z.infer<typeof insertCompanySchema>;
export type CompanyRow = typeof companiesTable.$inferSelect;
