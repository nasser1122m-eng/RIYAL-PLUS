import { and, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import {
  db,
  aiTasksTable,
  changeRequestsTable,
  creditCardsTable,
  offersTable,
  investmentPlatformsTable,
  investmentProductsTable,
  sourcesTable,
  type AgentKey,
  type EntityType,
} from "@workspace/db";
import type { AgentModule } from "../types";
import {
  createTask,
  isTransientError,
  logAgent,
  logTask,
  releaseStuckTasks,
  transition,
} from "../tasks";
import { entityDisplayName } from "../entities";

const targets: Array<{
  type: EntityType;
  agent: AgentKey;
  table:
    | typeof creditCardsTable
    | typeof offersTable
    | typeof investmentPlatformsTable
    | typeof investmentProductsTable;
}> = [
  { type: "card", agent: "cards_agent", table: creditCardsTable },
  { type: "offer", agent: "offers_agent", table: offersTable },
  {
    type: "platform",
    agent: "investment_agent",
    table: investmentPlatformsTable,
  },
  {
    type: "product",
    agent: "investment_agent",
    table: investmentProductsTable,
  },
];

export const managerAgent: AgentModule = {
  key: "manager_agent",
  plan: async (input) => {
    const result = await createTask({
      agentKey: "manager_agent",
      type: "orchestrate",
      titleAr: "تنسيق مهام الفريق",
      descriptionAr: input.scope?.noteAr ?? "",
      createdByUserId: input.userId,
    });
    const taskIds = result.created ? [result.task.id] : [];
    return {
      createdTasks: taskIds.length,
      summaryAr: result.created
        ? "أُنشئت مهمة تنسيق للفريق."
        : "توجد مهمة تنسيق مفتوحة بالفعل.",
      details: { taskIds },
    };
  },
  handleTask: async (ctx) => {
    await ctx.log("بدأ المدير فحص المهام والسجلات القديمة.");
    const released = await releaseStuckTasks();
    let researchCreated = 0;
    const stale = new Date(
      Date.now() - (ctx.config.staleAfterDays ?? 30) * 86_400_000,
    );
    for (const target of targets) {
      const rows = await db
        .select()
        .from(target.table)
        .where(
          and(
            isNull(target.table.archivedAt),
            or(
              isNull(target.table.updatedAt),
              lt(target.table.updatedAt, stale),
            ),
          ),
        )
        .limit(ctx.config.batchSize ?? 5);
      for (const raw of rows) {
        const row = raw as unknown as Record<string, unknown> & { id: number };
        const [source] = await db
          .select({ id: sourcesTable.id })
          .from(sourcesTable)
          .where(
            and(
              eq(sourcesTable.entityType, target.type),
              eq(sourcesTable.entityId, row.id),
              eq(sourcesTable.isActive, true),
            ),
          )
          .limit(1);
        if (!source && !row.sourceUrl && !row.termsUrl) continue;
        const name = entityDisplayName(target.type, row);
        const result = await createTask({
          agentKey: target.agent,
          originAgentKey: "manager_agent",
          type: "research_entity",
          entityType: target.type,
          entityId: row.id,
          entityNameAr: name,
          titleAr: `مراجعة بيانات ${name}`,
          descriptionAr: "أنشأ المدير المهمة لأن بيانات السجل لم تُحدّث مؤخراً.",
        });
        if (result.created) researchCreated++;
      }
    }
    let verifyCreated = 0;
    const pending = await db
      .select()
      .from(changeRequestsTable)
      .where(
        and(
          eq(changeRequestsTable.status, "pending"),
          eq(changeRequestsTable.verificationStatus, "unverified"),
        ),
      );
    for (const cr of pending) {
      const [open] = await db
        .select({ id: aiTasksTable.id })
        .from(aiTasksTable)
        .where(
          and(
            eq(aiTasksTable.type, "verify_change_request"),
            inArray(aiTasksTable.status, [
              "new",
              "ready_for_verification",
              "verifying",
            ]),
            sql`${aiTasksTable.payload}->>'changeRequestId' = ${String(cr.id)}`,
          ),
        )
        .limit(1);
      if (open) continue;
      const result = await createTask({
        agentKey: "verification_agent",
        originAgentKey: "manager_agent",
        type: "verify_change_request",
        entityType: cr.entityType,
        entityId: cr.entityId,
        entityNameAr: cr.entityNameAr,
        parentTaskId: cr.taskId,
        payload: { changeRequestId: cr.id },
        titleAr: `التحقق من طلب التغيير #${cr.id}`,
        allowDuplicate: true,
      });
      if (result.created) verifyCreated++;
    }
    let retried = 0;
    const errors = await db
      .select()
      .from(aiTasksTable)
      .where(eq(aiTasksTable.status, "error"));
    for (const task of errors) {
      const managerRetries = Number(task.payload.managerRetries ?? 0);
      if (managerRetries >= 1 || !isTransientError(task.errorAr ?? ""))
        continue;
      await db
        .update(aiTasksTable)
        .set({
          status: "new",
          attempts: 0,
          errorAr: null,
          payload: { ...task.payload, managerRetries: managerRetries + 1 },
          finishedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(aiTasksTable.id, task.id));
      await logTask(
        task.id,
        "info",
        "أعاد المدير المهمة للمحاولة مرة واحدة بعد التأكد من أن الخطأ مؤقت.",
      );
      retried++;
    }
    const statusRows = await db
      .select({ status: aiTasksTable.status, count: sql<number>`count(*)` })
      .from(aiTasksTable)
      .where(
        inArray(aiTasksTable.status, [
          "conflict",
          "needs_human_review",
          "ready_for_approval",
        ]),
      )
      .groupBy(aiTasksTable.status);
    const counts = Object.fromEntries(
      statusRows.map((r) => [r.status, Number(r.count)]),
    );
    const approvals = await db
      .select({ count: sql<number>`count(*)` })
      .from(changeRequestsTable)
      .where(eq(changeRequestsTable.status, "pending"));
    const summary = `ملخص المدير: أنشأ ${researchCreated} مهام مراجعة و${verifyCreated} مهام تحقق، وأعاد محاولة ${retried} مهام، ولديك ${Number(approvals[0]?.count ?? 0)} طلبات تغيير بانتظار موافقتك و${counts.conflict ?? 0} مهام متعارضة.`;
    await logAgent({
      agentKey: "manager_agent",
      kind: "info",
      taskId: ctx.task.id,
      messageAr: summary,
    });
    await transition(ctx.task.id, "published", {
      noteAr: summary,
      resultSummaryAr: summary,
      result: {
        releasedLocks: released,
        researchCreated,
        verifyCreated,
        retried,
        conflicts: counts.conflict ?? 0,
        needsHumanReview: counts.needs_human_review ?? 0,
        readyForApproval: counts.ready_for_approval ?? 0,
      },
    });
  },
};
