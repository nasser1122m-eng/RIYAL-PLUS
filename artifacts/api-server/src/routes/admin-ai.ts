import { Router, type IRouter } from "express";
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import {
  aiAgentLogsTable,
  aiAgentsTable,
  aiTaskLogsTable,
  aiTasksTable,
  changeRequestsTable,
  db,
  fieldHistoryTable,
  sourcesTable,
  verificationRecordsTable,
  type AgentKey,
  type AgentConfig,
  type EntityType,
  cardAgentRunsTable,
  cardAgentRunChangesTable,
  creditCardsTable,
  banksTable,
  offerAgentRunsTable,
  offerAgentRunChangesTable,
  offerCardsTable,
  offersTable,
  companiesTable,
  investmentAgentRunsTable,
  investmentAgentRunChangesTable,
  investmentPlatformsTable,
  investmentProductsTable,
} from "@workspace/db";
import {
  ApproveChangeRequestBody,
  ApproveChangeRequestResponse,
  CancelAiTaskResponse,
  CreateAiTaskBody,
  CreateAiTaskResponse,
  GetAdminDashboardResponse,
  GetAiAgentResponse,
  GetAiTaskResponse,
  GetChangeRequestResponse,
  ListAiAgentsResponse,
  ListAiTasksQueryParams,
  ListAiTasksResponse,
  ListChangeRequestsQueryParams,
  ListChangeRequestsResponse,
  PauseAiAgentResponse,
  RejectChangeRequestBody,
  RejectChangeRequestResponse,
  ResumeAiAgentResponse,
  RetryAiTaskResponse,
  RunAiAgentBody,
  RunAiAgentResponse,
  UpdateAiAgentBody,
  UpdateAiAgentResponse,
  type AiAgentSummary,
  type AttentionItem,
  type TodaySummary,
} from "@workspace/api-zod";
import { requireAdmin, currentUser } from "../lib/auth";
import { audit } from "../lib/audit";
import { computeAdminStats } from "../lib/admin-stats";
import {
  cleanQuery,
  HttpError,
  notFound,
  paramInt,
  paramString,
} from "../lib/http";
import {
  applyChangeRequest,
  ChangeRequestError,
  rejectChangeRequest as rejectChange,
} from "../ai/change-requests";
import { entityDisplayName, loadEntity } from "../ai/entities";
import {
  buildAgentSummaries,
  computeAttention,
  computeTodaySummary,
  startOfRiyadhDay,
} from "../ai/queries";
import {
  AGENT_BY_KEY,
  OPEN_TASK_STATUSES,
  TERMINAL_TASK_STATUSES,
  agentName,
} from "../ai/registry";
import { computeNextRun, ensureAgentRows, kick, runAgent } from "../ai/runtime";
import { terminalizeOfferTaskTx } from "../ai/agents/offers";

const ROLLBACK_DATE_FIELDS = new Set([
  "createdAt", "updatedAt", "archivedAt", "finishedAt",
  "startedAt", "changedAt", "rolledBackAt",
]);
function normalizeRollbackValue(field: string, value: unknown): unknown {
  if (value == null) return null;
  if (ROLLBACK_DATE_FIELDS.has(field)) {
    const parsed = value instanceof Date ? value : new Date(String(value));
    return Number.isNaN(parsed.getTime()) ? value : parsed;
  }
  return value;
}
function normalizeRollbackRecord(value: unknown): Record<string, unknown> {
  const record = (value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(record).map(([field, item]) => [
    field, normalizeRollbackValue(field, item),
  ]));
}

