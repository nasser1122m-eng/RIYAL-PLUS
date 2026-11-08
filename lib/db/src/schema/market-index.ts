import { pgTable, serial, text, timestamp, jsonb, uniqueIndex } from "drizzle-orm/pg-core";

export type MarketIndexStatus = "draft" | "published";

/**
 * «مؤشر ريال+» monthly editions. `content` is the frozen public report and
 * `baseline` the compact catalogue fingerprint the next edition diffs against.
 * Both are written when a draft is generated and never touched once the
 * edition is published, so past editions do not move with the catalogue.
 */
export const marketIndexEditionsTable = pgTable(
  "market_index_editions",
  {
    id: serial("id").primaryKey(),
    /** Gregorian month, "YYYY-MM". One edition per month. */
    month: text("month").notNull(),
    status: text("status").$type<MarketIndexStatus>().notNull().default("draft"),
    introAr: text("intro_ar"),
    content: jsonb("content").$type<Record<string, unknown>>().notNull(),
    baseline: jsonb("baseline").$type<Record<string, unknown>>().notNull(),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("market_index_editions_month_unique").on(t.month)],
);

export type MarketIndexEditionRow = typeof marketIndexEditionsTable.$inferSelect;
