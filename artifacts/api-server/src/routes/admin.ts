import { Router, type IRouter, type Request } from "express";
import { eq, inArray, sql } from "drizzle-orm";
import {
  db,
  banksTable,
  creditCardsTable,
  companiesTable,
  offersTable,
  offerCardsTable,
  investmentPlatformsTable,
  investmentProductsTable,
  fieldHistoryTable,
  usersTable,
} from "@workspace/db";
import {
  GetAdminStatsResponse,
  CreateBankBody,
  CreateBankResponse,
  UpdateBankBody,
  UpdateBankResponse,
  CreateCardBody,
  CreateCardResponse,
  UpdateCardBody,
  UpdateCardResponse,
  CreateCompanyBody,
  CreateCompanyResponse,
  UpdateCompanyBody,
  UpdateCompanyResponse,
  CreateOfferBody,
  CreateOfferResponse,
  UpdateOfferBody,
  UpdateOfferResponse,
  CreatePlatformBody,
  CreatePlatformResponse,
  UpdatePlatformBody,
  UpdatePlatformResponse,
  CreateInvestmentProductBody,
  CreateInvestmentProductResponse,
  UpdateInvestmentProductBody,
  UpdateInvestmentProductResponse,
  ListAdminsResponse,
  UpdateAdminRoleBody,
  UpdateAdminRoleResponse,
  type EntityType,
} from "@workspace/api-zod";
import {
  currentUser,
  isConfiguredOwner,
  requireAdmin,
  requireOwner,
} from "../lib/auth";
import { audit } from "../lib/audit";
import { loadEntity, toPlain, valuesEqual } from "../ai/entities";
import { entityDisplayName } from "../ai/entities";
import { fieldLabel } from "../ai/registry";
import { loadCatalog } from "../lib/catalog";
import { serializeAdminProduct, serializePlatform } from "../lib/investments";
import { HttpError, notFound, paramInt } from "../lib/http";
import { computeAdminStats } from "../lib/admin-stats";

const router: IRouter = Router();
router.use("/admin", requireAdmin);

const dateOnly = (d: Date | null | undefined): string | null | undefined =>
  d === undefined
    ? undefined
    : d === null
      ? null
      : d.toISOString().slice(0, 10);

async function loadAdminProduct(id: number) {
  const [row] = await db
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
    )
    .where(eq(investmentProductsTable.id, id))
    .limit(1);
  return row
    ? serializeAdminProduct(row.product, {
        nameAr: row.platformNameAr,
        slug: row.platformSlug,
        website: row.platformWebsite,
      })
    : null;
}

const ENTITY_TABLES = {
  bank: banksTable,
  card: creditCardsTable,
  company: companiesTable,
  offer: offersTable,
  platform: investmentPlatformsTable,
  product: investmentProductsTable,
} as const;

async function loadEntityWith(
  executor: DbExecutor,
  entityType: EntityType,
  id: number,
): Promise<Record<string, unknown> & { id: number } | null> {
  const table = ENTITY_TABLES[entityType];
  const [row] = await executor
    .select()
    .from(table)
    .where(eq(table.id, id))
    .limit(1);
  if (!row) return null;
  const record = { ...(row as unknown as Record<string, unknown>) } as Record<
    string,
    unknown
  > & { id: number };
  if (entityType === "offer") {
    const links = await executor
      .select({ cardId: offerCardsTable.cardId })
      .from(offerCardsTable)
      .where(eq(offerCardsTable.offerId, id));
    record.eligibleCardIds = links.map((link) => link.cardId).sort((a, b) => a - b);
  }
  return record;
}

async function entityExistsWith(
  executor: DbExecutor,
  entityType: EntityType,
  id: number,
): Promise<boolean> {
  const table = ENTITY_TABLES[entityType];
  const rows = await executor
    .select({ id: table.id })
    .from(table)
    .where(eq(table.id, id))
    .limit(1);
  return rows.length === 1;
}

async function entityExists(
  entityType: EntityType,
  id: number,
): Promise<boolean> {
  return entityExistsWith(db, entityType, id);
}

const MANUAL_SOURCE_LABEL = "تعديل يدوي من المشرف";
type DbExecutor = Pick<typeof db, "select" | "insert" | "update" | "delete">;

