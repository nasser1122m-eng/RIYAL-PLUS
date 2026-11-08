import { and, eq, gt, ilike, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  aiTasksTable,
  companiesTable,
  creditCardsTable,
  db,
  fieldHistoryTable,
  offerAgentAssetsTable,
  offerAgentRunChangesTable,
  offerAgentRunsTable,
  offerCardsTable,
  offersTable,
  sourcesTable,
  type OfferRunMode,
} from "@workspace/db";
import { fieldLabel } from "../registry";
import { createTaskTx, logAgent, reconcileStaleRuns, transition } from "../tasks";
import type { AgentModule, PlanInput, PlanResult, TaskContext } from "../types";
import { downloadOfficialImage, persistOfficialOfferAsset } from "./card-images";
import { fetchPage } from "../research/fetch";
import { structuredCompletion } from "../llm";
import { extractNumbers } from "../llm";
import { sameSiteUrl } from "./shared";

const riyadhDate = (): string => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());

const identityPart = (value: unknown): string =>
  String(value ?? "").toLocaleLowerCase("ar").normalize("NFKC")
    .replace(/[\u064B-\u065F]/g, "").replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي").replace(/[^a-z0-9\u0600-\u06ff]+/gi, " ").trim();
const OFFER_CATEGORIES = ["travel", "hotels", "flights", "dining", "shopping", "fashion", "electronics", "entertainment", "cars", "delivery", "health_beauty"] as const;
const DISCOUNT_TYPES = ["percent", "fixed", "cashback", "points", "other"] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function offerIdentity(input: {
  companyId: number; cardIds: number[]; benefitType: string; titleAr?: string;
  startsAt?: string | null; expiresAt?: string | null; terms?: string | null;
}): string {
  return [
    input.companyId, [...input.cardIds].sort((a, b) => a - b).join(","),
    identityPart(input.titleAr), identityPart(input.benefitType),
    input.startsAt ?? "", input.expiresAt ?? "", identityPart(input.terms),
  ].join("|");
}
export function offerOverlapIdentity(input: { companyId: number; titleAr: string; benefitType: string }): string {
  return [input.companyId, identityPart(input.titleAr), identityPart(input.benefitType)].join("|");
}
export function mergedOfferIdentity(existing: Record<string, unknown> | null | undefined, patch: Partial<Candidate>, companyId: number, cardIds: number[]): string {
  const state = { ...(existing ?? {}), ...Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)) };
  return offerIdentity({
    companyId,
    cardIds,
    titleAr: String(state.titleAr ?? ""),
    benefitType: String(state.benefitType ?? state.discountType ?? "discount"),
    startsAt: state.startsAt as string | null | undefined,
    expiresAt: state.expiresAt as string | null | undefined,
    terms: state.termsAr as string | null | undefined,
  });
}
export function selectTargetCandidates(candidates: Candidate[], target: { companyNameAr: string; titleAr: string; benefitType?: string; cardIds: number[]; sourceUrl?: string; startsAt?: string | null; expiresAt?: string | null; termsAr?: string | null }): Candidate[] {
  const base = candidates.filter((candidate) =>
    identityPart(candidate.companyNameAr) === identityPart(target.companyNameAr) &&
    (!target.benefitType || identityPart(candidate.benefitType ?? candidate.discountType) === identityPart(target.benefitType)) &&
    (!target.sourceUrl || candidate.sourceUrl === target.sourceUrl || !!sameSiteUrl(candidate.sourceUrl, target.sourceUrl)) &&
    periodsOverlap(candidate, target) &&
    (!candidate.termsAr || !target.termsAr || identityPart(candidate.termsAr) === identityPart(target.termsAr)) &&
    (identityPart(candidate.titleAr) === identityPart(target.titleAr) ||
      identityPart(candidate.titleAr).includes(identityPart(target.titleAr)) ||
      identityPart(target.titleAr).includes(identityPart(candidate.titleAr))),
  );
  const targetCards = new Set(target.cardIds);
  const overlapping = base.filter((candidate) => candidate.cardIds.some((id) => targetCards.has(id)));
  return overlapping.length ? overlapping : base.length === 1 ? base : [];
}
export function canReactivate(expiresAt: string | null | undefined, today: string): boolean {
  return expiresAt !== undefined && expiresAt !== null && expiresAt >= today;
}
export function periodsOverlap(a: { startsAt?: string | null; expiresAt?: string | null }, b: { startsAt?: string | null; expiresAt?: string | null }): boolean {
  const aStart = a.startsAt ?? "0000-01-01", aEnd = a.expiresAt ?? "9999-12-31";
  const bStart = b.startsAt ?? "0000-01-01", bEnd = b.expiresAt ?? "9999-12-31";
  return aStart <= bEnd && bStart <= aEnd;
}

