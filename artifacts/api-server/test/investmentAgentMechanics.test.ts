import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, test } from "node:test";
import express from "express";
import type { AddressInfo } from "node:net";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  adminAuditLogsTable,
  aiTasksTable,
  db,
  fieldHistoryTable,
  investmentAgentAssetsTable,
  investmentAgentRunChangesTable,
  investmentAgentRunsTable,
  investmentPlatformsTable,
  investmentProductsTable,
  usersTable,
} from "@workspace/db";
import {
  applyInvestmentCandidate,
  cleanupOrphanedInvestmentAssets,
  investmentIdentity,
  normalizeInvestmentIdentity,
  normalizeInvestmentUrl,
  parseInvestmentCandidate,
  persistDownloadedInvestmentImage,
  validateInvestmentEvidence,
  type InvestmentCandidate,
} from "../src/ai/agents/investment";
import { countInvestmentRunTask } from "../src/ai/tasks";
import router from "../src/routes";
import { errorHandler } from "../src/lib/http";

const ctx = {
  task: { id: -1, payload: { sourceType: "official_terms" } },
  log: async () => undefined,
} as never;

const httpSuffix = `${Date.now()}-${process.pid}-investment-rollback`;
const clerkId = `investment-rollback-${httpSuffix}`;
const adminEmail = `investment-rollback-${httpSuffix}@example.test`;
const previousAdminEmails = process.env.ADMIN_EMAILS;
let server: ReturnType<typeof express> extends never ? never : any;
let baseUrl = "";
let adminUserId = 0;

async function api(path: string, init: RequestInit = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? JSON.parse(text) as Record<string, unknown> : {},
  };
}

async function rollback(runId: number) {
  return api(`/api/admin/ai-team/investment_agent/runs/${runId}/rollback`, {
    method: "POST",
  });
}

async function cleanupInvestmentFixture(input: {
  runIds: number[];
  platformIds: number[];
  productIds: number[];
  taskIds?: number[];
}) {
  if (input.taskIds?.length) {
    await db.delete(aiTasksTable).where(inArray(aiTasksTable.id, input.taskIds));
  }
  if (input.productIds.length) {
    await db.delete(fieldHistoryTable).where(and(
      eq(fieldHistoryTable.entityType, "product"),
      inArray(fieldHistoryTable.entityId, input.productIds),
    ));
    await db.delete(investmentProductsTable)
      .where(inArray(investmentProductsTable.id, input.productIds));
  }
  if (input.platformIds.length) {
    await db.delete(fieldHistoryTable).where(and(
      eq(fieldHistoryTable.entityType, "platform"),
      inArray(fieldHistoryTable.entityId, input.platformIds),
    ));
    await db.delete(investmentPlatformsTable)
      .where(inArray(investmentPlatformsTable.id, input.platformIds));
  }
  if (input.runIds.length) {
    await db.delete(investmentAgentRunsTable)
      .where(inArray(investmentAgentRunsTable.id, input.runIds));
  }
}

before(async () => {
  process.env.ADMIN_EMAILS = adminEmail;
  const [user] = await db.insert(usersTable).values({
    clerkId,
    email: adminEmail,
    displayName: "مشرف اختبار تراجع الاستثمار",
    role: "admin",
  }).returning({ id: usersTable.id });
  adminUserId = user!.id;

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as typeof req & {
      log: {
        error: (...args: unknown[]) => void;
        warn: (...args: unknown[]) => void;
        info: (...args: unknown[]) => void;
      };
    }).log = {
      error: (...args) => console.error("investment rollback HTTP test error", ...args),
      warn: (...args) => console.warn("investment rollback HTTP test warning", ...args),
      info: () => undefined,
    };
    const auth = Object.assign(
      () => ({
        userId: clerkId,
        sessionId: `session-${httpSuffix}`,
        tokenType: "session_token",
      }),
      { [Symbol.for("@clerk/express.auth")]: true },
    );
    (req as typeof req & { auth: () => unknown }).auth = auth;
    next();
  });
  app.use("/api", router);
  app.use(errorHandler);
  server = await new Promise<any>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) =>
      server.close((error: unknown) => error ? reject(error) : resolve()));
  }
  if (adminUserId) {
    await db.delete(adminAuditLogsTable)
      .where(eq(adminAuditLogsTable.userId, adminUserId));
    await db.delete(fieldHistoryTable)
      .where(eq(fieldHistoryTable.changedByUserId, adminUserId));
    await db.delete(usersTable).where(eq(usersTable.id, adminUserId));
  }
  if (previousAdminEmails === undefined) delete process.env.ADMIN_EMAILS;
  else process.env.ADMIN_EMAILS = previousAdminEmails;
});

