import { Router, type IRouter } from "express";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import {
  db,
  banksTable,
  insurancePlansTable,
  loanProductsTable,
  sampleDataStateTable,
  INSURANCE_LOANS_SAMPLE_SCOPE,
} from "@workspace/db";
import {
  CompareInsurancePlansResponse,
  CompareLoanProductsResponse,
  CreateInsurancePlanBody,
  CreateInsurancePlanResponse,
  CreateLoanProductBody,
  CreateLoanProductResponse,
  GetInsurancePlanResponse,
  GetLoanProductResponse,
  ListAdminInsurancePlansResponse,
  ListAdminLoanProductsResponse,
  ListInsurancePlansQueryParams,
  ListInsurancePlansResponse,
  ListLoanProductsQueryParams,
  ListLoanProductsResponse,
  PurgeSampleRecordsBody,
  PurgeSampleRecordsResponse,
  UpdateInsurancePlanBody,
  UpdateInsurancePlanResponse,
  UpdateLoanProductBody,
  UpdateLoanProductResponse,
} from "@workspace/api-zod";
import { audit } from "../lib/audit";
import { requireAdmin } from "../lib/auth";
import { matches } from "../lib/catalog";
import { cleanQuery, HttpError, notFound, paramInt, paramString, parseIdList } from "../lib/http";

const router: IRouter = Router();

/* ------------------------------------------------------------------ */
/* Public                                                              */
/* ------------------------------------------------------------------ */

router.get("/insurance", async (req, res): Promise<void> => {
  const q = ListInsurancePlansQueryParams.parse(cleanQuery(req.query));
  let plans = await db
    .select()
    .from(insurancePlansTable)
    .where(
      q.type
        ? and(isNull(insurancePlansTable.archivedAt), eq(insurancePlansTable.type, q.type))
        : isNull(insurancePlansTable.archivedAt),
    )
    .orderBy(asc(insurancePlansTable.basePremium), asc(insurancePlansTable.id));
  if (q.q) plans = plans.filter((p) => matches(q.q!, p.nameAr, p.providerNameAr, p.providerNameEn, p.summaryAr));
  if (q.limit) plans = plans.slice(0, q.limit);
  res.json(ListInsurancePlansResponse.parse(plans));
});

router.get("/insurance/compare", async (req, res): Promise<void> => {
  const ids = parseIdList(req.query.ids, 4);
  if (ids.length < 2) throw new HttpError(400, "Provide between 2 and 4 plan ids");
  const rows = await db
    .select()
    .from(insurancePlansTable)
    .where(and(inArray(insurancePlansTable.id, ids), isNull(insurancePlansTable.archivedAt)));
  if (rows.length < 2) throw new HttpError(404, "Some plans were not found");
  const byId = new Map(rows.map((r) => [r.id, r]));
  const plans = ids.map((id) => byId.get(id)).filter((r) => r !== undefined);
  res.json(CompareInsurancePlansResponse.parse({ plans }));
});

router.get("/insurance/:slug", async (req, res): Promise<void> => {
  const [plan] = await db
    .select()
    .from(insurancePlansTable)
    .where(and(eq(insurancePlansTable.slug, paramString(req.params.slug)), isNull(insurancePlansTable.archivedAt)))
    .limit(1);
  if (!plan) throw notFound("Insurance plan");
  res.json(GetInsurancePlanResponse.parse(plan));
});

router.get("/loans", async (req, res): Promise<void> => {
  const q = ListLoanProductsQueryParams.parse(cleanQuery(req.query));
  let products = await db
    .select()
    .from(loanProductsTable)
    .where(
      q.type
        ? and(isNull(loanProductsTable.archivedAt), eq(loanProductsTable.type, q.type))
        : isNull(loanProductsTable.archivedAt),
    )
    .orderBy(asc(loanProductsTable.aprMin), asc(loanProductsTable.id));
  if (q.q) products = products.filter((p) => matches(q.q!, p.nameAr, p.providerNameAr, p.providerNameEn, p.summaryAr));
  if (q.limit) products = products.slice(0, q.limit);
  res.json(ListLoanProductsResponse.parse(products));
});

router.get("/loans/compare", async (req, res): Promise<void> => {
  const ids = parseIdList(req.query.ids, 4);
  if (ids.length < 2) throw new HttpError(400, "Provide between 2 and 4 product ids");
  const rows = await db
    .select()
    .from(loanProductsTable)
    .where(and(inArray(loanProductsTable.id, ids), isNull(loanProductsTable.archivedAt)));
  if (rows.length < 2) throw new HttpError(404, "Some products were not found");
  const byId = new Map(rows.map((r) => [r.id, r]));
  const products = ids.map((id) => byId.get(id)).filter((r) => r !== undefined);
  res.json(CompareLoanProductsResponse.parse({ products }));
});

router.get("/loans/:slug", async (req, res): Promise<void> => {
  const [product] = await db
    .select()
    .from(loanProductsTable)
    .where(and(eq(loanProductsTable.slug, paramString(req.params.slug)), isNull(loanProductsTable.archivedAt)))
    .limit(1);
  if (!product) throw notFound("Loan product");
  res.json(GetLoanProductResponse.parse(product));
});

/* ------------------------------------------------------------------ */
/* Admin                                                               */
/* ------------------------------------------------------------------ */

router.use("/admin/insurance", requireAdmin);
router.use("/admin/loans", requireAdmin);
router.use("/admin/sample-records", requireAdmin);

