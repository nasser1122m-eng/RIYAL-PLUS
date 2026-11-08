import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  doublePrecision,
  jsonb,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { creditCardsTable } from "./credit-cards";
import { banksTable } from "./banks";
import { investmentPlatformsTable } from "./investment-platforms";
import { usersTable } from "./users";
import type {
  AgentConfig,
  AgentKey,
  AgentLogKind,
  AgentStatus,
  CardBenefitType,
  CardFeeType,
  ChangeRequestStatus,
  ChangeType,
  ChangeVerificationStatus,
  ComparisonWeights,
  EntityType,
  FetchStatus,
  FieldDiff,
  LogLevel,
  PlatformFeeType,
  RewardType,
  ScheduleKind,
  SeoDraftKind,
  SeoDraftStatus,
  SourceCheck,
  SourceType,
  TaskStatus,
  TaskType,
  VerificationVerdict,
  CardRunMode,
  OfferRunMode,
} from "./shared";

// ---------------------------------------------------------------- Sources
// Where a fact came from. A source may be attached to one record (entityType +
// entityId) or be a general listing page (entityId null, e.g. a bank's cards
// index page used to discover new products).
export const sourcesTable = pgTable(
  "sources",
  {
    id: serial("id").primaryKey(),
    entityType: text("entity_type").$type<EntityType>(),
    entityId: integer("entity_id"),
    nameAr: text("name_ar").notNull(),
    url: text("url").notNull(),
    sourceType: text("source_type").$type<SourceType>().notNull().default("official_website"),
    isListing: boolean("is_listing").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    notes: text("notes"),
    lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }),
    lastFetchStatus: text("last_fetch_status").$type<FetchStatus>(),
    lastFetchError: text("last_fetch_error"),
    lastContentHash: text("last_content_hash"),
    lastContentExcerpt: text("last_content_excerpt"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sources_entity_idx").on(t.entityType, t.entityId)],
);

// ---------------------------------------------------------------- Agents
export const aiAgentsTable = pgTable("ai_agents", {
  id: serial("id").primaryKey(),
  key: text("key").$type<AgentKey>().notNull().unique(),
  nameAr: text("name_ar").notNull(),
  roleAr: text("role_ar").notNull(),
  descriptionAr: text("description_ar").notNull().default(""),
  status: text("status").$type<AgentStatus>().notNull().default("active"),
  scheduleKind: text("schedule_kind").$type<ScheduleKind>().notNull().default("manual"),
  scheduleEnabled: boolean("schedule_enabled").notNull().default(false),
  nextRunAt: timestamp("next_run_at", { withTimezone: true }),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }),
  lastRunSummaryAr: text("last_run_summary_ar"),
  lastErrorAr: text("last_error_ar"),
  consecutiveErrors: integer("consecutive_errors").notNull().default(0),
  config: jsonb("config").$type<AgentConfig>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------- Tasks