test("normalizes Arabic spelling and URL variants for stable reruns", () => {
  assert.equal(normalizeInvestmentIdentity("منصّةُ الإستثمار"), normalizeInvestmentIdentity("منصة الاستثمار"));
  assert.equal(normalizeInvestmentUrl("HTTPS://EXAMPLE.SA/products/#top"), "https://example.sa/products");
  assert.equal(investmentIdentity("منصة", "https://example.sa/"), investmentIdentity("منصة", "https://EXAMPLE.sa"));
});

test("rejects malformed nested types and localized enum values at the model boundary", () => {
  const base = {
    entityType: "product",
    platformNameAr: "منصة موثقة",
    nameAr: "منتج موثّق",
    type: "funds",
    sourceUrl: "https://example.sa/fund",
    evidenceQuote: "منتج موثّق ذو مخاطر متوسطة",
    fieldEvidence: { riskLevel: "مخاطر متوسطة" },
  };
  assert.equal(parseInvestmentCandidate({ candidate: {
    ...base,
    product: { riskLevel: "متوسط" },
  } }), null);
  assert.equal(parseInvestmentCandidate({ candidate: {
    ...base,
    product: { minInvestment: "1000" },
  } }), null);
  assert.equal(parseInvestmentCandidate({ candidate: {
    ...base,
    product: { status: "available" },
  } }), null);
  assert.equal(parseInvestmentCandidate({ candidate: {
    ...base,
    product: { riskLevel: "medium" },
  } })?.product?.riskLevel, "medium");
});

test("requires literal evidence for financial and regulatory claims", () => {
  const candidate: InvestmentCandidate = {
    entityType: "product",
    platformNameAr: "منصة موثقة",
    nameAr: "صك تجريبي",
    type: "sukuk",
    sourceUrl: "https://example.sa/product",
    evidenceQuote: "الحد الأدنى 1000 ريال والعائد المتوقع 8%",
    fieldEvidence: {
      minInvestment: "الحد الأدنى 1000 ريال",
      expectedReturnPercent: "العائد المتوقع 8%",
    },
    product: { minInvestment: 1000, expectedReturnPercent: 8 },
  };
  const page = "صك تجريبي — تفاصيل رسمية: الحد الأدنى 1000 ريال والعائد المتوقع 8%";
  assert.equal(validateInvestmentEvidence(candidate, page, "official_terms"), true);
  assert.equal(validateInvestmentEvidence({ ...candidate, product: { ...candidate.product, expectedReturnPercent: 12 } }, page, "official_terms"), false);
  assert.equal(validateInvestmentEvidence({ ...candidate, product: { ...candidate.product, expectedReturnPercent: 18 } }, "صك تجريبي — الحد الأدنى 11000 ريال والعائد المتوقع 8%", "official_terms"), false);
  assert.equal(validateInvestmentEvidence({ ...candidate, fieldEvidence: { minInvestment: "نص غير موجود" } }, page, "official_terms"), false);
});

test("requires polarity-aware evidence for every supported boolean claim", () => {
  const base: InvestmentCandidate = {
    entityType: "product",
    platformNameAr: "منصة موثقة",
    nameAr: "صندوق شرعي",
    type: "funds",
    sourceUrl: "https://example.sa/fund",
    evidenceQuote: "صندوق شرعي",
    product: { isShariaCompliant: true },
    fieldEvidence: { isShariaCompliant: "صندوق شرعي غير متوافق مع الشريعة" },
  };
  const page = "صندوق شرعي غير متوافق مع الشريعة";
  assert.equal(validateInvestmentEvidence(base, page, "official_terms"), false);
  assert.equal(validateInvestmentEvidence({
    ...base,
    fieldEvidence: { isShariaCompliant: "صندوق شرعي متوافق مع الشريعة" },
  }, "صندوق شرعي متوافق مع الشريعة", "official_terms"), true);
});

