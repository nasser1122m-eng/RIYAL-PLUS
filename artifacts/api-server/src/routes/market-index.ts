import { Router, type IRouter } from "express";
import { and, desc, eq, gt, lt, sql } from "drizzle-orm";
import { db, marketIndexEditionsTable, type MarketIndexEditionRow } from "@workspace/db";
import {
  DeleteMarketIndexDraftParams,
  GenerateMarketIndexDraftBody,
  GenerateMarketIndexDraftResponse,
  GetAdminMarketIndexEditionParams,
  GetAdminMarketIndexEditionResponse,
  GetMarketIndexEditionParams,
  GetMarketIndexEditionResponse,
  GetMarketIndexResponse,
  ListAdminMarketIndexResponse,
  PublishMarketIndexEditionParams,
  PublishMarketIndexEditionResponse,
  UpdateMarketIndexDraftBody,
  UpdateMarketIndexDraftParams,
  UpdateMarketIndexDraftResponse,
  type MarketIndexContent,
  type MarketIndexEdition,
  type MarketIndexSummary,
} from "@workspace/api-zod";
import { loadCatalog } from "../lib/catalog";
import { audit } from "../lib/audit";
import { requireAdmin } from "../lib/auth";
import { HttpError } from "../lib/http";
import {
  buildMarketIndex,
  currentMonthRiyadh,
  editionTitleAr,
  monthLabelAr,
  type MarketIndexBaseline,
} from "../lib/market-index";

const router: IRouter = Router();
const t = marketIndexEditionsTable;
/**
 * Transaction-scoped advisory lock taken by every publish. Publishing one month changes the
 * comparison base of every other draft, so publications are serialized across all editions,
 * not just per row; the chronology and comparison checks run inside the lock.
 */
const PUBLISH_LOCK_KEY = 7_158_001;

const contentOf = (row: MarketIndexEditionRow) => row.content as unknown as MarketIndexContent;

function serializeEdition(row: MarketIndexEditionRow): MarketIndexEdition {
  return {
    id: row.id,
    month: row.month,
    monthLabelAr: monthLabelAr(row.month),
    titleAr: editionTitleAr(row.month),
    status: row.status,
    introAr: row.introAr,
    generatedAt: row.generatedAt,
    publishedAt: row.publishedAt,
    content: contentOf(row),
  };
}
function serializeSummary(row: MarketIndexEditionRow): MarketIndexSummary {
  return {
    id: row.id,
    month: row.month,
    monthLabelAr: monthLabelAr(row.month),
    titleAr: editionTitleAr(row.month),
    status: row.status,
    generatedAt: row.generatedAt,
    publishedAt: row.publishedAt,
    headlineAr: contentOf(row).summaryLinesAr?.[0] ?? null,
  };
}

const isUniqueViolation = (err: unknown): boolean => {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
};

// ---- Public: published editions only. ----

router.get("/market-index", async (_req, res): Promise<void> => {
  const rows = await db.select().from(t).where(eq(t.status, "published")).orderBy(desc(t.month));
  res.json(GetMarketIndexResponse.parse({
    latest: rows[0] ? serializeEdition(rows[0]) : null,
    editions: rows.map(serializeSummary),
  }));
});

router.get("/market-index/:month", async (req, res): Promise<void> => {
  const { month } = GetMarketIndexEditionParams.parse(req.params);
  const [row] = await db.select().from(t).where(and(eq(t.month, month), eq(t.status, "published"))).limit(1);
  if (!row) throw new HttpError(404, "لا يوجد إصدار منشور لهذا الشهر.");
  res.json(GetMarketIndexEditionResponse.parse(serializeEdition(row)));
});

// ---- Admin: generate, review, publish. Nothing publishes automatically. ----

router.use("/admin/market-index", requireAdmin);

router.get("/admin/market-index", async (_req, res): Promise<void> => {
  const rows = await db.select().from(t).orderBy(desc(t.month));
  res.json(ListAdminMarketIndexResponse.parse(rows.map(serializeSummary)));
});

