/**
 * Task engine — the only way agents coordinate.
 *
 * Rules enforced here (see docs/ai-team-architecture.md):
 *  - one open task per (type, entity) at a time → no duplicate work;
 *  - one open *research* task per entity across all agents → nobody
 *    overwrites a record someone else is still investigating;
 *  - claiming is atomic (FOR UPDATE SKIP LOCKED) so a future second worker
 *    cannot pick the same task;
 *  - every status change writes a task log line the admin can read.
 */
import { randomBytes } from "node:crypto";
import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import {
  db,
  aiTasksTable,
  aiTaskLogsTable,
  aiAgentLogsTable,
  aiAgentsTable,
  type AgentKey,
  type AgentLogKind,
  type AiTaskRow,
  type EntityType,
  type LogLevel,
  type TaskStatus,
  type TaskType,
  cardAgentRunsTable,
  investmentAgentRunsTable,
  offerAgentRunsTable,
} from "@workspace/db";
import { logger } from "../lib/logger";
import {
  AGENT_BY_KEY,
  OPEN_TASK_STATUSES,
  TASK_STATUS_LABELS,
  TASK_TYPE_LABELS,
  agentName,
} from "./registry";

// Unique per process: several instances may run behind autoscaling and pids repeat across machines.
export const WORKER_ID = `api-${process.pid}-${randomBytes(3).toString("hex")}`;
/** A task locked longer than this is considered stuck and released. */
export const STUCK_LOCK_MINUTES = 5;

export interface CreateTaskInput {
  agentKey: AgentKey;
  type: TaskType;
  titleAr?: string;
  descriptionAr?: string;
  entityType?: EntityType | null;
  entityId?: number | null;
  entityNameAr?: string | null;
  parentTaskId?: number | null;
  payload?: Record<string, unknown>;
  priority?: number;
  maxAttempts?: number;
  scheduledFor?: Date | null;
  createdByUserId?: number | null;
  originAgentKey?: AgentKey;
  /** Skip the duplicate check (e.g. verification tasks keyed by change request id). */
  allowDuplicate?: boolean;
}

/** Insert-only variant for callers that already hold a larger transaction. */
export async function createTaskTx(tx: any, input: CreateTaskInput): Promise<AiTaskRow> {
  const [task] = await tx.insert(aiTasksTable).values({
    agentKey: input.agentKey, originAgentKey: input.originAgentKey ?? input.agentKey,
    type: input.type, titleAr: input.titleAr ?? defaultTitle(input),
    descriptionAr: input.descriptionAr ?? "", status: "new",
    entityType: input.entityType ?? null, entityId: input.entityId ?? null,
    entityNameAr: input.entityNameAr ?? null, parentTaskId: input.parentTaskId ?? null,
    payload: input.payload ?? {}, priority: input.priority ?? 0,
    maxAttempts: input.maxAttempts ?? 3, scheduledFor: input.scheduledFor ?? null,
    createdByUserId: input.createdByUserId ?? null,
  }).returning();
  if (!task) throw new Error("تعذر إنشاء المهمة.");
  return task;
}

export type CreateTaskResult =
  | { created: true; task: AiTaskRow }
  | {
      created: false;
      reason: "duplicate" | "entity_busy";
      existing: AiTaskRow;
    };