test("rejects unsupported textual fees and a mismatched regulator", () => {
  const page = "منصة موثقة مرخصة من هيئة السوق المالية. لا توجد رسوم اشتراك.";
  const base: InvestmentCandidate = {
    entityType: "platform",
    platformNameAr: "منصة موثقة",
    nameAr: "منصة موثقة",
    type: "funds",
    sourceUrl: "https://example.sa",
    evidenceQuote: "منصة موثقة مرخصة من هيئة السوق المالية",
    platform: { feesAr: "رسوم شهرية", regulator: "sama" },
    fieldEvidence: {
      feesAr: "لا توجد رسوم اشتراك",
      regulator: "مرخصة من هيئة السوق المالية",
    },
  };
  assert.equal(validateInvestmentEvidence(base, page, "regulator"), false);
  assert.equal(validateInvestmentEvidence({
    ...base,
    platform: { feesAr: "لا توجد رسوم اشتراك", regulator: "cma" },
  }, page, "regulator"), true);
});

test("does not archive on negated closed or discontinued wording", () => {
  const base: InvestmentCandidate = {
    entityType: "product",
    platformNameAr: "منصة موثقة",
    nameAr: "فرصة نشطة",
    type: "sukuk",
    sourceUrl: "https://example.sa",
    evidenceQuote: "فرصة نشطة",
    product: {},
  };
  assert.equal(validateInvestmentEvidence({
    ...base,
    availability: "closed",
    fieldEvidence: { availability: "فرصة نشطة غير مغلقة" },
  }, "فرصة نشطة غير مغلقة", "official_terms"), false);
  assert.equal(validateInvestmentEvidence({
    ...base,
    availability: "discontinued",
    fieldEvidence: { availability: "فرصة نشطة غير متوقفة" },
  }, "فرصة نشطة غير متوقفة", "official_terms"), false);
  assert.equal(validateInvestmentEvidence({
    ...base,
    availability: "closed",
    fieldEvidence: { availability: "تم إغلاق فرصة نشطة" },
  }, "تم إغلاق فرصة نشطة", "official_terms"), true);
});