function slugify(value: string): string {
  return identityPart(value).replace(/\s+/g, "-").slice(0, 90) || `merchant-${Date.now()}`;
}

type Candidate = {
  companyNameAr: string; companyNameEn?: string; companyWebsite?: string;
  companyLogoUrl?: string; titleAr: string; descriptionAr?: string;
  category?: string; discountType?: string; discountPercent?: number;
  discountValueAr?: string; eligibilityAr?: string; termsAr?: string;
  startsAt?: string | null; expiresAt?: string | null; sourceUrl: string;
  sourceNameAr?: string; sourceId?: number; benefitType?: string;
  cardIds: number[]; evidenceQuote: string;
  cardEvidence?: Array<{ cardId: number; evidenceQuote: string }>;
  fieldEvidence?: Record<string, string>;
  imageUrl?: string;
  imageUrlProven?: boolean;
};

export function missingRequiredOfferInformation(
  candidate: Pick<
    Candidate,
    | "companyNameAr"
    | "titleAr"
    | "descriptionAr"
    | "category"
    | "discountType"
    | "discountPercent"
    | "discountValueAr"
    | "sourceUrl"
    | "evidenceQuote"
    | "cardIds"
    | "cardEvidence"
  >,
): string[] {
  const missing: string[] = [];
  if (!candidate.companyNameAr.trim()) missing.push("companyNameAr");
  if (!candidate.titleAr.trim()) missing.push("titleAr");
  if (!candidate.descriptionAr?.trim()) missing.push("descriptionAr");
  if (!candidate.category) missing.push("category");
  if (!candidate.discountType) missing.push("discountType");
  if (
    candidate.discountPercent == null &&
    !candidate.discountValueAr?.trim()
  ) {
    missing.push("discountValue");
  }
  if (!candidate.sourceUrl.trim()) missing.push("sourceUrl");
  if (!candidate.evidenceQuote.trim()) missing.push("evidenceQuote");
  if (!candidate.cardIds.length) missing.push("cardIds");
  if (
    !candidate.cardEvidence?.length ||
    candidate.cardEvidence.length !== new Set(candidate.cardIds).size
  ) {
    missing.push("cardEvidence");
  }
  return missing;
}

const ExtractedCandidateObject = z.object({
  companyNameAr: z.string().min(1), companyNameEn: z.string().optional(),
  companyWebsite: z.string().url().optional(), companyLogoUrl: z.string().url().optional(),
  titleAr: z.string().min(1), descriptionAr: z.string().optional(),
  category: z.enum(OFFER_CATEGORIES).optional(), discountType: z.enum(DISCOUNT_TYPES).optional(),
  discountPercent: z.number().optional(), discountValueAr: z.string().optional(),
  eligibilityAr: z.string().optional(), termsAr: z.string().optional(),
  startsAt: z.string().regex(DATE).nullable().optional(), expiresAt: z.string().regex(DATE).nullable().optional(),
  benefitType: z.string().optional(), cardIds: z.array(z.number().int()).min(1),
  cardEvidence: z.array(z.object({ cardId: z.number().int(), evidenceQuote: z.string().min(4) })).min(1),
  evidenceQuote: z.string().min(4), sourceUrl: z.string().url(),
  imageUrl: z.string().url().optional(),
  fieldEvidence: z.record(z.string(), z.string().min(1)).optional(),
});
const ExtractedCandidates = z.array(ExtractedCandidateObject).min(1).max(50);

