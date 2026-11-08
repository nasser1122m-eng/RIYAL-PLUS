import { Router, type IRouter, type Request } from "express";
import { and, desc, eq, gte, ilike, lte, sql } from "drizzle-orm";
import {
  db,
  adminAuditLogsTable,
  aiAgentLogsTable,
  aiTasksTable,
  banksTable,
  cardBenefitsTable,
  cardFeesTable,
  cardRewardsTable,
  changeRequestsTable,
  companiesTable,
  comparisonRulesTable,
  creditCardsTable,
  favoritesTable,
  fieldHistoryTable,
  investmentPlatformFeesTable,
  investmentPlatformsTable,
  investmentProductsTable,
  offersTable,
  offerCardsTable,
  platformMetricsTable,
  seoDraftsTable,
  sourcesTable,
  userCardsTable,
  type EntityType,
} from "@workspace/db";
import {
  ApproveSeoDraftBody,
  ApproveSeoDraftResponse,
  ArchiveRecordParams,
  ArchiveRecordResponse,
  CreateDetailLineBody,
  CreateDetailLineResponse,
  CreateSourceBody,
  CreateSourceResponse,
  DeleteDetailLineParams,
  DeleteRecordParams,
  FetchSourceParams,
  FetchSourceResponse,
  GetAdminCardParams,
  GetAdminCardResponse,
  GetAdminOfferParams,
  GetAdminOfferResponse,
  GetAdminRecordParams,
  GetAdminRecordResponse,
  GetSeoDraftParams,
  GetSeoDraftResponse,
  ListActivityLogsQueryParams,
  ListActivityLogsResponse,
  ListAdminBanksQueryParams,
  ListAdminBanksResponse,
  ListAdminCardsQueryParams,
  ListAdminCardsResponse,
  ListAdminCompaniesQueryParams,
  ListAdminCompaniesResponse,
  ListAdminOffersQueryParams,
  ListAdminOffersResponse,
  ListAdminPlatformsQueryParams,
  ListAdminPlatformsResponse,
  ListAdminInvestmentProductsQueryParams,
  ListAdminInvestmentProductsResponse,
  ListComparisonRulesResponse,
  ListSeoDraftsQueryParams,
  ListSeoDraftsResponse,
  ListSourcesQueryParams,
  ListSourcesResponse,
  RejectSeoDraftBody,
  RejectSeoDraftResponse,
  RestoreRecordParams,
  RestoreRecordResponse,
  UpdateComparisonRuleBody,
  UpdateComparisonRuleParams,
  UpdateComparisonRuleResponse,
  UpdateSeoDraftBody,
  UpdateSeoDraftParams,
  UpdateSeoDraftResponse,
  UpdateSourceBody,
  UpdateSourceParams,
  UpdateSourceResponse,
} from "@workspace/api-zod";
import {
  entityDisplayName,
  entityExists,
  loadEntity,
  ENTITY_TABLES,
} from "../ai/entities";
import { DEFAULT_COMPARISON_RULES } from "../ai/comparison-rules";
import { FIELD_LABELS, fieldLabel } from "../ai/registry";
import { fetchSourceRow } from "../ai/research/fetch";
import {
  serializeAgentLog,
  serializeAuditLog,
  serializeCardBenefit,
  serializeCardFee,
  serializeCardReward,
  serializeChangeRequest,
  serializeComparisonRule,
  serializeFieldHistory,
  serializePlatformFee,
  serializeSeoDraft,
  serializeSource,
  serializeTask,
} from "../ai/serialize";
import { audit } from "../lib/audit";
import { currentUser, requireAdmin } from "../lib/auth";
import { loadCatalog, matches } from "../lib/catalog";
import { cleanQuery, HttpError, notFound, paramInt } from "../lib/http";
import { loadPlatforms, serializeAdminProduct } from "../lib/investments";

type AdminSort = "updated" | "name" | "created" | undefined;
type ListItem = {
  nameAr?: string;
  titleAr?: string;
  platformNameAr?: string;
  slug?: string;
  archivedAt?: Date | null;
  updatedAt: Date;
  createdAt?: Date;
};

function sortItems<T extends ListItem>(items: T[], sort: AdminSort): T[] {
  return items.sort((a, b) => {
    if (sort === "name")
      return (a.nameAr ?? a.titleAr ?? "").localeCompare(
        b.nameAr ?? b.titleAr ?? "",
        "ar",
      );
    const key = sort === "created" ? "createdAt" : "updatedAt";
    return (b[key]?.getTime() ?? 0) - (a[key]?.getTime() ?? 0);
  });
}

function commonFilter<T extends ListItem>(
  items: T[],
  query: { q?: string; includeArchived?: boolean },
): T[] {
  return items.filter(
    (item) =>
      (query.includeArchived || !item.archivedAt) &&
      (!query.q ||
        matches(query.q, item.nameAr, item.titleAr, item.slug, item.platformNameAr)),
  );
}