const normalizeDate = (v: unknown): unknown =>
  v instanceof Date
    ? v.toISOString().slice(0, 10)
    : typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)
      ? v.slice(0, 10)
      : v;

/**
 * Manual edits by the admin go into the same `field_history` trail as
 * approved AI changes, and into the audit log, so "who changed this and when"
 * is answerable for every value on the public site.
 */
async function recordManualChange(
  req: Request,
  entityType: EntityType,
  entityId: number,
  before: Record<string, unknown> | null,
  patch: Record<string, unknown>,
  executor: DbExecutor = db,
): Promise<void> {
  const user = currentUser(req);
  const changed = Object.entries(patch).filter(([field, value]) => {
    if (value === undefined) return false;
    if (field === "updatedAt") return false;
    const old = before ? (before[field] ?? null) : null;
    return !valuesEqual(normalizeDate(old), normalizeDate(value));
  });
  const table = ENTITY_TABLES[entityType];
  const [afterRow] = await executor
    .select()
    .from(table)
    .where(eq(table.id, entityId))
    .limit(1);
  const after = afterRow
    ? ({ ...(afterRow as unknown as Record<string, unknown>) } as Record<string, unknown>)
    : null;
  if (after && entityType === "offer") {
    const links = await executor
      .select({ cardId: offerCardsTable.cardId })
      .from(offerCardsTable)
      .where(eq(offerCardsTable.offerId, entityId));
    after.eligibleCardIds = links.map((link) => link.cardId).sort((a, b) => a - b);
  }
  const name = after ? entityDisplayName(entityType, after) : `#${entityId}`;
  if (changed.length) {
    await executor.insert(fieldHistoryTable).values(
      changed.map(([field, value]) => ({
        entityType,
        entityId,
        field,
        labelAr: fieldLabel(entityType, field),
        oldValue: before ? toPlain(normalizeDate(before[field] ?? null)) : null,
        newValue: toPlain(normalizeDate(value)),
        sourceNameAr: MANUAL_SOURCE_LABEL,
        changedByUserId: user.id,
        changedByAgent: null,
      })),
    );
  }
  const labels = changed.map(([field]) => fieldLabel(entityType, field));
  await audit(req, {
    action: before ? "record.update" : "record.create",
    messageAr: before
      ? changed.length
        ? `عدّل المشرف «${name}» يدوياً: ${labels.join("، ")}.`
        : `حفظ المشرف «${name}» دون تغيير في القيم.`
      : `أضاف المشرف «${name}» يدوياً.`,
    entityType,
    entityId,
    data: changed.length ? { fields: changed.map(([field]) => field) } : null,
  }, executor);
}

/** Replace the offer↔card links for an offer. */
async function setOfferCards(
  executor: DbExecutor,
  offerId: number,
  cardIds: number[] | undefined,
): Promise<void> {
  if (cardIds === undefined) return;
  const uniqueCardIds = [...new Set(cardIds)];
  if (uniqueCardIds.length > 0) {
    const existing = await executor
      .select({ id: creditCardsTable.id })
      .from(creditCardsTable)
      .where(inArray(creditCardsTable.id, uniqueCardIds));
    if (existing.length !== uniqueCardIds.length) {
      throw new HttpError(400, "تتضمن البطاقات المؤهلة بطاقة غير موجودة.");
    }
  }
  await executor.delete(offerCardsTable).where(eq(offerCardsTable.offerId, offerId));
  if (uniqueCardIds.length > 0) {
    await executor
      .insert(offerCardsTable)
      .values(uniqueCardIds.map((cardId) => ({ offerId, cardId })))
      .onConflictDoNothing();
  }
}

// ---------- Stats ----------

router.get("/admin/stats", async (_req, res): Promise<void> => {
  res.json(GetAdminStatsResponse.parse(await computeAdminStats()));
});

// ---------- Administrator management (owner only) ----------

const adminUser = (user: typeof usersTable.$inferSelect) => ({
  id: user.id,
  email: user.email,
  displayName: user.displayName,
  role: user.role,
  isOwner: isConfiguredOwner(user),
  createdAt: user.createdAt,
});