export async function countCardRunTaskTx(
  tx: any,
  taskId: number,
  runId: number,
  outcome: "updated" | "added" | "skipped" | "conflict" | "failed",
  details: string[] = [],
  counts: { added?: number; skipped?: number; conflicts?: number } = {},
): Promise<void> {
  const [claimed] = await tx.update(aiTasksTable).set({
    cardRunCountedAt: new Date(),
    cardRunOutcome: outcome,
  }).where(and(eq(aiTasksTable.id, taskId), isNull(aiTasksTable.cardRunCountedAt)))
    .returning({ id: aiTasksTable.id });
  if (!claimed) return;
  const [run] = await tx.select().from(cardAgentRunsTable)
    .where(eq(cardAgentRunsTable.id, runId)).for("update");
  if (!run || run.status !== "running") return;
  const addedIncrement = counts.added ?? (outcome === "added" ? 1 : 0);
  const skippedIncrement = counts.skipped ?? (outcome === "skipped" ? 1 : 0);
  const conflictIncrement = counts.conflicts ?? (outcome === "conflict" ? Math.max(1, details.length) : 0);
  const [progress] = await tx.update(cardAgentRunsTable).set({
    cursor: sql`${cardAgentRunsTable.cursor} + 1`,
    ...(outcome === "updated" ? { updated: sql`${cardAgentRunsTable.updated} + 1` } : {}),
    ...(addedIncrement ? { added: sql`${cardAgentRunsTable.added} + ${addedIncrement}` } : {}),
    ...(skippedIncrement ? { skipped: sql`${cardAgentRunsTable.skipped} + ${skippedIncrement}` } : {}),
    ...(conflictIncrement ? { conflicts: sql`${cardAgentRunsTable.conflicts} + ${conflictIncrement}` } : {}),
    ...(outcome === "failed" ? { failed: sql`${cardAgentRunsTable.failed} + 1` } : {}),
    ...(details.length ? {
      partialErrors: sql`${cardAgentRunsTable.partialErrors} || ARRAY[${sql.join(details.map((detail) => sql`${detail}`), sql`, `)}]::text[]`,
    } : {}),
  }).where(eq(cardAgentRunsTable.id, runId)).returning();
  if (progress && progress.cursor >= progress.total) {
    const openTasks = await tx.select({ id: aiTasksTable.id }).from(aiTasksTable)
      .where(and(
        sql`${aiTasksTable.payload}->>'runId' = ${String(runId)}`,
        eq(aiTasksTable.agentKey, "cards_agent"),
        inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES]),
      ));
    if (openTasks.length) return;
    await tx.update(cardAgentRunsTable).set({
      status: (progress.failed || progress.conflicts) ? "completed_with_errors" : "completed",
      lockKey: null, finishedAt: new Date(),
    }).where(and(eq(cardAgentRunsTable.id, runId), eq(cardAgentRunsTable.status, "running")));
  }
}

export async function countCardRunTask(
  taskId: number, runId: number,
  outcome: "updated" | "added" | "skipped" | "conflict" | "failed",
  details: string[] = [],
  counts: { added?: number; skipped?: number; conflicts?: number } = {},
): Promise<void> {
  await db.transaction((tx) => countCardRunTaskTx(tx, taskId, runId, outcome, details, counts));
}

/** Exactly-once accounting for autonomous investment runs, including exhausted
 * failures. The claim marker and counter update share one transaction. */
export async function countInvestmentRunTask(
  taskId: number, runId: number,
  outcome: "updated" | "added" | "archived" | "skipped" | "conflict" | "failed",
  details: string[] = [],
  increments: { added?: number; updated?: number; archived?: number; skipped?: number; conflicts?: number; failed?: number } = {},
): Promise<void> {
  await db.transaction(async (tx) => {
    const [claimed] = await tx.update(aiTasksTable).set({
      investmentRunCountedAt: new Date(), investmentRunOutcome: outcome,
    }).where(and(eq(aiTasksTable.id, taskId), isNull(aiTasksTable.investmentRunCountedAt))).returning({ id: aiTasksTable.id });
    if (!claimed) return;
    const [run] = await tx.select().from(investmentAgentRunsTable).where(eq(investmentAgentRunsTable.id, runId)).for("update");
    if (!run || run.status !== "running") return;
    const [progress] = await tx.update(investmentAgentRunsTable).set({
      cursor: sql`${investmentAgentRunsTable.cursor} + 1`,
      ...((increments.added !== undefined ? increments.added > 0 : outcome === "added") ? { added: sql`${investmentAgentRunsTable.added} + ${increments.added ?? 1}` } : {}),
      ...((increments.updated !== undefined ? increments.updated > 0 : outcome === "updated") ? { updated: sql`${investmentAgentRunsTable.updated} + ${increments.updated ?? 1}` } : {}),
      ...((increments.archived !== undefined ? increments.archived > 0 : outcome === "archived") ? { archived: sql`${investmentAgentRunsTable.archived} + ${increments.archived ?? 1}` } : {}),
      ...((increments.skipped !== undefined ? increments.skipped > 0 : outcome === "skipped") ? { skipped: sql`${investmentAgentRunsTable.skipped} + ${increments.skipped ?? 1}` } : {}),
      ...((increments.conflicts !== undefined ? increments.conflicts > 0 : outcome === "conflict") ? { conflicts: sql`${investmentAgentRunsTable.conflicts} + ${increments.conflicts ?? 1}` } : {}),
      ...((increments.failed !== undefined ? increments.failed > 0 : outcome === "failed") ? { failed: sql`${investmentAgentRunsTable.failed} + ${increments.failed ?? 1}` } : {}),
      ...(details.length ? {
        partialErrors: sql`${investmentAgentRunsTable.partialErrors} || ARRAY[${sql.join(details.map((detail) => sql`${detail}`), sql`, `)}]::text[]`,
      } : {}),
    }).where(eq(investmentAgentRunsTable.id, runId)).returning();
    if (progress && progress.cursor >= progress.total) {
      await tx.update(investmentAgentRunsTable).set({
        status: progress.failed || progress.conflicts ? "completed_with_errors" : "completed",
        lockKey: null, finishedAt: new Date(),
      }).where(and(eq(investmentAgentRunsTable.id, runId), eq(investmentAgentRunsTable.status, "running")));
    }
  });
}