test("adds, updates, archives, reports conflict, and reruns without duplicates", async () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const platformNameAr = `منصة اختبار ${suffix}`;
  const sourceUrl = `https://invest-${suffix}.example.sa/product`;
  const [run] = await db.insert(investmentAgentRunsTable).values({
    mode: "add_new",
    lockKey: `investment_test_${suffix}`,
  }).returning();
  const candidate: InvestmentCandidate = {
    entityType: "product",
    platformNameAr,
    nameAr: "فرصة صكوك",
    type: "sukuk",
    sourceUrl,
    evidenceQuote: "فرصة صكوك بحد أدنى 1000 ريال",
    fieldEvidence: { minInvestment: "حد أدنى 1000 ريال" },
    platform: { website: sourceUrl, supportsSaudi: true },
    product: { minInvestment: 1000, expectedReturnAr: "غير معلن" },
  };
  try {
    assert.equal(await applyInvestmentCandidate(ctx, candidate, run.id), "added");
    const platforms = await db.select().from(investmentPlatformsTable)
      .where(eq(investmentPlatformsTable.nameAr, platformNameAr));
    assert.equal(platforms.length, 1);
    const products = await db.select().from(investmentProductsTable)
      .where(eq(investmentProductsTable.platformId, platforms[0]!.id));
    assert.equal(products.length, 1);

    const changed = {
      ...candidate,
      fieldEvidence: { minInvestment: "حد أدنى 1500 ريال" },
      product: { minInvestment: 1500 },
    };
    assert.equal(await applyInvestmentCandidate(ctx, changed, run.id), "updated");
    assert.equal((await db.select().from(investmentProductsTable)
      .where(eq(investmentProductsTable.id, products[0]!.id)))[0]?.minInvestment, 1500);

    assert.equal(await applyInvestmentCandidate(ctx, changed, run.id), "skipped");
    assert.equal((await db.select().from(investmentProductsTable)
      .where(eq(investmentProductsTable.platformId, platforms[0]!.id))).length, 1);

    assert.equal(await applyInvestmentCandidate(ctx, {
      ...candidate,
      sourceUrl: `https://different-${suffix}.example.sa`,
      platform: { website: `https://different-${suffix}.example.sa` },
    }, run.id), "conflict");

    assert.equal(await applyInvestmentCandidate(ctx, {
      ...candidate,
      availability: "discontinued",
      evidenceQuote: "تم إيقاف فرصة صكوك ولم تعد متاحة",
    }, run.id), "archived");
    assert.ok((await db.select().from(investmentProductsTable)
      .where(eq(investmentProductsTable.id, products[0]!.id)))[0]?.archivedAt);

    const changes = await db.select().from(investmentAgentRunChangesTable)
      .where(eq(investmentAgentRunChangesTable.runId, run.id));
    assert.ok(changes.some((change) => change.beforeData === null && change.entityType === "platform"));
    assert.ok(changes.some((change) => change.changedFields.includes("minInvestment")));
    assert.ok(changes.some((change) => change.changedFields.includes("archivedAt")));
  } finally {
    const platforms = await db.select().from(investmentPlatformsTable)
      .where(eq(investmentPlatformsTable.nameAr, platformNameAr));
    for (const platform of platforms) {
      await db.delete(investmentProductsTable).where(eq(investmentProductsTable.platformId, platform.id));
      await db.delete(investmentPlatformsTable).where(eq(investmentPlatformsTable.id, platform.id));
    }
    await db.delete(investmentAgentRunsTable).where(eq(investmentAgentRunsTable.id, run.id));
  }
});

test("matches an existing platform when product evidence uses a deeper same-site URL", async () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const platformNameAr = `منصة مسار ${suffix}`;
  const website = `https://platform-${suffix}.example.sa`;
  const [platform] = await db.insert(investmentPlatformsTable).values({
    slug: `path-${suffix}`,
    identityKey: investmentIdentity(platformNameAr, website),
    nameAr: platformNameAr,
    nameEn: `Path ${suffix}`,
    website,
    source: "مصدر رسمي",
    sourceUrl: website,
  }).returning();
  const [run] = await db.insert(investmentAgentRunsTable).values({
    mode: "add_new",
    lockKey: `investment_path_test_${suffix}`,
  }).returning();
  try {
    const outcome = await applyInvestmentCandidate(ctx, {
      entityType: "product",
      platformNameAr,
      nameAr: "منتج من صفحة فرعية",
      type: "funds",
      sourceUrl: `${website}/products/fund-1`,
      evidenceQuote: "منتج من صفحة فرعية",
      product: {},
    }, run.id);
    assert.equal(outcome, "added");
    assert.equal((await db.select().from(investmentPlatformsTable)
      .where(eq(investmentPlatformsTable.nameAr, platformNameAr))).length, 1);
  } finally {
    await db.delete(investmentProductsTable).where(eq(investmentProductsTable.platformId, platform!.id));
    await db.delete(investmentPlatformsTable).where(eq(investmentPlatformsTable.id, platform!.id));
    await db.delete(investmentAgentRunsTable).where(eq(investmentAgentRunsTable.id, run.id));
  }
});

