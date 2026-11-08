import { and, asc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  creditCardsTable,
  offersTable,
  companiesTable,
  investmentPlatformsTable,
  banksTable,
  cardBenefitsTable,
  fieldHistoryTable,
  type EntityType,
} from "@workspace/db";
import type { AgentModule, PlanInput } from "../types";
import { CONTENT_FIELDS, MAJOR_FIELDS, RESEARCHABLE_FIELDS } from "../registry";
import { createTask, logAgent, transition } from "../tasks";
import { entityDisplayName, loadEntity } from "../entities";
import {
  numbersInRecord,
  structuredCompletion,
  unsupportedNumbers,
} from "../llm";
import { proposeChange } from "../change-requests";

const ContentOutput = z.object({
  summaryAr: z.string(),
  prosAr: z.array(z.string()).min(1).max(5),
  consAr: z.array(z.string()).min(1).max(5),
});

const tables = {
  card: creditCardsTable,
  offer: offersTable,
  company: companiesTable,
  platform: investmentPlatformsTable,
} as const;

async function planContent(input: PlanInput) {
  const taskIds: number[] = [];
  let skipped = 0;
  const candidates: Array<{
    type: keyof typeof tables;
    id: number;
    name: string;
  }> = [];
  if (
    input.scope?.entityId != null &&
    input.scope.entityType &&
    input.scope.entityType in tables
  ) {
    const type = input.scope.entityType as keyof typeof tables;
    const record = await loadEntity(type, input.scope.entityId);
    if (record && !record.archivedAt)
      candidates.push({
        type,
        id: record.id,
        name: entityDisplayName(type, record),
      });
  } else {
    const candidateKeys = new Set<string>();
    for (const type of Object.keys(tables) as Array<keyof typeof tables>) {
      const table = tables[type];
      const fields = CONTENT_FIELDS[type];
      const conditions = fields.map((field) => {
        const col = table[field as keyof typeof table] as never;
        return or(
          isNull(col),
          eq(
            col,
            field.endsWith("Ar") &&
              field !== "summaryAr" &&
              field !== "descriptionAr"
              ? []
              : "",
          ),
        );
      });
      const rows = await db
        .select()
        .from(table)
        .where(and(isNull(table.archivedAt), or(...conditions)))
        .orderBy(asc(table.updatedAt))
        .limit(input.config.batchSize ?? 3);
      for (const raw of rows) {
        const record = raw as unknown as Record<string, unknown> & {
          id: number;
        };
        candidates.push({
          type,
          id: record.id,
          name: entityDisplayName(type, record),
        });
        candidateKeys.add(`${type}:${record.id}`);
      }
    }
    const historyCutoff = new Date(
      Date.now() - (input.config.staleAfterDays ?? 30) * 86_400_000,
    );
    for (const type of Object.keys(tables) as Array<keyof typeof tables>) {
      const majorChanges = await db
        .select()
        .from(fieldHistoryTable)
        .where(
          and(
            eq(fieldHistoryTable.entityType, type),
            inArray(fieldHistoryTable.field, [...MAJOR_FIELDS[type]]),
            gt(fieldHistoryTable.changedAt, historyCutoff),
          ),
        );
      for (const change of majorChanges) {
        if (candidateKeys.has(`${type}:${change.entityId}`)) continue;
        const [newerContent] = await db
          .select({ id: fieldHistoryTable.id })
          .from(fieldHistoryTable)
          .where(
            and(
              eq(fieldHistoryTable.entityType, type),
              eq(fieldHistoryTable.entityId, change.entityId),
              inArray(fieldHistoryTable.field, [...CONTENT_FIELDS[type]]),
              gt(fieldHistoryTable.changedAt, change.changedAt),
            ),
          )
          .limit(1);
        if (newerContent) continue;
        const record = await loadEntity(type, change.entityId);
        if (!record || record.archivedAt) continue;
        candidates.push({
          type,
          id: record.id,
          name: entityDisplayName(type, record),
        });
        candidateKeys.add(`${type}:${record.id}`);
      }
    }
  }
  for (const c of candidates.slice(
    0,
    input.config.batchSize ?? (input.scope ? 1 : 3),
  )) {
    const result = await createTask({
      agentKey: "content_agent",
      type: "generate_content",
      entityType: c.type,
      entityId: c.id,
      entityNameAr: c.name,
      titleAr: `كتابة محتوى محدث لـ${c.name}`,
      descriptionAr: input.scope?.noteAr ?? "",
      createdByUserId: input.userId,
    });
    if (result.created) taskIds.push(result.task.id);
    else skipped++;
  }
  return {
    createdTasks: taskIds.length,
    summaryAr: taskIds.length
      ? `أنشأ موظف المحتوى ${taskIds.length} مهام كتابة${skipped ? ` وتجاوز ${skipped} مهام موجودة` : ""}.`
      : "لا توجد سجلات تحتاج كتابة محتوى الآن.",
    details: { taskIds },
  };
}

