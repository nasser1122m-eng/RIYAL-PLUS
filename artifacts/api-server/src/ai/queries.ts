import { and, desc, eq, gte, inArray, or, sql } from "drizzle-orm";
import {
  aiAgentLogsTable,
  aiTasksTable,
  changeRequestsTable,
  db,
  fieldHistoryTable,
  offersTable,
  seoDraftsTable,
  type AgentKey,
  type AiAgentRow,
} from "@workspace/db";
import type {
  AiAgentStats,
  AttentionItem,
  TodaySummary,
} from "@workspace/api-zod";
import { AGENT_DEFINITIONS, OPEN_TASK_STATUSES } from "./registry";
import { serializeAgentBase } from "./serialize";

const RUNNING = ["researching", "verifying", "content_generation"] as const;
const COMPLETED = ["published", "archived", "verified"] as const;

/** Midnight today in Asia/Riyadh (UTC+3, which has no daylight-saving time). */
export function startOfRiyadhDay(now: Date = new Date()): Date {
  const riyadh = new Date(now.getTime() + 3 * 60 * 60_000);
  return new Date(
    Date.UTC(
      riyadh.getUTCFullYear(),
      riyadh.getUTCMonth(),
      riyadh.getUTCDate(),
    ) -
      3 * 60 * 60_000,
  );
}

const emptyStats = (): AiAgentStats => ({
  currentTaskTitleAr: null,
  queued: 0,
  running: 0,
  completedToday: 0,
  discoveredToday: 0,
  pendingChangeRequests: 0,
  awaitingVerification: 0,
  awaitingApproval: 0,
  errorsToday: 0,
  lastActivityAt: null,
  lastActivityAr: null,
});

/** Build all eight summaries with a fixed number of queries rather than querying once per agent. */
export async function buildAgentSummaries(rows: AiAgentRow[]) {
  const today = startOfRiyadhDay();
  const [tasks, changes, errors, latestActivity] = await Promise.all([
    db
      .select()
      .from(aiTasksTable)
      .where(
        or(
          inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES]),
          gte(aiTasksTable.finishedAt, today),
        ),
      ),
    db
      .select()
      .from(changeRequestsTable)
      .where(
        or(
          eq(changeRequestsTable.status, "pending"),
          gte(changeRequestsTable.createdAt, today),
        ),
      ),
    db
      .select()
      .from(aiAgentLogsTable)
      .where(
        and(
          eq(aiAgentLogsTable.level, "error"),
          gte(aiAgentLogsTable.createdAt, today),
        ),
      ),
    db
      .selectDistinctOn([aiAgentLogsTable.agentKey])
      .from(aiAgentLogsTable)
      .orderBy(aiAgentLogsTable.agentKey, desc(aiAgentLogsTable.createdAt)),
  ]);

  const rowByKey = new Map(rows.map((row) => [row.key, row]));
  return AGENT_DEFINITIONS.flatMap((definition) => {
    const row = rowByKey.get(definition.key);
    if (!row) return [];
    const stats = emptyStats();
    const agentTasks = tasks.filter((task) => task.agentKey === row.key);
    const current = agentTasks
      .filter((task) =>
        RUNNING.includes(task.status as (typeof RUNNING)[number]),
      )
      .sort(
        (a, b) =>
          Number(Boolean(b.lockedAt)) - Number(Boolean(a.lockedAt)) ||
          b.id - a.id,
      )[0];
    stats.currentTaskTitleAr = current?.titleAr ?? null;
    stats.queued = agentTasks.filter((task) => task.status === "new").length;
    stats.running = agentTasks.filter((task) =>
      RUNNING.includes(task.status as (typeof RUNNING)[number]),
    ).length;
    stats.completedToday = agentTasks.filter(
      (task) =>
        task.finishedAt &&
        task.finishedAt >= today &&
        COMPLETED.includes(task.status as (typeof COMPLETED)[number]),
    ).length;
    stats.awaitingVerification = agentTasks.filter(
      (task) => task.status === "ready_for_verification",
    ).length;
    stats.awaitingApproval = agentTasks.filter(
      (task) => task.status === "ready_for_approval",
    ).length;
    stats.discoveredToday = changes.filter(
      (change) => change.agentKey === row.key && change.createdAt >= today,
    ).length;
    stats.pendingChangeRequests = changes.filter(
      (change) => change.agentKey === row.key && change.status === "pending",
    ).length;
    stats.errorsToday = errors.filter((log) => log.agentKey === row.key).length;
    const activity = latestActivity.find((log) => log.agentKey === row.key);
    stats.lastActivityAt = activity?.createdAt ?? null;
    stats.lastActivityAr = activity?.messageAr ?? null;
    return [{ ...serializeAgentBase(row), stats }];
  });
}