export async function rollbackOfferAgentRun(id: number): Promise<void> {
  const [run] = await db.select().from(offerAgentRunsTable).where(eq(offerAgentRunsTable.id, id)).limit(1);
  if (!run) throw notFound("تشغيل وكيل العروض");
  if (run.status === "rolled_back") throw new HttpError(409, "تم التراجع عن هذا التشغيل مسبقاً.");
  if (run.status === "running") throw new HttpError(409, "لا يمكن التراجع أثناء تشغيل الوكيل.");
  if (!["completed", "completed_with_errors"].includes(run.status)) throw new HttpError(409, "حالة التشغيل لا تسمح بالتراجع الآمن.");
  const changes = await db.select().from(offerAgentRunChangesTable)
    .where(eq(offerAgentRunChangesTable.runId, id))
    .orderBy(desc(offerAgentRunChangesTable.changedAt), desc(offerAgentRunChangesTable.id));
  if (!changes.length) throw new HttpError(404, "لا توجد تغييرات لهذا التشغيل.");
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('offers_agent'))`);
    const [locked] = await tx.select().from(offerAgentRunsTable).where(eq(offerAgentRunsTable.id, id)).for("update");
    if (!locked || locked.status === "running") throw new HttpError(409, "لا يمكن التراجع أثناء تشغيل الوكيل.");
    const [other] = await tx.select({ id: offerAgentRunsTable.id }).from(offerAgentRunsTable)
      .where(and(sql`${offerAgentRunsTable.id} <> ${id}`, or(eq(offerAgentRunsTable.status, "running"), sql`${offerAgentRunsTable.lockKey} is not null`))).limit(1);
    if (other) throw new HttpError(409, "يوجد تشغيل آخر لوكيل العروض أو قفل نشط.");
    const openInRun = await tx.select({ id: aiTasksTable.id }).from(aiTasksTable).where(and(
      sql`${aiTasksTable.payload}->>'runId' = ${String(id)}`,
      eq(aiTasksTable.agentKey, "offers_agent"),
      inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES]),
    ));
    if (openInRun.length) throw new HttpError(409, "لا يمكن التراجع أثناء وجود مهام مفتوحة لهذا التشغيل.");
    for (const change of changes) {
      if (change.entityType === "company") {
        const after = normalizeRollbackRecord(change.afterData);
        if (!change.beforeData) {
          const guards = [eq(companiesTable.id, change.entityId)];
          for (const field of Object.keys(after)) {
            if (["id", "createdAt", "updatedAt"].includes(field) || field === "offerCardIds") continue;
            guards.push((after[field] === null
              ? isNull(companiesTable[field as keyof typeof companiesTable] as never)
              : eq(companiesTable[field as keyof typeof companiesTable] as never, after[field])) as never);
          }
          const removed = await tx.update(companiesTable).set({ archivedAt: new Date(), updatedAt: new Date() })
            .where(and(...guards)).returning({ id: companiesTable.id });
          if (!removed.length) throw new HttpError(409, "تغيرت الشركة بعد التشغيل، أُوقف التراجع.");
        }
        continue;
      }
      if (change.entityType !== "offer") continue;
      const before = normalizeRollbackRecord(change.beforeData);
      const after = normalizeRollbackRecord(change.afterData);
      const beforeCards = Array.isArray(before.offerCardIds) ? before.offerCardIds.filter((cardId): cardId is number => Number.isInteger(cardId)) : [];
      const afterCards = Array.isArray(after.offerCardIds) ? after.offerCardIds.filter((cardId): cardId is number => Number.isInteger(cardId)).sort((a,b) => a-b) : [];
      if (!change.beforeData) {
        const guards = [eq(offersTable.id, change.entityId)];
        for (const field of Object.keys(after)) {
          if (["id", "createdAt", "updatedAt", "offerCardIds"].includes(field)) continue;
          guards.push((after[field] === null ? isNull(offersTable[field as keyof typeof offersTable] as never) : eq(offersTable[field as keyof typeof offersTable] as never, after[field])) as never);
        }
        const removed = await tx.update(offersTable).set({ archivedAt: new Date(), status: "archived", updatedAt: new Date() }).where(and(...guards)).returning({ id: offersTable.id });
        if (!removed.length) throw new HttpError(409, "تغير العرض بعد التشغيل، أُوقف التراجع.");
        if (change.changedFields.includes("offerCardIds")) {
          const current = (await tx.select({ cardId: offerCardsTable.cardId }).from(offerCardsTable).where(eq(offerCardsTable.offerId, change.entityId))).map((row) => row.cardId).sort((a,b) => a-b);
          if (JSON.stringify(current) !== JSON.stringify(afterCards)) throw new HttpError(409, "تغيرت روابط بطاقات العرض بعد التشغيل.");
          await tx.delete(offerCardsTable).where(eq(offerCardsTable.offerId, change.entityId));
        }
      } else {
        const patch: Record<string, unknown> = {};
        for (const field of change.changedFields) if (!["id", "createdAt", "updatedAt", "offerCardIds"].includes(field) && Object.prototype.hasOwnProperty.call(before, field)) patch[field] = before[field];
        const guards = [eq(offersTable.id, change.entityId)];
        for (const field of change.changedFields) if (!["id", "createdAt", "updatedAt", "offerCardIds"].includes(field) && Object.prototype.hasOwnProperty.call(after, field)) guards.push((after[field] === null ? isNull(offersTable[field as keyof typeof offersTable] as never) : eq(offersTable[field as keyof typeof offersTable] as never, after[field])) as never);
        if (!(await tx.update(offersTable).set({ ...patch, updatedAt: new Date() }).where(and(...guards)).returning({ id: offersTable.id })).length) throw new HttpError(409, "تغير العرض بعد التشغيل، أُوقف التراجع.");
        if (change.changedFields.includes("offerCardIds")) {
          const current = (await tx.select({ cardId: offerCardsTable.cardId }).from(offerCardsTable).where(eq(offerCardsTable.offerId, change.entityId))).map((row) => row.cardId).sort((a,b) => a-b);
          if (JSON.stringify(current) !== JSON.stringify(afterCards)) throw new HttpError(409, "تغيرت روابط بطاقات العرض بعد التشغيل.");
          await tx.delete(offerCardsTable).where(eq(offerCardsTable.offerId, change.entityId));
          if (beforeCards.length) await tx.insert(offerCardsTable).values(beforeCards.map((cardId) => ({ offerId: change.entityId, cardId })));
        }
      }
    }
    await tx.update(offerAgentRunsTable).set({ status: "rolled_back", lockKey: null, rolledBackAt: new Date(), finishedAt: new Date() }).where(eq(offerAgentRunsTable.id, id));
  });
}
import {
  serializeAgentLog,
  serializeChangeRequest,
  serializeFieldHistory,
  serializeSource,
  serializeTask,
  serializeTaskLog,
  serializeVerificationRecord,
} from "../ai/serialize";
import { countCardRunTaskTx, createTask, logAgent, logTask } from "../ai/tasks";

const RUNNING_STATUSES = [
  "researching",
  "verifying",
  "content_generation",
] as const;
const RETRYABLE_STATUSES = [
  "error",
  "rejected",
  "expired",
  "archived",
  "conflict",
  "needs_human_review",
] as const;

function agentKey(req: Parameters<typeof paramInt>[0]): AgentKey {
  const key = paramString(
    req.params.key as string | string[] | undefined,
  ) as AgentKey;
  if (!AGENT_BY_KEY[key]) throw notFound("موظف الذكاء الاصطناعي");
  return key;
}

async function allAgentSummaries(): Promise<AiAgentSummary[]> {
  await ensureAgentRows();
  const rows = await db.select().from(aiAgentsTable);
  return buildAgentSummaries(rows);
}

async function oneAgentSummary(key: AgentKey): Promise<AiAgentSummary> {
  const summaries = await allAgentSummaries();
  const summary = summaries.find((item) => item.key === key);
  if (!summary) throw notFound("موظف الذكاء الاصطناعي");
  return summary;
}

function todaySentences(today: TodaySummary, pending: number): string[] {
  const sentences: string[] = [];
  if (today.newOffersFound)
    sentences.push(
      `اليوم وجد موظف العروض ${today.newOffersFound} عروض جديدة تحتاج التحقق.`,
    );
  if (today.cardsUpdated)
    sentences.push(
      `تم تحديث بيانات ${today.cardsUpdated} بطاقات بعد موافقتك اليوم.`,
    );
  if (today.platformsReviewed)
    sentences.push(
      `راجع موظف منصات الاستثمار ${today.platformsReviewed} منصات اليوم.`,
    );
  if (today.seoDraftsCreated)
    sentences.push(
      `أنشأ موظف تحسين البحث ${today.seoDraftsCreated} مسودات جديدة اليوم.`,
    );
  if (pending) sentences.push(`لديك ${pending} طلبات تغيير بانتظار المراجعة.`);
  if (!sentences.length) {
    return [
      "لم يسجّل الفريق أي نشاط اليوم. يمكنك تشغيل أي موظف من صفحة الفريق.",
    ];
  }
  return sentences.slice(0, 5);
}

const AGENT_SOURCE_TYPES: Record<AgentKey, EntityType[]> = {
  cards_agent: ["card", "bank"],
  offers_agent: ["offer", "company", "bank"],
  investment_agent: ["platform", "product"],
  verification_agent: ["bank", "card", "company", "offer", "platform", "product"],
  content_agent: ["card", "company", "offer", "platform", "product"],
  comparison_agent: ["card", "platform", "product"],
  seo_agent: ["bank", "card", "company", "offer", "platform", "product"],
  manager_agent: ["bank", "card", "company", "offer", "platform", "product"],
};

function scheduleLabel(kind: "manual" | "daily" | "weekly"): string {
  return kind === "daily"
    ? "اليومية"
    : kind === "weekly"
      ? "الأسبوعية"
      : "اليدوية";
}

function mapChangeRequestError(err: unknown): never {
  if (err instanceof ChangeRequestError)
    throw new HttpError(err.status, err.message);
  throw err;
}

export function registerAdminAiRoutes(router: IRouter): void {
  router.get("/admin/dashboard", async (_req, res): Promise<void> => {
    await ensureAgentRows();
    const [counts, today, attention, agents, activity, changes] =
      await Promise.all([
        computeAdminStats(),
        computeTodaySummary(),
        computeAttention(),
        allAgentSummaries(),
        db
          .select()
          .from(aiAgentLogsTable)
          .orderBy(desc(aiAgentLogsTable.createdAt))
          .limit(15),
        db
          .select()
          .from(fieldHistoryTable)
          .orderBy(desc(fieldHistoryTable.changedAt))
          .limit(10),
      ]);
    res.json(
      GetAdminDashboardResponse.parse({
        counts,
        today,
        todaySentencesAr: todaySentences(today, counts.pendingChangeRequests),
        attention: attention satisfies AttentionItem[],
        agents,
        recentActivity: activity.map(serializeAgentLog),
        latestChanges: changes.map(serializeFieldHistory),
      }),
    );
  });

  router.get("/admin/ai-team", async (_req, res): Promise<void> => {
    res.json(ListAiAgentsResponse.parse(await allAgentSummaries()));
  });

  router.get("/admin/ai-team/:key", async (req, res): Promise<void> => {
    const key = agentKey(req);
    const [
      agent,
      tasks,
      pending,
      sourceRows,
      activity,
      errors,
      latestPublished,
      latestCardRun,
      latestOfferRun,
      latestInvestmentRun,
      offerSourceCoverageRows,
    ] = await Promise.all([
      oneAgentSummary(key),
      db
        .select()
        .from(aiTasksTable)
        .where(eq(aiTasksTable.agentKey, key))
        .orderBy(desc(aiTasksTable.createdAt))
        .limit(100),
      db
        .select()
        .from(changeRequestsTable)
        .where(
          and(
            eq(changeRequestsTable.agentKey, key),
            eq(changeRequestsTable.status, "pending"),
          ),
        )
        .orderBy(desc(changeRequestsTable.createdAt))
        .limit(20),
      db
        .select()
        .from(sourcesTable)
        .where(inArray(sourcesTable.entityType, AGENT_SOURCE_TYPES[key]))
        .orderBy(desc(sourcesTable.updatedAt))
        .limit(20),
      db
        .select()
        .from(aiAgentLogsTable)
        .where(eq(aiAgentLogsTable.agentKey, key))
        .orderBy(desc(aiAgentLogsTable.createdAt))
        .limit(30),
      db
        .select()
        .from(aiAgentLogsTable)
        .where(
          and(
            eq(aiAgentLogsTable.agentKey, key),
            eq(aiAgentLogsTable.level, "error"),
          ),
        )
        .orderBy(desc(aiAgentLogsTable.createdAt))
        .limit(10),
      db
        .select()
        .from(aiTasksTable)
        .where(
          and(
            eq(aiTasksTable.agentKey, key),
            eq(aiTasksTable.status, "published"),
          ),
        )
        .orderBy(desc(aiTasksTable.finishedAt), desc(aiTasksTable.id))
        .limit(1),
      key === "cards_agent"
        ? db.select().from(cardAgentRunsTable).orderBy(desc(cardAgentRunsTable.id)).limit(1)
        : Promise.resolve([]),
      key === "offers_agent"
        ? db.select().from(offerAgentRunsTable).orderBy(desc(offerAgentRunsTable.id)).limit(1)
        : Promise.resolve([]),
      key === "investment_agent"
        ? db.select().from(investmentAgentRunsTable).orderBy(desc(investmentAgentRunsTable.id)).limit(1)
        : Promise.resolve([]),
      key === "offers_agent"
        ? db
            .select({ lastFetchStatus: sourcesTable.lastFetchStatus })
            .from(sourcesTable)
            .where(
              and(
                eq(sourcesTable.isListing, true),
                eq(sourcesTable.isActive, true),
                or(
                  eq(sourcesTable.sourceType, "official_website"),
                  eq(sourcesTable.sourceType, "official_terms"),
                  eq(sourcesTable.sourceType, "regulator"),
                ),
              ),
            )
        : Promise.resolve(
            [] as Array<{ lastFetchStatus: string | null }>,
          ),
    ]);
    const current =
      tasks.find(
        (task) =>
          RUNNING_STATUSES.includes(
            task.status as (typeof RUNNING_STATUSES)[number],
          ) && task.lockedAt,
      ) ??
      tasks.find((task) =>
        RUNNING_STATUSES.includes(
          task.status as (typeof RUNNING_STATUSES)[number],
        ),
      ) ??
      null;
    const queue = tasks
      .filter((task) => OPEN_TASK_STATUSES.includes(task.status))
      .slice(0, 20);
    const recent = tasks
      .filter((task) => TERMINAL_TASK_STATUSES.includes(task.status))
      .slice(0, 20);
    const sources = await Promise.all(
      sourceRows.map(async (source) => {
        const entity =
          source.entityType && source.entityId != null
            ? await loadEntity(source.entityType, source.entityId)
            : null;
        return serializeSource(
          source,
          source.entityType
            ? entityDisplayName(source.entityType, entity) || null
            : null,
        );
      }),
    );
    const failedOfficialListingCount = offerSourceCoverageRows.filter(
      (source) =>
        source.lastFetchStatus === "error" ||
        source.lastFetchStatus === "blocked",
    ).length;
    const offerSourceCoverage =
      key === "offers_agent"
        ? {
            activeOfficialListingCount: offerSourceCoverageRows.length,
            failedCount: failedOfficialListingCount,
            failureRate: offerSourceCoverageRows.length
              ? failedOfficialListingCount / offerSourceCoverageRows.length
              : 0,
            status:
              offerSourceCoverageRows.length === 0
                ? "none"
                : failedOfficialListingCount / offerSourceCoverageRows.length >=
                    0.5
                  ? "high_failure"
                  : "healthy",
          }
        : null;
    res.json(
      GetAiAgentResponse.parse({
        agent,
        responsibilitiesAr: AGENT_BY_KEY[key].responsibilitiesAr,
        currentTask: current ? serializeTask(current) : null,
        queue: queue.map(serializeTask),
        recentTasks: recent.map(serializeTask),
        changeRequests: pending.map(serializeChangeRequest),
        sources,
        activity: activity.map(serializeAgentLog),
        errors: errors.map(serializeAgentLog),
        latestResult: latestPublished[0]?.result ?? null,
         currentRun: key === "cards_agent"
           ? (latestCardRun[0] ?? null)
           : key === "offers_agent"
             ? (latestOfferRun[0] ?? null)
              : key === "investment_agent"
                ? (latestInvestmentRun[0] ?? null)
                : null,
        offerSourceCoverage,
      }),
    );
  });

  router.patch("/admin/ai-team/:key", async (req, res): Promise<void> => {
    const key = agentKey(req);
    const body = UpdateAiAgentBody.parse(req.body);
    await ensureAgentRows();
    const [existing] = await db
      .select()
      .from(aiAgentsTable)
      .where(eq(aiAgentsTable.key, key))
      .limit(1);
    if (!existing) throw notFound("موظف الذكاء الاصطناعي");
    const scheduleKind = body.scheduleKind ?? existing.scheduleKind;
    const scheduleEnabled = body.scheduleEnabled ?? existing.scheduleEnabled;
    const scheduleChanged =
      body.scheduleKind !== undefined &&
      body.scheduleKind !== existing.scheduleKind;
    const enabledNow =
      body.scheduleEnabled === true && !existing.scheduleEnabled;
    const config = { ...existing.config, ...(body.config ?? {}) };
    if (config.model === null) delete config.model;
    const [updated] = await db
      .update(aiAgentsTable)
      .set({
        scheduleKind,
        scheduleEnabled,
        config: config as AgentConfig,
        nextRunAt: scheduleEnabled
          ? scheduleChanged || enabledNow
            ? computeNextRun(scheduleKind)
            : existing.nextRunAt
          : null,
        updatedAt: new Date(),
      })
      .where(eq(aiAgentsTable.key, key))
      .returning();
    const actionAr =
      body.scheduleEnabled === undefined && body.scheduleKind === undefined
        ? `حدّث المشرف إعدادات ${agentName(key)}.`
        : scheduleEnabled
          ? `فعّل المشرف الجدولة ${scheduleLabel(scheduleKind)} لـ${agentName(key)}.`
          : `أوقف المشرف الجدولة التلقائية لـ${agentName(key)}.`;
    await Promise.all([
      audit(req, {
        action: "agent.update",
        messageAr: actionAr,
        data: { agentKey: key },
      }),
      logAgent({ agentKey: key, kind: "info", messageAr: actionAr }),
    ]);
    res.json(UpdateAiAgentResponse.parse(await oneAgentSummary(updated!.key)));
  });

  router.post("/admin/ai-team/:key/run", async (req, res): Promise<void> => {
    const key = agentKey(req);
    const body = RunAiAgentBody.parse(req.body ?? {});
    const user = currentUser(req);
    const before = await oneAgentSummary(key);
    const result = await runAgent(key, {
      trigger: "manual",
      userId: user.id,
      scope: {
        entityType: body.entityType ?? undefined,
        entityId: body.entityId ?? undefined,
        mode: body.mode ?? undefined,
      },
    });
    const pausedNote =
      before.status === "paused"
        ? " نُفّذ التشغيل اليدوي رغم أن الموظف متوقف مؤقتاً."
        : "";
    await audit(req, {
      action: "agent.run",
      messageAr: `شغّل المشرف ${agentName(key)} يدوياً.${pausedNote}`,
      data: {
        agentKey: key,
        entityType: body.entityType,
        entityId: body.entityId,
      },
    });
    res.json(
      RunAiAgentResponse.parse({
        agentKey: key,
        createdTasks: result.createdTasks,
        taskIds: Array.isArray(result.details?.taskIds)
          ? result.details.taskIds
          : [],
        runId: typeof result.details?.runId === "number" ? result.details.runId : null,
        mode: result.details?.mode ?? null,
        messageAr: `${result.summaryAr}${pausedNote}`,
      }),
    );
  });

  router.post("/admin/ai-team/cards_agent/runs/:id/rollback", async (req, res): Promise<void> => {
    const id = paramInt(req, "id");
    const [run] = await db.select().from(cardAgentRunsTable).where(eq(cardAgentRunsTable.id, id)).limit(1);
    if (!run) throw notFound("تشغيل وكيل البطاقات");
    if (run.status === "rolled_back") throw new HttpError(409, "تم التراجع عن هذا التشغيل مسبقاً.");
    if (run.status === "running") throw new HttpError(409, "لا يمكن التراجع أثناء تشغيل الوكيل.");
    if (!["completed", "completed_with_errors"].includes(run.status)) {
      throw new HttpError(409, "حالة التشغيل لا تسمح بالتراجع الآمن.");
    }
    const activeTasks = await db.select({ id: aiTasksTable.id }).from(aiTasksTable)
      .where(and(
        sql`${aiTasksTable.payload}->>'runId' = ${String(id)}`,
        eq(aiTasksTable.agentKey, "cards_agent"),
        inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES]),
      ));
    if (activeTasks.length) throw new HttpError(409, "لا يمكن التراجع أثناء وجود مهام مفتوحة لهذا التشغيل.");
    const changes = await db.select().from(cardAgentRunChangesTable)
      .where(eq(cardAgentRunChangesTable.runId, id))
      .orderBy(desc(cardAgentRunChangesTable.changedAt), desc(cardAgentRunChangesTable.id));
    if (!changes.length) throw new HttpError(404, "لا توجد تغييرات لهذا التشغيل.");
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cards_agent'))`);
      const [lockedRun] = await tx.select().from(cardAgentRunsTable)
        .where(eq(cardAgentRunsTable.id, id)).for("update");
      if (!lockedRun || lockedRun.status === "running") {
        throw new HttpError(409, "لا يمكن التراجع أثناء تشغيل الوكيل.");
      }
      const [otherRun] = await tx.select({ id: cardAgentRunsTable.id })
        .from(cardAgentRunsTable)
        .where(and(
          sql`${cardAgentRunsTable.id} <> ${id}`,
          or(eq(cardAgentRunsTable.status, "running"), sql`${cardAgentRunsTable.lockKey} is not null`),
        )).limit(1);
      if (otherRun) throw new HttpError(409, "يوجد تشغيل آخر لوكيل البطاقات أو قفل نشط؛ أعد المحاولة بعد انتهائه.");
      const openInRun = await tx.select({ id: aiTasksTable.id }).from(aiTasksTable)
        .where(and(
          sql`${aiTasksTable.payload}->>'runId' = ${String(id)}`,
          eq(aiTasksTable.agentKey, "cards_agent"),
          inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES]),
        ));
      if (openInRun.length) throw new HttpError(409, "لا يمكن التراجع أثناء وجود مهام مفتوحة لهذا التشغيل.");
      for (const change of changes) {
        const table = change.entityType === "card" ? creditCardsTable : banksTable;
        if (!change.beforeData) {
          const after = normalizeRollbackRecord(change.afterData);
          const guards = [eq(table.id, change.entityId)];
          for (const field of Object.keys(after)) {
            if (field === "id" || field === "createdAt" || field === "updatedAt") continue;
            if (Object.prototype.hasOwnProperty.call(after, field)) {
              guards.push((after[field] === null
                ? isNull(table[field as keyof typeof table] as never)
                : eq(table[field as keyof typeof table] as never, after[field])) as never);
            }
          }
          const removed = await tx.update(table)
            .set({ archivedAt: new Date(), updatedAt: new Date() })
            .where(and(...guards))
            .returning({ id: table.id });
          if (!removed.length) throw new HttpError(409, "تغير السجل بعد التشغيل، وأُوقف التراجع لتجنب أرشفة تعديل حديث.");
        } else {
          const before = normalizeRollbackRecord(change.beforeData);
          const after = normalizeRollbackRecord(change.afterData);
          const patch: Record<string, unknown> = {};
          for (const field of change.changedFields) {
            if (["id", "createdAt", "updatedAt", "offerCardIds"].includes(field)) continue;
            if (Object.prototype.hasOwnProperty.call(before, field)) patch[field] = before[field];
          }
          if (Object.keys(patch).length) {
            const guards = [eq(table.id, change.entityId)];
            for (const field of change.changedFields) {
              if (["id", "createdAt", "updatedAt"].includes(field)) continue;
                if (Object.prototype.hasOwnProperty.call(after, field)) guards.push((after[field] === null
                  ? isNull(table[field as keyof typeof table] as never)
                  : eq(table[field as keyof typeof table] as never, after[field])) as never);
            }
            const result = await tx.update(table).set({ ...patch, updatedAt: new Date() }).where(and(...guards)).returning({ id: table.id });
            if (!result.length) throw new HttpError(409, "تغير السجل بعد التشغيل، وأُوقف التراجع لتجنب الكتابة فوق تعديل حديث.");
          }
        }
      }
      await tx.update(cardAgentRunsTable).set({ status: "rolled_back", rolledBackAt: new Date(), lockKey: null, finishedAt: new Date() }).where(eq(cardAgentRunsTable.id, id));
    });
    await audit(req, { action: "cards_agent.rollback", messageAr: `تراجع المشرف عن تشغيل وكيل البطاقات #${id}.`, data: { runId: id } });
    res.json({ runId: id, status: "rolled_back" });
  });

  router.post("/admin/ai-team/offers_agent/runs/:id/rollback", async (req, res): Promise<void> => {
    const id = paramInt(req, "id");
    await rollbackOfferAgentRun(id);
    await audit(req, { action: "offers_agent.rollback", messageAr: `تراجع المشرف عن تشغيل وكيل العروض #${id}.`, data: { runId: id } });
    res.json({ runId: id, status: "rolled_back" });
  });

  router.post("/admin/ai-team/investment_agent/runs/:id/rollback", async (req, res): Promise<void> => {
    const id = paramInt(req, "id");
    const [run] = await db.select().from(investmentAgentRunsTable)
      .where(eq(investmentAgentRunsTable.id, id)).limit(1);
    if (!run) throw notFound("تشغيل وكيل الاستثمار");
    if (run.status === "rolled_back") throw new HttpError(409, "تم التراجع عن هذا التشغيل مسبقاً.");
    if (!["completed", "completed_with_errors"].includes(run.status)) {
      throw new HttpError(409, "حالة التشغيل لا تسمح بالتراجع الآمن.");
    }
    const changes = await db.select().from(investmentAgentRunChangesTable)
      .where(eq(investmentAgentRunChangesTable.runId, id))
      .orderBy(desc(investmentAgentRunChangesTable.changedAt), desc(investmentAgentRunChangesTable.id));
    if (!changes.length) throw new HttpError(404, "لا توجد تغييرات لهذا التشغيل.");

    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('investment_agent'))`);
      const [locked] = await tx.select().from(investmentAgentRunsTable)
        .where(eq(investmentAgentRunsTable.id, id)).for("update");
      if (!locked || !["completed", "completed_with_errors"].includes(locked.status)) {
        throw new HttpError(409, "تغيرت حالة التشغيل ولم يعد التراجع آمناً.");
      }
      const [other] = await tx.select({ id: investmentAgentRunsTable.id })
        .from(investmentAgentRunsTable)
        .where(and(
          sql`${investmentAgentRunsTable.id} <> ${id}`,
          or(eq(investmentAgentRunsTable.status, "running"), sql`${investmentAgentRunsTable.lockKey} is not null`),
        )).limit(1);
      if (other) throw new HttpError(409, "يوجد تشغيل آخر لوكيل الاستثمار أو قفل نشط.");
      const openTasks = await tx.select({ id: aiTasksTable.id }).from(aiTasksTable).where(and(
        eq(aiTasksTable.agentKey, "investment_agent"),
        sql`${aiTasksTable.payload}->>'runId' = ${String(id)}`,
        inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES]),
      ));
      if (openTasks.length) throw new HttpError(409, "لا يمكن التراجع أثناء وجود مهام مفتوحة لهذا التشغيل.");

      for (const change of changes) {
        const table = change.entityType === "product" ? investmentProductsTable : investmentPlatformsTable;
        const after = normalizeRollbackRecord(change.afterData);
        if (!change.beforeData) {
          const guards = [eq(table.id, change.entityId)];
          for (const field of Object.keys(after)) {
            if (["id", "createdAt", "updatedAt"].includes(field)) continue;
            guards.push((after[field] === null
              ? isNull(table[field as keyof typeof table] as never)
              : eq(table[field as keyof typeof table] as never, after[field])) as never);
          }
          const archived = await tx.update(table)
            .set({ archivedAt: new Date(), updatedAt: new Date() })
            .where(and(...guards)).returning({ id: table.id });
          if (!archived.length) {
            throw new HttpError(409, "تغير سجل استثماري أُنشئ في التشغيل؛ أُوقف التراجع لتجنب أرشفة تعديل أحدث.");
          }
          continue;
        }
        const before = normalizeRollbackRecord(change.beforeData);
        const patch: Record<string, unknown> = {};
        const guards = [eq(table.id, change.entityId)];
        for (const field of change.changedFields) {
          if (["id", "createdAt", "updatedAt"].includes(field)) continue;
          if (Object.prototype.hasOwnProperty.call(before, field)) patch[field] = before[field];
          if (Object.prototype.hasOwnProperty.call(after, field)) {
            guards.push((after[field] === null
              ? isNull(table[field as keyof typeof table] as never)
              : eq(table[field as keyof typeof table] as never, after[field])) as never);
          }
        }
        if (Object.keys(patch).length) {
          const restored = await tx.update(table).set({ ...patch, updatedAt: new Date() })
            .where(and(...guards)).returning({ id: table.id });
          if (!restored.length) {
            throw new HttpError(409, "تغير سجل استثماري بعد التشغيل؛ أُوقف التراجع لتجنب الكتابة فوق تعديل أحدث.");
          }
        }
      }
      await tx.update(investmentAgentRunsTable).set({
        status: "rolled_back", lockKey: null, rolledBackAt: new Date(), finishedAt: new Date(),
      }).where(eq(investmentAgentRunsTable.id, id));
    });
    await audit(req, {
      action: "investment_agent.rollback",
      messageAr: `تراجع المشرف عن تشغيل وكيل الاستثمار #${id}.`,
      data: { runId: id },
    });
    res.json({ runId: id, status: "rolled_back" });
  });

  router.post("/admin/ai-team/:key/pause", async (req, res): Promise<void> => {
    const key = agentKey(req);
    await ensureAgentRows();
    const [row] = await db
      .update(aiAgentsTable)
      .set({ status: "paused", nextRunAt: null, updatedAt: new Date() })
      .where(eq(aiAgentsTable.key, key))
      .returning();
    if (!row) throw notFound("موظف الذكاء الاصطناعي");
    const messageAr = `أوقف المشرف ${agentName(key)} مؤقتاً.`;
    await Promise.all([
      logAgent({ agentKey: key, kind: "paused", messageAr }),
      audit(req, { action: "agent.pause", messageAr, data: { agentKey: key } }),
    ]);
    res.json(PauseAiAgentResponse.parse(await oneAgentSummary(key)));
  });

  router.post("/admin/ai-team/:key/resume", async (req, res): Promise<void> => {
    const key = agentKey(req);
    await ensureAgentRows();
    const [existing] = await db
      .select()
      .from(aiAgentsTable)
      .where(eq(aiAgentsTable.key, key))
      .limit(1);
    if (!existing) throw notFound("موظف الذكاء الاصطناعي");
    const [row] = await db
      .update(aiAgentsTable)
      .set({
        status: "active",
        consecutiveErrors: 0,
        lastErrorAr: null,
        nextRunAt: existing.scheduleEnabled
          ? computeNextRun(existing.scheduleKind)
          : null,
        updatedAt: new Date(),
      })
      .where(eq(aiAgentsTable.key, key))
      .returning();
    if (!row) throw notFound("موظف الذكاء الاصطناعي");
    const messageAr = `استأنف المشرف عمل ${agentName(key)}.`;
    await Promise.all([
      logAgent({ agentKey: key, kind: "resumed", messageAr }),
      audit(req, {
        action: "agent.resume",
        messageAr,
        data: { agentKey: key },
      }),
    ]);
    res.json(ResumeAiAgentResponse.parse(await oneAgentSummary(key)));
  });

  router.get("/admin/ai-tasks", async (req, res): Promise<void> => {
    const query = ListAiTasksQueryParams.parse(cleanQuery(req.query));
    const conditions = [
      query.agentKey ? eq(aiTasksTable.agentKey, query.agentKey) : undefined,
      query.status ? eq(aiTasksTable.status, query.status) : undefined,
      query.type ? eq(aiTasksTable.type, query.type) : undefined,
      query.entityType
        ? eq(aiTasksTable.entityType, query.entityType)
        : undefined,
      query.entityId !== undefined
        ? eq(aiTasksTable.entityId, query.entityId)
        : undefined,
      query.open
        ? inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES])
        : undefined,
      query.q
        ? or(
            ilike(aiTasksTable.titleAr, `%${query.q}%`),
            ilike(aiTasksTable.entityNameAr, `%${query.q}%`),
          )
        : undefined,
    ].filter(Boolean);
    const where = conditions.length ? and(...conditions) : undefined;
    const [items, countRows] = await Promise.all([
      db
        .select()
        .from(aiTasksTable)
        .where(where)
        .orderBy(desc(aiTasksTable.priority), desc(aiTasksTable.createdAt))
        .limit(query.limit)
        .offset(query.offset),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(aiTasksTable)
        .where(where),
    ]);
    res.json(
      ListAiTasksResponse.parse({
        items: items.map(serializeTask),
        total: countRows[0]?.n ?? 0,
      }),
    );
  });

  router.post("/admin/ai-tasks", async (req, res): Promise<void> => {
    const body = CreateAiTaskBody.parse(req.body);
    const user = currentUser(req);
    let entityNameAr: string | null = null;
    if (body.entityType && body.entityId != null) {
      const entity = await loadEntity(body.entityType, body.entityId);
      if (!entity) throw notFound("السجل");
      entityNameAr = entityDisplayName(body.entityType, entity);
    }
    const result = await createTask({
      agentKey: body.agentKey,
      originAgentKey: body.agentKey,
      type: body.type,
      entityType: body.entityType,
      entityId: body.entityId,
      entityNameAr,
      titleAr: body.titleAr ?? undefined,
      descriptionAr: body.descriptionAr ?? undefined,
      createdByUserId: user.id,
    });
    if (!result.created) {
      throw new HttpError(
        409,
        `توجد مهمة مفتوحة بالفعل لهذا السجل (#${result.existing.id})`,
      );
    }
    kick();
    await audit(req, {
      action: "task.create",
      messageAr: `أنشأ المشرف المهمة «${result.task.titleAr}» لـ${agentName(body.agentKey)}.`,
      entityType: body.entityType,
      entityId: body.entityId,
      data: { taskId: result.task.id, agentKey: body.agentKey },
    });
    await logAgent({
      agentKey: body.agentKey,
      kind: "info",
      taskId: result.task.id,
      entityType: result.task.entityType,
      entityId: result.task.entityId,
      messageAr: `أنشأ المشرف المهمة «${result.task.titleAr}».`,
    });
    res
      .status(201)
      .json(CreateAiTaskResponse.parse(serializeTask(result.task)));
  });

  router.get("/admin/ai-tasks/:id", async (req, res): Promise<void> => {
    const id = paramInt(req, "id");
    const [task] = await db
      .select()
      .from(aiTasksTable)
      .where(eq(aiTasksTable.id, id))
      .limit(1);
    if (!task) throw notFound("المهمة");
    const [logs, changes, children, parent] = await Promise.all([
      db
        .select()
        .from(aiTaskLogsTable)
        .where(eq(aiTaskLogsTable.taskId, id))
        .orderBy(asc(aiTaskLogsTable.createdAt)),
      db
        .select()
        .from(changeRequestsTable)
        .where(eq(changeRequestsTable.taskId, id))
        .orderBy(desc(changeRequestsTable.createdAt)),
      db
        .select()
        .from(aiTasksTable)
        .where(eq(aiTasksTable.parentTaskId, id))
        .orderBy(desc(aiTasksTable.createdAt)),
      task.parentTaskId
        ? db
            .select()
            .from(aiTasksTable)
            .where(eq(aiTasksTable.id, task.parentTaskId))
            .limit(1)
        : Promise.resolve([]),
    ]);
    res.json(
      GetAiTaskResponse.parse({
        task: serializeTask(task),
        logs: logs.map(serializeTaskLog),
        changeRequests: changes.map(serializeChangeRequest),
        children: children.map(serializeTask),
        parent: parent[0] ? serializeTask(parent[0]) : null,
      }),
    );
  });

  router.post("/admin/ai-tasks/:id/retry", async (req, res): Promise<void> => {
    const id = paramInt(req, "id");
    const [task] = await db
      .select()
      .from(aiTasksTable)
      .where(eq(aiTasksTable.id, id))
      .limit(1);
    if (!task) throw notFound("المهمة");
    if ((task.cardRunCountedAt || task.offerRunCountedAt) && task.payload.runId) {
      throw new HttpError(409, "احتُسبت هذه المهمة ضمن تشغيل سابق ولا يمكن إعادة تشغيلها؛ أنشئ تشغيلًا جديدًا.");
    }
    if (
      !RETRYABLE_STATUSES.includes(
        task.status as (typeof RETRYABLE_STATUSES)[number],
      )
    ) {
      throw new HttpError(409, "لا يمكن إعادة تشغيل المهمة من حالتها الحالية.");
    }
    const [updated] = await db
      .update(aiTasksTable)
      .set({
        status: "new",
        errorAr: null,
        lockedAt: null,
        lockedBy: null,
        finishedAt: null,
        maxAttempts: Math.max(task.maxAttempts, task.attempts + 3),
        updatedAt: new Date(),
      })
      .where(eq(aiTasksTable.id, id))
      .returning();
    await Promise.all([
      logTask(id, "info", "أعاد المشرف تشغيل المهمة."),
      logAgent({
        agentKey: task.agentKey,
        kind: "info",
        taskId: id,
        entityType: task.entityType,
        entityId: task.entityId,
        messageAr: `أعاد المشرف تشغيل المهمة «${task.titleAr}».`,
      }),
      audit(req, {
        action: "task.retry",
        messageAr: `أعاد المشرف تشغيل المهمة «${task.titleAr}».`,
        entityType: task.entityType,
        entityId: task.entityId,
        data: { taskId: id },
      }),
    ]);
    kick();
    res.json(RetryAiTaskResponse.parse(serializeTask(updated!)));
  });

  router.post("/admin/ai-tasks/:id/cancel", async (req, res): Promise<void> => {
    const id = paramInt(req, "id");
    const [task] = await db
      .select()
      .from(aiTasksTable)
      .where(eq(aiTasksTable.id, id))
      .limit(1);
    if (!task) throw notFound("المهمة");
    if (!OPEN_TASK_STATUSES.includes(task.status)) {
      throw new HttpError(409, "لا يمكن إلغاء مهمة منتهية.");
    }
    if (task.lockedAt || RUNNING_STATUSES.includes(task.status as (typeof RUNNING_STATUSES)[number])) {
      throw new HttpError(409, "لا يمكن إلغاء مهمة قيد التنفيذ أو مقفلة؛ انتظر انتهاء العامل.");
    }
    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx.update(aiTasksTable).set({
        status: "archived",
        finishedAt: now,
        resultSummaryAr: "أُلغيت يدوياً من المشرف",
        lockedAt: null,
        lockedBy: null,
        updatedAt: now,
      }).where(and(
        eq(aiTasksTable.id, id),
        inArray(aiTasksTable.status, [...OPEN_TASK_STATUSES]),
        isNull(aiTasksTable.lockedAt),
        isNull(aiTasksTable.lockedBy),
      ))
        .returning();
      if (!row) throw new HttpError(409, "تغيرت حالة المهمة قبل إلغائها.");
      if (row.agentKey === "cards_agent" && row.payload.runId) {
        await countCardRunTaskTx(tx, row.id, Number(row.payload.runId), "skipped", ["أُلغيت المهمة يدوياً."]);
      } else if (row.agentKey === "offers_agent" && row.payload.runId) {
        await terminalizeOfferTaskTx(tx, {
          taskId: row.id, runId: Number(row.payload.runId), status: "archived",
          outcome: { skipped: 1 }, result: { cancelled: true },
        });
      }
      return row;
    });
    const messageAr = `ألغى المشرف المهمة «${task.titleAr}».`;
    await Promise.all([
      logTask(id, "info", "أُلغيت المهمة يدوياً من المشرف."),
      logAgent({
        agentKey: task.agentKey,
        kind: "info",
        taskId: id,
        entityType: task.entityType,
        entityId: task.entityId,
        messageAr,
      }),
      audit(req, {
        action: "task.cancel",
        messageAr,
        entityType: task.entityType,
        entityId: task.entityId,
        data: { taskId: id },
      }),
    ]);
    res.json(CancelAiTaskResponse.parse(serializeTask(updated)));
  });

  router.get("/admin/change-requests", async (req, res): Promise<void> => {
    const query = ListChangeRequestsQueryParams.parse(cleanQuery(req.query));
    const conditions = [
      query.status ? eq(changeRequestsTable.status, query.status) : undefined,
      query.verificationStatus
        ? eq(changeRequestsTable.verificationStatus, query.verificationStatus)
        : undefined,
      query.entityType
        ? eq(changeRequestsTable.entityType, query.entityType)
        : undefined,
      query.entityId !== undefined
        ? eq(changeRequestsTable.entityId, query.entityId)
        : undefined,
      query.agentKey
        ? eq(changeRequestsTable.agentKey, query.agentKey)
        : undefined,
      query.isMajor !== undefined
        ? eq(changeRequestsTable.isMajor, query.isMajor)
        : undefined,
      query.q
        ? or(
            ilike(changeRequestsTable.titleAr, `%${query.q}%`),
            ilike(changeRequestsTable.entityNameAr, `%${query.q}%`),
            ilike(changeRequestsTable.summaryAr, `%${query.q}%`),
          )
        : undefined,
    ].filter(Boolean);
    const where = conditions.length ? and(...conditions) : undefined;
    const [items, countRows] = await Promise.all([
      db
        .select()
        .from(changeRequestsTable)
        .where(where)
        .orderBy(desc(changeRequestsTable.detectedAt))
        .limit(query.limit)
        .offset(query.offset),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(changeRequestsTable)
        .where(where),
    ]);
    res.json(
      ListChangeRequestsResponse.parse({
        items: items.map(serializeChangeRequest),
        total: countRows[0]?.n ?? 0,
      }),
    );
  });

  router.get("/admin/change-requests/:id", async (req, res): Promise<void> => {
    const id = paramInt(req, "id");
    const [change] = await db
      .select()
      .from(changeRequestsTable)
      .where(eq(changeRequestsTable.id, id))
      .limit(1);
    if (!change) throw notFound("طلب التغيير");
    const [verification, task, source, history] = await Promise.all([
      db
        .select()
        .from(verificationRecordsTable)
        .where(eq(verificationRecordsTable.changeRequestId, id))
        .orderBy(desc(verificationRecordsTable.createdAt)),
      change.taskId
        ? db
            .select()
            .from(aiTasksTable)
            .where(eq(aiTasksTable.id, change.taskId))
            .limit(1)
        : Promise.resolve([]),
      change.sourceId
        ? db
            .select()
            .from(sourcesTable)
            .where(eq(sourcesTable.id, change.sourceId))
            .limit(1)
        : Promise.resolve([]),
      change.entityId != null
        ? db
            .select()
            .from(fieldHistoryTable)
            .where(
              and(
                eq(fieldHistoryTable.entityType, change.entityType),
                eq(fieldHistoryTable.entityId, change.entityId),
              ),
            )
            .orderBy(desc(fieldHistoryTable.changedAt))
            .limit(20)
        : Promise.resolve([]),
    ]);
    res.json(
      GetChangeRequestResponse.parse({
        changeRequest: serializeChangeRequest(change),
        verificationRecords: verification.map(serializeVerificationRecord),
        task: task[0] ? serializeTask(task[0]) : null,
        source: source[0]
          ? serializeSource(source[0], change.entityNameAr)
          : null,
        history: history.map(serializeFieldHistory),
      }),
    );
  });

  router.post(
    "/admin/change-requests/:id/approve",
    async (req, res): Promise<void> => {
      const id = paramInt(req, "id");
      const body = ApproveChangeRequestBody.parse(req.body ?? {});
      const user = currentUser(req);
      let change;
      try {
        change = await applyChangeRequest(id, {
          userId: user.id,
          note: body.note,
          overrideData: body.proposedData,
        });
      } catch (err) {
        mapChangeRequestError(err);
      }
      const fields = change!.fieldDiffs.map((diff) => diff.labelAr).join("، ");
      const messageAr = `اعتمد المشرف تغيير ${fields || change!.titleAr} لـ«${change!.entityNameAr}».`;
      await Promise.all([
        change!.agentKey
          ? logAgent({
              agentKey: change!.agentKey,
              kind: "approved",
              taskId: change!.taskId,
              entityType: change!.entityType,
              entityId: change!.entityId,
              messageAr,
              data: { changeRequestId: change!.id },
            })
          : Promise.resolve(),
        audit(req, {
          action: "change_request.approve",
          messageAr,
          entityType: change!.entityType,
          entityId: change!.entityId,
          data: { changeRequestId: change!.id, fields },
        }),
      ]);
      kick();
      res.json(
        ApproveChangeRequestResponse.parse(serializeChangeRequest(change!)),
      );
    },
  );

  router.post(
    "/admin/change-requests/:id/reject",
    async (req, res): Promise<void> => {
      const id = paramInt(req, "id");
      const body = RejectChangeRequestBody.parse(req.body ?? {});
      const user = currentUser(req);
      let change;
      try {
        change = await rejectChange(id, { userId: user.id, note: body.note });
      } catch (err) {
        mapChangeRequestError(err);
      }
      const messageAr = `رفض المشرف طلب التغيير «${change!.titleAr}» لـ«${change!.entityNameAr}».`;
      await Promise.all([
        change!.agentKey
          ? logAgent({
              agentKey: change!.agentKey,
              kind: "rejected",
              taskId: change!.taskId,
              entityType: change!.entityType,
              entityId: change!.entityId,
              messageAr,
              data: { changeRequestId: change!.id },
            })
          : Promise.resolve(),
        audit(req, {
          action: "change_request.reject",
          messageAr,
          entityType: change!.entityType,
          entityId: change!.entityId,
          data: { changeRequestId: change!.id },
        }),
      ]);
      res.json(
        RejectChangeRequestResponse.parse(serializeChangeRequest(change!)),
      );
    },
  );
}

const router: IRouter = Router();
router.use("/admin", requireAdmin);
registerAdminAiRoutes(router);

export default router;