router.post("/admin/market-index", async (req, res): Promise<void> => {
  const body = GenerateMarketIndexDraftBody.parse(req.body ?? {});
  const month = body.month ?? currentMonthRiyadh();
  monthLabelAr(month); // rejects 2026-13 and similar
  // A month that has not started has no data of its own, and publishing it would block every month before it.
  if (month > currentMonthRiyadh()) throw new HttpError(400, "لا يمكن إعداد إصدار لشهر لم يبدأ بعد.");
  const catalog = await loadCatalog();
  let row: MarketIndexEditionRow;
  try {
    row = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(t).where(eq(t.month, month)).for("update");
      if (existing?.status === "published") {
        throw new HttpError(409, "هذا الشهر منشور بالفعل؛ الإصدارات المنشورة لا تتغير.");
      }
      const [previous] = await tx.select().from(t)
        .where(and(eq(t.status, "published"), lt(t.month, month)))
        .orderBy(desc(t.month)).limit(1);
      const built = buildMarketIndex({
        month,
        cards: catalog.cards,
        activeOffers: catalog.activeOffers,
        previous: previous ? { month: previous.month, baseline: previous.baseline as unknown as MarketIndexBaseline } : null,
      });
      const values = {
        content: built.content as unknown as Record<string, unknown>,
        baseline: built.baseline as unknown as Record<string, unknown>,
        generatedAt: new Date(),
        updatedAt: new Date(),
      };
      if (existing) {
        const [updated] = await tx.update(t).set(values).where(and(eq(t.id, existing.id), eq(t.status, "draft"))).returning();
        return updated!;
      }
      const [inserted] = await tx.insert(t).values({ month, status: "draft", ...values }).returning();
      return inserted!;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, "تُولَّد مسودة هذا الشهر الآن؛ حدّث الصفحة.");
    throw err;
  }
  await audit(req, {
    action: "market_index.generate",
    messageAr: `ولّد المشرف مسودة ${editionTitleAr(month)} من بيانات الكتالوج الحالية.`,
    entityType: "market_index",
    entityId: row.id,
  });
  res.json(GenerateMarketIndexDraftResponse.parse(serializeEdition(row)));
});

async function loadOr404(id: number): Promise<MarketIndexEditionRow> {
  const [row] = await db.select().from(t).where(eq(t.id, id)).limit(1);
  if (!row) throw new HttpError(404, "الإصدار غير موجود.");
  return row;
}

router.get("/admin/market-index/:id", async (req, res): Promise<void> => {
  const { id } = GetAdminMarketIndexEditionParams.parse(req.params);
  res.json(GetAdminMarketIndexEditionResponse.parse(serializeEdition(await loadOr404(id))));
});

router.patch("/admin/market-index/:id", async (req, res): Promise<void> => {
  const { id } = UpdateMarketIndexDraftParams.parse(req.params);
  const body = UpdateMarketIndexDraftBody.parse(req.body);
  const introAr = body.introAr?.trim() ? body.introAr.trim() : null;
  // The status condition sits in the UPDATE itself, so a concurrent publish cannot be overwritten.
  const [row] = await db.update(t).set({ introAr, updatedAt: new Date() })
    .where(and(eq(t.id, id), eq(t.status, "draft"))).returning();
  if (!row) {
    await loadOr404(id);
    throw new HttpError(409, "الإصدارات المنشورة لا تتغير.");
  }
  res.json(UpdateMarketIndexDraftResponse.parse(serializeEdition(row)));
});

router.delete("/admin/market-index/:id", async (req, res): Promise<void> => {
  const { id } = DeleteMarketIndexDraftParams.parse(req.params);
  const [row] = await db.delete(t).where(and(eq(t.id, id), eq(t.status, "draft"))).returning();
  if (!row) {
    await loadOr404(id);
    throw new HttpError(409, "لا يمكن حذف إصدار منشور.");
  }
  await audit(req, {
    action: "market_index.delete",
    messageAr: `حذف المشرف مسودة ${editionTitleAr(row.month)}.`,
    entityType: "market_index",
    entityId: row.id,
  });
  res.status(204).end();
});

router.post("/admin/market-index/:id/publish", async (req, res): Promise<void> => {
  const { id } = PublishMarketIndexEditionParams.parse(req.params);
  const row = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${PUBLISH_LOCK_KEY})`);
    const [draft] = await tx.select().from(t).where(eq(t.id, id)).for("update");
    if (!draft) throw new HttpError(404, "الإصدار غير موجود.");
    if (draft.status !== "draft") throw new HttpError(409, "هذا الإصدار منشور بالفعل.");
    if (draft.month > currentMonthRiyadh()) throw new HttpError(409, "لا يمكن نشر إصدار لشهر لم يبدأ بعد.");
    const [later] = await tx.select({ month: t.month }).from(t)
      .where(and(eq(t.status, "published"), gt(t.month, draft.month))).limit(1);
    if (later) {
      throw new HttpError(409, `نُشر إصدار أحدث (${monthLabelAr(later.month)})؛ لا يمكن نشر شهر أقدم بعده.`);
    }
    // «ما الذي تغيّر» must compare with the edition readers saw last; if that changed since generation, regenerate.
    const [previous] = await tx.select({ month: t.month }).from(t)
      .where(and(eq(t.status, "published"), lt(t.month, draft.month)))
      .orderBy(desc(t.month)).limit(1);
    const comparedWith = contentOf(draft).changes?.previousMonth ?? null;
    if ((previous?.month ?? null) !== comparedWith) {
      throw new HttpError(409, "تغيّر آخر إصدار منشور بعد توليد هذه المسودة؛ أعد توليدها قبل النشر.");
    }
    const [published] = await tx.update(t).set({ status: "published", publishedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(t.id, id), eq(t.status, "draft"))).returning();
    return published!;
  });
  await audit(req, {
    action: "market_index.publish",
    messageAr: `نشر المشرف ${editionTitleAr(row.month)}.`,
    entityType: "market_index",
    entityId: row.id,
  });
  res.json(PublishMarketIndexEditionResponse.parse(serializeEdition(row)));
});

export default router;