// A task is one unit of pipeline work. Agents never talk to each other: they
// move a task through statuses and hand it over by changing `agentKey`.
export const aiTasksTable = pgTable(
  "ai_tasks",
  {
    id: serial("id").primaryKey(),
    agentKey: text("agent_key").$type<AgentKey>().notNull(),
    originAgentKey: text("origin_agent_key").$type<AgentKey>().notNull(),
    type: text("type").$type<TaskType>().notNull(),
    titleAr: text("title_ar").notNull(),
    descriptionAr: text("description_ar").notNull().default(""),
    status: text("status").$type<TaskStatus>().notNull().default("new"),
    entityType: text("entity_type").$type<EntityType>(),
    entityId: integer("entity_id"),
    entityNameAr: text("entity_name_ar"),
    parentTaskId: integer("parent_task_id"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    result: jsonb("result").$type<Record<string, unknown> | null>(),
    resultSummaryAr: text("result_summary_ar"),
    priority: integer("priority").notNull().default(0),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lockedBy: text("locked_by"),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    errorAr: text("error_ar"),
    cardRunCountedAt: timestamp("card_run_counted_at", { withTimezone: true }),
    cardRunOutcome: text("card_run_outcome"),
    offerRunCountedAt: timestamp("offer_run_counted_at", { withTimezone: true }),
    offerRunOutcome: text("offer_run_outcome"),
    investmentRunCountedAt: timestamp("investment_run_counted_at", { withTimezone: true }),
    investmentRunOutcome: text("investment_run_outcome"),
    createdByUserId: integer("created_by_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ai_tasks_status_idx").on(t.status),
    index("ai_tasks_agent_idx").on(t.agentKey, t.status),
    index("ai_tasks_entity_idx").on(t.entityType, t.entityId),
    index("ai_tasks_parent_idx").on(t.parentTaskId),
  ],
);

export const cardAgentRunsTable = pgTable(
  "card_agent_runs",
  {
    id: serial("id").primaryKey(),
    mode: text("mode").$type<CardRunMode>().notNull(),
    status: text("status").notNull().default("running"),
    lockKey: text("lock_key").unique(),
    cursor: integer("cursor").notNull().default(0),
    total: integer("total").notNull().default(0),
    added: integer("added").notNull().default(0),
    updated: integer("updated").notNull().default(0),
    skipped: integer("skipped").notNull().default(0),
    conflicts: integer("conflicts").notNull().default(0),
    failed: integer("failed").notNull().default(0),
    partialErrors: text("partial_errors").array().notNull().default([]),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    rolledBackAt: timestamp("rolled_back_at", { withTimezone: true }),
    createdByUserId: integer("created_by_user_id"),
  },
  (t) => [index("card_agent_runs_status_idx").on(t.status)],
);

export const cardAgentRunChangesTable = pgTable(
  "card_agent_run_changes",
  {
    id: serial("id").primaryKey(),
    runId: integer("run_id").notNull().references(() => cardAgentRunsTable.id, { onDelete: "cascade" }),
    entityType: text("entity_type").$type<"bank" | "card">().notNull(),
    entityId: integer("entity_id").notNull(),
    beforeData: jsonb("before_data").$type<Record<string, unknown> | null>(),
    afterData: jsonb("after_data").$type<Record<string, unknown> | null>(),
    changedFields: text("changed_fields").array().notNull().default([]),
    sourceUrl: text("source_url"),
    sourceId: integer("source_id"),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("card_agent_run_changes_run_idx").on(t.runId)],
);

export const cardAgentImagesTable = pgTable(
  "card_agent_images",
  {
    id: serial("id").primaryKey(),
    sha256: text("sha256").notNull().unique(),
    objectPath: text("object_path").notNull(),
    sourceUrl: text("source_url").notNull(),
    contentType: text("content_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    cardId: integer("card_id").references(() => creditCardsTable.id, { onDelete: "set null" }),
    bankId: integer("bank_id").references(() => banksTable.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
);

/** Durable direct-write runs for the offers catalogue. */
export const offerAgentRunsTable = pgTable(
  "offer_agent_runs",
  {
    id: serial("id").primaryKey(),
    mode: text("mode").$type<OfferRunMode>().notNull(),
    status: text("status").notNull().default("running"),
    lockKey: text("lock_key").unique(),
    cursor: integer("cursor").notNull().default(0),
    total: integer("total").notNull().default(0),
    added: integer("added").notNull().default(0),
    updated: integer("updated").notNull().default(0),
    archived: integer("archived").notNull().default(0),
    skipped: integer("skipped").notNull().default(0),
    conflicts: integer("conflicts").notNull().default(0),
    failed: integer("failed").notNull().default(0),
    partialErrors: text("partial_errors").array().notNull().default([]),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    rolledBackAt: timestamp("rolled_back_at", { withTimezone: true }),
    createdByUserId: integer("created_by_user_id"),
  },
  (t) => [index("offer_agent_runs_status_idx").on(t.status)],
);

export const offerAgentRunChangesTable = pgTable(
  "offer_agent_run_changes",
  {
    id: serial("id").primaryKey(),
    runId: integer("run_id").notNull().references(() => offerAgentRunsTable.id, { onDelete: "cascade" }),
    entityType: text("entity_type").$type<"offer" | "company">().notNull(),
    entityId: integer("entity_id").notNull(),
    beforeData: jsonb("before_data").$type<Record<string, unknown> | null>(),
    afterData: jsonb("after_data").$type<Record<string, unknown> | null>(),
    changedFields: text("changed_fields").array().notNull().default([]),
    sourceUrl: text("source_url"),
    sourceId: integer("source_id"),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("offer_agent_run_changes_run_idx").on(t.runId)],
);

/** Content-addressed official logos and offer artwork. */
export const offerAgentAssetsTable = pgTable("offer_agent_assets", {
  id: serial("id").primaryKey(),
  sha256: text("sha256").notNull().unique(),
  objectPath: text("object_path").notNull(),
  sourceUrl: text("source_url").notNull(),
  contentType: text("content_type").notNull(),
  byteSize: integer("byte_size").notNull(),
  companyId: integer("company_id"),
  offerId: integer("offer_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Durable autonomous investment runs. Changes are written directly, with a
 * complete before/after journal so a run can be rolled back by an administrator. */
export const investmentAgentRunsTable = pgTable(
  "investment_agent_runs",
  {
    id: serial("id").primaryKey(),
    mode: text("mode").$type<"add_new" | "update_all">().notNull(),
    status: text("status").notNull().default("running"),
    lockKey: text("lock_key").unique(),
    cursor: integer("cursor").notNull().default(0),
    total: integer("total").notNull().default(0),
    added: integer("added").notNull().default(0),
    updated: integer("updated").notNull().default(0),
    archived: integer("archived").notNull().default(0),
    skipped: integer("skipped").notNull().default(0),
    conflicts: integer("conflicts").notNull().default(0),
    failed: integer("failed").notNull().default(0),
    partialErrors: text("partial_errors").array().notNull().default([]),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    rolledBackAt: timestamp("rolled_back_at", { withTimezone: true }),
    createdByUserId: integer("created_by_user_id"),
  },
  (t) => [index("investment_agent_runs_status_idx").on(t.status)],
);

export const investmentAgentRunChangesTable = pgTable(
  "investment_agent_run_changes",
  {
    id: serial("id").primaryKey(),
    runId: integer("run_id").notNull().references(() => investmentAgentRunsTable.id, { onDelete: "cascade" }),
    entityType: text("entity_type").$type<"platform" | "product">().notNull(),
    entityId: integer("entity_id").notNull(),
    beforeData: jsonb("before_data").$type<Record<string, unknown> | null>(),
    afterData: jsonb("after_data").$type<Record<string, unknown> | null>(),
    changedFields: text("changed_fields").array().notNull().default([]),
    sourceUrl: text("source_url"),
    sourceId: integer("source_id"),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("investment_agent_run_changes_run_idx").on(t.runId)],
);

export const investmentAgentAssetsTable = pgTable("investment_agent_assets", {
  id: serial("id").primaryKey(),
  sha256: text("sha256").notNull().unique(),
  objectPath: text("object_path").notNull(),
  sourceUrl: text("source_url").notNull(),
  contentType: text("content_type").notNull(),
  byteSize: integer("byte_size").notNull(),
  platformId: integer("platform_id").references(() => investmentPlatformsTable.id, { onDelete: "set null" }),
  productId: integer("product_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const aiTaskLogsTable = pgTable(
  "ai_task_logs",
  {
    id: serial("id").primaryKey(),
    taskId: integer("task_id")
      .notNull()
      .references(() => aiTasksTable.id, { onDelete: "cascade" }),
    level: text("level").$type<LogLevel>().notNull().default("info"),
    messageAr: text("message_ar").notNull(),
    data: jsonb("data").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ai_task_logs_task_idx").on(t.taskId)],
);

// Human-readable activity feed per agent ("موظف العروض وجد عرضاً جديداً…").
export const aiAgentLogsTable = pgTable(
  "ai_agent_logs",
  {
    id: serial("id").primaryKey(),
    agentKey: text("agent_key").$type<AgentKey>().notNull(),
    taskId: integer("task_id"),
    kind: text("kind").$type<AgentLogKind>().notNull().default("info"),
    level: text("level").$type<LogLevel>().notNull().default("info"),
    messageAr: text("message_ar").notNull(),
    entityType: text("entity_type").$type<EntityType>(),
    entityId: integer("entity_id"),
    data: jsonb("data").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ai_agent_logs_agent_idx").on(t.agentKey, t.createdAt),
    index("ai_agent_logs_created_idx").on(t.createdAt),
  ],
);

// ---------------------------------------------------------------- Change requests
// Every important data change proposed by an agent (or entered by an admin on
// an agent's behalf). Nothing reaches a public record until `status` becomes
// "applied" through an admin approval.
export const changeRequestsTable = pgTable(
  "change_requests",
  {
    id: serial("id").primaryKey(),
    taskId: integer("task_id"),
    agentKey: text("agent_key").$type<AgentKey>(),
    entityType: text("entity_type").$type<EntityType>().notNull(),
    entityId: integer("entity_id"),
    entityNameAr: text("entity_name_ar").notNull(),
    changeType: text("change_type").$type<ChangeType>().notNull().default("update"),
    titleAr: text("title_ar").notNull(),
    summaryAr: text("summary_ar").notNull().default(""),
    oldData: jsonb("old_data").$type<Record<string, unknown> | null>(),
    proposedData: jsonb("proposed_data").$type<Record<string, unknown>>().notNull(),
    fieldDiffs: jsonb("field_diffs").$type<FieldDiff[]>().notNull().default([]),
    isMajor: boolean("is_major").notNull().default(true),
    sourceId: integer("source_id"),
    sourceUrl: text("source_url"),
    sourceNameAr: text("source_name_ar"),
    sourceType: text("source_type").$type<SourceType>(),
    confidence: doublePrecision("confidence").notNull().default(0.5),
    verificationStatus: text("verification_status")
      .$type<ChangeVerificationStatus>()
      .notNull()
      .default("unverified"),
    verificationNoteAr: text("verification_note_ar"),
    status: text("status").$type<ChangeRequestStatus>().notNull().default("pending"),
    detectedAt: timestamp("detected_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewedByUserId: integer("reviewed_by_user_id"),
    reviewNote: text("review_note"),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    errorAr: text("error_ar"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("change_requests_status_idx").on(t.status),
    index("change_requests_entity_idx").on(t.entityType, t.entityId),
    index("change_requests_task_idx").on(t.taskId),
  ],
);

export const verificationRecordsTable = pgTable(
  "verification_records",
  {
    id: serial("id").primaryKey(),
    changeRequestId: integer("change_request_id")
      .notNull()
      .references(() => changeRequestsTable.id, { onDelete: "cascade" }),
    taskId: integer("task_id"),
    agentKey: text("agent_key").$type<AgentKey>().notNull().default("verification_agent"),
    verdict: text("verdict").$type<VerificationVerdict>().notNull(),
    confidence: doublePrecision("confidence").notNull(),
    sourcesChecked: jsonb("sources_checked").$type<SourceCheck[]>().notNull().default([]),
    notesAr: text("notes_ar").notNull().default(""),
    conflictsAr: text("conflicts_ar").array().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("verification_records_cr_idx").on(t.changeRequestId)],
);

// Value history per field: lets the admin see where an old value came from.
export const fieldHistoryTable = pgTable(
  "field_history",
  {
    id: serial("id").primaryKey(),
    entityType: text("entity_type").$type<EntityType>().notNull(),
    entityId: integer("entity_id").notNull(),
    field: text("field").notNull(),
    labelAr: text("label_ar").notNull().default(""),
    oldValue: jsonb("old_value").$type<unknown>(),
    newValue: jsonb("new_value").$type<unknown>(),
    sourceId: integer("source_id"),
    sourceUrl: text("source_url"),
    sourceNameAr: text("source_name_ar"),
    changeRequestId: integer("change_request_id"),
    changedByUserId: integer("changed_by_user_id"),
    changedByAgent: text("changed_by_agent").$type<AgentKey>(),
    evidenceQuote: text("evidence_quote"),
    evidenceConfidence: doublePrecision("evidence_confidence"),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("field_history_entity_idx").on(t.entityType, t.entityId, t.changedAt)],
);

// ---------------------------------------------------------------- SEO drafts
export const seoDraftsTable = pgTable("seo_drafts", {
  id: serial("id").primaryKey(),
  taskId: integer("task_id"),
  kind: text("kind").$type<SeoDraftKind>().notNull().default("article"),
  titleAr: text("title_ar").notNull(),
  slug: text("slug").notNull(),
  targetKeywords: text("target_keywords").array().notNull().default([]),
  metaDescriptionAr: text("meta_description_ar").notNull().default(""),
  outlineAr: text("outline_ar").array().notNull().default([]),
  bodyAr: text("body_ar").notNull().default(""),
  basedOn: jsonb("based_on").$type<Record<string, unknown>>().notNull().default({}),
  status: text("status").$type<SeoDraftStatus>().notNull().default("draft_needs_approval"),
  createdByAgent: text("created_by_agent").$type<AgentKey>().notNull().default("seo_agent"),
  reviewedByUserId: integer("reviewed_by_user_id"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewNote: text("review_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------- Comparison rules
export const comparisonRulesTable = pgTable("comparison_rules", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  nameAr: text("name_ar").notNull(),
  descriptionAr: text("description_ar").notNull().default(""),
  weights: jsonb("weights").$type<ComparisonWeights>().notNull(),
  isActive: boolean("is_active").notNull().default(true),
  updatedByUserId: integer("updated_by_user_id"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------- Admin audit
export const adminAuditLogsTable = pgTable(
  "admin_audit_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => usersTable.id, { onDelete: "set null" }),
    userEmail: text("user_email").notNull().default(""),
    action: text("action").notNull(),
    messageAr: text("message_ar").notNull(),
    entityType: text("entity_type"),
    entityId: integer("entity_id"),
    data: jsonb("data").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("admin_audit_logs_created_idx").on(t.createdAt)],
);

// ---------------------------------------------------------------- Detail lines
// Structured fee / benefit / reward lines. The summary columns on the main
// tables stay the public source for now; these rows hold the full breakdown
// the agents collect, each with its own source reference.
const lineMeta = {
  sourceId: integer("source_id"),
  sourceUrl: text("source_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const cardFeesTable = pgTable(
  "card_fees",
  {
    id: serial("id").primaryKey(),
    cardId: integer("card_id")
      .notNull()
      .references(() => creditCardsTable.id, { onDelete: "cascade" }),
    feeType: text("fee_type").$type<CardFeeType>().notNull(),
    labelAr: text("label_ar").notNull(),
    valueAr: text("value_ar").notNull(),
    amountSar: doublePrecision("amount_sar"),
    percent: doublePrecision("percent"),
    noteAr: text("note_ar"),
    ...lineMeta,
  },
  (t) => [index("card_fees_card_idx").on(t.cardId)],
);

export const cardBenefitsTable = pgTable(
  "card_benefits",
  {
    id: serial("id").primaryKey(),
    cardId: integer("card_id")
      .notNull()
      .references(() => creditCardsTable.id, { onDelete: "cascade" }),
    benefitType: text("benefit_type").$type<CardBenefitType>().notNull(),
    titleAr: text("title_ar").notNull(),
    detailAr: text("detail_ar"),
    ...lineMeta,
  },
  (t) => [index("card_benefits_card_idx").on(t.cardId)],
);

export const cardRewardsTable = pgTable(
  "card_rewards",
  {
    id: serial("id").primaryKey(),
    cardId: integer("card_id")
      .notNull()
      .references(() => creditCardsTable.id, { onDelete: "cascade" }),
    rewardType: text("reward_type").$type<RewardType>().notNull(),
    programAr: text("program_ar"),
    categoryAr: text("category_ar").notNull().default("عام"),
    rate: doublePrecision("rate"),
    rateUnitAr: text("rate_unit_ar").notNull().default("%"),
    capAr: text("cap_ar"),
    noteAr: text("note_ar"),
    ...lineMeta,
  },
  (t) => [index("card_rewards_card_idx").on(t.cardId)],
);

export const investmentPlatformFeesTable = pgTable(
  "investment_platform_fees",
  {
    id: serial("id").primaryKey(),
    platformId: integer("platform_id")
      .notNull()
      .references(() => investmentPlatformsTable.id, { onDelete: "cascade" }),
    feeType: text("fee_type").$type<PlatformFeeType>().notNull(),
    labelAr: text("label_ar").notNull(),
    valueAr: text("value_ar").notNull(),
    percent: doublePrecision("percent"),
    amountSar: doublePrecision("amount_sar"),
    noteAr: text("note_ar"),
    ...lineMeta,
  },
  (t) => [index("investment_platform_fees_platform_idx").on(t.platformId)],
);

export type SourceRow = typeof sourcesTable.$inferSelect;
export type AiAgentRow = typeof aiAgentsTable.$inferSelect;
export type AiTaskRow = typeof aiTasksTable.$inferSelect;
export type AiTaskLogRow = typeof aiTaskLogsTable.$inferSelect;
export type AiAgentLogRow = typeof aiAgentLogsTable.$inferSelect;
export type ChangeRequestRow = typeof changeRequestsTable.$inferSelect;
export type VerificationRecordRow = typeof verificationRecordsTable.$inferSelect;
export type FieldHistoryRow = typeof fieldHistoryTable.$inferSelect;
export type SeoDraftRow = typeof seoDraftsTable.$inferSelect;
export type ComparisonRuleRow = typeof comparisonRulesTable.$inferSelect;
export type AdminAuditLogRow = typeof adminAuditLogsTable.$inferSelect;
export type CardFeeRow = typeof cardFeesTable.$inferSelect;
export type CardBenefitRow = typeof cardBenefitsTable.$inferSelect;
export type CardRewardRow = typeof cardRewardsTable.$inferSelect;
export type InvestmentPlatformFeeRow = typeof investmentPlatformFeesTable.$inferSelect;
export type CardAgentRunRow = typeof cardAgentRunsTable.$inferSelect;
export type CardAgentRunChangeRow = typeof cardAgentRunChangesTable.$inferSelect;
export type CardAgentImageRow = typeof cardAgentImagesTable.$inferSelect;
export type OfferAgentRunRow = typeof offerAgentRunsTable.$inferSelect;
export type OfferAgentRunChangeRow = typeof offerAgentRunChangesTable.$inferSelect;
export type OfferAgentAssetRow = typeof offerAgentAssetsTable.$inferSelect;
export type InvestmentAgentRunRow = typeof investmentAgentRunsTable.$inferSelect;
export type InvestmentAgentRunChangeRow = typeof investmentAgentRunChangesTable.$inferSelect;
export type InvestmentAgentAssetRow = typeof investmentAgentAssetsTable.$inferSelect;
