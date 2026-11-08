import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  db,
  aiTasksTable,
  changeRequestsTable,
  sourcesTable,
  verificationRecordsTable,
  type ChangeRequestRow,
  type SourceCheck,
  type SourceType,
} from "@workspace/db";
import type { AgentModule, TaskContext } from "../types";
import { createTask, logAgent, transition } from "../tasks";
import { loadEntity, valuesEqual } from "../entities";
import { SOURCE_PRIORITY, fieldLabel } from "../registry";
import { fetchPage, fetchSourceRow } from "../research/fetch";
import { coerceField, extractFields, quoteExistsIn } from "../research/extract";

async function rollUp(parentTaskId: number | null): Promise<void> {
  if (!parentTaskId) return;
  const siblings = await db
    .select()
    .from(aiTasksTable)
    .where(
      and(
        eq(aiTasksTable.parentTaskId, parentTaskId),
        eq(aiTasksTable.type, "verify_change_request"),
      ),
    );
  if (
    !siblings.length ||
    siblings.some((s) =>
      ["new", "ready_for_verification", "verifying"].includes(s.status),
    )
  )
    return;
  const [parent] = await db
    .select()
    .from(aiTasksTable)
    .where(eq(aiTasksTable.id, parentTaskId))
    .limit(1);
  if (!parent || parent.status !== "ready_for_verification") return;
  const status = siblings.some((s) => s.status === "conflict")
    ? "conflict"
    : siblings.some((s) => s.status === "needs_human_review")
      ? "needs_human_review"
      : "verified";
  await transition(parent.id, status, {
    noteAr:
      status === "verified"
        ? "اكتمل التحقق من جميع التغييرات المقترحة."
        : "توجد نتيجة تحقق تحتاج تدخل المشرف.",
  });
}