/** Atomic terminal transition + exactly-once investment run accounting. */
export async function terminalizeInvestmentTaskTx(
  tx: any, input: {
    taskId: number; runId: number;
    status: TaskStatus;
    outcome: "updated" | "added" | "archived" | "skipped" | "conflict" | "failed";
    result?: Record<string, unknown>; summary?: string; details?: string[]; errorAr?: string | null;
    increments?: { added?: number; updated?: number; archived?: number; skipped?: number; conflicts?: number; failed?: number };
  },
): Promise<void> {
  if (OPEN_TASK_STATUSES.includes(input.status)) throw new Error("لا يمكن إنهاء مهمة الاستثمار بحالة مفتوحة.");
  const now = new Date();
  const [row] = await tx.update(aiTasksTable).set({
    status: input.status, result: input.result ?? null, resultSummaryAr: input.summary ?? null,
    errorAr: input.errorAr ?? null,
    finishedAt: now, lockedAt: null, lockedBy: null, updatedAt: now,
  }).where(and(eq(aiTasksTable.id, input.taskId), inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES]), isNull(aiTasksTable.investmentRunCountedAt))).returning({ id: aiTasksTable.id });
  if (!row) return;
  await tx.update(aiTasksTable).set({ investmentRunCountedAt: now, investmentRunOutcome: input.outcome }).where(eq(aiTasksTable.id, input.taskId));
  const [run] = await tx.select().from(investmentAgentRunsTable).where(eq(investmentAgentRunsTable.id, input.runId)).for("update");
  if (!run || run.status !== "running") return;
  const inc = input.increments ?? {};
  const [progress] = await tx.update(investmentAgentRunsTable).set({
    cursor: sql`${investmentAgentRunsTable.cursor} + 1`,
    ...(input.increments ? {
      ...(inc.added ? { added: sql`${investmentAgentRunsTable.added} + ${inc.added}` } : {}),
      ...(inc.updated ? { updated: sql`${investmentAgentRunsTable.updated} + ${inc.updated}` } : {}),
      ...(inc.archived ? { archived: sql`${investmentAgentRunsTable.archived} + ${inc.archived}` } : {}),
      ...(inc.skipped ? { skipped: sql`${investmentAgentRunsTable.skipped} + ${inc.skipped}` } : {}),
      ...(inc.conflicts ? { conflicts: sql`${investmentAgentRunsTable.conflicts} + ${inc.conflicts}` } : {}),
      ...(inc.failed ? { failed: sql`${investmentAgentRunsTable.failed} + ${inc.failed}` } : {}),
    } : {
      [input.outcome === "conflict" ? "conflicts" : input.outcome]: sql`${(investmentAgentRunsTable as any)[input.outcome === "conflict" ? "conflicts" : input.outcome]} + 1`,
    }),
    ...(input.details?.length ? {
      partialErrors: sql`${investmentAgentRunsTable.partialErrors} || ARRAY[${sql.join(input.details.map((detail) => sql`${detail}`), sql`, `)}]::text[]`,
    } : {}),
  }).where(eq(investmentAgentRunsTable.id, input.runId)).returning();
  if (progress && progress.cursor >= progress.total) {
    const [open] = await tx.select({ id: aiTasksTable.id }).from(aiTasksTable).where(and(sql`${aiTasksTable.payload}->>'runId' = ${String(input.runId)}`, eq(aiTasksTable.agentKey, "investment_agent"), inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES]))).limit(1);
    if (!open) await tx.update(investmentAgentRunsTable).set({ status: progress.failed || progress.conflicts ? "completed_with_errors" : "completed", lockKey: null, finishedAt: now }).where(and(eq(investmentAgentRunsTable.id, input.runId), eq(investmentAgentRunsTable.status, "running")));
  }
}