async function extractCandidateFromOfficialPage(ctx: TaskContext): Promise<Candidate[]> {
  const source = ctx.task.payload.sourceId
    ? (await db.select().from(sourcesTable).where(eq(sourcesTable.id, Number(ctx.task.payload.sourceId))).limit(1))[0]
    : null;
  let url = source?.url;
  if (!url && ctx.task.entityId) {
    const offer = (await db.select().from(offersTable).where(eq(offersTable.id, ctx.task.entityId)).limit(1))[0];
    url = offer?.sourceUrl ?? undefined;
  }
  if (!url) return [];
  const page = await fetchPage(url);
  if (page.status !== "ok") {
    await ctx.log(`تعذر فحص المصدر الرسمي: ${page.error ?? "خطأ غير معروف"}`, "warn");
    return [];
  }
  const extracted = await structuredCompletion({
    model: "gpt-6-astra", purpose: "offers:direct-extraction",
    schema: ExtractedCandidates,
    system: "أنت مستخرج عروض بطاقات سعودية. استخرج مصفوفة عرض واحد موثق، واربطه ببطاقات محددة عبر أرقامها المذكورة صراحة. لا تخمّن بطاقة أو بنكاً. لكل بطاقة أرفق cardEvidence حرفياً من الصفحة يتضمن اسمها أو رقمها، ولا تقبل تعميماً مثل جميع بطاقات البنك.",
    user: `المصدر الرسمي: ${page.finalUrl}\nالنص:\n${page.text.slice(0, 60000)}\nقائمة البطاقات المتاحة:\n${JSON.stringify(await db.select({ id: creditCardsTable.id, nameAr: creditCardsTable.nameAr }).from(creditCardsTable))}`,
  });
  const cardNames = new Map((await db.select({ id: creditCardsTable.id, nameAr: creditCardsTable.nameAr }).from(creditCardsTable)).map((card) => [card.id, card.nameAr]));
  return extracted.data.filter((item) => page.text.includes(item.evidenceQuote) &&
    item.evidenceQuote.includes(item.titleAr) &&
    validateCardEvidence({ ...item, pageText: page.text, cardNames }))
    .map((item) => {
      const proven = provenFields(item, page.text);
      const clean = { companyNameAr: item.companyNameAr, companyNameEn: item.companyNameEn,
        companyWebsite: item.companyWebsite, companyLogoUrl: item.companyLogoUrl,
        titleAr: item.titleAr, descriptionAr: item.descriptionAr, category: item.category,
        discountType: item.discountType, discountValueAr: item.discountValueAr,
        benefitType: item.benefitType,
        cardIds: item.cardIds, cardEvidence: item.cardEvidence, evidenceQuote: item.evidenceQuote,
        imageUrl: item.imageUrl,
        imageUrlProven: !!item.imageUrl && page.text.includes(item.imageUrl),
        fieldEvidence: item.fieldEvidence,
        ...proven, sourceUrl: page.finalUrl, sourceNameAr: source?.nameAr ?? "مصدر رسمي", sourceId: source?.id ?? undefined };
      return Object.fromEntries(Object.entries(clean).filter(([, value]) => value !== undefined)) as Candidate;
    });
}

export function extractOfferCandidate(payload: Record<string, unknown>): Candidate | null {
  const c = (payload.candidate ?? payload.extracted) as Partial<Candidate> | undefined;
  if (!c || typeof c.companyNameAr !== "string" || typeof c.titleAr !== "string" ||
      typeof c.sourceUrl !== "string" || !Array.isArray(c.cardIds) ||
      !Array.isArray(c.cardEvidence) || typeof c.evidenceQuote !== "string" || !c.evidenceQuote.trim()) return null;
  const parsed = ExtractedCandidateObject.safeParse(c);
  if (!parsed.success) return null;
  const cardIds = c.cardIds.filter((id): id is number => Number.isInteger(id));
  if (!cardIds.length) return null;
  const clean = { ...parsed.data, cardIds } as Candidate;
  for (const field of ["discountPercent", "discountValueAr", "eligibilityAr", "termsAr", "startsAt", "expiresAt"]) {
    if (clean[field as keyof Candidate] !== undefined && !clean.fieldEvidence?.[field]) delete (clean as Record<string, unknown>)[field];
  }
  return clean;
}
export function validateCardEvidence(input: { cardIds: number[]; cardEvidence?: Array<{ cardId: number; evidenceQuote: string }>; pageText: string; cardNames: Map<number, string> }): boolean {
  const normalize = (value: string) => value.toLocaleLowerCase("ar").normalize("NFKC").replace(/[\u064B-\u065F]/g, "").replace(/\s+/g, " ").trim();
  if (!input.cardEvidence || input.cardEvidence.length !== new Set(input.cardIds).size) return false;
  return input.cardIds.every((id) => {
    const item = input.cardEvidence!.find((entry) => entry.cardId === id);
    const name = input.cardNames.get(id);
    return !!item && !!name && input.pageText.includes(item.evidenceQuote) &&
      normalize(item.evidenceQuote).includes(normalize(name)) &&
      !/جميع بطاقات|كل بطاقات|بطاقات البنك|أي بطاقة/.test(item.evidenceQuote);
  });
}
export function provenFields(candidate: Candidate, pageText: string): Partial<Candidate> {
  const result: Partial<Candidate> = { companyNameAr: candidate.companyNameAr, titleAr: candidate.titleAr, sourceUrl: candidate.sourceUrl, cardIds: candidate.cardIds, cardEvidence: candidate.cardEvidence, evidenceQuote: candidate.evidenceQuote };
  for (const field of ["discountPercent", "discountValueAr", "eligibilityAr", "termsAr", "startsAt", "expiresAt"]) {
    const value = candidate[field as keyof Candidate];
    const quote = candidate.fieldEvidence?.[field];
    if (value !== undefined && quote && pageText.includes(quote)) {
      const numbers = extractNumbers(String(value));
      if ([...numbers].every((number) => extractNumbers(quote).has(number)) &&
          (field === "discountValueAr" || field === "eligibilityAr" || numbers.size > 0 || field === "termsAr")) {
        (result as Record<string, unknown>)[field] = value;
      }
    }
  }
  return result;
}
export const eligibleCardIds = (candidate: Pick<Candidate, "cardIds" | "evidenceQuote">): number[] =>
  candidate.cardIds.length > 0 && candidate.evidenceQuote.trim() ? [...new Set(candidate.cardIds)] : [];