test("counts a partial failure exactly once", async () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const [run] = await db.insert(investmentAgentRunsTable).values({
    mode: "update_all",
    lockKey: `investment_count_test_${suffix}`,
    total: 1,
  }).returning();
  const [taskRow] = await db.insert(aiTasksTable).values({
    agentKey: "investment_agent",
    originAgentKey: "investment_agent",
    type: "research_entity",
    titleAr: "اختبار عد فشل جزئي",
    payload: { runId: run.id },
  }).returning();
  try {
    await countInvestmentRunTask(taskRow!.id, run.id, "failed", ["تعذر مصدر"]);
    await countInvestmentRunTask(taskRow!.id, run.id, "failed", ["إعادة"]);
    const [after] = await db.select().from(investmentAgentRunsTable)
      .where(eq(investmentAgentRunsTable.id, run.id));
    assert.equal(after?.cursor, 1);
    assert.equal(after?.failed, 1);
    assert.equal(after?.status, "completed_with_errors");
  } finally {
    await db.delete(investmentAgentRunsTable).where(eq(investmentAgentRunsTable.id, run.id));
  }
});

test("authenticated rollback archives a run-created product before its platform", async () => {
  const suffix = `${httpSuffix}-create`;
  const [run] = await db.insert(investmentAgentRunsTable).values({
    mode: "add_new",
    lockKey: `investment_create_${suffix}`,
  }).returning();
  const candidate: InvestmentCandidate = {
    entityType: "product",
    platformNameAr: `منصة إنشاء ${suffix}`,
    nameAr: "منتج إنشاء واختبار",
    type: "funds",
    sourceUrl: `https://create-${suffix}.example.sa/product`,
    evidenceQuote: "منتج إنشاء واختبار بحد أدنى 1000 ريال",
    fieldEvidence: { minInvestment: "حد أدنى 1000 ريال" },
    platform: {
      website: `https://create-${suffix}.example.sa`,
      supportsSaudi: true,
    },
    product: { minInvestment: 1000 },
  };
  const platformIds: number[] = [];
  const productIds: number[] = [];
  try {
    assert.equal(await applyInvestmentCandidate(ctx, candidate, run!.id), "added");
    const [platform] = await db.select().from(investmentPlatformsTable)
      .where(eq(investmentPlatformsTable.nameAr, candidate.platformNameAr));
    assert.ok(platform);
    platformIds.push(platform.id);
    const [product] = await db.select().from(investmentProductsTable)
      .where(eq(investmentProductsTable.platformId, platform.id));
    assert.ok(product);
    productIds.push(product.id);
    await db.update(investmentAgentRunsTable).set({
      status: "completed",
      lockKey: null,
      finishedAt: new Date(),
    }).where(eq(investmentAgentRunsTable.id, run!.id));

    const response = await rollback(run!.id);
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.deepEqual(response.body, { runId: run!.id, status: "rolled_back" });
    const [rolledPlatform] = await db.select().from(investmentPlatformsTable)
      .where(eq(investmentPlatformsTable.id, platform.id));
    const [rolledProduct] = await db.select().from(investmentProductsTable)
      .where(eq(investmentProductsTable.id, product.id));
    assert.ok(rolledProduct?.archivedAt);
    assert.ok(rolledPlatform?.archivedAt);
  } finally {
    await cleanupInvestmentFixture({
      runIds: [run!.id],
      platformIds,
      productIds,
    });
  }
});