export async function terminalizeInvestmentTask(input: Parameters<typeof terminalizeInvestmentTaskTx>[1]): Promise<void> {
  await db.transaction((tx) => terminalizeInvestmentTaskTx(tx, input));
}

export async function terminalizeCardRunTask(
  taskId: number,
  runId: number,
  status: TaskStatus,
  outcome: "updated" | "added" | "skipped" | "conflict" | "failed",
  opts: { noteAr?: string; resultSummaryAr?: string; result?: Record<string, unknown>; details?: string[]; counts?: { added?: number; skipped?: number; conflicts?: number } } = {},
): Promise<void> {
  if (OPEN_TASK_STATUSES.includes(status)) {
    throw new Error(`لا يمكن إنهاء مهمة البطاقات بحالة مفتوحة: ${status}`);
  }
  await db.transaction(async (tx) => {
    const now = new Date();
    const [row] = await tx.update(aiTasksTable).set({
      status, finishedAt: now, lockedAt: null, lockedBy: null,
      updatedAt: now,
      resultSummaryAr: opts.resultSummaryAr ?? null,
      result: opts.result ?? null,
    }).where(and(
      eq(aiTasksTable.id, taskId),
      inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES]),
    )).returning({ id: aiTasksTable.id });
    if (!row) throw new Error("تعذر إنهاء مهمة وكيل البطاقات بأمان.");
    await countCardRunTaskTx(tx, taskId, runId, outcome, opts.details ?? [], opts.counts);
  });
}

/** Child registration is one transaction: a worker cannot claim a child
 * between insertion and updating the parent run total. */
export async function createCardRunChild(
  input: CreateTaskInput,
  runId: number,
): Promise<CreateTaskResult> {
  return db.transaction(async (tx) => {
    const [task] = await tx.insert(aiTasksTable).values({
      agentKey: input.agentKey,
      originAgentKey: input.originAgentKey ?? input.agentKey,
      type: input.type,
      titleAr: input.titleAr ?? defaultTitle(input),
      descriptionAr: input.descriptionAr ?? "",
      status: "new",
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      entityNameAr: input.entityNameAr ?? null,
      parentTaskId: input.parentTaskId ?? null,
      payload: input.payload ?? {},
      priority: input.priority ?? 0,
      maxAttempts: input.maxAttempts ?? 3,
      scheduledFor: input.scheduledFor ?? null,
      createdByUserId: input.createdByUserId ?? null,
    }).returning();
    if (!task) throw new Error("تعذر إنشاء مهمة الابن.");
    await tx.update(cardAgentRunsTable)
      .set({ total: sql`${cardAgentRunsTable.total} + 1` })
      .where(and(eq(cardAgentRunsTable.id, runId), eq(cardAgentRunsTable.status, "running")));
    return { created: true, task };
  });
}

export async function createCardRunChildTx(
  tx: any, input: CreateTaskInput, runId: number,
): Promise<AiTaskRow> {
  const [task] = await tx.insert(aiTasksTable).values({
    agentKey: input.agentKey, originAgentKey: input.originAgentKey ?? input.agentKey,
    type: input.type, titleAr: input.titleAr ?? defaultTitle(input),
    descriptionAr: input.descriptionAr ?? "", status: "new",
    entityType: input.entityType ?? null, entityId: input.entityId ?? null,
    entityNameAr: input.entityNameAr ?? null, parentTaskId: input.parentTaskId ?? null,
    payload: input.payload ?? {}, priority: input.priority ?? 0,
    maxAttempts: input.maxAttempts ?? 3, scheduledFor: input.scheduledFor ?? null,
    createdByUserId: input.createdByUserId ?? null,
  }).returning();
  if (!task) throw new Error("تعذر إنشاء مهمة الابن.");
  const updatedRuns = await tx.update(cardAgentRunsTable)
    .set({ total: sql`${cardAgentRunsTable.total} + 1` })
    .where(and(eq(cardAgentRunsTable.id, runId), eq(cardAgentRunsTable.status, "running")))
    .returning({ id: cardAgentRunsTable.id });
  if (!updatedRuns.length) throw new Error("تشغيل البطاقات غير متاح لتسجيل المهمة الابنة.");
  return task;
}