export async function terminalizeOfferTaskTx(tx: any, input: { taskId: number; runId: number; status: "published" | "archived" | "conflict"; outcome: Record<string, number>; result?: Record<string, unknown>; errorAr?: string | null; resultSummaryAr?: string | null }): Promise<void> {
    const [claimed] = await tx.update(aiTasksTable).set({
      status: input.status, result: input.result ?? null, finishedAt: new Date(),
      lockedAt: null, lockedBy: null, updatedAt: new Date(),
      errorAr: input.errorAr ?? null, resultSummaryAr: input.resultSummaryAr ?? null,
      offerRunCountedAt: new Date(), offerRunOutcome: input.status,
    }).where(and(eq(aiTasksTable.id, input.taskId), isNull(aiTasksTable.offerRunCountedAt))).returning({ id: aiTasksTable.id });
    if (!claimed) return;
    const [run] = await tx.select().from(offerAgentRunsTable).where(eq(offerAgentRunsTable.id, input.runId)).for("update").limit(1);
    if (!run) return;
    const changes: Record<string, unknown> = { cursor: sql`${offerAgentRunsTable.cursor} + 1` };
    for (const [field, amount] of Object.entries(input.outcome)) if (amount) changes[field] = sql`${offerAgentRunsTable[field as keyof typeof offerAgentRunsTable]} + ${amount}`;
    const [progress] = await tx.update(offerAgentRunsTable).set(changes as never).where(eq(offerAgentRunsTable.id, input.runId)).returning();
    const open = await tx.select({ id: aiTasksTable.id }).from(aiTasksTable).where(and(
      sql`${aiTasksTable.payload}->>'runId' = ${String(input.runId)}`,
      eq(aiTasksTable.agentKey, "offers_agent"),
      eq(aiTasksTable.agentKey, "offers_agent"),
      inArray(aiTasksTable.status, ["new", "researching", "verifying", "content_generation", "needs_human_review"]),
    ));
    if (progress && progress.cursor >= progress.total && !open.length) await tx.update(offerAgentRunsTable).set({
        status: progress.failed || progress.conflicts ? "completed_with_errors" : "completed", lockKey: null, finishedAt: new Date(),
    }).where(and(eq(offerAgentRunsTable.id, input.runId), eq(offerAgentRunsTable.status, "running")));
}
export async function terminalizeOfferTask(input: { taskId: number; runId: number; status: "published" | "archived" | "conflict"; outcome: Record<string, number>; result?: Record<string, unknown>; errorAr?: string | null; resultSummaryAr?: string | null }): Promise<void> {
  await db.transaction((tx) => terminalizeOfferTaskTx(tx, input));
}

async function checkExpired(ctx: TaskContext): Promise<void> {
  await transition(ctx.task.id, "researching", { keepLock: true, noteAr: "بدأ الفحص الحسابي لتواريخ انتهاء العروض." });
  const today = riyadhDate();
  const now = new Date();
  const expired = await db.select().from(offersTable).where(and(
    isNull(offersTable.archivedAt), lt(offersTable.expiresAt, today), ne(offersTable.status, "expired"),
  ));
  let archived = 0;
  for (const offer of expired) {
    const changed = await db.transaction(async (tx) => {
      const [updated] = await tx.update(offersTable).set({ status: "expired", archivedAt: now, updatedAt: now })
        .where(and(eq(offersTable.id, offer.id), isNull(offersTable.archivedAt))).returning({ id: offersTable.id });
      if (!updated) return false;
      if (Number(ctx.task.payload.runId)) {
        await tx.insert(offerAgentRunChangesTable).values({
          runId: Number(ctx.task.payload.runId),
          entityType: "offer",
          entityId: offer.id,
          beforeData: offer as unknown as Record<string, unknown>,
          afterData: {
            ...(offer as unknown as Record<string, unknown>),
            status: "expired",
            archivedAt: now,
            updatedAt: now,
          },
          changedFields: ["status", "archivedAt"],
          sourceUrl: offer.sourceUrl,
        });
      }
      await tx.insert(fieldHistoryTable).values([
        { entityType: "offer", entityId: offer.id, field: "status", labelAr: fieldLabel("offer", "status"), oldValue: offer.status, newValue: "expired", changedByAgent: "offers_agent" },
        { entityType: "offer", entityId: offer.id, field: "archivedAt", labelAr: "تاريخ الأرشفة", oldValue: null, newValue: now.toISOString(), changedByAgent: "offers_agent" },
      ]);
      return true;
    });
    if (changed) archived++;
  }
  const week = new Date(`${today}T00:00:00+03:00`);
  week.setDate(week.getDate() + 7);
  const upcoming = await db.select().from(offersTable).where(and(
    isNull(offersTable.archivedAt), gt(offersTable.expiresAt, today),
    lt(offersTable.expiresAt, week.toISOString().slice(0, 10)),
  ));
  if (Number(ctx.task.payload.runId)) await terminalizeOfferTask({ taskId: ctx.task.id, runId: Number(ctx.task.payload.runId), status: "published", outcome: { archived }, result: { archived, expiringSoon: upcoming.length } });
  if (!Number(ctx.task.payload.runId)) await transition(ctx.task.id, "published", {
    noteAr: `تمت أرشفة ${archived} عرض منتهٍ، و${upcoming.length} عروض ستنتهي خلال أسبوع.`,
    resultSummaryAr: `أرشفة ${archived} وتحقق من ${upcoming.length} عروض قريبة الانتهاء.`,
    result: { archived, expiringSoon: upcoming.length },
  });
}