test("authenticated rollback restores an updated and archived product", async () => {
  const suffix = `${httpSuffix}-restore`;
  const website = `https://restore-${suffix}.example.sa`;
  const [platform] = await db.insert(investmentPlatformsTable).values({
    slug: `restore-${suffix}`,
    identityKey: investmentIdentity(`منصة استعادة ${suffix}`, website),
    nameAr: `منصة استعادة ${suffix}`,
    nameEn: `Restore ${suffix}`,
    website,
  }).returning();
  const [product] = await db.insert(investmentProductsTable).values({
    platformId: platform!.id,
    nameAr: "منتج قابل للاستعادة",
    type: "funds",
    minInvestment: 1000,
  }).returning();
  const [run] = await db.insert(investmentAgentRunsTable).values({
    mode: "update_all",
    lockKey: `investment_restore_${suffix}`,
  }).returning();
  try {
    const candidate: InvestmentCandidate = {
      entityType: "product",
      platformNameAr: platform!.nameAr,
      nameAr: product!.nameAr,
      type: "funds",
      sourceUrl: `${website}/product`,
      evidenceQuote: "الحد الأدنى 1500 ريال",
      fieldEvidence: { minInvestment: "الحد الأدنى 1500 ريال" },
      product: { minInvestment: 1500 },
    };
    assert.equal(await applyInvestmentCandidate(ctx, candidate, run!.id), "updated");
    assert.equal(await applyInvestmentCandidate(ctx, {
      ...candidate,
      availability: "closed",
      evidenceQuote: "تم إغلاق منتج قابل للاستعادة",
      fieldEvidence: { availability: "تم إغلاق منتج قابل للاستعادة" },
      product: {},
    }, run!.id), "archived");
    await db.update(investmentAgentRunsTable).set({
      status: "completed",
      lockKey: null,
      finishedAt: new Date(),
    }).where(eq(investmentAgentRunsTable.id, run!.id));

    const response = await rollback(run!.id);
    assert.equal(response.status, 200, JSON.stringify(response.body));
    const [restored] = await db.select().from(investmentProductsTable)
      .where(eq(investmentProductsTable.id, product!.id));
    assert.equal(restored?.minInvestment, 1000);
    assert.equal(restored?.archivedAt, null);
  } finally {
    await cleanupInvestmentFixture({
      runIds: [run!.id],
      platformIds: [platform!.id],
      productIds: [product!.id],
    });
  }
});

test("authenticated rollback returns 409 instead of overwriting a newer admin edit", async () => {
  const suffix = `${httpSuffix}-manual`;
  const website = `https://manual-${suffix}.example.sa`;
  const [platform] = await db.insert(investmentPlatformsTable).values({
    slug: `manual-${suffix}`,
    identityKey: investmentIdentity(`منصة تعديل ${suffix}`, website),
    nameAr: `منصة تعديل ${suffix}`,
    nameEn: `Manual ${suffix}`,
    website,
  }).returning();
  const [product] = await db.insert(investmentProductsTable).values({
    platformId: platform!.id,
    nameAr: "منتج تعديل المشرف",
    type: "funds",
    minInvestment: 1000,
  }).returning();
  const [run] = await db.insert(investmentAgentRunsTable).values({
    mode: "update_all",
    lockKey: `investment_manual_${suffix}`,
  }).returning();
  try {
    assert.equal(await applyInvestmentCandidate(ctx, {
      entityType: "product",
      platformNameAr: platform!.nameAr,
      nameAr: product!.nameAr,
      type: "funds",
      sourceUrl: `${website}/product`,
      evidenceQuote: "الحد الأدنى 1500 ريال",
      fieldEvidence: { minInvestment: "الحد الأدنى 1500 ريال" },
      product: { minInvestment: 1500 },
    }, run!.id), "updated");
    await db.update(investmentAgentRunsTable).set({
      status: "completed",
      lockKey: null,
      finishedAt: new Date(),
    }).where(eq(investmentAgentRunsTable.id, run!.id));

    const manualEdit = await api(`/api/admin/products/${product!.id}`, {
      method: "PATCH",
      body: JSON.stringify({ minInvestment: 1750 }),
    });
    assert.equal(manualEdit.status, 200, JSON.stringify(manualEdit.body));
    const response = await rollback(run!.id);
    assert.equal(response.status, 409, JSON.stringify(response.body));
    assert.match(String(response.body.error), /تعديل أحدث|تغير سجل/);
    const [after] = await db.select().from(investmentProductsTable)
      .where(eq(investmentProductsTable.id, product!.id));
    const [afterRun] = await db.select().from(investmentAgentRunsTable)
      .where(eq(investmentAgentRunsTable.id, run!.id));
    assert.equal(after?.minInvestment, 1750);
    assert.equal(afterRun?.status, "completed");
  } finally {
    await cleanupInvestmentFixture({
      runIds: [run!.id],
      platformIds: [platform!.id],
      productIds: [product!.id],
    });
  }
});