const defaultTitle = (input: CreateTaskInput): string => {
  const base = TASK_TYPE_LABELS[input.type];
  return input.entityNameAr ? `${base}: ${input.entityNameAr}` : base;
};

/**
 * Create a task unless an equivalent one is already open. Research tasks
 * additionally refuse to start while any other open task is working on the
 * same record (the "no two agents on one record" rule).
 */
export async function createTask(
  input: CreateTaskInput,
): Promise<CreateTaskResult> {
  const open = inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES]);

  if (!input.allowDuplicate && input.entityType && input.entityId != null) {
    const [dup] = await db
      .select()
      .from(aiTasksTable)
      .where(
        and(
          open,
          eq(aiTasksTable.type, input.type),
          eq(aiTasksTable.entityType, input.entityType),
          eq(aiTasksTable.entityId, input.entityId),
        ),
      )
      .limit(1);
    if (dup) return { created: false, reason: "duplicate", existing: dup };

    if (input.type === "research_entity" || input.type === "generate_content") {
      const [busy] = await db
        .select()
        .from(aiTasksTable)
        .where(
          and(
            open,
            inArray(aiTasksTable.type, ["research_entity", "generate_content"]),
            eq(aiTasksTable.entityType, input.entityType),
            eq(aiTasksTable.entityId, input.entityId),
          ),
        )
        .limit(1);
      if (busy)
        return { created: false, reason: "entity_busy", existing: busy };
    }
  } else if (!input.allowDuplicate && !input.entityType) {
    // Entity-less tasks (discover, check expired, orchestrate…) — one open per agent+type.
    const [dup] = await db
      .select()
      .from(aiTasksTable)
      .where(
        and(
          open,
          eq(aiTasksTable.type, input.type),
          eq(aiTasksTable.agentKey, input.agentKey),
          isNull(aiTasksTable.entityId),
        ),
      )
      .limit(1);
    if (dup) return { created: false, reason: "duplicate", existing: dup };
  }

  const [task] = await db
    .insert(aiTasksTable)
    .values({
      agentKey: input.agentKey,
      originAgentKey: input.originAgentKey ?? input.agentKey,
      type: input.type,
      titleAr: input.titleAr ?? defaultTitle(input),
      descriptionAr: input.descriptionAr ?? "",
      status: "new",
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      entityNameAr: input.entityNameAr ?? null,
      parentTaskId: input.parentTaskId ?? null,
      payload: input.payload ?? {},
      priority: input.priority ?? 0,
      maxAttempts: input.maxAttempts ?? 3,
      scheduledFor: input.scheduledFor ?? null,
      createdByUserId: input.createdByUserId ?? null,
    })
    .returning();
  await logTask(
    task!.id,
    "info",
    `أنشأ ${agentName(input.originAgentKey ?? input.agentKey)} هذه المهمة.`,
  );
  return { created: true, task: task! };
}

export async function logTask(
  taskId: number,
  level: LogLevel,
  messageAr: string,
  data?: Record<string, unknown> | null,
): Promise<void> {
  await db
    .insert(aiTaskLogsTable)
    .values({ taskId, level, messageAr, data: data ?? null });
}

export interface AgentLogInput {
  agentKey: AgentKey;
  kind: AgentLogKind;
  messageAr: string;
  level?: LogLevel;
  taskId?: number | null;
  entityType?: EntityType | null;
  entityId?: number | null;
  data?: Record<string, unknown> | null;
}

/** Human-readable activity line shown on the dashboard and the agent page. */
export async function logAgent(input: AgentLogInput): Promise<void> {
  await db.insert(aiAgentLogsTable).values({
    agentKey: input.agentKey,
    kind: input.kind,
    level: input.level ?? (input.kind === "error" ? "error" : "info"),
    messageAr: input.messageAr,
    taskId: input.taskId ?? null,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    data: input.data ?? null,
  });
}

export async function getTask(id: number): Promise<AiTaskRow | null> {
  const [row] = await db
    .select()
    .from(aiTasksTable)
    .where(eq(aiTasksTable.id, id))
    .limit(1);
  return row ?? null;
}