function page<T>(
  items: T[],
  offset: number,
  limit: number,
): { items: T[]; total: number } {
  return { items: items.slice(offset, offset + limit), total: items.length };
}

const count = async (table: any, where: any): Promise<number> => {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(table)
    .where(where);
  return row?.n ?? 0;
};

function normalizedHttpUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new HttpError(400, "رابط المصدر غير صالح.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new HttpError(400, "يجب أن يبدأ رابط المصدر بـ http أو https.");
  }
  return url.toString();
}

async function sourceEntityName(
  entityType: EntityType | null,
  entityId: number | null,
): Promise<string | null> {
  if (!entityType || entityId == null) return null;
  return (
    entityDisplayName(entityType, await loadEntity(entityType, entityId)) ||
    null
  );
}

function fetchErrorAr(status: string, error: string | null): string | null {
  if (!error) return null;
  if (status === "blocked" || /robots/i.test(error))
    return "الموقع يمنع الجلب الآلي لهذه الصفحة.";
  if (/timeout|timed out|aborted/i.test(error))
    return "تعذّر الوصول إلى الصفحة لانتهاء المهلة.";
  if (/ENOTFOUND|EAI_AGAIN|fetch failed/i.test(error))
    return "تعذّر الوصول إلى موقع المصدر.";
  if (/HTTP 404/i.test(error)) return "صفحة المصدر لم تعد موجودة.";
  return `تعذّر جلب الصفحة: ${error.slice(0, 180)}`;
}

const FEE_TYPES = new Set([
  "annual",
  "additional_card",
  "foreign_tx",
  "cash_withdrawal",
  "late_payment",
  "replacement",
  "other",
]);
const BENEFIT_TYPES = new Set([
  "lounge",
  "travel_insurance",
  "purchase_protection",
  "concierge",
  "valet",
  "dining",
  "entertainment",
  "installments",
  "wallet",
  "other",
]);
const REWARD_TYPES = new Set(["cashback", "points", "miles"]);
const PLATFORM_FEE_TYPES = new Set([
  "subscription",
  "management",
  "trading_commission",
  "deposit",
  "withdrawal",
  "fx",
  "custody",
  "other",
]);