router.get("/admin/admins", requireOwner, async (_req, res): Promise<void> => {
  const users = await db
    .select()
    .from(usersTable)
    .orderBy(usersTable.createdAt);
  res.json(
    ListAdminsResponse.parse({
      users: users.map(adminUser),
      adminCount: users.filter((user) => user.role === "admin").length,
    }),
  );
});

router.patch(
  "/admin/admins/:id",
  requireOwner,
  async (req, res): Promise<void> => {
    const id = paramInt(req, "id");
    const { role } = UpdateAdminRoleBody.parse(req.body);
    const actor = currentUser(req);
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(734591)`);
      const [target] = await tx
        .select()
        .from(usersTable)
        .where(eq(usersTable.id, id))
        .limit(1);
      if (!target) throw notFound("User");
      if (isConfiguredOwner(target) && role !== "admin") {
        throw new HttpError(400, "لا يمكن سحب صلاحية مالك المنصة");
      }
      if (target.role === "admin" && role !== "admin") {
        const [{ total }] = await tx
          .select({ total: sql<number>`count(*)::int` })
          .from(usersTable)
          .where(eq(usersTable.role, "admin"));
        if (total <= 1) {
          throw new HttpError(400, "لا يمكن إزالة آخر مشرف");
        }
      }
      if (target.role === role) return { user: target, changed: false };
      const [row] = await tx
        .update(usersTable)
        .set({ role })
        .where(eq(usersTable.id, id))
        .returning();
      if (!row) throw notFound("User");
      return { user: row, changed: true };
    });
    const updated = result.user;
    if (updated.role !== role) {
      throw new HttpError(409, "تعذر تحديث صلاحية الحساب");
    }
    if (result.changed) {
      await audit(req, {
        action: role === "admin" ? "admin.grant" : "admin.revoke",
        messageAr:
          role === "admin"
            ? `منح المالك صلاحية المشرف للحساب «${updated.email || updated.displayName || `#${updated.id}`}».`
            : `سحب المالك صلاحية المشرف من الحساب «${updated.email || updated.displayName || `#${updated.id}`}».`,
        entityType: "user",
        entityId: updated.id,
        data: {
          actorUserId: actor.id,
          targetUserId: updated.id,
          role,
        },
      });
    }
    res.json(UpdateAdminRoleResponse.parse(adminUser(updated)));
  },
);

// ---------- Banks ----------

router.post("/admin/banks", async (req, res): Promise<void> => {
  const body = CreateBankBody.parse(req.body);
  const [row] = await db.insert(banksTable).values(body).returning();
  await recordManualChange(req, "bank", row!.id, null, body);
  const catalog = await loadCatalog({ includeArchived: true });
  res.status(201).json(CreateBankResponse.parse(catalog.bankById.get(row!.id)));
});

router.patch("/admin/banks/:id", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const body = UpdateBankBody.parse(req.body);
  const before = await loadEntity("bank", id);
  if (!before) throw notFound("Bank");
  const [row] = await db
    .update(banksTable)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(banksTable.id, id))
    .returning();
  if (!row) throw notFound("Bank");
  await recordManualChange(req, "bank", id, before, body);
  const catalog = await loadCatalog({ includeArchived: true });
  res.json(UpdateBankResponse.parse(catalog.bankById.get(id)));
});

// ---------- Cards ----------

/** An empty employer list carries no information, so it is stored as «غير معلن» (null). */
function normalizeEligibility<T extends { employerTypes?: string[] | null }>(body: T): T {
  if (body.employerTypes === undefined) return body;
  const list = body.employerTypes ? [...new Set(body.employerTypes)] : [];
  return { ...body, employerTypes: list.length ? list : null };
}

/**
 * «قدّم الآن» opens applyUrl in a new tab, so it must be an absolute http(s) link.
 * A blank value is stored as null so the public button falls back to the bank's website.
 */
function normalizeApplyUrl<T extends { applyUrl?: string | null }>(body: T): T {
  if (body.applyUrl === undefined || body.applyUrl === null) return body;
  const trimmed = body.applyUrl.trim();
  if (!trimmed) return { ...body, applyUrl: null };
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new HttpError(400, "applyUrl must be an absolute http(s) URL");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new HttpError(400, "applyUrl must be an absolute http(s) URL");
  return { ...body, applyUrl: url.href };
}

router.post("/admin/cards", async (req, res): Promise<void> => {
  const body = normalizeApplyUrl(normalizeEligibility(CreateCardBody.parse(req.body)));
  if (!(await entityExists("bank", body.bankId)))
    throw new HttpError(400, "Unknown bankId");
  const [row] = await db.insert(creditCardsTable).values(body).returning();
  await recordManualChange(req, "card", row!.id, null, body);
  const catalog = await loadCatalog({ includeArchived: true });
  res.status(201).json(CreateCardResponse.parse(catalog.cardById.get(row!.id)));
});

router.patch("/admin/cards/:id", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const body = normalizeApplyUrl(normalizeEligibility(UpdateCardBody.parse(req.body)));
  if (body.bankId != null && !(await entityExists("bank", body.bankId)))
    throw new HttpError(400, "Unknown bankId");
  const before = await loadEntity("card", id);
  if (!before) throw notFound("Card");
  const [row] = await db
    .update(creditCardsTable)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(creditCardsTable.id, id))
    .returning();
  if (!row) throw notFound("Card");
  await recordManualChange(req, "card", id, before, body);
  const catalog = await loadCatalog({ includeArchived: true });
  res.json(UpdateCardResponse.parse(catalog.cardById.get(id)));
});

// ---------- Companies ----------

router.post("/admin/companies", async (req, res): Promise<void> => {
  const body = CreateCompanyBody.parse(req.body);
  const [row] = await db.insert(companiesTable).values(body).returning();
  await recordManualChange(req, "company", row!.id, null, body);
  const catalog = await loadCatalog({ includeArchived: true });
  res
    .status(201)
    .json(CreateCompanyResponse.parse(catalog.companyById.get(row!.id)));
});

router.patch("/admin/companies/:id", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const body = UpdateCompanyBody.parse(req.body);
  const before = await loadEntity("company", id);
  if (!before) throw notFound("Company");
  const [row] = await db
    .update(companiesTable)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(companiesTable.id, id))
    .returning();
  if (!row) throw notFound("Company");
  await recordManualChange(req, "company", id, before, body);
  const catalog = await loadCatalog({ includeArchived: true });
  res.json(UpdateCompanyResponse.parse(catalog.companyById.get(id)));
});

// ---------- Offers ----------

router.post("/admin/offers", async (req, res): Promise<void> => {
  const { eligibleCardIds, startsAt, expiresAt, ...body } =
    CreateOfferBody.parse(req.body);
  const savedBody = { ...body, status: body.status ?? "active" };
  const row = await db.transaction(async (tx) => {
    if (!(await entityExistsWith(tx, "company", body.companyId)))
      throw new HttpError(400, "Unknown companyId");
    if (body.bankId != null && !(await entityExistsWith(tx, "bank", body.bankId)))
      throw new HttpError(400, "Unknown bankId");
    const [created] = await tx
      .insert(offersTable)
      .values({
        ...savedBody,
        startsAt: dateOnly(startsAt) ?? null,
        expiresAt: dateOnly(expiresAt) ?? null,
      })
      .returning();
    if (!created) throw new HttpError(500, "تعذر إنشاء العرض.");
    await setOfferCards(tx, created.id, eligibleCardIds);
    await recordManualChange(req, "offer", created.id, null, {
      ...savedBody,
      startsAt: dateOnly(startsAt) ?? null,
      expiresAt: dateOnly(expiresAt) ?? null,
      ...(eligibleCardIds ? { eligibleCardIds } : {}),
    }, tx);
    return created;
  });
  const catalog = await loadCatalog({ includeArchived: true });
  res
    .status(201)
    .json(CreateOfferResponse.parse(catalog.offerById.get(row!.id)));
});

router.patch("/admin/offers/:id", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const { eligibleCardIds, startsAt, expiresAt, ...body } =
    UpdateOfferBody.parse(req.body);
  const savedBody = body;
  await db.transaction(async (tx) => {
    if (
      body.companyId != null &&
      !(await entityExistsWith(tx, "company", body.companyId))
    )
      throw new HttpError(400, "Unknown companyId");
    if (body.bankId != null && !(await entityExistsWith(tx, "bank", body.bankId)))
      throw new HttpError(400, "Unknown bankId");
    const before = await loadEntityWith(tx, "offer", id);
    if (!before) throw notFound("Offer");
    const [row] = await tx
      .update(offersTable)
      .set({
        ...savedBody,
        startsAt: dateOnly(startsAt),
        expiresAt: dateOnly(expiresAt),
        updatedAt: new Date(),
      })
      .where(eq(offersTable.id, id))
      .returning();
    if (!row) throw notFound("Offer");
    await setOfferCards(tx, id, eligibleCardIds);
    await recordManualChange(req, "offer", id, before, {
      ...savedBody,
      startsAt: dateOnly(startsAt),
      expiresAt: dateOnly(expiresAt),
      ...(eligibleCardIds
        ? { eligibleCardIds: [...eligibleCardIds].sort((a, b) => a - b) }
        : {}),
    }, tx);
  });
  const catalog = await loadCatalog({ includeArchived: true });
  res.json(UpdateOfferResponse.parse(catalog.offerById.get(id)));
});

// ---------- Platforms ----------

router.post("/admin/platforms", async (req, res): Promise<void> => {
  const body = CreatePlatformBody.parse(req.body);
  const [row] = await db
    .insert(investmentPlatformsTable)
    .values(body)
    .returning();
  await recordManualChange(req, "platform", row!.id, null, body);
  res.status(201).json(CreatePlatformResponse.parse(serializePlatform(row!)));
});

router.patch("/admin/platforms/:id", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const body = UpdatePlatformBody.parse(req.body);
  const before = await loadEntity("platform", id);
  if (!before) throw notFound("Platform");
  const [row] = await db
    .update(investmentPlatformsTable)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(investmentPlatformsTable.id, id))
    .returning();
  if (!row) throw notFound("Platform");
  await recordManualChange(req, "platform", id, before, body);
  res.json(UpdatePlatformResponse.parse(serializePlatform(row)));
});

// ---------- Investment products ----------

router.post("/admin/products", async (req, res): Promise<void> => {
  const body = CreateInvestmentProductBody.parse(req.body);
  const [platform] = await db
    .select({ id: investmentPlatformsTable.id })
    .from(investmentPlatformsTable)
    .where(eq(investmentPlatformsTable.id, body.platformId))
    .limit(1);
  if (!platform) throw notFound("Investment platform");
  const [row] = await db
    .insert(investmentProductsTable)
    .values({
      ...body,
      closesAt: dateOnly(body.closesAt ?? null) ?? null,
    })
    .returning();
  if (!row) throw new HttpError(500, "تعذر إنشاء المنتج الاستثماري.");
  await recordManualChange(req, "product", row.id, null, body);
  const product = await loadAdminProduct(row.id);
  if (!product) throw notFound("Investment product");
  res.status(201).json(CreateInvestmentProductResponse.parse(product));
});

router.patch("/admin/products/:id", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const body = UpdateInvestmentProductBody.parse(req.body);
  const before = await loadEntity("product", id);
  if (!before) throw notFound("Investment product");
  if (body.platformId !== undefined) {
    const [platform] = await db
      .select({ id: investmentPlatformsTable.id })
      .from(investmentPlatformsTable)
      .where(eq(investmentPlatformsTable.id, body.platformId))
      .limit(1);
    if (!platform) throw notFound("Investment platform");
  }
  const [row] = await db
    .update(investmentProductsTable)
    .set({
      ...body,
      closesAt:
        body.closesAt === undefined
          ? undefined
          : dateOnly(body.closesAt ?? null) ?? null,
      updatedAt: new Date(),
    })
    .where(eq(investmentProductsTable.id, id))
    .returning();
  if (!row) throw notFound("Investment product");
  await recordManualChange(req, "product", id, before, body);
  const product = await loadAdminProduct(row.id);
  if (!product) throw notFound("Investment product");
  res.json(UpdateInvestmentProductResponse.parse(product));
});

export default router;