// Drizzle wraps driver errors, so the Postgres code may sit on `cause`.
const duplicateSlug = (err: unknown): boolean => {
  for (let e: unknown = err, depth = 0; e && typeof e === "object" && depth < 3; e = (e as { cause?: unknown }).cause, depth++) {
    if ((e as { code?: string }).code === "23505") return true;
  }
  return false;
};

async function guardSlug<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (err) {
    if (duplicateSlug(err)) throw new HttpError(400, "الرابط المختصر (slug) مستخدم في سجل آخر.");
    throw err;
  }
}

async function assertBank(bankId: number | null | undefined): Promise<void> {
  if (bankId == null) return;
  const [bank] = await db.select({ id: banksTable.id }).from(banksTable).where(eq(banksTable.id, bankId)).limit(1);
  if (!bank) throw new HttpError(400, "البنك المحدد غير موجود.");
}

router.get("/admin/insurance", async (_req, res): Promise<void> => {
  const rows = await db.select().from(insurancePlansTable).orderBy(asc(insurancePlansTable.type), asc(insurancePlansTable.id));
  res.json(ListAdminInsurancePlansResponse.parse(rows));
});

router.post("/admin/insurance", async (req, res): Promise<void> => {
  const body = CreateInsurancePlanBody.parse(req.body);
  const [row] = await guardSlug(() => db.insert(insurancePlansTable).values(body).returning());
  await audit(req, { action: "insurance.create", messageAr: `أضاف المشرف خطة التأمين «${row!.nameAr}».`, entityType: "insurance", entityId: row!.id });
  res.status(201).json(CreateInsurancePlanResponse.parse(row));
});

router.patch("/admin/insurance/:id", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const body = UpdateInsurancePlanBody.parse(req.body);
  const [row] = await guardSlug(() =>
    db.update(insurancePlansTable).set({ ...body, updatedAt: new Date() }).where(eq(insurancePlansTable.id, id)).returning(),
  );
  if (!row) throw notFound("Insurance plan");
  await audit(req, { action: "insurance.update", messageAr: `عدّل المشرف خطة التأمين «${row.nameAr}».`, entityType: "insurance", entityId: id, data: { fields: Object.keys(body) } });
  res.json(UpdateInsurancePlanResponse.parse(row));
});

router.delete("/admin/insurance/:id", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const [row] = await db.delete(insurancePlansTable).where(eq(insurancePlansTable.id, id)).returning();
  if (!row) throw notFound("Insurance plan");
  await audit(req, { action: "insurance.delete", messageAr: `حذف المشرف خطة التأمين «${row.nameAr}».`, entityType: "insurance", entityId: id });
  res.status(204).end();
});

router.get("/admin/loans", async (_req, res): Promise<void> => {
  const rows = await db.select().from(loanProductsTable).orderBy(asc(loanProductsTable.type), asc(loanProductsTable.id));
  res.json(ListAdminLoanProductsResponse.parse(rows));
});

router.post("/admin/loans", async (req, res): Promise<void> => {
  const body = CreateLoanProductBody.parse(req.body);
  await assertBank(body.bankId);
  const [row] = await guardSlug(() => db.insert(loanProductsTable).values(body).returning());
  await audit(req, { action: "loan.create", messageAr: `أضاف المشرف منتج التمويل «${row!.nameAr}».`, entityType: "loan", entityId: row!.id });
  res.status(201).json(CreateLoanProductResponse.parse(row));
});

router.patch("/admin/loans/:id", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const body = UpdateLoanProductBody.parse(req.body);
  await assertBank(body.bankId);
  const [row] = await guardSlug(() =>
    db.update(loanProductsTable).set({ ...body, updatedAt: new Date() }).where(eq(loanProductsTable.id, id)).returning(),
  );
  if (!row) throw notFound("Loan product");
  await audit(req, { action: "loan.update", messageAr: `عدّل المشرف منتج التمويل «${row.nameAr}».`, entityType: "loan", entityId: id, data: { fields: Object.keys(body) } });
  res.json(UpdateLoanProductResponse.parse(row));
});

router.delete("/admin/loans/:id", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const [row] = await db.delete(loanProductsTable).where(eq(loanProductsTable.id, id)).returning();
  if (!row) throw notFound("Loan product");
  await audit(req, { action: "loan.delete", messageAr: `حذف المشرف منتج التمويل «${row.nameAr}».`, entityType: "loan", entityId: id });
  res.status(204).end();
});

router.post("/admin/sample-records/purge", async (req, res): Promise<void> => {
  PurgeSampleRecordsBody.parse(req.body);
  const result = await db.transaction(async (tx) => {
    const insurance = await tx.delete(insurancePlansTable).where(eq(insurancePlansTable.isSample, true)).returning({ id: insurancePlansTable.id });
    const loans = await tx.delete(loanProductsTable).where(eq(loanProductsTable.isSample, true)).returning({ id: loanProductsTable.id });
    // Durable marker: the post-merge seed checks it and never restores the placeholders.
    await tx
      .insert(sampleDataStateTable)
      .values({ scope: INSURANCE_LOANS_SAMPLE_SCOPE, purgedAt: new Date() })
      .onConflictDoUpdate({ target: sampleDataStateTable.scope, set: { purgedAt: new Date() } });
    return { insuranceDeleted: insurance.length, loansDeleted: loans.length };
  });
  await audit(req, {
    action: "sample_records.purge",
    messageAr: `حذف المشرف البيانات التجريبية: ${result.insuranceDeleted} خطة تأمين و${result.loansDeleted} منتج تمويل.`,
    data: result,
  });
  res.json(PurgeSampleRecordsResponse.parse(result));
});

export default router;