async function verify(ctx: TaskContext, cr: ChangeRequestRow): Promise<void> {
  const record =
    cr.entityId == null ? null : await loadEntity(cr.entityType, cr.entityId);
  const registered =
    cr.entityId == null
      ? []
      : await db
          .select()
          .from(sourcesTable)
          .where(
            and(
              eq(sourcesTable.entityType, cr.entityType),
              eq(sourcesTable.entityId, cr.entityId),
              eq(sourcesTable.isActive, true),
              eq(sourcesTable.isListing, false),
            ),
          );
  const sourceList: Array<{
    row?: (typeof registered)[number];
    url: string;
    nameAr: string;
    sourceType: SourceType;
  }> = [];
  if (cr.sourceUrl)
    sourceList.push({
      url: cr.sourceUrl,
      nameAr: cr.sourceNameAr ?? "مصدر طلب التغيير",
      sourceType: cr.sourceType ?? "other",
    });
  for (const row of registered.sort(
    (a, b) => SOURCE_PRIORITY[a.sourceType] - SOURCE_PRIORITY[b.sourceType],
  )) {
    if (!sourceList.some((s) => s.url === row.url))
      sourceList.push({
        row,
        url: row.url,
        nameAr: row.nameAr,
        sourceType: row.sourceType,
      });
  }
  const checks: SourceCheck[] = [];
  const supported = new Set<string>();
  const trustedSupported = new Set<string>();
  const supportStrength = new Map<string, number>();
  const contradicted = new Set<string>();
  const conflicts: string[] = [];
  for (const source of sourceList.slice(0, ctx.config.maxFetchesPerTask ?? 3)) {
    await ctx.log(`جارٍ التحقق من «${source.nameAr}».`);
    const page = source.row
      ? await fetchSourceRow(source.row)
      : await fetchPage(source.url);
    if (page.status !== "ok") {
      checks.push({
        url: source.url,
        nameAr: source.nameAr,
        sourceType: source.sourceType,
        status: "unreachable",
        noteAr: page.error,
      });
      continue;
    }
    let sourceSupports = 0;
    let sourceContradicts = 0;
    let extraction: Awaited<ReturnType<typeof extractFields>> | null = null;
    for (const diff of cr.fieldDiffs) {
      if (diff.evidenceQuote && quoteExistsIn(diff.evidenceQuote, page.text)) {
        supported.add(diff.field);
        supportStrength.set(
          diff.field,
          Math.max(
            supportStrength.get(diff.field) ?? 0,
            1 / SOURCE_PRIORITY[source.sourceType],
          ),
        );
        if (
          ["official_website", "official_terms", "regulator"].includes(
            source.sourceType,
          )
        ) {
          trustedSupported.add(diff.field);
        }
        sourceSupports++;
        continue;
      }
      if (
        cr.changeType === "create" &&
        diff.field === (cr.entityType === "offer" ? "titleAr" : "nameAr") &&
        quoteExistsIn(String(diff.newValue), page.text)
      ) {
        supported.add(diff.field);
        supportStrength.set(
          diff.field,
          Math.max(
            supportStrength.get(diff.field) ?? 0,
            1 / SOURCE_PRIORITY[source.sourceType],
          ),
        );
        if (
          ["official_website", "official_terms", "regulator"].includes(
            source.sourceType,
          )
        ) {
          trustedSupported.add(diff.field);
        }
        sourceSupports++;
        continue;
      }
      if (!record) continue;
      extraction ??= await extractFields({
        entityType: cr.entityType,
        entityNameAr: cr.entityNameAr,
        entityNameEn:
          typeof cr.proposedData.nameEn === "string"
            ? cr.proposedData.nameEn
            : null,
        current: record,
        pageText: page.text,
        pageUrl: page.finalUrl,
        model: ctx.config.model,
      });
      const found = extraction.accepted.find((x) => x.field === diff.field);
      if (!found) continue;
      const expected = coerceField(cr.entityType, diff.field, diff.newValue);
      if (valuesEqual(found.value, expected)) {
        supported.add(diff.field);
        supportStrength.set(
          diff.field,
          Math.max(
            supportStrength.get(diff.field) ?? 0,
            1 / SOURCE_PRIORITY[source.sourceType],
          ),
        );
        if (
          ["official_website", "official_terms", "regulator"].includes(
            source.sourceType,
          )
        ) {
          trustedSupported.add(diff.field);
        }
        sourceSupports++;
      } else {
        contradicted.add(diff.field);
        sourceContradicts++;
        conflicts.push(
          `${source.nameAr} يذكر ${String(found.value)} لحقل ${fieldLabel(cr.entityType, diff.field)} بينما الاقتراح ${String(diff.newValue)}.`,
        );
      }
    }
    checks.push({
      url: source.url,
      nameAr: source.nameAr,
      sourceType: source.sourceType,
      status: sourceContradicts
        ? "contradicts"
        : sourceSupports
          ? "supports"
          : "silent",
      noteAr: sourceContradicts
        ? "وجدت قيمة مختلفة في المصدر."
        : sourceSupports
          ? `دعم المصدر ${sourceSupports} حقول.`
          : "لم يذكر المصدر القيم المقترحة.",
    });
  }
  const trustedSupportsAll = cr.fieldDiffs.every((d) =>
    trustedSupported.has(d.field),
  );
  const verdict = contradicted.size
    ? "conflict"
    : trustedSupportsAll
      ? "verified"
      : "needs_review";
  const confidence = cr.fieldDiffs.length
    ? cr.fieldDiffs.reduce(
        (sum, diff) => sum + (supportStrength.get(diff.field) ?? 0),
        0,
      ) / cr.fieldDiffs.length
    : 0;
  const note =
    verdict === "verified"
      ? `أكد موظف التحقق جميع التغييرات المقترحة لـ«${cr.entityNameAr}» من مصدر رسمي.`
      : verdict === "conflict"
        ? `وجد موظف التحقق تعارضاً في بيانات «${cr.entityNameAr}».`
        : `لم يجد موظف التحقق دليلاً رسمياً كافياً لكل تغييرات «${cr.entityNameAr}».`;
  await db.insert(verificationRecordsTable).values({
    changeRequestId: cr.id,
    taskId: ctx.task.id,
    agentKey: "verification_agent",
    verdict,
    confidence,
    sourcesChecked: checks,
    notesAr: note,
    conflictsAr: conflicts,
  });
  await db
    .update(changeRequestsTable)
    .set({
      verificationStatus: verdict === "needs_review" ? "needs_review" : verdict,
      verificationNoteAr: note,
      confidence,
      updatedAt: new Date(),
    })
    .where(eq(changeRequestsTable.id, cr.id));
  await logAgent({
    agentKey: "verification_agent",
    kind:
      verdict === "verified"
        ? "verified"
        : verdict === "conflict"
          ? "conflict"
          : "needs_review",
    taskId: ctx.task.id,
    entityType: cr.entityType,
    entityId: cr.entityId,
    messageAr: note,
  });
  // Verification never applies anything, whatever the verdict or the agent
  // config says: a verified change request still waits for an admin.
  await transition(
    ctx.task.id,
    verdict === "verified"
      ? "ready_for_approval"
      : verdict === "conflict"
        ? "conflict"
        : "needs_human_review",
    {
      noteAr: note,
      resultSummaryAr: note,
      result: {
        changeRequestId: cr.id,
        verdict,
        confidence,
        sourcesChecked: checks,
      },
    },
  );
  await rollUp(ctx.task.parentTaskId);
}

