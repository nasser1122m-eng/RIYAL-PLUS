import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import type { EntityType } from "./shared";

export type ImportJobStatus =
  | "upload"
  | "uploading"
  | "uploaded"
  | "reading"
  | "analyzing"
  | "preview"
  | "ready"
  | "executing"
  | "completed"
  | "failed"
  | "error";
export type ImportRowOperation =
  | "create"
  | "update"
  | "no_change"
  | "unresolved";

export const importJobsTable = pgTable(
  "import_jobs",
  {
    id: serial("id").primaryKey(),
    createdBy: integer("created_by")
      .notNull()
      .references(() => usersTable.id),
    fileName: text("file_name").notNull(),
    contentType: text("content_type").notNull(),
    fileSize: integer("file_size").notNull(),
    objectPath: text("object_path").notNull(),
    entityType: text("entity_type").$type<EntityType>().notNull().default("card"),
    instructions: text("instructions").notNull().default(""),
    contentHash: text("content_hash"),
    status: text("status").$type<ImportJobStatus>().notNull().default("uploading" as ImportJobStatus),
    progress: integer("progress").notNull().default(0),
    stage: text("stage").notNull().default("upload"),
    errorMessage: text("error_message"),
    extractedText: text("extracted_text"),
    imageCount: integer("image_count").notNull().default(0),
    linkCount: integer("link_count").notNull().default(0),
    createCount: integer("create_count").notNull().default(0),
    updateCount: integer("update_count").notNull().default(0),
    noChangeCount: integer("no_change_count").notNull().default(0),
    unresolvedCount: integer("unresolved_count").notNull().default(0),
    resultJson: jsonb("result_json").$type<Record<string, unknown> | null>(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("import_jobs_content_hash_idx").on(t.contentHash),
    index("import_jobs_status_idx").on(t.status),
  ],
);

export const importRowsTable = pgTable(
  "import_rows",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id")
      .notNull()
      .references(() => importJobsTable.id, { onDelete: "cascade" }),
    rowNumber: integer("row_number").notNull(),
    entityType: text("entity_type"),
    operation: text("operation").$type<ImportRowOperation>().notNull().default("unresolved"),
    included: boolean("included").notNull().default(true),
    rawRow: jsonb("raw_row").$type<Record<string, unknown>>().notNull(),
    evidence: jsonb("evidence").$type<Record<string, unknown>>().notNull().default({}),
    proposedFields: jsonb("proposed_fields").$type<Record<string, unknown>>().notNull().default({}),
    targetEntityId: integer("target_entity_id"),
    overriddenEntityId: integer("overridden_entity_id"),
    overrideFields: jsonb("override_fields").$type<Record<string, unknown> | null>(),
    imageUrls: text("image_urls").array().notNull().default([]),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("import_rows_job_number_idx").on(t.jobId, t.rowNumber),
    index("import_rows_job_idx").on(t.jobId),
  ],
);

export const importFieldHistoryTable = pgTable(
  "import_field_history",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id")
      .notNull()
      .references(() => importJobsTable.id, { onDelete: "cascade" }),
    rowId: integer("row_id")
      .notNull()
      .references(() => importRowsTable.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    entityId: integer("entity_id").notNull(),
    field: text("field").notNull(),
    oldValue: jsonb("old_value"),
    newValue: jsonb("new_value"),
    evidence: text("evidence"),
    changedBy: integer("changed_by")
      .notNull()
      .references(() => usersTable.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("import_history_entity_idx").on(t.entityType, t.entityId)],
);

export const importResultLinksTable = pgTable(
  "import_result_links",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id")
      .notNull()
      .references(() => importJobsTable.id, { onDelete: "cascade" }),
    rowId: integer("row_id")
      .notNull()
      .references(() => importRowsTable.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    url: text("url").notNull(),
    entityType: text("entity_type"),
    entityId: integer("entity_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("import_result_links_job_idx").on(t.jobId)],
);

export type ImportJobRow = typeof importJobsTable.$inferSelect;
export type ImportRow = typeof importRowsTable.$inferSelect;
export type ImportFieldHistoryRow = typeof importFieldHistoryTable.$inferSelect;
export type ImportResultLink = typeof importResultLinksTable.$inferSelect;