/** Statuses a worker is allowed to pick up, per agent. */
const CLAIMABLE: Record<AgentKey, TaskStatus[]> = {
  cards_agent: ["new"],
  offers_agent: ["new"],
  investment_agent: ["new"],
  verification_agent: ["new", "ready_for_verification"],
  content_agent: ["new", "verified"],
  comparison_agent: ["new"],
  seo_agent: ["new"],
  manager_agent: ["new"],
};

/**
 * Atomically claim the next runnable task for an agent (or any agent when
 * `agentKey` is omitted). Paused agents never get work.
 */
export async function claimNextTask(
  agentKey?: AgentKey,
): Promise<AiTaskRow | null> {
  return db.transaction(async (tx) => {
    const pausedRows = await tx
      .select({ key: aiAgentsTable.key })
      .from(aiAgentsTable)
      .where(eq(aiAgentsTable.status, "paused"));
    const paused = new Set(pausedRows.map((r) => r.key));

    const keys = (
      agentKey ? [agentKey] : (Object.keys(CLAIMABLE) as AgentKey[])
    ).filter((k) => !paused.has(k));
    if (keys.length === 0) return null;

    const conditions = keys.map((k) =>
      and(
        eq(aiTasksTable.agentKey, k),
        inArray(aiTasksTable.status, CLAIMABLE[k]),
      ),
    );
    const now = new Date();
    const rows = await tx
      .select()
      .from(aiTasksTable)
      .where(
        and(
          or(...conditions),
          isNull(aiTasksTable.lockedAt),
          or(
            isNull(aiTasksTable.scheduledFor),
            lt(aiTasksTable.scheduledFor, now),
          ),
        ),
      )
      .orderBy(sql`${aiTasksTable.priority} desc`, asc(aiTasksTable.id))
      .limit(1)
      .for("update", { skipLocked: true });
    const task = rows[0];
    if (!task) return null;

    const [locked] = await tx
      .update(aiTasksTable)
      .set({ lockedAt: now, lockedBy: WORKER_ID, updatedAt: now })
      .where(eq(aiTasksTable.id, task.id))
      .returning();
    return locked ?? null;
  });
}

export interface TransitionOptions {
  agentKey?: AgentKey;
  noteAr?: string;
  result?: Record<string, unknown> | null;
  resultSummaryAr?: string | null;
  errorAr?: string | null;
  /** Keep the lock (task continues in the same worker run). Default: release. */
  keepLock?: boolean;
  data?: Record<string, unknown> | null;
}

const FINISHING: ReadonlySet<TaskStatus> = new Set([
  "published",
  "rejected",
  "expired",
  "archived",
  "error",
  "needs_human_review",
  "conflict",
  "ready_for_approval",
]);

/**
 * Move a task to a new status (optionally handing it to another agent) and
 * record why. Releases the worker lock unless asked otherwise.
 */
export async function transition(
  taskId: number,
  status: TaskStatus,
  opts: TransitionOptions = {},
): Promise<AiTaskRow> {
  const now = new Date();
  const patch: Partial<typeof aiTasksTable.$inferInsert> = {
    status,
    updatedAt: now,
  };
  if (opts.agentKey) patch.agentKey = opts.agentKey;
  if (opts.result !== undefined) patch.result = opts.result;
  if (opts.resultSummaryAr !== undefined)
    patch.resultSummaryAr = opts.resultSummaryAr;
  if (opts.errorAr !== undefined) patch.errorAr = opts.errorAr;
  if (
    status === "researching" ||
    status === "verifying" ||
    status === "content_generation"
  ) {
    patch.startedAt = now;
  }
  if (FINISHING.has(status)) patch.finishedAt = now;
  if (!opts.keepLock) {
    patch.lockedAt = null;
    patch.lockedBy = null;
  }
  const [row] = await db
    .update(aiTasksTable)
    .set(patch)
    .where(eq(aiTasksTable.id, taskId))
    .returning();
  if (!row) throw new Error(`Task ${taskId} not found`);
  const who = opts.agentKey
    ? ` وتم تحويلها إلى ${agentName(opts.agentKey)}`
    : "";
  await logTask(
    taskId,
    status === "error"
      ? "error"
      : status === "conflict" || status === "needs_human_review"
        ? "warn"
        : "info",
    `${opts.noteAr ?? `تغيّرت الحالة إلى «${TASK_STATUS_LABELS[status]}»`}${who}`,
    opts.data ?? null,
  );
  return row;
}

