import {
  pgTable,
  serial,
  text,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import type { BankType } from "./shared";

export const banksTable = pgTable("banks", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  nameAr: text("name_ar").notNull(),
  nameEn: text("name_en").notNull(),
  shortNameAr: text("short_name_ar"),
  logoUrl: text("logo_url"),
  brandColor: text("brand_color").notNull().default("#0F172A"),
  isIslamic: boolean("is_islamic").notNull().default(false),
    bankType: text("bank_type").$type<BankType>().notNull().default("traditional"),
  website: text("website"),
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

export const insertBankSchema = createInsertSchema(banksTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertBank = z.infer<typeof insertBankSchema>;
export type Bank = typeof banksTable.$inferSelect;