test("authenticated rollback is blocked by an open task or another active run", async () => {
  const suffix = `${httpSuffix}-busy`;
  const [platform] = await db.insert(investmentPlatformsTable).values({
    slug: `busy-${suffix}`,
    nameAr: `منصة مشغولة ${suffix}`,
    nameEn: `Busy ${suffix}`,
  }).returning();
  const [run] = await db.insert(investmentAgentRunsTable).values({
    mode: "update_all",
    status: "completed",
    finishedAt: new Date(),
  }).returning();
  await db.insert(investmentAgentRunChangesTable).values({
    runId: run!.id,
    entityType: "platform",
    entityId: platform!.id,
    beforeData: { ...platform, nameEn: "Before" },
    afterData: platform as unknown as Record<string, unknown>,
    changedFields: ["nameEn"],
    sourceUrl: "https://example.test",
  });
  const [openTask] = await db.insert(aiTasksTable).values({
    agentKey: "investment_agent",
    originAgentKey: "investment_agent",
    type: "research_entity",
    titleAr: "مهمة استثمار مفتوحة للاختبار",
    status: "new",
    payload: { runId: run!.id },
  }).returning();
  let otherRunId = 0;
  try {
    const blockedByTask = await rollback(run!.id);
    assert.equal(blockedByTask.status, 409, JSON.stringify(blockedByTask.body));
    assert.match(String(blockedByTask.body.error), /مهام مفتوحة/);
    await db.delete(aiTasksTable).where(eq(aiTasksTable.id, openTask!.id));

    const [otherRun] = await db.insert(investmentAgentRunsTable).values({
      mode: "add_new",
      status: "running",
      lockKey: `investment_busy_${suffix}`,
    }).returning();
    otherRunId = otherRun!.id;
    const blockedByRun = await rollback(run!.id);
    assert.equal(blockedByRun.status, 409, JSON.stringify(blockedByRun.body));
    assert.match(String(blockedByRun.body.error), /تشغيل آخر|قفل نشط/);
    const [unchanged] = await db.select().from(investmentAgentRunsTable)
      .where(eq(investmentAgentRunsTable.id, run!.id));
    assert.equal(unchanged?.status, "completed");
  } finally {
    await cleanupInvestmentFixture({
      runIds: [run!.id, otherRunId].filter(Boolean),
      platformIds: [platform!.id],
      productIds: [],
      taskIds: [openTask!.id],
    });
  }
});

test("cleans an old unlinked investment image without deleting a shared used image", async () => {
  const suffix = `${httpSuffix}-asset-cleanup`;
  const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
  const orphanPath = `/api/storage/public-objects/orphan-${suffix}.webp`;
  const sharedPath = `/api/storage/public-objects/shared-${suffix}.webp`;
  const freshPath = `/api/storage/public-objects/fresh-${suffix}.webp`;
  const [platform] = await db.insert(investmentPlatformsTable).values({
    slug: `asset-${suffix}`,
    nameAr: `منصة أصل مستخدم ${suffix}`,
    nameEn: `Used asset ${suffix}`,
    logoUrl: sharedPath,
  }).returning();
  const assets = await db.insert(investmentAgentAssetsTable).values([
    {
      sha256: `orphan-${suffix}`,
      objectPath: orphanPath,
      sourceUrl: "https://example.test/orphan.webp",
      contentType: "image/webp",
      byteSize: 100,
      createdAt: old,
    },
    {
      sha256: `shared-${suffix}`,
      objectPath: sharedPath,
      sourceUrl: "https://example.test/shared.webp",
      contentType: "image/webp",
      byteSize: 100,
      createdAt: old,
    },
    {
      sha256: `fresh-${suffix}`,
      objectPath: freshPath,
      sourceUrl: "https://example.test/fresh.webp",
      contentType: "image/webp",
      byteSize: 100,
    },
  ]).returning();
  const deleted: string[] = [];
  try {
    const result = await cleanupOrphanedInvestmentAssets({
      now: new Date(),
      graceMs: 60 * 60 * 1000,
      storage: {
        deletePublicContentImage: async (path) => {
          deleted.push(path);
        },
      },
    });
    assert.deepEqual(result, { deleted: 1, relinked: 1, failed: 0 });
    assert.deepEqual(deleted, [orphanPath]);

    const remaining = await db.select().from(investmentAgentAssetsTable)
      .where(inArray(investmentAgentAssetsTable.id, assets.map((asset) => asset.id)));
    assert.equal(remaining.some((asset) => asset.objectPath === orphanPath), false);
    assert.equal(
      remaining.find((asset) => asset.objectPath === sharedPath)?.platformId,
      platform!.id,
    );
    assert.ok(remaining.some((asset) => asset.objectPath === freshPath));
  } finally {
    await db.delete(investmentAgentAssetsTable)
      .where(inArray(investmentAgentAssetsTable.id, assets.map((asset) => asset.id)));
    await db.delete(investmentPlatformsTable)
      .where(eq(investmentPlatformsTable.id, platform!.id));
  }
});