/**
 * Record a failure. Retries safe failures (network / model hiccups) up to
 * maxAttempts by returning the task to `new`; otherwise parks it in `error`
 * for the manager or the admin.
 */
export async function failTask(
  task: AiTaskRow,
  err: unknown,
  opts: { retryable?: boolean } = {},
): Promise<AiTaskRow> {
  const message = err instanceof Error ? err.message : String(err);
  const attempts = task.attempts + 1;
  const retryable = opts.retryable ?? isTransientError(err);
  const canRetry = retryable && attempts < task.maxAttempts;
  logger.warn(
    { taskId: task.id, attempts, retryable, err: message },
    "task failed",
  );
  await db
    .update(aiTasksTable)
    .set({ attempts, updatedAt: new Date() })
    .where(eq(aiTasksTable.id, task.id));
  const errorAr = `فشلت المحاولة ${attempts} من ${task.maxAttempts}: ${humanizeError(message)}`;
  const cardRunTerminal = task.agentKey === "cards_agent" && !!task.payload.runId;
  const investmentRunTerminal = task.agentKey === "investment_agent" && !!task.payload.runId && !canRetry;
  let row: AiTaskRow;
  if (investmentRunTerminal) {
    await terminalizeInvestmentTask({
      taskId: task.id,
      runId: Number(task.payload.runId),
      status: "archived",
      outcome: "failed",
      details: [message.slice(0, 300)],
      result: { failed: true, exhausted: true, error: message },
      summary: "فشلت المهمة بعد استنفاد المحاولات.",
      errorAr,
    });
    const [terminal] = await db.select().from(aiTasksTable).where(eq(aiTasksTable.id, task.id)).limit(1);
    if (!terminal) throw new Error("تعذر تحميل مهمة الاستثمار بعد إنهائها.");
    row = terminal;
  } else row = await transition(task.id, canRetry ? "new" : cardRunTerminal ? "archived" : "error", {
    errorAr,
    result: cardRunTerminal && !canRetry ? { failed: true, exhausted: true, error: message } : undefined,
    noteAr: canRetry
      ? `${errorAr} — ستُعاد المحاولة تلقائياً.`
      : `${errorAr} — توقفت المهمة وتحتاج تدخلاً.`,
    data: { error: message },
  });
  await logAgent({
    agentKey: task.agentKey,
    kind: "error",
    taskId: task.id,
    entityType: task.entityType,
    entityId: task.entityId,
    messageAr: canRetry
      ? `${agentName(task.agentKey)} واجه خطأً مؤقتاً في «${task.titleAr}» وسيعيد المحاولة.`
      : `${agentName(task.agentKey)} توقف عند «${task.titleAr}»: ${humanizeError(message)}`,
  });
  return row;
}

export function isTransientError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    /timeout|timed out|econnreset|enotfound|eai_again|fetch failed|rate limit|429|5\d\d|temporar|socket hang up|network/.test(
      msg,
    ) || (err as { name?: string })?.name === "LlmOutputError"
  );
}

/** Translate common technical failures into a sentence the owner understands. */
export function humanizeError(message: string): string {
  const m = message.toLowerCase();
  if (/enotfound|eai_again/.test(m))
    return "تعذر الوصول إلى موقع المصدر (اسم النطاق غير معروف).";
  if (/timeout|timed out/.test(m))
    return "استغرق المصدر وقتاً طويلاً ولم يستجب.";
  if (/429|rate limit/.test(m))
    return "الخدمة مشغولة حالياً (حد الطلبات)، سيُعاد المحاولة لاحقاً.";
  if (/403|blocked|robots/.test(m))
    return "المصدر يمنع القراءة الآلية لهذه الصفحة.";
  if (/404/.test(m)) return "صفحة المصدر لم تعد موجودة.";
  if (/schema mismatch|did not return json/.test(m))
    return "رد النموذج لم يكن بالشكل المتوقع.";
  if (/no sources|لا توجد مصادر/.test(m))
    return "لا توجد مصادر مسجلة لهذا السجل — أضف رابط المصدر الرسمي من صفحة المصادر.";
  return message.length > 160 ? `${message.slice(0, 157)}…` : message;
}

