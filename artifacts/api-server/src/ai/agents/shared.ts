import { and, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import {
  db,
  aiTasksTable,
  sourcesTable,
  creditCardsTable,
  offersTable,
  investmentPlatformsTable,
  banksTable,
  companiesTable,
  fieldHistoryTable,
  cardAgentRunsTable,
  cardAgentRunChangesTable,
  type AgentKey,
  type EntityType,
  type SourceRow,
} from "@workspace/db";
import type { AgentModule, PlanInput, PlanResult, TaskContext } from "../types";
import { countCardRunTask, createCardRunChildTx, createTask, logAgent, terminalizeCardRunTask, transition } from "../tasks";
import { entityDisplayName, loadEntity, valuesEqual } from "../entities";
import {
  RESEARCHABLE_FIELDS,
  SOURCE_PRIORITY,
  agentName,
  fieldLabel,
} from "../registry";
import { fetchPage, fetchSourceRow } from "../research/fetch";
import { discoverEntities, extractFields, resolveProductPage } from "../research/extract";
import { proposeChange } from "../change-requests";
import { downloadOfficialImage, persistOfficialCardImage } from "./card-images";

type ResearchKind = "card" | "bank" | "offer" | "platform";

const TABLES = {
  card: creditCardsTable,
  offer: offersTable,
  platform: investmentPlatformsTable,
  bank: banksTable,
} as const;
const LABELS = { card: "بطاقة", bank: "بنك", offer: "عرض", platform: "منصة" } as const;
const PLURALS = { card: "بطاقات", bank: "بنوك", offer: "عروض", platform: "منصات" } as const;

export async function persistDirectDiscoveryTx(input: {
  tx: any;
  kind: "bank" | "card";
  values: Record<string, unknown>;
  source: SourceRow;
  runId: number;
  parentTaskId: number;
  candidate: { nameAr: string; nameEn?: string | null; evidenceQuote?: string };
  productsUrl?: string | null;
  imagePath?: string | null;
  skipCardFollowUp?: boolean;
}): Promise<{ id: number; nameAr: string } | null> {
  const table = input.kind === "bank" ? banksTable : creditCardsTable;
  const [created] = await input.tx.insert(table).values(input.values).onConflictDoNothing().returning();
  if (!created) return null;
  const after = created as Record<string, unknown>;
  const changedFields = Object.keys(input.values);
  await input.tx.insert(cardAgentRunChangesTable).values({
    runId: input.runId, entityType: input.kind, entityId: created.id,
    beforeData: null, afterData: after, changedFields,
    sourceId: input.source.id, sourceUrl: input.source.url,
  });
  for (const field of changedFields) {
    await input.tx.insert(fieldHistoryTable).values({
      entityType: input.kind, entityId: created.id, field,
      labelAr: fieldLabel(input.kind, field),
      oldValue: null, newValue: after[field], sourceId: input.source.id,
      sourceUrl: input.source.url, sourceNameAr: input.source.nameAr,
      changedByAgent: "cards_agent", evidenceQuote: input.candidate.evidenceQuote ?? null,
      evidenceConfidence: 0.8,
    });
  }
  if (input.kind === "bank" && input.productsUrl) {
    const [listing] = await input.tx.insert(sourcesTable).values({
      entityType: "bank", entityId: created.id,
      nameAr: `بطاقات ${created.nameAr}`, url: input.productsUrl,
      sourceType: input.source.sourceType, isListing: true,
    }).onConflictDoNothing().returning();
    if (listing) {
      await createCardRunChildTx(input.tx, {
        agentKey: "cards_agent", originAgentKey: "cards_agent",
        type: "discover_entities", entityType: "card", entityId: created.id,
        entityNameAr: created.nameAr, titleAr: `اكتشاف بطاقات ${created.nameAr}`,
        payload: { sourceId: listing.id, directApply: true, runId: input.runId },
        parentTaskId: input.parentTaskId, allowDuplicate: true,
      }, input.runId);
    }
  } else if (input.kind === "card" && !input.skipCardFollowUp) {
    await createCardRunChildTx(input.tx, {
      agentKey: "cards_agent", originAgentKey: "cards_agent",
      type: "research_entity", entityType: "card", entityId: created.id,
      entityNameAr: created.nameAr, titleAr: `استكمال البيانات الرسمية للبطاقة ${created.nameAr}`,
      payload: { directApply: true, cardDiscoveryFollowUp: true, runId: input.runId },
      parentTaskId: input.parentTaskId, allowDuplicate: true,
    }, input.runId);
  }
  return { id: created.id, nameAr: created.nameAr };
}


async function advanceCardRun(
  ctx: TaskContext,
  outcome: "updated" | "added" | "skipped" | "conflict" | "failed",
  details?: string[],
  counts?: { added?: number; skipped?: number; conflicts?: number },
): Promise<void> {
  if (ctx.task.agentKey !== "cards_agent" || !ctx.task.payload.runId) return;
  const runId = Number(ctx.task.payload.runId);
  await countCardRunTask(ctx.task.id, runId, outcome, details, counts);
}

async function finishCardTask(
  ctx: TaskContext,
  status: "archived" | "needs_human_review",
  outcome: "skipped" | "conflict" | "failed",
  opts: { noteAr?: string; resultSummaryAr?: string; details?: string[]; result?: Record<string, unknown> } = {},
): Promise<void> {
  if (ctx.task.agentKey === "cards_agent" && ctx.task.payload.runId) {
    await terminalizeCardRunTask(ctx.task.id, Number(ctx.task.payload.runId), "archived", outcome, {
      resultSummaryAr: opts.resultSummaryAr ?? opts.noteAr,
      result: opts.result,
      details: opts.details,
    });
  } else {
    await advanceCardRun(ctx, outcome, opts.details);
    await transition(ctx.task.id, status, {
      noteAr: opts.noteAr,
      resultSummaryAr: opts.resultSummaryAr,
      result: opts.result,
    });
  }
}

function staleDate(days = 30): Date {
  return new Date(Date.now() - days * 86_400_000);
}

async function createOne(
  input: PlanInput,
  kind: ResearchKind,
  id: number,
  name: string,
): Promise<number | null> {
  const result = await createTask({
    agentKey: input.agent.key,
    type: "research_entity",
    entityType: kind,
    entityId: id,
    entityNameAr: name,
    titleAr: `مراجعة بيانات ${LABELS[kind]} ${name}`,
    descriptionAr: input.scope?.noteAr ?? "",
    createdByUserId: input.userId,
  });
  return result.created ? result.task.id : null;
}

export async function planResearch(
  input: PlanInput,
  kind: ResearchKind,
): Promise<PlanResult> {
  const taskIds: number[] = [];
  let skipped = 0;
  if (input.scope?.entityId != null) {
    if (input.scope.entityType !== kind) {
      return {
        createdTasks: 0,
        summaryAr: "هذا السجل ليس من النوع الذي يتابعه الموظف.",
        details: { taskIds },
      };
    }
    const record = await loadEntity(kind, input.scope.entityId);
    if (!record || record.archivedAt) {
      return {
        createdTasks: 0,
        summaryAr: "السجل غير موجود أو مؤرشف، ولم تُنشأ مهمة.",
        details: { taskIds },
      };
    }
    const id = await createOne(
      input,
      kind,
      record.id,
      entityDisplayName(kind, record),
    );
    if (id) taskIds.push(id);
    else skipped++;
    return {
      createdTasks: taskIds.length,
      summaryAr: id
        ? `أُنشئت مهمة مراجعة واحدة لـ${LABELS[kind]} المحددة.`
        : "توجد مهمة مفتوحة لهذا السجل بالفعل.",
      details: { taskIds },
    };
  }

  const table = TABLES[kind];
  const rows = await db
    .select()
    .from(table)
    .where(
      and(
        isNull(table.archivedAt),
        or(
          isNull(table.updatedAt),
          lt(table.updatedAt, staleDate(input.config.staleAfterDays)),
        ),
      ),
    )
    .orderBy(sql`${table.updatedAt} asc nulls first`)
    .limit(Math.max(1, input.config.batchSize ?? 3) * 3);
  for (const raw of rows) {
    if (taskIds.length >= (input.config.batchSize ?? 3)) break;
    const record = raw as unknown as Record<string, unknown> & { id: number };
    const [registered] = await db
      .select({ id: sourcesTable.id })
      .from(sourcesTable)
      .where(
        and(
          eq(sourcesTable.entityType, kind),
          eq(sourcesTable.entityId, record.id),
          eq(sourcesTable.isActive, true),
          eq(sourcesTable.isListing, false),
        ),
      )
      .limit(1);
    if (!registered && !record.sourceUrl && !record.termsUrl) continue;
    const id = await createOne(
      input,
      kind,
      record.id,
      entityDisplayName(kind, record),
    );
    if (id) taskIds.push(id);
    else skipped++;
  }

  const listingCondition =
    kind === "card"
      ? eq(sourcesTable.entityType, "bank")
      : kind === "offer"
        ? eq(sourcesTable.entityType, "company")
        : or(
            isNull(sourcesTable.entityType),
            eq(sourcesTable.entityType, "platform"),
          );
  const listings = await db
    .select()
    .from(sourcesTable)
    .where(
      and(
        eq(sourcesTable.isActive, true),
        eq(sourcesTable.isListing, true),
        listingCondition,
      ),
    );
  for (const source of listings) {
    const [existing] = await db
      .select({ id: aiTasksTable.id })
      .from(aiTasksTable)
      .where(
        and(
          eq(aiTasksTable.agentKey, input.agent.key),
          eq(aiTasksTable.type, "discover_entities"),
          inArray(aiTasksTable.status, [
            "new",
            "researching",
            "ready_for_verification",
            "verifying",
            "verified",
            "ready_for_approval",
            "needs_human_review",
            "conflict",
          ]),
          sql`${aiTasksTable.payload}->>'sourceId' = ${String(source.id)}`,
        ),
      )
      .limit(1);
    if (existing) {
      skipped++;
      continue;
    }
    const result = await createTask({
      agentKey: input.agent.key,
      type: "discover_entities",
      titleAr: `البحث عن ${PLURALS[kind]} جديدة في صفحة ${source.nameAr}`,
      descriptionAr: input.scope?.noteAr ?? "",
      payload: { sourceId: source.id },
      createdByUserId: input.userId,
      allowDuplicate: true,
    });
    if (result.created) taskIds.push(result.task.id);
    else skipped++;
  }
  if (kind === "offer") {
    const result = await createTask({
      agentKey: input.agent.key,
      type: "check_expired_offers",
      titleAr: "فحص العروض المنتهية",
      createdByUserId: input.userId,
    });
    if (result.created) taskIds.push(result.task.id);
    else skipped++;
  }
  const skipText = skipped ? ` وتجاوز ${skipped} مهام موجودة مسبقاً.` : "";
  return {
    createdTasks: taskIds.length,
    summaryAr: taskIds.length
      ? `أنشأ ${input.agent.nameAr} ${taskIds.length} مهام متابعة.${skipText}`
      : skipped
        ? "كل المهام المطلوبة مفتوحة بالفعل، ولم تُنشأ مهام مكررة."
        : "لا توجد سجلات تحتاج مراجعة الآن.",
    details: { taskIds },
  };
}

async function sourceRows(
  kind: EntityType,
  id: number,
  record: Record<string, unknown>,
  cap: number,
): Promise<
  Array<
    | SourceRow
    | {
        id: null;
        nameAr: string;
        url: string;
        sourceType: "official_website" | "official_terms";
      }
  >
> {
  const registered = await db
    .select()
    .from(sourcesTable)
    .where(
      and(
        eq(sourcesTable.entityType, kind),
        eq(sourcesTable.entityId, id),
        eq(sourcesTable.isActive, true),
        eq(sourcesTable.isListing, false),
      ),
    );
  const all: Array<
    | SourceRow
    | {
        id: null;
        nameAr: string;
        url: string;
        sourceType: "official_website" | "official_terms";
      }
  > = [...registered];
  const urls = new Set(registered.map((s) => s.url));
  if (kind === "card" && typeof record.bankId === "number") {
    const bankListings = await db
      .select()
      .from(sourcesTable)
      .where(and(
        eq(sourcesTable.entityType, "bank"),
        eq(sourcesTable.entityId, record.bankId),
        eq(sourcesTable.isActive, true),
        eq(sourcesTable.isListing, true),
      ));
    for (const source of bankListings) {
      if (!urls.has(source.url)) {
        all.push(source);
        urls.add(source.url);
      }
    }
  }
  if (typeof record.sourceUrl === "string" && !urls.has(record.sourceUrl))
    all.push({
      id: null,
      nameAr: "الموقع الرسمي",
      url: record.sourceUrl,
      sourceType: "official_website",
    });
  if (typeof record.termsUrl === "string" && !urls.has(record.termsUrl))
    all.push({
      id: null,
      nameAr: "الشروط والأحكام الرسمية",
      url: record.termsUrl,
      sourceType: "official_terms",
    });
  return all
    .sort(
      (a, b) => SOURCE_PRIORITY[a.sourceType] - SOURCE_PRIORITY[b.sourceType],
    )
    .slice(0, cap);
}

async function handleResearch(
  ctx: TaskContext,
  kind: ResearchKind,
): Promise<void> {
  await transition(ctx.task.id, "researching", {
    keepLock: true,
    noteAr: "بدأت مراجعة بيانات السجل من مصادره.",
  });
  if (ctx.task.entityId == null) {
    await finishCardTask(ctx, "archived", "skipped", { noteAr: "المهمة غير مرتبطة بسجل." });
    return;
  }
  const record = await loadEntity(kind, ctx.task.entityId);
  if (!record || record.archivedAt) {
    await finishCardTask(ctx, "archived", "skipped", { noteAr: "السجل غير موجود أو مؤرشف، فتوقفت المراجعة." });
    return;
  }
  const name = entityDisplayName(kind, record);
  const sources = await sourceRows(
    kind,
    record.id,
    record,
    ctx.config.maxFetchesPerTask ?? 4,
  );
  const trustedFinancialSources = sources.filter((source) =>
    source.sourceType === "official_website" ||
    source.sourceType === "official_terms" ||
    source.sourceType === "regulator"
  );
  const usableSources = ctx.task.agentKey === "cards_agent" ? trustedFinancialSources : sources;
  if (!usableSources.length) {
    const sentence =
      "لا يوجد مصدر مسجّل لهذا السجل. أضف رابط الصفحة الرسمية من صفحة المصادر ثم أعد التشغيل.";
    await finishCardTask(ctx, ctx.task.agentKey === "cards_agent" ? "archived" : "needs_human_review", "skipped", {
      noteAr: sentence, resultSummaryAr: `يحتاج مراجعة بشرية: ${sentence}`,
      details: [sentence], result: { needsHumanReview: true, reason: sentence },
    });
    return;
  }
  const selected = new Map<
    string,
    {
      value: unknown;
      quote: string;
      confidence: number;
      source: (typeof sources)[number];
    }
  >();
  const verifiedEvidence = new Map<string, {
    value: unknown;
    quote: string;
    confidence: number;
    source: (typeof sources)[number];
  }>();
  const conflicts: string[] = [];
  let discontinued = false;
  let acceptedEvidencePages = 0;
  let officialFinalUrl = usableSources[0]!.url;
  // Cards seeded without their own page are researched from the bank's
  // listing page; when that page links to the card's product page, follow it
  // once and remember it as the card's official source.
  let resolvedProductUrl: string | null = null;
  for (const source of usableSources) {
    await ctx.log(`جارٍ فحص المصدر «${source.nameAr}».`);
    const page =
      source.id == null
        ? await fetchPage(source.url)
        : await fetchSourceRow(source);
    if (page.status !== "ok") {
      await ctx.log(
        `تعذر فحص المصدر «${source.nameAr}»: ${page.error ?? "خطأ غير معروف"}.`,
        "warn",
      );
      continue;
    }
    officialFinalUrl = page.finalUrl;
    const pages: Array<{ page: typeof page; source: typeof source; isProductPage: boolean }> = [
      { page, source, isProductPage: false },
    ];
    if (kind === "card" && !record.sourceUrl && !resolvedProductUrl && page.links?.length) {
      const nameEn = typeof record.nameEn === "string" ? record.nameEn : null;
      let productLink = findProductLink(page.links, name, nameEn, source.nameAr);
      if (!productLink) {
        // Home pages rarely link cards directly; look one hop deeper in the
        // cards section, where product links carry generic anchor text and
        // only the model can tell which path is this card's page.
        const candidateLinks = new Map<string, { url: string; text: string }>();
        for (const sectionUrl of findCardsSectionLinks(page.links)) {
          if (sectionUrl === page.finalUrl) continue;
          const sectionPage = await fetchPage(sectionUrl);
          if (sectionPage.status !== "ok" || !sectionPage.links?.length) continue;
          productLink = findProductLink(sectionPage.links, name, nameEn, source.nameAr);
          if (productLink) break;
          for (const link of sectionPage.links) candidateLinks.set(link.url, link);
        }
        if (!productLink && candidateLinks.size) {
          const resolved = await resolveProductPage({
            entityType: "card", entityNameAr: name, entityNameEn: nameEn,
            issuerNameAr: source.nameAr, links: [...candidateLinks.values()], model: ctx.config.model,
          });
          if (resolved.url && resolved.confidence >= 0.7) productLink = resolved.url;
          else await ctx.log(`لم يتمكن النموذج من تحديد صفحة البطاقة بين روابط قسم البطاقات (الثقة ${resolved.confidence.toFixed(2)}).`, "warn");
        }
      }
      if (productLink && productLink !== page.finalUrl) {
        await ctx.log(`عُثر على رابط صفحة البطاقة في صفحة البنك: ${productLink}`);
        const productPage = await fetchPage(productLink);
        if (productPage.status === "ok") {
          pages.push({
            page: productPage,
            source: { ...source, url: productPage.finalUrl, nameAr: `${source.nameAr} — صفحة البطاقة` },
            isProductPage: true,
          });
        } else {
          await ctx.log(`تعذر فتح صفحة البطاقة: ${productPage.error ?? "خطأ غير معروف"}.`, "warn");
        }
      }
    }
    for (const entry of pages) {
      const current = Object.fromEntries(
        RESEARCHABLE_FIELDS[kind].map((f) => [f, record[f]]),
      );
      const extracted = await extractFields({
        entityType: kind,
        entityNameAr: name,
        entityNameEn: typeof record.nameEn === "string" ? record.nameEn : null,
        current,
        pageText: entry.page.text,
        pageUrl: entry.page.finalUrl,
        model: ctx.config.model,
      });
      if (!extracted.pageMatchesEntity) {
        await ctx.log(`الصفحة ${entry.page.finalUrl} لا تخص هذا السجل، ولذلك تم تجاهلها.`, "warn");
        continue;
      }
      if (entry.isProductPage) resolvedProductUrl = entry.page.finalUrl;
      if (extracted.accepted.length > 0) acceptedEvidencePages++;
      discontinued ||= extracted.possiblyDiscontinued;
      for (const item of extracted.accepted) {
        const old = selected.get(item.field);
        if (old && !valuesEqual(old.value, item.value)) {
          conflicts.push(`اختلف المصدران حول ${fieldLabel(kind, item.field)}`);
          continue;
        }
        if (!old)
          selected.set(item.field, {
            value: item.value,
            quote: item.evidenceQuote,
            confidence: item.confidence,
            source: entry.source,
          });
        verifiedEvidence.set(item.field, {
          value: item.value,
          quote: item.evidenceQuote,
          confidence: item.confidence,
          source: entry.source,
        });
      }
    }
  }
  if (
    ctx.task.agentKey === "cards_agent" &&
    ctx.task.payload.directApply === true &&
    kind === "card" &&
    acceptedEvidencePages === 0
  ) {
    const reason = record.sourceUrl
      ? "فشلت جميع صفحات المصادر الرسمية أو لم تثبت مطابقة البطاقة ولم تقدم أي دليل مقبول."
      : `لم تُذكر البطاقة «${name}» في صفحة البنك الرسمية ولم يُعثر على رابط صفحتها؛ أضف رابط صفحة البطاقة الرسمية من صفحة المصادر.`;
    await terminalizeCardRunTask(ctx.task.id, Number(ctx.task.payload.runId), "archived", "failed", {
      resultSummaryAr: reason,
      result: { failed: true, needsHumanReview: true, acceptedEvidencePages: 0 },
      details: [reason],
    });
    return;
  }
  // Values identical to what is stored are not changes; drop them here so the
  // summary matches the diff that proposeChange will actually record.
  for (const [field, x] of [...selected]) {
    if (valuesEqual(record[field], x.value)) selected.delete(field);
  }
  const minimumAutoPublishConfidence = 0.8;
  if (ctx.task.agentKey === "cards_agent") {
    for (const [field, value] of [...selected]) {
      if (value.confidence < minimumAutoPublishConfidence) selected.delete(field);
    }
  }
  const proposedData = Object.fromEntries(
    [...selected].map(([field, x]) => [field, x.value]),
  );
  const evidence = Object.fromEntries(
    [...selected].map(([field, x]) => [
      field,
      { quote: x.quote, confidence: x.confidence },
    ]),
  );
  const primary = [...selected.values()][0]?.source ?? usableSources[0]!;
  let fields = [...selected.keys()];
  const imageCandidate = proposedData.imageUrl;
  const imageEvidence = selected.get("imageUrl");
  delete proposedData.imageUrl;
  fields = fields.filter((field) => field !== "imageUrl");
  const imageErrors: string[] = [];
  const summary = fields.length
    ? `رُصد تغيير في ${fields.map((f) => fieldLabel(kind, f)).join("، ")} لـ«${name}»${conflicts.length ? `، مع ${conflicts.length} تعارض بين المصادر` : ""}${discontinued ? "، وقد يكون المنتج متوقفاً" : ""}.`
    : `لم يتم رصد أي تغييرات في بيانات ${name}.`;
  if (ctx.task.agentKey === "cards_agent" && ctx.task.payload.directApply === true && kind === "card") {
    if (conflicts.length) {
      await terminalizeCardRunTask(ctx.task.id, Number(ctx.task.payload.runId), "archived", "conflict", {
        resultSummaryAr: `تعذر التحديث بسبب ${conflicts.length} تعارض.`,
        result: { conflicts, fields }, details: conflicts,
      });
      return;
    }
    const runId = Number(ctx.task.payload.runId);
    const expectedUpdatedAt = record.updatedAt instanceof Date ? record.updatedAt.getTime() : new Date(String(record.updatedAt)).getTime();
    // Update rule: refresh every card's verified data; add an official image
    // only when the card has none; never touch an image that already exists.
    // Network/tier and image gaps are reported, not used to block the update
    // (creation of new cards keeps requiring all three).
    for (const field of ["network", "tier"] as const) {
      const hasStored = typeof record[field] === "string" && String(record[field]).trim() !== "";
      if (!hasStored && !selected.has(field)) {
        imageErrors.push(`لم تثبت المصادر الرسمية ${fieldLabel(kind, field)} للبطاقة «${name}»؛ بقيت دون قيمة.`);
      }
    }
    const existingImage =
      typeof record.imageUrl === "string" && record.imageUrl.trim() ? record.imageUrl : null;
    if (existingImage) {
      // Keep the stored image untouched, whatever the page shows.
    } else if (
      typeof imageCandidate === "string" &&
      !!provenAssetUrl(
        imageCandidate,
        imageEvidence?.quote ?? "",
        imageEvidence?.source.url ?? officialFinalUrl,
      )
    ) {
      try {
        const imageResponse = await downloadOfficialImage(imageCandidate);
        const stored = await persistOfficialCardImage({
          data: imageResponse.data, contentType: imageResponse.contentType,
          sourceUrl: imageResponse.finalUrl, cardId: record.id, bankId: Number(record.bankId),
        });
        proposedData.imageUrl = stored.objectPath;
        fields = [...fields, "imageUrl"];
      } catch (error) {
        const message = `تعذر حفظ صورة البطاقة الرسمية: ${error instanceof Error ? error.message : String(error)}`;
        imageErrors.push(message);
        await ctx.log(message, "warn");
      }
    } else if (imageCandidate !== undefined) {
      imageErrors.push("تم تجاهل صورة البطاقة لأن الصفحة الرسمية لم تُشر إلى رابطها صراحة.");
    }
    if (!existingImage && typeof proposedData.imageUrl !== "string") {
      imageErrors.push(
        `لم يُعثر على صورة رسمية للبطاقة «${name}»؛ بقيت بلا صورة وتحتاج مصدراً أدق أو إضافة يدوية.`,
      );
    }
    const sourceUrlPatch = resolvedProductUrl && !record.sourceUrl ? { sourceUrl: resolvedProductUrl } : {};
    const afterPatch = {
      ...proposedData,
      ...sourceUrlPatch,
      updatedAt: new Date(),
    };
    const appliedFields = [...fields, ...Object.keys(sourceUrlPatch)];
    const [after] = await db.transaction(async (tx) => {
      const [before] = await tx.select().from(creditCardsTable)
        .where(eq(creditCardsTable.id, record.id)).for("update");
      if (!before) throw new Error("البطاقة غير موجودة");
      const currentUpdatedAt = before.updatedAt instanceof Date ? before.updatedAt.getTime() : new Date(String(before.updatedAt)).getTime();
      if (currentUpdatedAt !== expectedUpdatedAt) {
        throw new Error("تعارض زمني: تغيرت البطاقة منذ بدء البحث ولم يُطبّق التحديث.");
      }
      // The row is locked FOR UPDATE above; comparing updatedAt in SQL here
      // would fail on microsecond precision the driver cannot round-trip.
      const [updated] = await tx.update(creditCardsTable).set(afterPatch)
        .where(eq(creditCardsTable.id, record.id))
        .returning();
      if (!updated) throw new Error("تعذر تحديث البطاقة");
      for (const field of fields) {
        const x = selected.get(field)!;
        // The stored object path, not the remote URL, is what the card now holds.
        const newValue = field === "imageUrl" ? proposedData.imageUrl : x.value;
        await tx.insert(fieldHistoryTable).values({
          entityType: "card", entityId: record.id, field, labelAr: fieldLabel(kind, field),
          oldValue: (before as unknown as Record<string, unknown>)[field], newValue, sourceId: x.source.id, sourceUrl: x.source.url,
          sourceNameAr: x.source.nameAr, changedByAgent: "cards_agent",
          evidenceQuote: x.quote, evidenceConfidence: x.confidence,
        });
      }
      await tx.insert(cardAgentRunChangesTable).values({
        runId, entityType: "card", entityId: record.id,
        beforeData: before as unknown as Record<string, unknown>,
        afterData: updated as unknown as Record<string, unknown>,
        changedFields: appliedFields,
        sourceUrl: primary.url, sourceId: primary.id,
      });
      return [updated] as const;
    });
    const directSummary = appliedFields.length
      ? `حُدّثت بيانات ${name} مباشرة (${appliedFields.map((f) => fieldLabel(kind, f)).join("، ")}) مع حفظ الدليل.`
      : `لم تتغير بيانات ${name}.`;
    await terminalizeCardRunTask(ctx.task.id, runId, "published", appliedFields.length ? "updated" : "skipped", {
      resultSummaryAr: directSummary, result: { fields: appliedFields, runId }, details: imageErrors,
    });
    return;
  }
  const result = await proposeChange({
    agentKey: ctx.task.agentKey,
    taskId: ctx.task.id,
    entityType: kind,
    entityId: record.id,
    entityNameAr: name,
    proposedData,
    evidence,
    sourceId: primary.id,
    sourceUrl: primary.url,
    sourceNameAr: primary.nameAr,
    sourceType: primary.sourceType,
    confidence: selected.size
      ? [...selected.values()].reduce((n, x) => n + x.confidence, 0) /
        selected.size
      : 0.5,
    summaryAr: summary,
  });
  if (result.kind === "no_change") {
    await transition(ctx.task.id, "archived", {
      noteAr: summary,
      resultSummaryAr: summary,
    });
    await logAgent({
      agentKey: ctx.task.agentKey,
      kind: "info",
      taskId: ctx.task.id,
      entityType: kind,
      entityId: record.id,
      messageAr: summary,
    });
    return;
  }
  const cr = result.changeRequest;
  await createTask({
    agentKey: "verification_agent",
    type: "verify_change_request",
    entityType: kind,
    entityId: record.id,
    entityNameAr: name,
    parentTaskId: ctx.task.id,
    originAgentKey: ctx.task.originAgentKey,
    payload: { changeRequestId: cr.id },
    titleAr: `التحقق من تغيير بيانات ${name}`,
    priority: ctx.task.priority + 1,
    allowDuplicate: true,
  });
  await logAgent({
    agentKey: ctx.task.agentKey,
    kind: "proposed",
    taskId: ctx.task.id,
    entityType: kind,
    entityId: record.id,
    messageAr: `${agentName(ctx.task.agentKey)}: ${summary}`,
  });
  await transition(ctx.task.id, "ready_for_verification", {
    noteAr: summary,
    resultSummaryAr: summary,
    result: { changeRequestId: cr.id, fields },
  });
}

async function handleDiscovery(
  ctx: TaskContext,
  kind: ResearchKind,
): Promise<void> {
  await transition(ctx.task.id, "researching", {
    keepLock: true,
    noteAr: "بدأ البحث في صفحة المنتجات.",
  });
  const sourceId = Number(ctx.task.payload.sourceId);
  const [source] = await db
    .select()
    .from(sourcesTable)
    .where(eq(sourcesTable.id, sourceId))
    .limit(1);
  if (!source || !source.isActive) {
    await finishCardTask(ctx, "archived", "skipped", { noteAr: "صفحة المصدر غير موجودة أو معطلة." });
    return;
  }
  const page = await fetchSourceRow(source);
  if (page.status !== "ok")
    throw new Error(page.error ?? "تعذر جلب صفحة المصدر");
  let ownerName = source.nameAr;
  let rows: Array<Record<string, unknown>> = [];
  if (kind === "bank") {
    rows = await db.select().from(banksTable);
  } else if (kind === "card" && source.entityId) {
    const [owner] = await db
      .select()
      .from(banksTable)
      .where(eq(banksTable.id, source.entityId));
    if (!owner || owner.archivedAt) {
      await finishCardTask(ctx, "archived", "skipped", { noteAr: "البنك المرتبط بالمصدر غير موجود أو مؤرشف." });
      return;
    }
    ownerName = owner.nameAr;
    rows = await db
      .select()
      .from(creditCardsTable)
      .where(eq(creditCardsTable.bankId, owner.id));
  } else if (kind === "offer" && source.entityId) {
    const [owner] = await db
      .select()
      .from(companiesTable)
      .where(eq(companiesTable.id, source.entityId));
    if (!owner || owner.archivedAt) {
      await transition(ctx.task.id, "archived", {
        noteAr: "الشركة المرتبطة بالمصدر غير موجودة أو مؤرشفة.",
      });
      return;
    }
    ownerName = owner.nameAr;
    rows = await db
      .select()
      .from(offersTable)
      .where(eq(offersTable.companyId, owner.id));
  } else rows = await db.select().from(investmentPlatformsTable);
  const knownNames = rows
    .flatMap((r) => [
      String(r.nameAr ?? r.titleAr ?? ""),
      String(r.nameEn ?? ""),
    ])
    .filter(Boolean);
  const discovered = await discoverEntities({
    entityType: kind,
    ownerNameAr: ownerName,
    knownNames,
    pageText: page.text,
    pageUrl: page.finalUrl,
    model: ctx.config.model,
  });
  const changeRequestIds: number[] = [];
  let addedCount = 0;
  let conflictCount = 0;
  let skippedCount = 0;
  const directConflicts: string[] = [];
  for (const candidate of discovered.candidates) {
    const nameField = kind === "offer" ? "titleAr" : "nameAr";
    // A product link quoted from the page is only kept when it stays on the
    // listing's own site; anything else falls back to the listing page itself.
    const candidateUrl = provenSourceUrl(candidate.url, page.text, page.finalUrl);
    const logoUrl = provenAssetUrl(candidate.logoUrl, page.text, page.finalUrl);
    const productsUrl = provenSourceUrl(candidate.productsUrl, page.text, page.finalUrl);
    const proposedData: Record<string, unknown> = {
      [nameField]: candidate.nameAr,
      sourceUrl: candidateUrl ?? source.url,
    };
    if (candidate.nameEn && kind !== "offer")
      proposedData.nameEn = candidate.nameEn;
    if (kind === "card") proposedData.bankId = source.entityId;
    if (kind === "offer") {
      proposedData.companyId = source.entityId;
      proposedData.descriptionAr = candidate.summaryAr;
    }
    if (ctx.task.agentKey === "cards_agent" && ctx.task.payload.directApply === true && kind === "bank") {
      const normalize = (value: string) =>
        value.toLocaleLowerCase("ar").replace(/[\u064B-\u065F]/g, "").replace(/[\s_\-–—]+/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي");
      const allBanks = await db.select().from(banksTable).where(isNull(banksTable.archivedAt));
      const matches = allBanks.filter((row) =>
        normalize(row.nameAr) === normalize(candidate.nameAr) ||
        (!!candidate.nameEn && !!row.nameEn && normalize(row.nameEn) === normalize(candidate.nameEn)),
      );
      if (matches.length > 1) {
        conflictCount++;
        directConflicts.push(`تعارض هوية للبنك ${candidate.nameAr}`);
        continue;
      }
      if (matches.length === 1) {
        skippedCount++;
        continue;
      }
      const normalized = normalize(candidate.nameAr);
      const slug = normalized.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 80);
      const summary = candidate.summaryAr.toLocaleLowerCase("ar");
      const bankType = /رقمي|digital|neobank|افتراضي/.test(summary)
        ? "digital"
        : /أجنبي|اجنبي|foreign|دولي/.test(summary)
          ? "foreign"
          : "traditional";
      const [archivedBank] = await db.select().from(banksTable).where(and(
        eq(banksTable.slug, slug), sql`${banksTable.archivedAt} is not null`,
      )).limit(1);
      if (archivedBank) {
        const restored = await db.transaction(async (tx) => {
          const [row] = await tx.update(banksTable).set({
            archivedAt: null, updatedAt: new Date(),
          }).where(and(eq(banksTable.id, archivedBank.id), sql`${banksTable.archivedAt} is not null`)).returning();
          if (!row) throw new Error("تغير البنك المؤرشف أثناء الاستعادة.");
          await tx.insert(cardAgentRunChangesTable).values({
            runId: Number(ctx.task.payload.runId), entityType: "bank", entityId: row.id,
            beforeData: archivedBank as unknown as Record<string, unknown>,
            afterData: row as unknown as Record<string, unknown>,
            changedFields: ["archivedAt"],
            sourceId: source.id, sourceUrl: candidateUrl ?? source.url,
          });
          await tx.insert(fieldHistoryTable).values({
            entityType: "bank", entityId: row.id, field: "archivedAt",
            labelAr: fieldLabel("bank", "archivedAt"), oldValue: archivedBank.archivedAt,
            newValue: null, sourceId: source.id, sourceUrl: candidateUrl ?? source.url,
            sourceNameAr: source.nameAr, changedByAgent: "cards_agent",
          });
          return row;
        });
        addedCount++;
        continue;
      }
      let persistedLogoUrl: string | null = null;
      if (logoUrl) {
        try {
            const response = await downloadOfficialImage(logoUrl);
            if (response) {
            const stored = await persistOfficialCardImage({
                data: response.data, contentType: response.contentType,
                sourceUrl: response.finalUrl,
              bankId: undefined,
            });
            persistedLogoUrl = stored.objectPath;
          }
        } catch (error) {
          await ctx.log(`تعذر حفظ شعار البنك الرسمي: ${error instanceof Error ? error.message : String(error)}`, "warn");
        }
      }
      const runId = Number(ctx.task.payload.runId);
      const created = await db.transaction((tx) => persistDirectDiscoveryTx({
        tx, kind: "bank", runId, parentTaskId: ctx.task.id, source,
        candidate, productsUrl,
        values: {
          slug, nameAr: candidate.nameAr, nameEn: candidate.nameEn ?? candidate.nameAr,
          bankType, website: candidateUrl ?? source.url, source: source.nameAr,
          sourceUrl: candidateUrl ?? source.url, logoUrl: persistedLogoUrl,
        },
      }));
      if (!created) {
         conflictCount++;
        directConflicts.push(`تعارض معرّف للبنك ${candidate.nameAr}`);
        continue;
      }
      addedCount++;
      continue;
    }
    if (ctx.task.agentKey === "cards_agent" && ctx.task.payload.directApply === true && kind === "card") {
      const normalize = (value: string) =>
        value.toLocaleLowerCase("ar").replace(/[\u064B-\u065F]/g, "").replace(/[\s_\-–—]+/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي");
      const [owner] = await db.select().from(banksTable).where(eq(banksTable.id, Number(source.entityId)));
      if (!owner) continue;
      const existing = await db.select().from(creditCardsTable).where(and(
        eq(creditCardsTable.bankId, owner.id), isNull(creditCardsTable.archivedAt),
      ));
      const matches = existing.filter((row) => normalize(row.nameAr) === normalize(candidate.nameAr) || (candidate.nameEn && row.nameEn && normalize(row.nameEn) === normalize(candidate.nameEn)));
      if (matches.length > 1) {
        conflictCount++;
        directConflicts.push(`تعارض هوية للبطاقة ${candidate.nameAr}`);
        continue;
      }
      if (matches.length === 1) {
        skippedCount++;
        continue;
      }
      const slug = `${owner.slug}-${normalize(candidate.nameAr).slice(0, 70)}`.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
      let persistedCardImage: string | null = null;
      if (logoUrl) {
        try {
          const response = await downloadOfficialImage(logoUrl);
          persistedCardImage = (
            await persistOfficialCardImage({
              data: response.data,
              contentType: response.contentType,
              sourceUrl: response.finalUrl,
              bankId: owner.id,
            })
          ).objectPath;
        } catch (error) {
          await ctx.log(
            `تعذر حفظ صورة البطاقة الرسمية: ${error instanceof Error ? error.message : String(error)}`,
            "warn",
          );
        }
      }
      if (!candidate.network || !candidate.tier || !persistedCardImage) {
        conflictCount++;
        directConflicts.push(
          `لم تُضف البطاقة ${candidate.nameAr}: الشبكة والفئة والصورة الرسمية معلومات مطلوبة.`,
        );
        continue;
      }
      const [archivedCard] = await db.select().from(creditCardsTable).where(and(
        eq(creditCardsTable.slug, slug), sql`${creditCardsTable.archivedAt} is not null`,
      )).limit(1);
      if (archivedCard) {
        const restored = await db.transaction(async (tx) => {
          const [row] = await tx.update(creditCardsTable).set({
            archivedAt: null,
            network: candidate.network,
            tier: candidate.tier,
            imageUrl: persistedCardImage,
            sourceUrl: candidateUrl ?? source.url,
            updatedAt: new Date(),
          }).where(and(eq(creditCardsTable.id, archivedCard.id), sql`${creditCardsTable.archivedAt} is not null`)).returning();
          if (!row) throw new Error("تغيرت البطاقة المؤرشفة أثناء الاستعادة.");
          await tx.insert(cardAgentRunChangesTable).values({
            runId: Number(ctx.task.payload.runId), entityType: "card", entityId: row.id,
            beforeData: archivedCard as unknown as Record<string, unknown>,
            afterData: row as unknown as Record<string, unknown>,
            changedFields: [
              "archivedAt",
              "network",
              "tier",
              "imageUrl",
              "sourceUrl",
            ],
            sourceId: source.id, sourceUrl: candidateUrl ?? source.url,
          });
          await tx.insert(fieldHistoryTable).values({
            entityType: "card", entityId: row.id, field: "archivedAt",
            labelAr: fieldLabel("card", "archivedAt"), oldValue: archivedCard.archivedAt,
            newValue: null, sourceId: source.id, sourceUrl: candidateUrl ?? source.url,
            sourceNameAr: source.nameAr, changedByAgent: "cards_agent",
          });
          return row;
        });
        skippedCount++;
        continue;
      }
      const created = await db.transaction((tx) => persistDirectDiscoveryTx({
        tx, kind: "card", runId: Number(ctx.task.payload.runId),
        parentTaskId: ctx.task.id, source, candidate,
        skipCardFollowUp: true,
        values: {
          slug, bankId: owner.id, nameAr: candidate.nameAr, nameEn: candidate.nameEn ?? null,
          network: candidate.network,
          tier: candidate.tier,
          imageUrl: persistedCardImage,
          source: source.nameAr,
          sourceUrl: candidateUrl ?? source.url,
        },
      }));
      if (created) {
        addedCount++;
      } else {
        conflictCount++;
        directConflicts.push(`تعارض معرّف للبطاقة ${candidate.nameAr}`);
      }
      continue;
    }
    const result = await proposeChange({
      agentKey: ctx.task.agentKey,
      taskId: ctx.task.id,
      entityType: kind,
      entityId: null,
      changeType: "create",
      entityNameAr: candidate.nameAr,
      proposedData,
      evidence: {
        [nameField]: { quote: candidate.evidenceQuote, confidence: 0.8 },
      },
      sourceId: source.id,
      sourceUrl: candidateUrl ?? source.url,
      sourceNameAr: source.nameAr,
      sourceType: source.sourceType,
      summaryAr: `رُصد منتج جديد غير مسجّل: ${candidate.nameAr} — يحتاج استكمال البيانات قبل الاعتماد.`,
    });
    if (result.kind === "no_change") continue;
    changeRequestIds.push(result.changeRequest.id);
    await createTask({
      agentKey: "verification_agent",
      type: "verify_change_request",
      entityType: kind,
      entityNameAr: candidate.nameAr,
      parentTaskId: ctx.task.id,
      originAgentKey: ctx.task.originAgentKey,
      payload: { changeRequestId: result.changeRequest.id },
      titleAr: `التحقق من المنتج الجديد ${candidate.nameAr}`,
      priority: ctx.task.priority + 1,
      allowDuplicate: true,
    });
  }
  if (ctx.task.agentKey === "cards_agent" && ctx.task.payload.directApply === true && (kind === "card" || kind === "bank")) {
    const outcome = conflictCount ? "conflict" : addedCount ? "added" : "skipped";
    await terminalizeCardRunTask(ctx.task.id, Number(ctx.task.payload.runId), "archived", outcome, {
      details: directConflicts,
      counts: { added: addedCount, conflicts: conflictCount, skipped: skippedCount },
    });
    return;
  }
  if (!changeRequestIds.length) {
    await transition(ctx.task.id, "archived", {
      noteAr: "لا توجد منتجات جديدة في الصفحة.",
      resultSummaryAr: "لا توجد منتجات جديدة.",
    });
  } else {
    const summary = `رُصد ${changeRequestIds.length} من المنتجات الجديدة وتحتاج التحقق.`;
    await transition(ctx.task.id, "ready_for_verification", {
      noteAr: summary,
      resultSummaryAr: summary,
      result: { changeRequestIds },
    });
  }
}

export function researchAgent(
  key: AgentKey,
  kind: ResearchKind,
  extra?: (ctx: TaskContext) => Promise<void>,
): AgentModule {
  return {
    key,
    plan: (input) => planResearch(input, kind),
    handleTask: async (ctx) => {
      if (ctx.task.type === "research_entity") return handleResearch(ctx, kind);
      if (ctx.task.type === "discover_entities")
        return handleDiscovery(ctx, kind);
      if (extra) return extra(ctx);
      await transition(ctx.task.id, "archived", {
        noteAr: "نوع المهمة غير مدعوم لهذا الموظف.",
      });
    },
  };
}

const squashProductName = (value: string): string =>
  value
    .toLocaleLowerCase("ar")
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

const PRODUCT_STOPWORDS = new Set([
  "بطاقه", "بطاقات", "البطاقه", "البطاقات", "card", "cards", "credit", "الائتمانيه", "ائتمانيه",
  "بنك", "البنك", "مصرف", "bank", "من", "the", "of", "و", "in", "ال",
]);

/** Distinctive words of a product name: generic words and the issuer's own name are dropped. */
export function productNameTokens(name: string, issuerName: string | null): string[] {
  const issuer = new Set(issuerName ? squashProductName(issuerName).split(" ") : []);
  return squashProductName(name)
    .split(" ")
    .map((t) => t.replace(/^لل/, "ال"))
    .filter((t) => t.length >= 3 && !PRODUCT_STOPWORDS.has(t) && !issuer.has(t));
}

/**
 * Pick the listing-page link that names this product: every distinctive word
 * of the product name must appear in the anchor text (or URL path). Matching
 * on a single shared word (typically the bank's name) is what sent earlier
 * runs to language-switch and menu links, so partial matches never count.
 */
export function findProductLink(
  links: Array<{ url: string; text: string }>,
  nameAr: string,
  nameEn: string | null,
  issuerName: string | null = null,
): string | null {
  const variants = [nameAr, nameEn ?? ""]
    .map((n) => productNameTokens(n, issuerName))
    .filter((tokens) => tokens.length > 0);
  if (!variants.length) return null;
  let best: { url: string; score: number } | null = null;
  for (const link of links) {
    let path = "";
    try {
      path = squashProductName(decodeURIComponent(new URL(link.url).pathname).replace(/[-_/]+/g, " "));
    } catch {
      continue;
    }
    // JS word boundaries are ASCII-only, so Arabic prefixes are handled explicitly.
    const text = squashProductName(link.text).replace(/(^|\s)لل/g, "$1ال");
    for (const tokens of variants) {
      const inText = tokens.every((t) => text.includes(t));
      const inPath = tokens.every((t) => path.includes(t));
      if (!inText && !inPath) continue;
      // Prefer anchors that are the product name and nothing else.
      const score = (inText ? 2 : 1) + (text.split(" ").length <= tokens.length + 2 ? 1 : 0);
      if (score > (best?.score ?? 0)) best = { url: link.url, score };
    }
  }
  return best?.url ?? null;
}

/** Links that look like a cards section of the official site (one bounded hop toward product pages). */
export function findCardsSectionLinks(links: Array<{ url: string; text: string }>, limit = 2): string[] {
  const out: string[] = [];
  for (const link of links) {
    const text = squashProductName(link.text);
    const path = link.url.toLowerCase();
    const looksLikeCards =
      /(^|\s)(بطاقات|البطاقات)(\s|$)/.test(text) || /\bcards?\b/.test(text) || /\/(credit-)?cards?(\/|$|\?)/.test(path);
    if (!looksLikeCards || out.includes(link.url)) continue;
    out.push(link.url);
    if (out.length >= limit) break;
  }
  return out;
}

/** Resolve `raw` against `base` and return it only when both share the same registrable host. */
export function sameSiteUrl(raw: string | null, base: string): string | null {
  if (!raw) return null;
  try {
    const target = new URL(raw, base);
    const origin = new URL(base);
    if (!/^https?:$/.test(target.protocol)) return null;
    const strip = (h: string) => h.toLowerCase().replace(/^www\./, "");
    const a = strip(target.hostname);
    const b = strip(origin.hostname);
    if (a !== b && !a.endsWith(`.${b}`) && !b.endsWith(`.${a}`)) return null;
    return target.toString();
  } catch {
    return null;
  }
}

/** A model URL is usable only when the fetched official page actually cites it. */
export function provenSourceUrl(raw: string | null, pageText: string, base: string): string | null {
  const resolved = sameSiteUrl(raw, base);
  if (!resolved) return null;
  const decoded = pageText
    .replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#x2f;/gi, "/").replace(/&#47;/g, "/");
  try {
    const target = new URL(resolved);
    const candidates = [target.toString(), target.href.replace(/\/$/, ""), target.pathname];
    return candidates.some((candidate) => decoded.includes(candidate)) ? resolved : null;
  } catch {
    return null;
  }
}

/** Assets may be hosted by an official page's CDN. Accept one only when the
 * fetched official page explicitly contained the resolved URL.
 */
export function provenAssetUrl(raw: string | null, pageText: string, base: string): string | null {
  if (!raw) return null;
  try {
    const isAbsolute = /^https?:\/\//i.test(raw);
    const resolved = new URL(raw, base);
    if (!/^https?:$/.test(resolved.protocol)) return null;
    resolved.hash = "";
    const value = resolved.toString();
    const decoded = pageText
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, '"')
      .replace(/&#x2f;/gi, "/")
      .replace(/&#47;/g, "/");
    const candidates = isAbsolute
      ? [value, value.replace(/\/$/, "")]
      : [value, value.replace(/\/$/, ""), resolved.pathname];
    return candidates.some((candidate) => candidate.length > 1 && decoded.includes(candidate))
      ? value
      : null;
  } catch {
    return null;
  }
}
