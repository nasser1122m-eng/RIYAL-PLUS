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
import { usersTable } from "./users";

export type EmailDigestStatus = "on" | "off";

/** Per-card facts the weekly email compares week to week ("card changes"). */
export interface DigestCardFacts {
  annualFee: number | null;
  foreignTxFee: number | null;
  topCashbackRate: number | null;
  minSalary: number | null;
}

/**
 * «عروضك هذا الأسبوع»: explicit email consent per user. Off by default; a row
 * exists once the user has seen the invitation or changed the setting.
 * The unsubscribe token works without signing in and never changes.
 */
export const emailDigestSubscriptionsTable = pgTable(
  "email_digest_subscriptions",
  {
    userId: integer("user_id").primaryKey()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    status: text("status").$type<EmailDigestStatus>().notNull().default("off"),
    optedInAt: timestamp("opted_in_at", { withTimezone: true }),
    unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
    unsubscribeToken: text("unsubscribe_token").notNull(),
    /** When the one-time invitation after saving a card was shown. */
    inviteShownAt: timestamp("invite_shown_at", { withTimezone: true }),
    /** End of the period the last digest covered (sent or skipped as empty). */
    coveredUntil: timestamp("covered_until", { withTimezone: true }),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
    /** The user's card facts at `coveredUntil`, keyed by card id. */
    cardFacts: jsonb("card_facts").$type<Record<string, DigestCardFacts>>(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("email_digest_subscriptions_token_unique").on(t.unsubscribeToken),
    index("email_digest_subscriptions_status_idx").on(t.status),
  ],
);

export type EmailDigestRunStatus = "running" | "done" | "partial" | "no_provider" | "failed";

/** One run per Riyadh week; resumed (never duplicated) after failures. */
export const emailDigestRunsTable = pgTable(
  "email_digest_runs",
  {
    id: serial("id").primaryKey(),
    /** ISO week in Riyadh time, e.g. "2026-W43". */
    weekKey: text("week_key").notNull(),
    trigger: text("trigger").$type<"schedule" | "manual">().notNull(),
    status: text("status").$type<EmailDigestRunStatus>().notNull().default("running"),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    candidates: integer("candidates").notNull().default(0),
    sent: integer("sent").notNull().default(0),
    skippedEmpty: integer("skipped_empty").notNull().default(0),
    failed: integer("failed").notNull().default(0),
    noteAr: text("note_ar"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("email_digest_runs_week_unique").on(t.weekKey)],
);

export type EmailDeliveryStatus = "sending" | "sent" | "skipped_empty" | "failed";

export const emailDigestDeliveriesTable = pgTable(
  "email_digest_deliveries",
  {
    id: serial("id").primaryKey(),
    runId: integer("run_id").notNull()
      .references(() => emailDigestRunsTable.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    status: text("status").$type<EmailDeliveryStatus>().notNull(),
    attempts: integer("attempts").notNull().default(0),
    itemCount: integer("item_count").notNull().default(0),
    providerId: text("provider_id"),
    error: text("error"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("email_digest_deliveries_run_user_unique").on(t.runId, t.userId)],
);

export type EmailDigestSubscriptionRow = typeof emailDigestSubscriptionsTable.$inferSelect;
export type EmailDigestRunRow = typeof emailDigestRunsTable.$inferSelect;
export type EmailDigestDeliveryRow = typeof emailDigestDeliveriesTable.$inferSelect;
