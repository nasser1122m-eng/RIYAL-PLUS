import { and, eq, isNull, or, sql } from "drizzle-orm";
import {
  aiTasksTable,
  cardAgentRunsTable,
  creditCardsTable,
  sourcesTable,
  db,
  type CardRunMode,
} from "@workspace/db";
import { researchAgent } from "./shared";
import type { AgentModule, PlanInput, PlanResult } from "../types";
import { createTaskTx, logAgent, reconcileStaleRuns } from "../tasks";

function cardRunOverlapError(): Error {
  const error = new Error("يوجد تشغيل لوكيل البطاقات حالياً.");
  error.name = "CardsAgentOverlap";
  return error;
}

function isCardRunOverlapError(error: unknown): boolean {
  return error instanceof Error && (
    error.name === "CardsAgentOverlap" ||
    (error as Error & { code?: string; constraint?: string }).code === "23505" &&
      String((error as Error & { constraint?: string }).constraint ?? "").includes("card_agent_runs_lock")
  );
}

const base = researchAgent("cards_agent", "card");
const bankDiscoveryBase = researchAgent("cards_agent", "bank");
export const normalizeCardAgentIdentity = (value: string): string =>
  value.toLocaleLowerCase("ar").replace(/[\u064B-\u065F]/g, "").replace(/[\s_\-–—]+/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي");

export const changedCardFields = (
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): string[] => Object.keys(after).filter((key) =>
  !["id", "createdAt", "updatedAt"].includes(key) &&
  JSON.stringify(before[key]) !== JSON.stringify(after[key]),
);

export const canRollbackCardRun = (status: string): boolean =>
  status === "completed" || status === "completed_with_errors";
export { persistOfficialCardImage } from "./card-images";

/**
 * Cards are the only agent allowed to publish verified changes automatically.
 * Planning creates ordinary research tasks, so retries and leases remain owned
 * by the shared worker.
 */
export const cardsAgent: AgentModule = {
  key: "cards_agent",
  async plan(input: PlanInput): Promise<PlanResult> {
    const mode: CardRunMode = input.scope?.mode ?? "update_all";
    const lockKey = "cards_agent";
    let run;
    let taskIds: number[] = [];
    // A previous run that died without accounting must not block this click.
    await reconcileStaleRuns();
    try {
      ({ run, taskIds } = await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cards_agent'))`);
        const [busyRun] = await tx.select({ id: cardAgentRunsTable.id })
          .from(cardAgentRunsTable)
          .where(or(eq(cardAgentRunsTable.status, "running"), sql`${cardAgentRunsTable.lockKey} is not null`))
          .limit(1);
        if (busyRun) throw cardRunOverlapError();
        const [createdRun] = await tx.insert(cardAgentRunsTable).values({
          mode, lockKey, createdByUserId: input.userId ?? null,
        }).returning();
        if (!createdRun) throw new Error("تعذر إنشاء تشغيل وكيل البطاقات.");
        const created: number[] = [];
        if (mode === "update_all") {
          const cards = await tx.select().from(creditCardsTable).where(isNull(creditCardsTable.archivedAt));
          for (const card of cards) {
            const task = await createTaskTx(tx, {
              agentKey: "cards_agent", originAgentKey: "cards_agent",
              type: "research_entity", entityType: "card", entityId: card.id,
              entityNameAr: card.nameAr, titleAr: `تحديث مباشر لبيانات ${card.nameAr}`,
              payload: { directApply: true, runId: createdRun.id, mode },
              createdByUserId: input.userId, allowDuplicate: true,
            });
            created.push(task.id);
          }
        } else {
          const sources = await tx.select().from(sourcesTable).where(and(
            eq(sourcesTable.isListing, true), eq(sourcesTable.isActive, true),
            or(eq(sourcesTable.entityType, "bank"), isNull(sourcesTable.entityType)),
            or(eq(sourcesTable.sourceType, "official_website"), eq(sourcesTable.sourceType, "official_terms"), eq(sourcesTable.sourceType, "regulator")),
          ));
          for (const source of sources) {
            const task = await createTaskTx(tx, {
              agentKey: "cards_agent", originAgentKey: "cards_agent",
              type: "discover_entities",
              entityType: source.entityType === "bank" ? "card" : "bank",
              entityId: source.entityId ?? undefined, entityNameAr: source.nameAr,
              titleAr: `اكتشاف بطاقات ${source.nameAr}`,
              payload: { directApply: true, runId: createdRun.id, mode, sourceId: source.id, discoverBanks: source.entityType !== "bank" },
              createdByUserId: input.userId, allowDuplicate: true,
            });
            created.push(task.id);
          }
        }
        const [updatedRun] = await tx.update(cardAgentRunsTable)
          .set({ total: created.length })
          .where(eq(cardAgentRunsTable.id, createdRun.id)).returning();
        if (!updatedRun) throw new Error("تعذر تثبيت إجمالي التشغيل.");
        return { run: updatedRun, taskIds: created };
      }));
    } catch (error) {
      if (!isCardRunOverlapError(error)) {
        await logAgent({
          agentKey: "cards_agent", kind: "error",
          messageAr: `فشل تخطيط تشغيل وكيل البطاقات: ${error instanceof Error ? error.message : String(error)}`,
        });
        throw error;
      }
      return {
        createdTasks: 0,
        summaryAr: "يوجد تشغيل لوكيل البطاقات حالياً. انتظر اكتماله قبل بدء تشغيل آخر.",
        details: { mode, overlapping: true },
      };
    }
    await logAgent({
      agentKey: "cards_agent", kind: "run_started",
      messageAr: `بدأ تشغيل وكيل البطاقات بنمط ${mode === "add_new" ? "إضافة الجديد" : "تحديث الكل"}.`,
      data: { runId: run!.id, mode, total: run!.total },
    });
    if (!taskIds.length) {
      await db.update(cardAgentRunsTable).set({
        status: "completed", lockKey: null, finishedAt: new Date(),
      }).where(eq(cardAgentRunsTable.id, run!.id));
    }
    return {
      createdTasks: taskIds.length,
      summaryAr: `بدأ تشغيل ${mode === "add_new" ? "إضافة الجديد" : "تحديث الكل"}، وأُنشئت ${taskIds.length} مهام قابلة للاستئناف.`,
      details: { runId: run!.id, mode, taskIds },
    };
  },
  handleTask: (ctx) => (ctx.task.payload.discoverBanks === true
    ? bankDiscoveryBase.handleTask({
        ...ctx,
        config: { ...ctx.config, model: "gpt-6-astra" },
      })
    : base.handleTask({
        ...ctx,
        config: { ...ctx.config, model: "gpt-6-astra" },
      })),
};