/** Release locks held longer than STUCK_LOCK_MINUTES (crashed run, restart…). */
export async function releaseStuckTasks(): Promise<number> {
  const cutoff = new Date(Date.now() - STUCK_LOCK_MINUTES * 60_000);
  const rows = await db
    .update(aiTasksTable)
    .set({
      lockedAt: null,
      lockedBy: null,
      status: sql`case
        when ${aiTasksTable.agentKey} in ('cards_agent', 'offers_agent', 'investment_agent')
          and ${aiTasksTable.status} = 'researching'
        then 'new'
        else ${aiTasksTable.status}
      end`,
      updatedAt: new Date(),
    })
    .where(
      and(
        lt(aiTasksTable.lockedAt, cutoff),
        inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES]),
      ),
    )
    .returning({ id: aiTasksTable.id, agentKey: aiTasksTable.agentKey });
  for (const r of rows) {
    await logTask(
      r.id,
      "warn",
      "تم تحرير المهمة بعد أن بقيت مقفلة لفترة طويلة (المدير).",
    );
  }
  await reconcileStaleRuns();
  return rows.length;
}

const RUN_TABLES = {
  cards_agent: cardAgentRunsTable,
  offers_agent: offerAgentRunsTable,
  investment_agent: investmentAgentRunsTable,
} as const;

/**
 * Close `running` runs that no longer have any open task. A run whose tasks all
 * ended without being counted (a crash between task termination and run
 * accounting) would otherwise hold the agent's overlap lock forever and every
 * later "run" click would be refused. Age alone never completes a run: a run
 * with open tasks keeps running until those tasks finish or expire.
 */
export async function reconcileStaleRuns(): Promise<number> {
  let closed = 0;
  for (const [agentKey, table] of Object.entries(RUN_TABLES) as Array<
    [keyof typeof RUN_TABLES, (typeof RUN_TABLES)[keyof typeof RUN_TABLES]]
  >) {
    const runs = await db.select().from(table).where(eq(table.status, "running"));
    for (const run of runs) {
      const [open] = await db.select({ id: aiTasksTable.id }).from(aiTasksTable).where(and(
        sql`${aiTasksTable.payload}->>'runId' = ${String(run.id)}`,
        eq(aiTasksTable.agentKey, agentKey),
        inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES]),
      )).limit(1);
      if (open) continue;
      const uncounted = Math.max(0, run.total - run.cursor);
      const note = uncounted
        ? `أُغلق التشغيل تلقائياً: ${uncounted} مهمة انتهت دون احتساب بعد خطأ غير متوقع، وعُدّت فاشلة.`
        : null;
      const [done] = await db.update(table).set({
        status: run.failed || run.conflicts || uncounted ? "completed_with_errors" : "completed",
        cursor: run.total,
        failed: run.failed + uncounted,
        ...(note ? { partialErrors: sql`${table.partialErrors} || ARRAY[${note}]::text[]` } : {}),
        lockKey: null,
        finishedAt: new Date(),
      }).where(and(eq(table.id, run.id), eq(table.status, "running"))).returning({ id: table.id });
      if (done) closed += 1;
    }
  }
  return closed;
}

/**
 * Heartbeat for a task this process is working on: keeps the lease fresh so
 * housekeeping does not hand a long (but healthy) run to someone else. Returns
 * false when the lease is no longer ours (released or re-claimed elsewhere).
 */
export async function renewTaskLease(taskId: number): Promise<boolean> {
  const rows = await db
    .update(aiTasksTable)
    .set({ lockedAt: new Date() })
    .where(
      and(eq(aiTasksTable.id, taskId), eq(aiTasksTable.lockedBy, WORKER_ID)),
    )
    .returning({ id: aiTasksTable.id });
  return rows.length === 1;
}

export async function openTasksForEntity(
  entityType: EntityType,
  entityId: number,
): Promise<AiTaskRow[]> {
  return db
    .select()
    .from(aiTasksTable)
    .where(
      and(
        eq(aiTasksTable.entityType, entityType),
        eq(aiTasksTable.entityId, entityId),
        inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES]),
      ),
    );
}

export const describeAgent = (key: AgentKey): string =>
  AGENT_BY_KEY[key].nameAr;