export async function computeTodaySummary(): Promise<TodaySummary> {
  const today = startOfRiyadhDay();
  const feeFields = [
    "annualFee",
    "foreignTxFee",
    "additionalCardFee",
    "feePercent",
    "feesAr",
  ];
  const [
    newOffersFound,
    cardsUpdated,
    feeChangesDetected,
    platformsReviewed,
    seoDraftsCreated,
    published,
    rejected,
    tasksCompleted,
  ] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(changeRequestsTable)
      .where(
        and(
          eq(changeRequestsTable.changeType, "create"),
          eq(changeRequestsTable.entityType, "offer"),
          gte(changeRequestsTable.detectedAt, today),
        ),
      ),
    db
      .select({
        n: sql<number>`count(distinct ${fieldHistoryTable.entityId})::int`,
      })
      .from(fieldHistoryTable)
      .where(
        and(
          eq(fieldHistoryTable.entityType, "card"),
          gte(fieldHistoryTable.changedAt, today),
        ),
      ),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(changeRequestsTable)
      .where(
        and(
          gte(changeRequestsTable.detectedAt, today),
          sql`exists (
            select 1
            from jsonb_array_elements(${changeRequestsTable.fieldDiffs}) as diff
            where diff->>'field' in (${sql.join(
              feeFields.map((field) => sql`${field}`),
              sql`, `,
            )})
          )`,
        ),
      ),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(aiTasksTable)
      .where(
        and(
          eq(aiTasksTable.type, "research_entity"),
          eq(aiTasksTable.entityType, "platform"),
          gte(aiTasksTable.finishedAt, today),
        ),
      ),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(seoDraftsTable)
      .where(gte(seoDraftsTable.createdAt, today)),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(changeRequestsTable)
      .where(
        and(
          eq(changeRequestsTable.status, "applied"),
          gte(changeRequestsTable.appliedAt, today),
        ),
      ),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(changeRequestsTable)
      .where(
        and(
          eq(changeRequestsTable.status, "rejected"),
          gte(changeRequestsTable.reviewedAt, today),
        ),
      ),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(aiTasksTable)
      .where(
        and(
          inArray(aiTasksTable.status, [...COMPLETED]),
          gte(aiTasksTable.finishedAt, today),
        ),
      ),
  ]);
  return {
    newOffersFound: newOffersFound[0]?.n ?? 0,
    cardsUpdated: cardsUpdated[0]?.n ?? 0,
    feeChangesDetected: feeChangesDetected[0]?.n ?? 0,
    platformsReviewed: platformsReviewed[0]?.n ?? 0,
    seoDraftsCreated: seoDraftsCreated[0]?.n ?? 0,
    published: published[0]?.n ?? 0,
    rejected: rejected[0]?.n ?? 0,
    tasksCompleted: tasksCompleted[0]?.n ?? 0,
  };
}

export async function computeAttention(): Promise<AttentionItem[]> {
  const weekOut = new Date(Date.now() + 7 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  const [approvals, needsReview, conflicts, errors, seoDrafts, expiring] =
    await Promise.all([
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(changeRequestsTable)
        .where(eq(changeRequestsTable.status, "pending")),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(aiTasksTable)
        .where(eq(aiTasksTable.status, "needs_human_review")),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(aiTasksTable)
        .where(eq(aiTasksTable.status, "conflict")),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(aiTasksTable)
        .where(eq(aiTasksTable.status, "error")),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(seoDraftsTable)
        .where(eq(seoDraftsTable.status, "draft_needs_approval")),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(offersTable)
        .where(
          sql`${offersTable.status} = 'active' and ${offersTable.expiresAt} between ${today} and ${weekOut}`,
        ),
    ]);
  const candidates: AttentionItem[] = [
    {
      kind: "approval",
      count: approvals[0]?.n ?? 0,
      messageAr: `${approvals[0]?.n ?? 0} طلبات تغيير بانتظار موافقتك`,
      href: "/admin/change-requests?status=pending",
    },
    {
      kind: "needs_review",
      count: needsReview[0]?.n ?? 0,
      messageAr: `${needsReview[0]?.n ?? 0} مهام تحتاج مراجعة بشرية`,
      href: "/admin/ai-tasks?status=needs_human_review",
    },
    {
      kind: "conflict",
      count: conflicts[0]?.n ?? 0,
      messageAr: `${conflicts[0]?.n ?? 0} مهام متوقفة بسبب تعارض`,
      href: "/admin/ai-tasks?status=conflict",
    },
    {
      kind: "error",
      count: errors[0]?.n ?? 0,
      messageAr: `${errors[0]?.n ?? 0} مهام متوقفة بسبب خطأ`,
      href: "/admin/ai-tasks?status=error",
    },
    {
      kind: "seo_draft",
      count: seoDrafts[0]?.n ?? 0,
      messageAr: `${seoDrafts[0]?.n ?? 0} مسودات بحث بانتظار موافقتك`,
      href: "/admin/seo-drafts?status=draft_needs_approval",
    },
    {
      kind: "expiring",
      count: expiring[0]?.n ?? 0,
      messageAr: `${expiring[0]?.n ?? 0} عروض تنتهي خلال سبعة أيام`,
      href: "/admin/offers?expiring=1",
    },
  ];
  return candidates.filter((item) => item.count > 0);
}