export function registerAdminDataRoutes(router: IRouter): void {
  router.get("/admin/cards/:id", async (req, res) => {
    const { id } = GetAdminCardParams.parse({ id: paramInt(req, "id") });
    const catalog = await loadCatalog({ includeArchived: true });
    const card = catalog.cardById.get(id);
    if (!card) throw notFound("Card");
    res.json(GetAdminCardResponse.parse(card));
  });

  router.get("/admin/offers/:id", async (req, res) => {
    const { id } = GetAdminOfferParams.parse({ id: paramInt(req, "id") });
    const catalog = await loadCatalog({ includeArchived: true });
    const offer = catalog.offerById.get(id);
    if (!offer) throw notFound("Offer");
    res.json(GetAdminOfferResponse.parse(offer));
  });

  router.get("/admin/cards", async (req, res) => {
    const q = ListAdminCardsQueryParams.parse(cleanQuery(req.query));
    const catalog = await loadCatalog({ includeArchived: true });
    let items = commonFilter(catalog.cards, q);
    if (q.bankId != null) items = items.filter((x) => x.bankId === q.bankId);
    if (q.status) items = items.filter((x) => x.status === q.status);
    res.json(
      ListAdminCardsResponse.parse(
        page(sortItems(items, q.sort), q.offset, q.limit),
      ),
    );
  });

  router.get("/admin/offers", async (req, res) => {
    const q = ListAdminOffersQueryParams.parse(cleanQuery(req.query));
    const catalog = await loadCatalog({ includeArchived: true });
    let items = commonFilter(catalog.offers, q);
    if (q.companyId != null)
      items = items.filter((x) => x.companyId === q.companyId);
    if (q.status) items = items.filter((x) => x.status === q.status);
    if (q.expiring)
      items = items.filter(
        (x) =>
          x.status !== "expired" &&
          x.daysLeft != null &&
          x.daysLeft >= 0 &&
          x.daysLeft <= 7,
      );
    res.json(
      ListAdminOffersResponse.parse(
        page(sortItems(items, q.sort), q.offset, q.limit),
      ),
    );
  });

  router.get("/admin/platforms", async (req, res) => {
    const q = ListAdminPlatformsQueryParams.parse(cleanQuery(req.query));
    let items = commonFilter(await loadPlatforms({ includeArchived: true }), q);
    if (q.regulator) items = items.filter((x) => x.regulator === q.regulator);
    res.json(
      ListAdminPlatformsResponse.parse(
        page(sortItems(items, q.sort), q.offset, q.limit),
      ),
    );
  });

  router.get("/admin/products", async (req, res) => {
    const q = ListAdminInvestmentProductsQueryParams.parse(cleanQuery(req.query));
    const rows = await db
      .select({
        product: investmentProductsTable,
        platformNameAr: investmentPlatformsTable.nameAr,
        platformSlug: investmentPlatformsTable.slug,
        platformWebsite: investmentPlatformsTable.website,
      })
      .from(investmentProductsTable)
      .innerJoin(
        investmentPlatformsTable,
        eq(investmentProductsTable.platformId, investmentPlatformsTable.id),
      );
    let items = rows.map((row) =>
      serializeAdminProduct(row.product, {
        nameAr: row.platformNameAr,
        slug: row.platformSlug,
        website: row.platformWebsite,
      }),
    );
    items = commonFilter(items, q);
    if (q.platformId != null)
      items = items.filter((item) => item.platformId === q.platformId);
    if (q.type) items = items.filter((item) => item.type === q.type);
    if (q.risk) items = items.filter((item) => item.riskLevel === q.risk);
    if (q.status) items = items.filter((item) => item.status === q.status);
    res.json(
      ListAdminInvestmentProductsResponse.parse(
        page(sortItems(items, q.sort), q.offset, q.limit),
      ),
    );
  });

  router.get("/admin/companies", async (req, res) => {
    const q = ListAdminCompaniesQueryParams.parse(cleanQuery(req.query));
    const catalog = await loadCatalog({ includeArchived: true });
    let items = commonFilter(catalog.companies, q);
    if (q.category) items = items.filter((x) => x.category === q.category);
    res.json(
      ListAdminCompaniesResponse.parse(
        page(sortItems(items, q.sort), q.offset, q.limit),
      ),
    );
  });

  router.get("/admin/banks", async (req, res) => {
    const q = ListAdminBanksQueryParams.parse(cleanQuery(req.query));
    const catalog = await loadCatalog({ includeArchived: true });
    const items = commonFilter(catalog.banks, q);
    res.json(
      ListAdminBanksResponse.parse(
        page(sortItems(items, q.sort), q.offset, q.limit),
      ),
    );
  });

  router.get("/admin/records/:entityType/:id", async (req, res) => {
    const { entityType, id } = GetAdminRecordParams.parse(req.params);
    const record = await loadEntity(entityType, id);
    if (!record) throw new HttpError(404, "السجل غير موجود.");
    const [sourceRows, history, changes, tasks] = await Promise.all([
      db
        .select()
        .from(sourcesTable)
        .where(
          and(
            eq(sourcesTable.entityType, entityType),
            eq(sourcesTable.entityId, id),
          ),
        )
        .orderBy(desc(sourcesTable.id)),
      db
        .select()
        .from(fieldHistoryTable)
        .where(
          and(
            eq(fieldHistoryTable.entityType, entityType),
            eq(fieldHistoryTable.entityId, id),
          ),
        )
        .orderBy(desc(fieldHistoryTable.changedAt))
        .limit(50),
      db
        .select()
        .from(changeRequestsTable)
        .where(
          and(
            eq(changeRequestsTable.entityType, entityType),
            eq(changeRequestsTable.entityId, id),
          ),
        )
        .orderBy(desc(changeRequestsTable.createdAt))
        .limit(20),
      db
        .select()
        .from(aiTasksTable)
        .where(
          and(
            eq(aiTasksTable.entityType, entityType),
            eq(aiTasksTable.entityId, id),
          ),
        )
        .orderBy(desc(aiTasksTable.createdAt))
        .limit(20),
    ]);
    let lines: ReturnType<typeof serializeCardFee>[] = [];
    if (entityType === "card") {
      const [fees, benefits, rewards] = await Promise.all([
        db.select().from(cardFeesTable).where(eq(cardFeesTable.cardId, id)),
        db
          .select()
          .from(cardBenefitsTable)
          .where(eq(cardBenefitsTable.cardId, id)),
        db
          .select()
          .from(cardRewardsTable)
          .where(eq(cardRewardsTable.cardId, id)),
      ]);
      lines = [
        ...fees.map(serializeCardFee),
        ...benefits.map(serializeCardBenefit),
        ...rewards.map(serializeCardReward),
      ];
    } else if (entityType === "platform") {
      const fees = await db
        .select()
        .from(investmentPlatformFeesTable)
        .where(eq(investmentPlatformFeesTable.platformId, id));
      lines = fees.map(serializePlatformFee);
    }
    res.json(
      GetAdminRecordResponse.parse({
        entityType,
        entityId: id,
        nameAr: entityDisplayName(entityType, record),
        isArchived: Boolean(record.archivedAt),
        sourceUrl: record.sourceUrl ?? null,
        fields: Object.entries(FIELD_LABELS[entityType]).map(([field, labelAr]) => ({
            field,
            labelAr,
            value: (record as Record<string, unknown>)[field] ?? null,
          })),
        sources: sourceRows.map((x) =>
          serializeSource(x, entityDisplayName(entityType, record)),
        ),
        history: history.map(serializeFieldHistory),
        changeRequests: changes.map(serializeChangeRequest),
        tasks: tasks.map(serializeTask),
        lines,
      }),
    );
  });

  router.delete("/admin/records/:entityType/:id", async (req, res) => {
    const { entityType, id } = DeleteRecordParams.parse(req.params);
    const record = await loadEntity(entityType, id);
    if (!record) throw new HttpError(404, "السجل غير موجود.");
    let dependent = 0;
    let label = "سجلات";
    if (entityType === "bank") {
      dependent =
        (await count(creditCardsTable, eq(creditCardsTable.bankId, id))) +
        (await count(offersTable, eq(offersTable.bankId, id)));
      label = "بطاقة أو عرض";
    } else if (entityType === "company") {
      dependent = await count(offersTable, eq(offersTable.companyId, id));
      label = "عرض";
    } else if (entityType === "card") {
      const [links, owned, favorites] = await Promise.all([
        count(offerCardsTable, eq(offerCardsTable.cardId, id)),
        count(userCardsTable, eq(userCardsTable.cardId, id)),
        db
          .select({ n: sql<number>`count(*)::int` })
          .from(favoritesTable)
          .where(
            and(
              eq(favoritesTable.entityType, "card"),
              eq(favoritesTable.entityId, id),
            ),
          )
          .then((r) => r[0]?.n ?? 0),
      ]);
      dependent = links + owned + favorites;
      label = "ارتباط";
    } else if (entityType === "platform") {
      const [products, metrics] = await Promise.all([
        count(
          investmentProductsTable,
          eq(investmentProductsTable.platformId, id),
        ),
        count(platformMetricsTable, eq(platformMetricsTable.platformId, id)),
      ]);
      dependent = products + metrics;
      label = "منتج أو مقياس";
    }
    if (dependent > 0) {
      throw new HttpError(
        409,
        `لا يمكن حذف «${entityDisplayName(entityType, record)}» لوجود سجلات مرتبطة به (${dependent} ${label}). استخدم الأرشفة بدلاً من الحذف.`,
      );
    }
    // Product rule: expired offers are kept (archived) as history, never deleted.
    if (entityType === "offer" && record.status === "expired") {
      throw new HttpError(
        409,
        `العرض «${entityDisplayName(entityType, record)}» منتهٍ، والعروض المنتهية تُحفظ مؤرشفة ولا تُحذف.`,
      );
    }
    const historyRows = await count(
      fieldHistoryTable,
      and(
        eq(fieldHistoryTable.entityType, entityType),
        eq(fieldHistoryTable.entityId, id),
      ),
    );
    if (historyRows > 0) {
      throw new HttpError(
        409,
        `«${entityDisplayName(entityType, record)}» له سجل تغييرات معتمد (${historyRows} تغيير)، لذلك يُؤرشف ولا يُحذف حفاظاً على الأثر.`,
      );
    }
    await db.transaction(async (tx) => {
      if (entityType === "offer")
        await tx.delete(offerCardsTable).where(eq(offerCardsTable.offerId, id));
      await tx
        .delete(sourcesTable)
        .where(
          and(
            eq(sourcesTable.entityType, entityType),
            eq(sourcesTable.entityId, id),
          ),
        );
      const table = ENTITY_TABLES[entityType];
      await tx.delete(table).where(eq(table.id, id));
    });
    await audit(req, {
      action: "record.delete",
      messageAr: `حذف المشرف ${fieldLabel(entityType, "nameAr")} «${entityDisplayName(entityType, record)}» نهائياً.`,
      entityType,
      entityId: id,
    });
    res.status(204).end();
  });

  const setArchived = async (req: Request, archived: boolean) => {
    const params = archived
      ? ArchiveRecordParams.parse(req.params)
      : RestoreRecordParams.parse(req.params);
    const { entityType, id } = params;
    const record = await loadEntity(entityType, id);
    if (!record) throw new HttpError(404, "السجل غير موجود.");
    if (Boolean(record.archivedAt) === archived)
      throw new HttpError(
        409,
        archived ? "السجل مؤرشف بالفعل." : "السجل مستعاد بالفعل.",
      );
    const now = new Date();
    const table = ENTITY_TABLES[entityType];
    const patch: Record<string, unknown> = {
      archivedAt: archived ? now : null,
      updatedAt: now,
    };
    if (entityType === "offer") {
      if (archived) patch.status = "archived";
      else if (record.status === "archived") patch.status = "active";
    }
    await db
      .update(table)
      .set(patch as never)
      .where(eq(table.id, id));
    await db.insert(fieldHistoryTable).values({
      entityType,
      entityId: id,
      field: "archivedAt",
      labelAr:
        fieldLabel(entityType, "archivedAt") === "archivedAt"
          ? "الأرشفة"
          : fieldLabel(entityType, "archivedAt"),
      oldValue: archived ? null : record.archivedAt,
      newValue: archived ? now : null,
      changedByUserId: currentUser(req).id,
    });
    await audit(req, {
      action: archived ? "record.archive" : "record.restore",
      messageAr: `${archived ? "أرشف" : "استعاد"} المشرف «${entityDisplayName(entityType, record)}».`,
      entityType,
      entityId: id,
    });
    return { entityType, entityId: id };
  };

  router.post("/admin/records/:entityType/:id/archive", async (req, res) => {
    res.json(ArchiveRecordResponse.parse(await setArchived(req, true)));
  });
  router.post("/admin/records/:entityType/:id/restore", async (req, res) => {
    res.json(RestoreRecordResponse.parse(await setArchived(req, false)));
  });

  router.post("/admin/lines", async (req, res) => {
    const body = CreateDetailLineBody.parse(req.body);
    let result;
    if (body.kind === "fee") {
      if (!FEE_TYPES.has(body.typeKey))
        throw new HttpError(400, "نوع رسم البطاقة غير صالح.");
      if (!(await entityExists("card", body.parentId)))
        throw new HttpError(404, "البطاقة غير موجودة.");
      const [row] = await db
        .insert(cardFeesTable)
        .values({
          cardId: body.parentId,
          feeType: body.typeKey as typeof cardFeesTable.$inferInsert.feeType,
          labelAr: body.labelAr,
          valueAr: body.valueAr,
          amountSar: body.amountSar,
          percent: body.percent,
          noteAr: body.noteAr,
          sourceUrl: body.sourceUrl,
        })
        .returning();
      result = serializeCardFee(row!);
    } else if (body.kind === "benefit") {
      if (!BENEFIT_TYPES.has(body.typeKey))
        throw new HttpError(400, "نوع ميزة البطاقة غير صالح.");
      if (!(await entityExists("card", body.parentId)))
        throw new HttpError(404, "البطاقة غير موجودة.");
      const [row] = await db
        .insert(cardBenefitsTable)
        .values({
          cardId: body.parentId,
          benefitType:
            body.typeKey as typeof cardBenefitsTable.$inferInsert.benefitType,
          titleAr: body.labelAr,
          detailAr: body.valueAr,
          sourceUrl: body.sourceUrl,
        })
        .returning();
      result = serializeCardBenefit(row!);
    } else if (body.kind === "reward") {
      if (!REWARD_TYPES.has(body.typeKey))
        throw new HttpError(400, "نوع مكافأة البطاقة غير صالح.");
      if (!(await entityExists("card", body.parentId)))
        throw new HttpError(404, "البطاقة غير موجودة.");
      const [row] = await db
        .insert(cardRewardsTable)
        .values({
          cardId: body.parentId,
          rewardType:
            body.typeKey as typeof cardRewardsTable.$inferInsert.rewardType,
          categoryAr: body.labelAr,
          rate: body.percent ?? body.amountSar,
          rateUnitAr: body.percent != null ? "%" : body.valueAr,
          noteAr: body.noteAr,
          sourceUrl: body.sourceUrl,
        })
        .returning();
      result = serializeCardReward(row!);
    } else {
      if (!PLATFORM_FEE_TYPES.has(body.typeKey))
        throw new HttpError(400, "نوع رسم المنصة غير صالح.");
      if (!(await entityExists("platform", body.parentId)))
        throw new HttpError(404, "المنصة غير موجودة.");
      const [row] = await db
        .insert(investmentPlatformFeesTable)
        .values({
          platformId: body.parentId,
          feeType:
            body.typeKey as typeof investmentPlatformFeesTable.$inferInsert.feeType,
          labelAr: body.labelAr,
          valueAr: body.valueAr,
          amountSar: body.amountSar,
          percent: body.percent,
          noteAr: body.noteAr,
          sourceUrl: body.sourceUrl,
        })
        .returning();
      result = serializePlatformFee(row!);
    }
    await audit(req, {
      action: "detail_line.create",
      messageAr: `أضاف المشرف بند «${body.labelAr}».`,
      entityId: body.parentId,
      data: { kind: body.kind },
    });
    res.status(201).json(CreateDetailLineResponse.parse(result));
  });

  router.delete("/admin/lines/:kind/:id", async (req, res) => {
    const { kind, id } = DeleteDetailLineParams.parse(req.params);
    let rows: Array<{ id: number }> = [];
    if (kind === "fee")
      rows = await db
        .delete(cardFeesTable)
        .where(eq(cardFeesTable.id, id))
        .returning({ id: cardFeesTable.id });
    if (kind === "benefit")
      rows = await db
        .delete(cardBenefitsTable)
        .where(eq(cardBenefitsTable.id, id))
        .returning({ id: cardBenefitsTable.id });
    if (kind === "reward")
      rows = await db
        .delete(cardRewardsTable)
        .where(eq(cardRewardsTable.id, id))
        .returning({ id: cardRewardsTable.id });
    if (kind === "platform_fee")
      rows = await db
        .delete(investmentPlatformFeesTable)
        .where(eq(investmentPlatformFeesTable.id, id))
        .returning({ id: investmentPlatformFeesTable.id });
    if (!rows.length) throw new HttpError(404, "البند غير موجود.");
    await audit(req, {
      action: "detail_line.delete",
      messageAr: `حذف المشرف البند رقم ${id}.`,
      data: { kind },
    });
    res.status(204).end();
  });

  router.get("/admin/sources", async (req, res) => {
    const q = ListSourcesQueryParams.parse(cleanQuery(req.query));
    const conditions = [
      q.entityType ? eq(sourcesTable.entityType, q.entityType) : undefined,
      q.entityId != null ? eq(sourcesTable.entityId, q.entityId) : undefined,
      q.sourceType ? eq(sourcesTable.sourceType, q.sourceType) : undefined,
      q.isListing != null ? eq(sourcesTable.isListing, q.isListing) : undefined,
      q.isActive != null ? eq(sourcesTable.isActive, q.isActive) : undefined,
      q.q
        ? sql`(${sourcesTable.nameAr} ilike ${`%${q.q}%`} or ${sourcesTable.url} ilike ${`%${q.q}%`})`
        : undefined,
    ].filter(Boolean);
    const where = conditions.length ? and(...conditions) : undefined;
    const [rows, totalRows] = await Promise.all([
      db
        .select()
        .from(sourcesTable)
        .where(where)
        .orderBy(desc(sourcesTable.updatedAt))
        .limit(q.limit)
        .offset(q.offset),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(sourcesTable)
        .where(where),
    ]);
    const items = await Promise.all(
      rows.map(async (row) =>
        serializeSource(
          row,
          await sourceEntityName(row.entityType, row.entityId),
        ),
      ),
    );
    res.json(ListSourcesResponse.parse({ items, total: totalRows[0]?.n ?? 0 }));
  });

  router.post("/admin/sources", async (req, res) => {
    const body = CreateSourceBody.parse(req.body);
    if ((body.entityType == null) !== (body.entityId == null))
      throw new HttpError(400, "يجب تحديد نوع السجل ورقمه معاً.");
    if (
      body.entityType &&
      body.entityId != null &&
      !(await entityExists(body.entityType, body.entityId))
    )
      throw new HttpError(404, "السجل المرتبط بالمصدر غير موجود.");
    const [row] = await db
      .insert(sourcesTable)
      .values({ ...body, url: normalizedHttpUrl(body.url) })
      .returning();
    await audit(req, {
      action: "source.create",
      messageAr: `أضاف المشرف المصدر «${body.nameAr}».`,
      entityType: body.entityType,
      entityId: body.entityId,
    });
    res
      .status(201)
      .json(
        CreateSourceResponse.parse(
          serializeSource(
            row!,
            await sourceEntityName(row!.entityType, row!.entityId),
          ),
        ),
      );
  });

  router.patch("/admin/sources/:id", async (req, res) => {
    const { id } = UpdateSourceParams.parse(req.params);
    const body = UpdateSourceBody.parse(req.body);
    const [existing] = await db
      .select()
      .from(sourcesTable)
      .where(eq(sourcesTable.id, id))
      .limit(1);
    if (!existing) throw notFound("Source");
    const entityType =
      body.entityType === undefined ? existing.entityType : body.entityType;
    const entityId =
      body.entityId === undefined ? existing.entityId : body.entityId;
    if ((entityType == null) !== (entityId == null))
      throw new HttpError(400, "يجب تحديد نوع السجل ورقمه معاً.");
    if (
      entityType &&
      entityId != null &&
      !(await entityExists(entityType, entityId))
    )
      throw new HttpError(404, "السجل المرتبط بالمصدر غير موجود.");
    const [row] = await db
      .update(sourcesTable)
      .set({
        ...body,
        ...(body.url ? { url: normalizedHttpUrl(body.url) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(sourcesTable.id, id))
      .returning();
    await audit(req, {
      action: "source.update",
      messageAr: `عدّل المشرف المصدر «${row!.nameAr}».`,
      entityType,
      entityId,
    });
    res.json(
      UpdateSourceResponse.parse(
        serializeSource(row!, await sourceEntityName(entityType, entityId)),
      ),
    );
  });

  router.delete("/admin/sources/:id", async (req, res) => {
    const { id } = UpdateSourceParams.parse(req.params);
    const [row] = await db
      .delete(sourcesTable)
      .where(eq(sourcesTable.id, id))
      .returning();
    if (!row) throw new HttpError(404, "المصدر غير موجود.");
    await audit(req, {
      action: "source.delete",
      messageAr: `حذف المشرف المصدر «${row.nameAr}».`,
      entityType: row.entityType,
      entityId: row.entityId,
    });
    res.status(204).end();
  });

  router.post("/admin/sources/:id/fetch", async (req, res) => {
    const { id } = FetchSourceParams.parse(req.params);
    const [source] = await db
      .select()
      .from(sourcesTable)
      .where(eq(sourcesTable.id, id))
      .limit(1);
    if (!source) throw new HttpError(404, "المصدر غير موجود.");
    const result = await fetchSourceRow(source);
    await audit(req, {
      action: "source.fetch",
      messageAr: `شغّل المشرف جلب المصدر «${source.nameAr}» يدوياً.`,
      entityType: source.entityType,
      entityId: source.entityId,
    });
    res.json(
      FetchSourceResponse.parse({
        status:
          result.status === "ok" && !result.changed && source.lastContentHash
            ? "unchanged"
            : result.status,
        fetchedAt: result.fetchedAt,
        changed: result.changed,
        contentLength: result.text.length,
        excerpt: result.text ? result.text.slice(0, 400) : null,
        errorAr: fetchErrorAr(result.status, result.error),
      }),
    );
  });

  router.get("/admin/logs", async (req, res) => {
    const q = ListActivityLogsQueryParams.parse(cleanQuery(req.query));
    const cap = q.offset + q.limit;
    const aiConditions = [
      q.agentKey ? eq(aiAgentLogsTable.agentKey, q.agentKey) : undefined,
      q.level ? eq(aiAgentLogsTable.level, q.level) : undefined,
      q.entityType ? eq(aiAgentLogsTable.entityType, q.entityType) : undefined,
      q.entityId != null
        ? eq(aiAgentLogsTable.entityId, q.entityId)
        : undefined,
      q.from ? gte(aiAgentLogsTable.createdAt, q.from) : undefined,
      q.to ? lte(aiAgentLogsTable.createdAt, q.to) : undefined,
      q.q ? ilike(aiAgentLogsTable.messageAr, `%${q.q}%`) : undefined,
    ].filter(Boolean);
    const adminConditions = [
      q.agentKey ? sql`false` : undefined,
      q.level && q.level !== "info" ? sql`false` : undefined,
      q.entityType
        ? eq(adminAuditLogsTable.entityType, q.entityType)
        : undefined,
      q.entityId != null
        ? eq(adminAuditLogsTable.entityId, q.entityId)
        : undefined,
      q.from ? gte(adminAuditLogsTable.createdAt, q.from) : undefined,
      q.to ? lte(adminAuditLogsTable.createdAt, q.to) : undefined,
      q.q ? ilike(adminAuditLogsTable.messageAr, `%${q.q}%`) : undefined,
    ].filter(Boolean);
    const aiWhere = aiConditions.length ? and(...aiConditions) : undefined;
    const adminWhere = adminConditions.length
      ? and(...adminConditions)
      : undefined;
    const wantAi = q.scope !== "admin";
    const wantAdmin = q.scope !== "ai";
    const [aiRows, adminRows, aiTotal, adminTotal] = await Promise.all([
      wantAi
        ? db
            .select()
            .from(aiAgentLogsTable)
            .where(aiWhere)
            .orderBy(desc(aiAgentLogsTable.createdAt))
            .limit(cap)
        : [],
      wantAdmin
        ? db
            .select()
            .from(adminAuditLogsTable)
            .where(adminWhere)
            .orderBy(desc(adminAuditLogsTable.createdAt))
            .limit(cap)
        : [],
      wantAi
        ? db
            .select({ n: sql<number>`count(*)::int` })
            .from(aiAgentLogsTable)
            .where(aiWhere)
        : [],
      wantAdmin
        ? db
            .select({ n: sql<number>`count(*)::int` })
            .from(adminAuditLogsTable)
            .where(adminWhere)
        : [],
    ]);
    const items = [
      ...aiRows.map(serializeAgentLog),
      ...adminRows.map(serializeAuditLog),
    ]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(q.offset, q.offset + q.limit);
    res.json(
      ListActivityLogsResponse.parse({
        items,
        total: (aiTotal[0]?.n ?? 0) + (adminTotal[0]?.n ?? 0),
      }),
    );
  });

  router.get("/admin/seo-drafts", async (req, res) => {
    const q = ListSeoDraftsQueryParams.parse(cleanQuery(req.query));
    const where = q.status ? eq(seoDraftsTable.status, q.status) : undefined;
    const [rows, totals] = await Promise.all([
      db
        .select()
        .from(seoDraftsTable)
        .where(where)
        .orderBy(desc(seoDraftsTable.createdAt))
        .limit(q.limit)
        .offset(q.offset),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(seoDraftsTable)
        .where(where),
    ]);
    res.json(
      ListSeoDraftsResponse.parse({
        items: rows.map(serializeSeoDraft),
        total: totals[0]?.n ?? 0,
      }),
    );
  });

  router.get("/admin/seo-drafts/:id", async (req, res) => {
    const { id } = GetSeoDraftParams.parse(req.params);
    const [row] = await db
      .select()
      .from(seoDraftsTable)
      .where(eq(seoDraftsTable.id, id))
      .limit(1);
    if (!row) throw new HttpError(404, "مسودة SEO غير موجودة.");
    res.json(GetSeoDraftResponse.parse(serializeSeoDraft(row)));
  });

  router.patch("/admin/seo-drafts/:id", async (req, res) => {
    const { id } = UpdateSeoDraftParams.parse(req.params);
    const body = UpdateSeoDraftBody.parse(req.body);
    const [row] = await db
      .update(seoDraftsTable)
      .set({ ...body, updatedAt: new Date() })
      .where(eq(seoDraftsTable.id, id))
      .returning();
    if (!row) throw new HttpError(404, "مسودة SEO غير موجودة.");
    await audit(req, {
      action: "seo_draft.update",
      messageAr: `عدّل المشرف مسودة «${row.titleAr}».`,
      data: { seoDraftId: id },
    });
    res.json(UpdateSeoDraftResponse.parse(serializeSeoDraft(row)));
  });

  const reviewSeo = async (req: Request, approved: boolean) => {
    const { id } = approved
      ? GetSeoDraftParams.parse(req.params)
      : GetSeoDraftParams.parse(req.params);
    const body = approved
      ? ApproveSeoDraftBody.parse(req.body ?? {})
      : RejectSeoDraftBody.parse(req.body ?? {});
    const [existing] = await db
      .select()
      .from(seoDraftsTable)
      .where(eq(seoDraftsTable.id, id))
      .limit(1);
    if (!existing) throw new HttpError(404, "مسودة SEO غير موجودة.");
    if (existing.status !== "draft_needs_approval")
      throw new HttpError(409, "تمت مراجعة هذه المسودة من قبل.");
    // Approval records the owner's decision; SEO drafts are not rendered publicly yet.
    const [row] = await db
      .update(seoDraftsTable)
      .set({
        status: approved ? "approved" : "rejected",
        reviewedAt: new Date(),
        reviewedByUserId: currentUser(req).id,
        reviewNote: body.note ?? null,
        updatedAt: new Date(),
      })
      .where(eq(seoDraftsTable.id, id))
      .returning();
    await audit(req, {
      action: approved ? "seo_draft.approve" : "seo_draft.reject",
      messageAr: `${approved ? "اعتمد" : "رفض"} المشرف مسودة «${existing.titleAr}».`,
      data: { seoDraftId: id },
    });
    return row!;
  };

  router.post("/admin/seo-drafts/:id/approve", async (req, res) => {
    res.json(
      ApproveSeoDraftResponse.parse(
        serializeSeoDraft(await reviewSeo(req, true)),
      ),
    );
  });
  router.post("/admin/seo-drafts/:id/reject", async (req, res) => {
    res.json(
      RejectSeoDraftResponse.parse(
        serializeSeoDraft(await reviewSeo(req, false)),
      ),
    );
  });

  router.get("/admin/comparison-rules", async (_req, res) => {
    const rows = await db.select().from(comparisonRulesTable);
    const order = new Map(
      DEFAULT_COMPARISON_RULES.map((rule, index) => [rule.key, index]),
    );
    rows.sort(
      (a, b) =>
        (order.get(a.key) ?? Number.MAX_SAFE_INTEGER) -
          (order.get(b.key) ?? Number.MAX_SAFE_INTEGER) ||
        a.key.localeCompare(b.key),
    );
    res.json(
      ListComparisonRulesResponse.parse(rows.map(serializeComparisonRule)),
    );
  });

  router.patch("/admin/comparison-rules/:key", async (req, res) => {
    const { key } = UpdateComparisonRuleParams.parse(req.params);
    const [existing] = await db
      .select()
      .from(comparisonRulesTable)
      .where(eq(comparisonRulesTable.key, key))
      .limit(1);
    if (!existing) throw new HttpError(404, "قاعدة المقارنة غير موجودة.");
    const incoming = req.body as { weights?: Record<string, unknown> };
    const body = UpdateComparisonRuleBody.parse({
      ...incoming,
      ...(incoming.weights
        ? { weights: { ...existing.weights, ...incoming.weights } }
        : {}),
    });
    if (body.weights) {
      for (const value of Object.values(body.weights)) {
        if (typeof value === "number" && (!Number.isFinite(value) || value < 0))
          throw new HttpError(
            400,
            "يجب أن تكون أوزان المقارنة أرقاماً موجبة أو صفراً.",
          );
      }
    }
    const [row] = await db
      .update(comparisonRulesTable)
      .set({
        ...body,
        updatedByUserId: currentUser(req).id,
        updatedAt: new Date(),
      })
      .where(eq(comparisonRulesTable.key, key))
      .returning();
    await audit(req, {
      action: "comparison_rule.update",
      messageAr: `عدّل المشرف أوزان قاعدة «${existing.nameAr}».`,
      data: { key },
    });
    res.json(UpdateComparisonRuleResponse.parse(serializeComparisonRule(row!)));
  });
}

const router: IRouter = Router();
router.use("/admin", requireAdmin);
registerAdminDataRoutes(router);

export default router;
