import {
  pgTable,
  serial,
  text,
  integer,
  jsonb,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { creditCardsTable } from "./credit-cards";
import {
  DEFAULT_ALERT_PREFS,
  type AlertPrefs,
  type ApplicantSituation,
  type FavoriteEntityType,
  type UserRole,
} from "./shared";

// Local mirror of the Clerk user. Provisioned just-in-time on the first
// authenticated request; owners come from ADMIN_EMAILS and may grant other
// local users the admin role from the protected administration page.
export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  clerkId: text("clerk_id").notNull().unique(),
  email: text("email").notNull().default(""),
  displayName: text("display_name").notNull().default(""),
  role: text("role").$type<UserRole>().notNull().default("user"),
  alertPrefs: jsonb("alert_prefs")
    .$type<AlertPrefs>()
    .notNull()
    .default(DEFAULT_ALERT_PREFS),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const userCardsTable = pgTable(
  "user_cards",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    cardId: integer("card_id")
      .notNull()
      .references(() => creditCardsTable.id, { onDelete: "cascade" }),
    nickname: text("nickname"),
    addedAt: timestamp("added_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("user_cards_unique").on(t.userId, t.cardId)],
);

/** One private, replaceable monthly spending profile per local user. */
export const userSpendingProfilesTable = pgTable("user_spending_profiles", {
  userId: integer("user_id").primaryKey()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  profile: jsonb("profile").$type<{
    monthlySalary: number;
    monthlySpend?: number | null;
    dining: number;
    travel: number;
    groceries: number;
    fuel: number;
    online: number;
    shopping: number;
    international: number;
  }>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const favoritesTable = pgTable(
  "favorites",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    entityType: text("entity_type").$type<FavoriteEntityType>().notNull(),
    entityId: integer("entity_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("favorites_unique").on(t.userId, t.entityType, t.entityId),
    index("favorites_user_idx").on(t.userId),
  ],
);

export const insertUserSchema = createInsertSchema(usersTable).omit({
  id: true,
  createdAt: true,
});
export type InsertUser = z.infer<typeof insertUserSchema>;
export type UserRow = typeof usersTable.$inferSelect;
export type UserCardRow = typeof userCardsTable.$inferSelect;
export type FavoriteRow = typeof favoritesTable.$inferSelect;

/** «وضعك»: one private applicant situation per local user, used by «أتأهل لها». */
export const userSituationsTable = pgTable("user_situations", {
  userId: integer("user_id").primaryKey()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  situation: jsonb("situation").$type<ApplicantSituation>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