test("cleanup blocks a new investment run until orphan deletion is complete", async () => {
  const suffix = `${httpSuffix}-cleanup-race`;
  const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
  const orphanPath = `/api/storage/public-objects/race-${suffix}.webp`;
  const [asset] = await db.insert(investmentAgentAssetsTable).values({
    sha256: `race-${suffix}`,
    objectPath: orphanPath,
    sourceUrl: "https://example.test/race.webp",
    contentType: "image/webp",
    byteSize: 100,
    createdAt: old,
  }).returning();
  let releaseDelete!: () => void;
  let deletionStarted!: () => void;
  const started = new Promise<void>((resolve) => { deletionStarted = resolve; });
  const release = new Promise<void>((resolve) => { releaseDelete = resolve; });
  let runStarted = false;
  let runId = 0;
  try {
    const cleanup = cleanupOrphanedInvestmentAssets({
      now: new Date(),
      graceMs: 60 * 60 * 1000,
      storage: {
        deletePublicContentImage: async () => {
          deletionStarted();
          await release;
        },
      },
    });
    await started;
    const startRun = db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('investment_agent'))`);
      const [run] = await tx.insert(investmentAgentRunsTable).values({
        mode: "add_new",
        status: "running",
        lockKey: `investment_race_${suffix}`,
      }).returning();
      runStarted = true;
      runId = run!.id;
    });
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(runStarted, false);
    releaseDelete();
    assert.deepEqual(await cleanup, { deleted: 1, relinked: 0, failed: 0 });
    await startRun;
    assert.equal(runStarted, true);
  } finally {
    releaseDelete?.();
    if (runId) {
      await db.delete(investmentAgentRunsTable)
        .where(eq(investmentAgentRunsTable.id, runId));
    }
    await db.delete(investmentAgentAssetsTable)
      .where(eq(investmentAgentAssetsTable.id, asset!.id));
  }
});

test("compensates a just-uploaded image when a concurrent SHA record wins", async () => {
  const suffix = `${httpSuffix}-upload-race`;
  const data = Buffer.from(`investment-image-${suffix}`);
  const canonicalPath = `/api/storage/public-objects/canonical-${suffix}.webp`;
  const uploadedPath = `/api/storage/public-objects/uploaded-${suffix}.webp`;
  const sha256 = createHash("sha256").update(data).digest("hex");
  const deleted: string[] = [];
  let winnerId = 0;
  try {
    const objectPath = await persistDownloadedInvestmentImage({
      data,
      contentType: "image/webp",
      finalUrl: "https://example.test/investment.webp",
    }, {
      savePublicContentImage: async () => {
        const [winner] = await db.insert(investmentAgentAssetsTable).values({
          sha256,
          objectPath: canonicalPath,
          sourceUrl: "https://example.test/canonical.webp",
          contentType: "image/webp",
          byteSize: data.length,
        }).returning();
        winnerId = winner!.id;
        return uploadedPath;
      },
      deletePublicContentImage: async (path) => {
        deleted.push(path);
      },
    });
    assert.equal(objectPath, canonicalPath);
    assert.deepEqual(deleted, [uploadedPath]);
    assert.equal((await db.select().from(investmentAgentAssetsTable)
      .where(eq(investmentAgentAssetsTable.sha256, sha256))).length, 1);
  } finally {
    if (winnerId) {
      await db.delete(investmentAgentAssetsTable)
        .where(eq(investmentAgentAssetsTable.id, winnerId));
    }
  }
});