export const contentAgent: AgentModule = {
  key: "content_agent",
  plan: planContent,
  handleTask: async (ctx) => {
    await transition(ctx.task.id, "content_generation", {
      keepLock: true,
      noteAr: "بدأت صياغة المحتوى من البيانات الموثقة.",
    });
    if (!ctx.task.entityType || ctx.task.entityId == null) {
      await transition(ctx.task.id, "archived", {
        noteAr: "المهمة غير مرتبطة بسجل.",
      });
      return;
    }
    const record = await loadEntity(ctx.task.entityType, ctx.task.entityId);
    if (!record || record.archivedAt) {
      await transition(ctx.task.id, "archived", {
        noteAr: "السجل غير موجود أو مؤرشف.",
      });
      return;
    }
    const name = entityDisplayName(ctx.task.entityType, record);
    const facts: Record<string, unknown> = {
      nameAr: name,
      ...Object.fromEntries(
        RESEARCHABLE_FIELDS[ctx.task.entityType].map((f) => [f, record[f]]),
      ),
    };
    if (ctx.task.entityType === "card") {
      const [bank] = await db
        .select()
        .from(banksTable)
        .where(eq(banksTable.id, Number(record.bankId)))
        .limit(1);
      facts.bankNameAr = bank?.nameAr ?? null;
      facts.benefits = await db
        .select()
        .from(cardBenefitsTable)
        .where(eq(cardBenefitsTable.cardId, record.id));
    }
    const system = `أنت محرر مالي عربي محايد. اكتب ملخصاً من جملتين أو ثلاث، وثلاثاً إلى خمس نقاط للمميزات والعيوب. استخدم الحقائق المعطاة فقط، ولا تعد بعائد ولا تخترع رقماً أو ميزة. اذكر البيانات المفقودة بعبارة «غير معلن».`;
    let offending: string[] = [];
    let content: z.infer<typeof ContentOutput> | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await structuredCompletion({
        schema: ContentOutput,
        system,
        user: `السجل: ${JSON.stringify(facts)}${offending.length ? `\nتجنب الأرقام غير المدعومة التالية: ${offending.join("، ")}` : ""}`,
        model: ctx.config.model,
        purpose: "content",
      });
      content = result.data;
      const all = [content.summaryAr, ...content.prosAr, ...content.consAr];
      offending = [
        ...new Set(
          all.flatMap((text) =>
            unsupportedNumbers(text, numbersInRecord(facts)),
          ),
        ),
      ];
      if (!offending.length) break;
      await ctx.log(
        `أُعيدت الصياغة لأن النص تضمّن أرقاماً غير موجودة في البيانات: ${offending.join("، ")}.`,
        "warn",
      );
    }
    if (!content || offending.length) {
      const sentence = `النص المقترح تضمّن أرقاماً غير موجودة في البيانات: ${offending.join("، ")}.`;
      await transition(ctx.task.id, "needs_human_review", {
        noteAr: sentence,
        resultSummaryAr: sentence,
      });
      return;
    }
    const allowed = new Set(CONTENT_FIELDS[ctx.task.entityType]);
    const proposed: Record<string, unknown> = {};
    if (allowed.has("summaryAr")) proposed.summaryAr = content.summaryAr;
    if (allowed.has("descriptionAr"))
      proposed.descriptionAr = content.summaryAr;
    if (allowed.has("prosAr")) proposed.prosAr = content.prosAr;
    if (allowed.has("consAr")) proposed.consAr = content.consAr;
    if (allowed.has("riskNotesAr"))
      proposed.riskNotesAr = content.consAr.join("؛ ");
    const result = await proposeChange({
      agentKey: "content_agent",
      taskId: ctx.task.id,
      entityType: ctx.task.entityType,
      entityId: record.id,
      entityNameAr: name,
      proposedData: proposed,
      confidence: 0.9,
      summaryAr: `صياغة نبذة ومزايا وعيوب محدثة لـ${name}.`,
    });
    if (result.kind === "no_change") {
      await transition(ctx.task.id, "archived", {
        noteAr: "المحتوى الحالي مطابق للصياغة المقترحة.",
        resultSummaryAr: "لم يتغير المحتوى.",
      });
      return;
    }
    const sentence = `موظف المحتوى أعد صياغة محتوى «${name}» وهي بانتظار موافقتك.`;
    await logAgent({
      agentKey: "content_agent",
      kind: "proposed",
      taskId: ctx.task.id,
      entityType: ctx.task.entityType,
      entityId: record.id,
      messageAr: sentence,
    });
    await transition(ctx.task.id, "ready_for_approval", {
      noteAr: sentence,
      resultSummaryAr: sentence,
      result: {
        changeRequestId: result.changeRequest.id,
        fields: Object.keys(proposed),
      },
    });
  },
};