export async function applyCandidate(
  ctx: TaskContext,
  candidate: Candidate,
  runId: number,
  targetOfferId?: number,
  options: {
    persistImage?: (imageUrl: string) => Promise<string>;
  } = {},
): Promise<"added" | "updated" | "conflict" | "skipped"> {
  const missingInformation = missingRequiredOfferInformation(candidate);
  if (missingInformation.length) {
    await ctx.log(
      `تم تخطي العرض لأن معلوماته المطلوبة غير مكتملة: ${missingInformation.join("، ")}.`,
      "warn",
    );
    return "skipped";
  }
  // Card links are explicit evidence from the source; never infer all cards by bank.
  const requestedCardIds = eligibleCardIds(candidate);
  const cards = await db.select({ id: creditCardsTable.id }).from(creditCardsTable)
    .where(sql`${creditCardsTable.id} in (${sql.join(requestedCardIds.map((id) => sql`${id}`), sql`, `)})`);
  if (!cards.length || cards.length !== requestedCardIds.length) return "conflict";
  const quotedTerms = candidate.termsAr?.trim();
  if (
    !candidate.evidenceQuote.includes(candidate.titleAr) &&
    (!quotedTerms || !candidate.evidenceQuote.includes(quotedTerms))
  ) return "conflict";
  let persistedLogoUrl: string | null = null;
  if (candidate.companyLogoUrl && sameSiteUrl(candidate.companyLogoUrl, candidate.sourceUrl)) {
    try {
      const image = await downloadOfficialImage(candidate.companyLogoUrl);
      persistedLogoUrl = (await persistOfficialOfferAsset({
        data: image.data, contentType: image.contentType, sourceUrl: image.finalUrl,
      })).objectPath;
    } catch (error) {
      await ctx.log(`تعذر حفظ أصل التاجر الرسمي: ${error instanceof Error ? error.message : String(error)}`, "warn");
    }
  }
  const targetOffer = targetOfferId
    ? (
        await db
          .select({ imageUrl: offersTable.imageUrl })
          .from(offersTable)
          .where(eq(offersTable.id, targetOfferId))
          .limit(1)
      )[0]
    : null;
  let persistedImageUrl: string | null = null;
  if (
    !targetOffer?.imageUrl &&
    candidate.imageUrl &&
    (sameSiteUrl(candidate.imageUrl, candidate.sourceUrl) || candidate.imageUrlProven)
  ) {
    try {
      if (options.persistImage) {
        persistedImageUrl = await options.persistImage(candidate.imageUrl);
      } else {
        const image = await downloadOfficialImage(candidate.imageUrl);
        persistedImageUrl = (
          await persistOfficialOfferAsset({
            data: image.data,
            contentType: image.contentType,
            sourceUrl: image.finalUrl,
          })
        ).objectPath;
      }
    } catch (error) {
      await ctx.log(`تعذر حفظ صورة العرض الرسمية: ${error instanceof Error ? error.message : String(error)}`, "warn");
    }
  }
  const effectiveImageUrl = persistedImageUrl ?? targetOffer?.imageUrl ?? null;
  if (!effectiveImageUrl) {
    await ctx.log(
      "تم تخطي العرض لأن صورة عرض رسمية محفوظة مطلوبة.",
      "warn",
    );
    return "skipped";
  }
  return db.transaction(async (tx) => {
    const [companyExisting] = await tx.select().from(companiesTable).where(
      or(eq(companiesTable.slug, slugify(candidate.companyNameAr)), ilike(companiesTable.nameAr, candidate.companyNameAr)),
    ).limit(1);
    const company = companyExisting ?? (await tx.insert(companiesTable).values({
      slug: slugify(candidate.companyNameAr), nameAr: candidate.companyNameAr,
      nameEn: candidate.companyNameEn ?? candidate.companyNameAr, category: (candidate.category ?? "shopping") as never,
      website: candidate.companyWebsite ?? null, logoUrl: persistedLogoUrl,
      source: candidate.sourceNameAr ?? "مصدر رسمي", sourceUrl: candidate.sourceUrl,
    }).returning())[0];
    if (!company) throw new Error("تعذر إنشاء شركة التاجر.");
    if (!companyExisting) {
      await tx.insert(offerAgentRunChangesTable).values({
        runId, entityType: "company", entityId: company.id, beforeData: null,
        afterData: company as unknown as Record<string, unknown>,
        changedFields: Object.keys(company), sourceUrl: candidate.sourceUrl,
        sourceId: candidate.sourceId ?? null,
      });
    }
    const cardIds = cards.map((c) => c.id);
    const identityKey = offerIdentity({
      companyId: company.id, cardIds, benefitType: candidate.benefitType ?? candidate.discountType ?? "discount",
      startsAt: candidate.startsAt, expiresAt: candidate.expiresAt, terms: candidate.termsAr, titleAr: candidate.titleAr,
    });
    const reactivate = canReactivate(candidate.expiresAt, riyadhDate());
    const values = {
      companyId: company.id, titleAr: candidate.titleAr, descriptionAr: candidate.descriptionAr ?? "",
      category: (candidate.category ?? "shopping") as never, discountType: (candidate.discountType ?? "percent") as never,
      discountPercent: candidate.discountPercent ?? null, discountValueAr: candidate.discountValueAr ?? "",
      eligibilityAr: candidate.eligibilityAr ?? "", startsAt: candidate.startsAt ?? null, expiresAt: candidate.expiresAt ?? null,
      termsAr: candidate.termsAr ?? null, source: candidate.sourceNameAr ?? "مصدر رسمي", sourceUrl: candidate.sourceUrl,
      imageUrl: effectiveImageUrl, identityKey, status: reactivate ? "active" as never : "expired" as never,
      archivedAt: reactivate ? null : new Date(),
      updatedAt: new Date(),
    };
    const [existing] = targetOfferId
      ? await tx.select().from(offersTable).where(eq(offersTable.id, targetOfferId)).for("update").limit(1)
      : await tx.select().from(offersTable).where(eq(offersTable.identityKey, identityKey)).for("update").limit(1);
    const overlapRows = !existing && !targetOfferId
      ? await tx.select().from(offersTable).where(eq(offersTable.companyId, company.id)).for("update")
      : [];
    let overlap;
    for (const row of overlapRows) {
      if ((row.archivedAt && !candidate.expiresAt) ||
          (row.archivedAt && (!candidate.expiresAt || candidate.expiresAt < riyadhDate())) ||
          offerOverlapIdentity({ companyId: row.companyId, titleAr: row.titleAr, benefitType: row.discountType }) !==
          offerOverlapIdentity({ companyId: company.id, titleAr: candidate.titleAr, benefitType: candidate.benefitType ?? candidate.discountType ?? "discount" }) ||
          !periodsOverlap(row, candidate)) continue;
      const rowCards = (await tx.select({ cardId: offerCardsTable.cardId }).from(offerCardsTable).where(eq(offerCardsTable.offerId, row.id))).map((item) => item.cardId).sort();
      const candidateCards = [...cardIds].sort();
      const cardsCompatible = JSON.stringify(rowCards) === JSON.stringify(candidateCards);
      const termsCompatible = !row.termsAr || !candidate.termsAr || identityPart(row.termsAr) === identityPart(candidate.termsAr);
      if (cardsCompatible && termsCompatible) { overlap = row; break; }
    }
    const matched = existing ?? overlap;
    if (matched) {
      (values as Record<string, unknown>).identityKey = mergedOfferIdentity(matched as unknown as Record<string, unknown>, candidate, company.id, cardIds);
      for (const field of ["descriptionAr", "discountPercent", "discountValueAr", "eligibilityAr", "termsAr", "startsAt", "expiresAt"]) {
        if (candidate[field as keyof Candidate] === undefined) delete (values as Record<string, unknown>)[field];
      }
      // An offer that already has a stored image keeps it; images are only
      // added where missing.
      if (matched.imageUrl) {
        (values as Record<string, unknown>).imageUrl = matched.imageUrl;
      }
      for (const field of ["category", "discountType"]) {
        if (candidate[field as keyof Candidate] === undefined) delete (values as Record<string, unknown>)[field];
      }
      if (candidate.expiresAt === undefined) {
        delete (values as Record<string, unknown>).status;
        delete (values as Record<string, unknown>).archivedAt;
      }
    } else if (candidate.expiresAt === undefined) {
      (values as Record<string, unknown>).status = "active";
      (values as Record<string, unknown>).archivedAt = null;
    }
    let offer = matched;
    let outcome: "added" | "updated" = "updated";
    if (!offer) {
      offer = (await tx.insert(offersTable).values(values).returning())[0];
      outcome = "added";
    } else {
      const [updated] = await tx.update(offersTable).set(values).where(eq(offersTable.id, offer.id)).returning();
      offer = updated;
    }
    if (!offer) throw new Error("تعذر حفظ العرض.");
    const before = matched ? (matched as unknown as Record<string, unknown>) : null;
    const previousCardRows = matched
      ? await tx.select({ cardId: offerCardsTable.cardId }).from(offerCardsTable).where(eq(offerCardsTable.offerId, matched.id))
      : [];
    const after = offer as unknown as Record<string, unknown>;
    const beforeWithLinks = before ? { ...before, offerCardIds: previousCardRows.map((row) => row.cardId) } : null;
    const afterWithLinks = { ...after, offerCardIds: cardIds };
    await tx.insert(offerAgentRunChangesTable).values({
      runId, entityType: "offer", entityId: offer.id, beforeData: beforeWithLinks, afterData: afterWithLinks,
      changedFields: [...Object.keys(values), "offerCardIds"], sourceUrl: candidate.sourceUrl, sourceId: candidate.sourceId ?? null,
    });
    await tx.delete(offerCardsTable).where(eq(offerCardsTable.offerId, offer.id));
    await tx.insert(offerCardsTable).values(cardIds.map((cardId) => ({ offerId: offer!.id, cardId })));
    const assetPaths = [persistedLogoUrl, persistedImageUrl].filter((path): path is string => !!path);
    if (assetPaths.length) {
      await tx.update(offerAgentAssetsTable).set({ companyId: company.id, offerId: offer.id })
        .where(sql`${offerAgentAssetsTable.objectPath} in (${sql.join(assetPaths.map((path) => sql`${path}`), sql`, `)})`);
    }
    const evidencedFields = ["titleAr", "companyId", "descriptionAr", "category", "discountType", "discountPercent", "discountValueAr", "eligibilityAr", "termsAr", "startsAt", "expiresAt"]
      .filter((field) => Object.prototype.hasOwnProperty.call(values, field) &&
        (["titleAr", "companyId", "descriptionAr", "category", "discountType"].includes(field) || !!candidate.fieldEvidence?.[field]));
    if (evidencedFields.length) await tx.insert(fieldHistoryTable).values(evidencedFields.map((field) => ({
      entityType: "offer" as const, entityId: offer!.id, field, labelAr: fieldLabel("offer", field),
      oldValue: before?.[field] ?? null, newValue: after[field], sourceUrl: candidate.sourceUrl,
      sourceId: candidate.sourceId ?? null, changedByAgent: "offers_agent" as const,
      evidenceQuote: candidate.fieldEvidence?.[field] ?? candidate.evidenceQuote, evidenceConfidence: 0.9,
    })));
    return outcome;
  });
}

