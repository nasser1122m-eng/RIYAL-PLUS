import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  aiTasksTable,
  banksTable,
  companiesTable,
  creditCardsTable,
  offersTable,
  seoDraftsTable,
} from "@workspace/db";
import type { AgentModule } from "../types";
import { createTask, logAgent, transition } from "../tasks";
import {
  numbersInRecord,
  structuredCompletion,
  unsupportedNumbers,
} from "../llm";

const SeoOutput = z.object({
  titleAr: z.string(),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  targetKeywords: z.array(z.string()),
  metaDescriptionAr: z.string().max(160),
  outlineAr: z.array(z.string()),
  bodyAr: z.string(),
});

type Topic = {
  kind: "comparison" | "landing" | "article";
  topicKey: string;
  entityType: "card" | "bank" | "offer";
  entityIds: number[];
  title: string;
};

export const seoAgent: AgentModule = {
  key: "seo_agent",
  plan: async (input) => {
    const year = new Date().getFullYear();
    const topics: Topic[] = [];
    const cards = await db
      .select({
        id: creditCardsTable.id,
        categories: creditCardsTable.categories,
      })
      .from(creditCardsTable);
    for (const category of ["cashback", "travel", "no_fee"]) {
      const ids = cards
        .filter((c) => c.categories.includes(category as never))
        .map((c) => c.id);
      if (ids.length)
        topics.push({
          kind: "comparison",
          topicKey: `cards-${category}-${year}`,
          entityType: "card",
          entityIds: ids,
          title: `أفضل بطاقات ${category === "cashback" ? "الكاش باك" : category === "travel" ? "السفر" : "بدون رسوم"} في السعودية ${year}`,
        });
    }
    const banks = await db
      .select({ id: banksTable.id, nameAr: banksTable.nameAr })
      .from(banksTable);
    for (const bank of banks) {
      const ids = cards.length
        ? (
            await db
              .select({ id: creditCardsTable.id })
              .from(creditCardsTable)
              .where(eq(creditCardsTable.bankId, bank.id))
          ).map((c) => c.id)
        : [];
      if (ids.length)
        topics.push({
          kind: "landing",
          topicKey: `bank-${bank.id}`,
          entityType: "bank",
          entityIds: [bank.id, ...ids],
          title: `بطاقات ${bank.nameAr}: المقارنة الكاملة`,
        });
    }
    const companies = await db
      .select({
        id: companiesTable.id,
        nameAr: companiesTable.nameAr,
        count: sql<number>`count(${offersTable.id})`,
      })
      .from(companiesTable)
      .innerJoin(
        offersTable,
        and(
          eq(offersTable.companyId, companiesTable.id),
          eq(offersTable.status, "active"),
        ),
      )
      .groupBy(companiesTable.id, companiesTable.nameAr);
    for (const company of companies.filter((c) => Number(c.count) >= 2)) {
      const ids = (
        await db
          .select({ id: offersTable.id })
          .from(offersTable)
          .where(
            and(
              eq(offersTable.companyId, company.id),
              eq(offersTable.status, "active"),
            ),
          )
      ).map((o) => o.id);
      topics.push({
        kind: "article",
        topicKey: `company-${company.id}-offers`,
        entityType: "offer",
        entityIds: ids,
        title: `أحدث عروض ${company.nameAr}`,
      });
    }
    const taskIds: number[] = [];
    let skipped = 0;
    for (const topic of topics) {
      if (taskIds.length >= (input.config.batchSize ?? 2)) break;
      const [existing] = await db
        .select({ id: seoDraftsTable.id })
        .from(seoDraftsTable)
        .where(
          and(
            ne(seoDraftsTable.status, "rejected"),
            sql`${seoDraftsTable.basedOn}->>'topicKey' = ${topic.topicKey}`,
          ),
        )
        .limit(1);
      if (existing) {
        skipped++;
        continue;
      }
      const [openTask] = await db
        .select({ id: aiTasksTable.id })
        .from(aiTasksTable)
        .where(
          and(
            eq(aiTasksTable.agentKey, "seo_agent"),
            eq(aiTasksTable.type, "draft_seo"),
            inArray(aiTasksTable.status, [
              "new",
              "researching",
              "content_generation",
              "ready_for_approval",
              "needs_human_review",
            ]),
            sql`${aiTasksTable.payload}->>'topicKey' = ${topic.topicKey}`,
          ),
        )
        .limit(1);
      if (openTask) {
        skipped++;
        continue;
      }
      const result = await createTask({
        agentKey: "seo_agent",
        type: "draft_seo",
        titleAr: `إعداد مسودة «${topic.title}»`,
        descriptionAr: input.scope?.noteAr ?? "",
        payload: topic,
        createdByUserId: input.userId,
        allowDuplicate: true,
      });
      if (result.created) taskIds.push(result.task.id);
    }
    return {
      createdTasks: taskIds.length,
      summaryAr: taskIds.length
        ? `أنشأ موظف SEO ${taskIds.length} مهام مسودات${skipped ? ` وتجاوز ${skipped} موضوعات موجودة` : ""}.`
        : "لا توجد موضوعات جديدة تحتاج مسودة الآن.",
      details: { taskIds },
    };
  },
  handleTask: async (ctx) => {
    const ids = Array.isArray(ctx.task.payload.entityIds)
      ? ctx.task.payload.entityIds.map(Number)
      : [];
    const entityType = String(ctx.task.payload.entityType);
    let facts: unknown[] = [];
    if (entityType === "card")
      facts = await db
        .select()
        .from(creditCardsTable)
        .where(inArray(creditCardsTable.id, ids));
    else if (entityType === "bank") {
      const bankIds = ids.slice(0, 1);
      facts = [
        ...(await db
          .select()
          .from(banksTable)
          .where(inArray(banksTable.id, bankIds))),
        ...(await db
          .select()
          .from(creditCardsTable)
          .where(inArray(creditCardsTable.id, ids.slice(1)))),
      ];
    } else
      facts = await db
        .select()
        .from(offersTable)
        .where(inArray(offersTable.id, ids));
    if (!facts.length) {
      await transition(ctx.task.id, "archived", {
        noteAr: "السجلات المرتبطة بالموضوع غير موجودة أو مؤرشفة.",
      });
      return;
    }
    const year = new Date().getFullYear();
    const result = await structuredCompletion({
      schema: SeoOutput,
      system:
        "أنت محرر SEO عربي لموقع مقارنة مالي سعودي. اكتب مسودة محايدة مبنية حصراً على الحقائق، بلا وعود أو نصائح مالية، ولا تضف أي رقم غير موجود. اجعل الرابط اللاتيني بصيغة kebab-case.",
      user: `الموضوع: ${String(ctx.task.payload.title)}\nالحقائق: ${JSON.stringify(facts)}`,
      model: ctx.config.model,
      purpose: "seo",
    });
    const text = [
      result.data.titleAr,
      result.data.metaDescriptionAr,
      ...result.data.outlineAr,
      result.data.bodyAr,
    ].join("\n");
    const bad = unsupportedNumbers(text, [
      ...numbersInRecord(facts),
      String(year),
    ]);
    if (bad.length) {
      const sentence = `المسودة تضمّنت أرقاماً غير موجودة في البيانات: ${bad.join("، ")}.`;
      await transition(ctx.task.id, "needs_human_review", {
        noteAr: sentence,
        resultSummaryAr: sentence,
      });
      return;
    }
    const [draft] = await db
      .insert(seoDraftsTable)
      .values({
        taskId: ctx.task.id,
        kind: String(ctx.task.payload.kind) as
          "article" | "comparison" | "landing",
        ...result.data,
        basedOn: {
          entityType,
          entityIds: ids,
          topicKey: ctx.task.payload.topicKey,
          model: result.model,
          generatedAt: new Date().toISOString(),
        },
        status: "draft_needs_approval",
        createdByAgent: "seo_agent",
      })
      .returning();
    const sentence = `موظف SEO أعدّ مسودة «${draft!.titleAr}» وهي بانتظار موافقتك.`;
    await logAgent({
      agentKey: "seo_agent",
      kind: "proposed",
      taskId: ctx.task.id,
      messageAr: sentence,
      data: { seoDraftId: draft!.id },
    });
    await transition(ctx.task.id, "ready_for_approval", {
      noteAr: sentence,
      resultSummaryAr: sentence,
      result: { seoDraftId: draft!.id },
    });
  },
};
