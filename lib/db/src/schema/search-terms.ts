import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

// Aggregated search terms, powers "الأكثر بحثاً".
export const searchTermsTable = pgTable("search_terms", {
  id: serial("id").primaryKey(),
  term: text("term").notNull().unique(),
  count: integer("count").notNull().default(1),
  lastSearchedAt: timestamp("last_searched_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type SearchTermRow = typeof searchTermsTable.$inferSelect;