export const verificationAgent: AgentModule = {
  key: "verification_agent",
  plan: async (input) => {
    const taskIds: number[] = [];
    let skipped = 0;
    const pending = await db
      .select()
      .from(changeRequestsTable)
      .where(
        and(
          eq(changeRequestsTable.status, "pending"),
          eq(changeRequestsTable.verificationStatus, "unverified"),
        ),
      )
      .limit(input.config.batchSize ?? 10);
    for (const cr of pending) {
      const [existing] = await db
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
            eq(aiTasksTable.payload, { changeRequestId: cr.id }),
          ),
        )
        .limit(1);
      if (existing) {
        skipped++;
        continue;
      }
      const result = await createTask({
        agentKey: "verification_agent",
        type: "verify_change_request",
        entityType: cr.entityType,
        entityId: cr.entityId,
        entityNameAr: cr.entityNameAr,
        parentTaskId: cr.taskId,
        originAgentKey: cr.agentKey ?? "verification_agent",
        payload: { changeRequestId: cr.id },
        titleAr: `التحقق من طلب التغيير #${cr.id}`,
        allowDuplicate: true,
        createdByUserId: input.userId,
      });
      if (result.created) taskIds.push(result.task.id);
    }
    return {
      createdTasks: taskIds.length,
      summaryAr: taskIds.length
        ? `أنشأ موظف التحقق ${taskIds.length} مهام تحقق${skipped ? ` وتجاوز ${skipped} مهام موجودة` : ""}.`
        : "لا توجد طلبات تغيير جديدة تحتاج التحقق.",
      details: { taskIds },
    };
  },
  handleTask: async (ctx) => {
    await transition(ctx.task.id, "verifying", {
      keepLock: true,
      noteAr: "بدأ التحقق من طلب التغيير.",
    });
    const id = Number(ctx.task.payload.changeRequestId);
    const [cr] = await db
      .select()
      .from(changeRequestsTable)
      .where(eq(changeRequestsTable.id, id))
      .limit(1);
    if (!cr || cr.status !== "pending") {
      await transition(ctx.task.id, "archived", {
        noteAr: "تمت مراجعة طلب التغيير بالفعل أو لم يعد موجوداً.",
      });
      return;
    }
    await verify(ctx, cr);
  },
};