export const offersAgent: AgentModule = {
  key: "offers_agent",
  async plan(input: PlanInput): Promise<PlanResult> {
    const mode = (input.scope?.mode ?? "update_all") as OfferRunMode;
    let run; let taskIds: number[] = [];
    await reconcileStaleRuns();
    try {
      ({ run, taskIds } = await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext('offers_agent'))`);
        const [busy] = await tx.select({ id: offerAgentRunsTable.id }).from(offerAgentRunsTable)
          .where(or(eq(offerAgentRunsTable.status, "running"), sql`${offerAgentRunsTable.lockKey} is not null`)).limit(1);
        if (busy) { const e = new Error("يوجد تشغيل لوكيل العروض حالياً."); e.name = "OffersAgentOverlap"; throw e; }
        const [created] = await tx.insert(offerAgentRunsTable).values({ mode, lockKey: "offers_agent", createdByUserId: input.userId ?? null }).returning();
        const tasks = [];
        if (mode === "update_all") {
          tasks.push(await createTaskTx(tx, {
            agentKey: "offers_agent", originAgentKey: "offers_agent", type: "check_expired_offers",
            titleAr: "أرشفة العروض المنتهية", payload: { directApply: true, runId: created!.id, mode },
            createdByUserId: input.userId, allowDuplicate: true,
          }));
          const rows = (await tx.select().from(offersTable)).filter((offer) =>
            !!offer.sourceUrl && /^https?:\/\//i.test(offer.sourceUrl),
          );
          for (const offer of rows) tasks.push(await createTaskTx(tx, {
            agentKey: "offers_agent", originAgentKey: "offers_agent", type: "research_entity",
            entityType: "offer", entityId: offer.id, entityNameAr: offer.titleAr,
            titleAr: `تحديث مباشر لعرض ${offer.titleAr}`, payload: { directApply: true, runId: created!.id, mode, offerId: offer.id },
            createdByUserId: input.userId, allowDuplicate: true,
          }));
        } else {
          const sources = await tx.select().from(sourcesTable).where(and(
            eq(sourcesTable.isListing, true), eq(sourcesTable.isActive, true),
            or(eq(sourcesTable.sourceType, "official_website"), eq(sourcesTable.sourceType, "official_terms"), eq(sourcesTable.sourceType, "regulator")),
          ));
          for (const source of sources) tasks.push(await createTaskTx(tx, {
            agentKey: "offers_agent", originAgentKey: "offers_agent", type: "discover_entities",
            entityType: "offer", entityId: source.entityId ?? undefined, entityNameAr: source.nameAr,
            titleAr: `اكتشاف عروض ${source.nameAr}`, payload: { directApply: true, runId: created!.id, mode, sourceId: source.id },
            createdByUserId: input.userId, allowDuplicate: true,
          }));
        }
        taskIds = tasks.map((task) => task.id);
        run = (await tx.update(offerAgentRunsTable).set({ total: taskIds.length }).where(eq(offerAgentRunsTable.id, created!.id)).returning())[0];
        return { run, taskIds };
      }));
    } catch (error) {
      if (error instanceof Error && error.name === "OffersAgentOverlap") return { createdTasks: 0, summaryAr: "يوجد تشغيل لوكيل العروض حالياً. انتظر اكتماله.", details: { mode, overlapping: true } };
      throw error;
    }
    if (!taskIds.length) {
      await db.update(offerAgentRunsTable).set({
        status: "completed", lockKey: null, finishedAt: new Date(),
      }).where(and(eq(offerAgentRunsTable.id, run!.id), eq(offerAgentRunsTable.status, "running")));
    }
    return { createdTasks: taskIds.length, summaryAr: `بدأ تشغيل ${mode === "add_new" ? "إضافة الجديد" : "تحديث الكل"} وأنشأ ${taskIds.length} مهام قابلة للاستئناف.`, details: { runId: run!.id, mode, taskIds } };
  },
  async handleTask(ctx) {
    if (ctx.task.type === "check_expired_offers") return checkExpired(ctx);
    const runId = Number(ctx.task.payload.runId);
    let candidates = extractOfferCandidate(ctx.task.payload)
      ? [extractOfferCandidate(ctx.task.payload)!]
      : await extractCandidateFromOfficialPage(ctx);
    if (ctx.task.payload.mode === "update_all" && ctx.task.payload.offerId) {
      const target = (await db.select({ offer: offersTable, company: companiesTable })
        .from(offersTable).innerJoin(companiesTable, eq(companiesTable.id, offersTable.companyId))
        .where(eq(offersTable.id, Number(ctx.task.payload.offerId))).limit(1))[0];
      if (target) {
        candidates = selectTargetCandidates(candidates, {
          companyNameAr: target.company.nameAr, titleAr: target.offer.titleAr,
          benefitType: target.offer.discountType, cardIds: (await db.select({ cardId: offerCardsTable.cardId }).from(offerCardsTable).where(eq(offerCardsTable.offerId, target.offer.id))).map((row) => row.cardId),
          sourceUrl: target.offer.sourceUrl ?? undefined,
          startsAt: target.offer.startsAt, expiresAt: target.offer.expiresAt, termsAr: target.offer.termsAr,
        });
        if (candidates.length > 1) {
          await terminalizeOfferTask({ taskId: ctx.task.id, runId, status: "conflict", outcome: { conflicts: 1 }, result: { conflict: "multiple_target_candidates" } });
          return;
        }
      }
    }
    if (!candidates.length) {
      await terminalizeOfferTask({ taskId: ctx.task.id, runId: runId, status: "archived", outcome: { skipped: 1 }, result: { skipped: true } });
      return;
    }
    await transition(ctx.task.id, "researching", { keepLock: true, noteAr: "بدأ تطبيق عروض موثقة من مصدر رسمي." });
    const outcomeCounts = { added: 0, updated: 0, conflicts: 0, skipped: 0 };
    for (const candidate of candidates) {
      const next = await applyCandidate(ctx, candidate, runId, Number(ctx.task.payload.offerId) || undefined);
      if (next === "added") outcomeCounts.added++;
      else if (next === "updated") outcomeCounts.updated++;
      else if (next === "conflict") outcomeCounts.conflicts++;
      else outcomeCounts.skipped++;
    }
    await terminalizeOfferTask({ taskId: ctx.task.id, runId, status: outcomeCounts.conflicts ? "conflict" : "published", outcome: outcomeCounts, result: outcomeCounts });
  },
};