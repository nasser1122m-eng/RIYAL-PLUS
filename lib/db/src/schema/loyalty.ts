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
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { LoyaltyProductType, LoyaltyRules } from "@workspace/loyalty-rules";
import { usersTable } from "./users";

/**
 * «نجوم ريال+». The site cannot see bank approvals, so every award is a claim
 * (personal code from an outbound click + uploaded proof) that the owner
 * approves by hand. Points live in an append-only ledger; the balance is its
 * sum and is never allowed below zero.
 */

/** One row (id = 1): the program switch, value rules and terms text. */
export const loyaltySettingsTable = pgTable("loyalty_settings", {
  id: integer("id").primaryKey(),
  enabled: boolean("enabled").notNull().default(true),
  rules: jsonb("rules").$type<LoyaltyRules>().notNull(),
  termsAr: text("terms_ar").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Owner-set points for one product, and whether one person may earn for it more than once. */
export const loyaltyProductOverridesTable = pgTable(
  "loyalty_product_overrides",
  {
    id: serial("id").primaryKey(),
    productType: text("product_type").$type<LoyaltyProductType>().notNull(),
    productId: integer("product_id").notNull(),
    points: integer("points"),
    allowRepeat: boolean("allow_repeat").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("loyalty_overrides_product_unique").on(t.productType, t.productId)],
);

/** Personal claim code issued when a signed-in person clicks out to a product. */
export const loyaltyClaimCodesTable = pgTable(
  "loyalty_claim_codes",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull().unique(),
    userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    productType: text("product_type").$type<LoyaltyProductType>().notNull(),
    productId: integer("product_id").notNull(),
    productNameAr: text("product_name_ar").notNull(),
    /** Page the click came from (cards_list, card_page, loans_list, …). */
    source: text("source").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (t) => [index("loyalty_codes_user_idx").on(t.userId, t.createdAt)],
);

export type LoyaltyClaimStatus = "pending" | "approved" | "rejected" | "reversed";

export const loyaltyClaimsTable = pgTable(
  "loyalty_claims",
  {
    id: serial("id").primaryKey(),
    /** One claim per code. */
    codeId: integer("code_id").notNull().unique().references(() => loyaltyClaimCodesTable.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    productType: text("product_type").$type<LoyaltyProductType>().notNull(),
    productId: integer("product_id").notNull(),
    productNameAr: text("product_name_ar").notNull(),
    status: text("status").$type<LoyaltyClaimStatus>().notNull().default("pending"),
    /** Financed amount (loans) or annual premium (insurance) the person entered. */
    declaredAmount: doublePrecision("declared_amount"),
    expectedPoints: integer("expected_points").notNull(),
    awardedPoints: integer("awarded_points"),
    proofPath: text("proof_path"),
    proofHash: text("proof_hash").notNull(),
    proofContentType: text("proof_content_type").notNull(),
    proofSize: integer("proof_size").notNull(),
    proofDeletedAt: timestamp("proof_deleted_at", { withTimezone: true }),
    /** Another claim that uploaded byte-identical proof, flagged for the owner. */
    duplicateOfClaimId: integer("duplicate_of_claim_id"),
    ownerNote: text("owner_note"),
    rejectReason: text("reject_reason"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedBy: integer("decided_by").references(() => usersTable.id, { onDelete: "set null" }),
    /** When the member first saw the approval moment (coins into the balance). */
    celebratedAt: timestamp("celebrated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("loyalty_claims_status_idx").on(t.status, t.createdAt),
    index("loyalty_claims_user_idx").on(t.userId),
    index("loyalty_claims_hash_idx").on(t.proofHash),
  ],
);

export type LoyaltyLedgerKind = "earn" | "reverse" | "reserve" | "spend" | "refund";

/** Append-only. Balance = sum(points). `spend` is a 0-point marker once a reserved reward is sent. */
export const loyaltyLedgerTable = pgTable(
  "loyalty_ledger",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    kind: text("kind").$type<LoyaltyLedgerKind>().notNull(),
    points: integer("points").notNull(),
    claimId: integer("claim_id"),
    redemptionId: integer("redemption_id"),
    noteAr: text("note_ar"),
    createdBy: integer("created_by").references(() => usersTable.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("loyalty_ledger_user_idx").on(t.userId, t.createdAt)],
);

export type LoyaltyRewardStatus = "active" | "paused";
export type LoyaltyRewardCategory = "shopping" | "dining" | "travel" | "telecom" | "fuel" | "other";

export const loyaltyRewardsTable = pgTable("loyalty_rewards", {
  id: serial("id").primaryKey(),
  nameAr: text("name_ar").notNull(),
  descriptionAr: text("description_ar").notNull().default(""),
  imageUrl: text("image_url"),
  pointsCost: integer("points_cost").notNull(),
  stock: integer("stock").notNull().default(0),
  status: text("status").$type<LoyaltyRewardStatus>().notNull().default("active"),
  /** Example rewards seeded so the owner can try the flow; labelled «مثال» everywhere. */
  isExample: boolean("is_example").notNull().default(false),
  /** «سوق النقاط» shelf: shopping, dining, travel, telecom, fuel or other. */
  category: text("category").$type<LoyaltyRewardCategory>().notNull().default("other"),
  /** What the reward is worth in riyals, as published by the owner; lets the market show riyals per 100 points. */
  faceValueSar: doublePrecision("face_value_sar"),
  /** The usual cost when this is a time-limited deal; shown struck through next to the deal cost. */
  regularPointsCost: integer("regular_points_cost"),
  /** Deal end: after it the offer leaves the market and can no longer be taken. */
  endsAt: timestamp("ends_at", { withTimezone: true }),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type LoyaltyRedemptionStatus = "requested" | "sent" | "rejected";

export const loyaltyRedemptionsTable = pgTable(
  "loyalty_redemptions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
    rewardId: integer("reward_id").notNull().references(() => loyaltyRewardsTable.id, { onDelete: "restrict" }),
    rewardNameAr: text("reward_name_ar").notNull(),
    points: integer("points").notNull(),
    status: text("status").$type<LoyaltyRedemptionStatus>().notNull().default("requested"),
    /** Private: shown only to the member who redeemed. */
    voucherCode: text("voucher_code"),
    ownerNote: text("owner_note"),
    rejectReason: text("reject_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedBy: integer("decided_by").references(() => usersTable.id, { onDelete: "set null" }),
  },
  (t) => [
    index("loyalty_redemptions_status_idx").on(t.status, t.createdAt),
    index("loyalty_redemptions_user_idx").on(t.userId),
  ],
);

export type LoyaltySettingsRow = typeof loyaltySettingsTable.$inferSelect;
export type LoyaltyOverrideRow = typeof loyaltyProductOverridesTable.$inferSelect;
export type LoyaltyClaimCodeRow = typeof loyaltyClaimCodesTable.$inferSelect;
export type LoyaltyClaimRow = typeof loyaltyClaimsTable.$inferSelect;
export type LoyaltyLedgerRow = typeof loyaltyLedgerTable.$inferSelect;
export type LoyaltyRewardRow = typeof loyaltyRewardsTable.$inferSelect;
export type LoyaltyRedemptionRow = typeof loyaltyRedemptionsTable.$inferSelect;
