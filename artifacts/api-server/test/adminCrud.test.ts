import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import type { AddressInfo } from "node:net";
import { and, eq, inArray } from "drizzle-orm";
import {
  adminAuditLogsTable,
  banksTable,
  companiesTable,
  creditCardsTable,
  db,
  fieldHistoryTable,
  investmentPlatformsTable,
  investmentProductsTable,
  offerCardsTable,
  offersTable,
  pool,
  usersTable,
} from "@workspace/db";
import router from "../src/routes";
import { errorHandler } from "../src/lib/http";
import { ObjectStorageService } from "../src/lib/objectStorage";

const suffix = `${Date.now()}-${process.pid}`;
const clerkId = `admin-crud-test-${suffix}`;
const adminEmail = `admin-crud-test-${suffix}@example.test`;
const image = (name: string) =>
  `/api/storage/public-objects/admin-crud-${suffix}-${name}.webp`;
const uploadedImages: string[] = [];

let server: ReturnType<typeof express> extends never ? never : any;
let baseUrl = "";
let userId: number;
const ids = {
  bank: 0,
  cardOne: 0,
  cardTwo: 0,
  company: 0,
  offer: 0,
  explicitStatusOffer: 0,
  platform: 0,
  product: 0,
};

type Json = Record<string, any>;

async function api(
  path: string,
  init: RequestInit = {},
): Promise<{ status: number; body: Json }> {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  let body: Json;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }
  return { status: response.status, body };
}

async function ok(path: string, init: RequestInit = {}): Promise<Json> {
  const result = await api(path, init);
  assert.ok(
    result.status >= 200 && result.status < 300,
    `${init.method ?? "GET"} ${path} failed (${result.status}): ${JSON.stringify(result.body)}`,
  );
  return result.body;
}

async function expectBad(path: string, init: RequestInit, message: string) {
  const result = await api(path, init);
  assert.equal(result.status, 400);
  assert.match(String(result.body.error), new RegExp(message));
}

const json = (value: unknown): RequestInit => ({
  method: "POST",
  body: JSON.stringify(value),
});

const patch = (value: unknown): RequestInit => ({
  method: "PATCH",
  body: JSON.stringify(value),
});

async function list(
  resource: string,
  query: string,
): Promise<Json[]> {
  const body = await ok(`/api/admin/${resource}?${query}`);
  return body.items as Json[];
}

async function uploadTestImage(name: string): Promise<string> {
  const response = await ok("/api/storage/uploads/request-url", {
    method: "POST",
    body: JSON.stringify({
      name: `${name}.png`,
      size: 4,
      contentType: "image/png",
    }),
  });
  const put = await fetch(response.uploadURL, {
    method: "PUT",
    headers: { "content-type": "image/png" },
    body: Buffer.from([0, 1, 2, 3]),
  });
  assert.equal(put.status, 200, `object upload failed with ${put.status}`);
  uploadedImages.push(response.imageUrl);
  return response.imageUrl;
}

async function assertListed(
  resource: string,
  query: string,
  id: number,
  fields: Record<string, unknown>,
): Promise<Json> {
  const row = (await list(resource, query)).find((item) => item.id === id);
  assert.ok(row, `${resource}#${id} was not returned by its admin list`);
  for (const [field, value] of Object.entries(fields)) {
    assert.deepEqual(row?.[field], value, `${resource}.${field} was not persisted`);
  }
  return row!;
}

before(async () => {
  process.env.ADMIN_EMAILS = adminEmail;
  const [user] = await db
    .insert(usersTable)
    .values({
      clerkId,
      email: adminEmail,
      displayName: "اختبار الإدارة",
      role: "admin",
    })
    .returning({ id: usersTable.id });
  userId = user!.id;

  const app = express();
  app.use(express.json());
  // getAuth() expects Clerk middleware to have installed a callable req.auth.
  // A real local admin row is still resolved by the application auth code.
  app.use((req, _res, next) => {
    (req as typeof req & { log: { error: (...args: unknown[]) => void; warn: (...args: unknown[]) => void; info: (...args: unknown[]) => void } }).log =
      { error: (...args) => console.error("admin CRUD test error", ...args), warn: (...args) => console.warn("admin CRUD test warning", ...args), info: () => undefined };
    const auth = Object.assign(
      () => ({
        userId: clerkId,
        sessionId: `session-${suffix}`,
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
  if (ids.offer) {
    await db.delete(offerCardsTable).where(eq(offerCardsTable.offerId, ids.offer));
  }
  if (ids.product)
    await db
      .delete(investmentProductsTable)
      .where(eq(investmentProductsTable.id, ids.product));
  if (ids.offer)
    await db.delete(offersTable).where(eq(offersTable.id, ids.offer));
  if (ids.explicitStatusOffer)
    await db.delete(offersTable).where(eq(offersTable.id, ids.explicitStatusOffer));
  if (ids.cardOne || ids.cardTwo) {
    await db
      .delete(creditCardsTable)
      .where(inArray(creditCardsTable.id, [ids.cardOne, ids.cardTwo].filter(Boolean)));
  }
  if (ids.company)
    await db.delete(companiesTable).where(eq(companiesTable.id, ids.company));
  if (ids.platform)
    await db
      .delete(investmentPlatformsTable)
      .where(eq(investmentPlatformsTable.id, ids.platform));
  if (ids.bank)
    await db.delete(banksTable).where(eq(banksTable.id, ids.bank));

  if (userId) {
    await db
      .delete(fieldHistoryTable)
      .where(eq(fieldHistoryTable.changedByUserId, userId));
    await db
      .delete(adminAuditLogsTable)
      .where(eq(adminAuditLogsTable.userId, userId));
    await db.delete(usersTable).where(eq(usersTable.id, userId));
  }
  const objectStorage = new ObjectStorageService();
  for (const imageUrl of uploadedImages) {
    await objectStorage.deletePublicContentImage(imageUrl);
  }
  if (server) await new Promise<void>((resolve, reject) => server.close((error: unknown) => error ? reject(error) : resolve()));
  await pool.end();
});

test("admin CRUD preserves extended fields, images, links, lists, history, and archive state", async () => {
  const uploadedInitialImage = await uploadTestImage("bank-initial");
  const uploadedReplacementImage = await uploadTestImage("bank-replaced");
  const bank = await ok(
    "/api/admin/banks",
    json({
      slug: `admin-crud-bank-${suffix}`,
      nameAr: "بنك اختبار الإدارة",
      nameEn: "Admin CRUD Bank",
      shortNameAr: "اختبار",
      logoUrl: uploadedInitialImage,
      brandColor: "#123456",
      isIslamic: true,
      website: "https://bank.example.test",
      source: "اختبار الإدارة",
      sourceUrl: "https://bank.example.test/source",
    }),
  );
  ids.bank = bank.id;
  const updatedBank = await ok(
    `/api/admin/banks/${ids.bank}`,
    patch({
      nameAr: "بنك اختبار الإدارة بعد التعديل",
      shortNameAr: "بعد",
      logoUrl: uploadedReplacementImage,
      sourceUrl: "https://bank.example.test/updated",
    }),
  );
  assert.equal(updatedBank.nameAr, "بنك اختبار الإدارة بعد التعديل");
  assert.equal(updatedBank.logoUrl, uploadedReplacementImage);
  await assertListed(
    "banks",
    `q=${encodeURIComponent("بنك اختبار الإدارة بعد التعديل")}&includeArchived=true`,
    ids.bank,
    {
      nameAr: "بنك اختبار الإدارة بعد التعديل",
      nameEn: "Admin CRUD Bank",
      shortNameAr: "بعد",
      logoUrl: uploadedReplacementImage,
      brandColor: "#123456",
      isIslamic: true,
      website: "https://bank.example.test",
      source: "اختبار الإدارة",
      sourceUrl: "https://bank.example.test/updated",
    },
  );
  const clearedBank = await ok(
    `/api/admin/banks/${ids.bank}`,
    patch({ logoUrl: null }),
  );
  assert.equal(clearedBank.logoUrl, null);

  const cardBody = (name: string, slug: string, imageUrl: string) => ({
    slug,
    bankId: ids.bank,
    nameAr: name,
    nameEn: "Admin CRUD Card",
    imageUrl,
    imageAltAr: "صورة بطاقة اختبار",
    network: "visa",
    tier: "signature",
    cardArtColor: "#234567",
    annualFee: 150,
    firstYearFree: true,
    minSalary: 7000,
    cashbackRate: 2.5,
    cashbackMaxMonthly: 250,
    pointsProgram: "نقاط اختبار",
    pointsPerRiyal: 2,
    pointValueSar: 0.01,
    loungeAccess: true,
    loungeVisitsPerYear: 8,
    foreignTxFee: 2.75,
    benefitsAr: ["تأمين سفر"],
    travelBenefitsAr: ["دخول صالات"],
    insuranceBenefitsAr: ["حماية مشتريات"],
    welcomeBonusAr: "مكافأة اختبار",
    currentOfferAr: "عرض اختبار",
    categories: ["travel", "premium"],
    isIslamic: true,
    summaryAr: "ملخص بطاقة اختبار",
    prosAr: ["ميزة أولى"],
    consAr: ["قيد أول"],
    earnRates: {
      dining: 2,
      travel: 3,
      groceries: 1,
      fuel: 1,
      online: 2,
      shopping: 2,
      international: 1,
      other: 0.5,
    },
    rating: 4.7,
    popularityScore: 12,
    cardType: "credit",
    status: "active",
    additionalCardFee: 50,
    cashWithdrawalFeeAr: "20 ريال",
    installmentAr: "تقسيط اختبار",
    purchaseProtectionAr: "حماية اختبار",
    travelInsuranceAr: "تأمين اختبار",
    applePay: true,
    samsungPay: false,
    digitalWalletsAr: ["Apple Pay", "مدى"],
    eligibilityAr: "راتب 7000",
    limitationsAr: ["حد شهري"],
    termsUrl: "https://bank.example.test/card-terms",
    applyUrl: "https://bank.example.test/apply",
    sourceUrl: "https://bank.example.test/card-source",
  });

  const firstCard = await ok("/api/admin/cards", json(
    cardBody("بطاقة اختبار أولى", `admin-crud-card-1-${suffix}`, image("card-initial")),
  ));
  ids.cardOne = firstCard.id;
  assert.equal(firstCard.rating, 4.7, "admin create preserves the editable rating");
  const publicCardsAfterSave = await ok("/api/cards");
  const publicCardAfterSave = publicCardsAfterSave.find(
    (card: Json) => card.id === ids.cardOne,
  );
  assert.ok(publicCardAfterSave, "saved active cards are immediately public");
  assert.equal("decisionReady" in publicCardAfterSave, false);
  assert.equal(publicCardAfterSave.rating, 4.7);
  assert.equal(typeof publicCardAfterSave.computedRating, "number");
  const secondCard = await ok("/api/admin/cards", json(
    cardBody("بطاقة اختبار ثانية", `admin-crud-card-2-${suffix}`, image("card-two")),
  ));
  ids.cardTwo = secondCard.id;
  const replacedCard = await ok(
    `/api/admin/cards/${ids.cardOne}`,
    patch({
      imageUrl: image("card-replaced"),
      digitalWalletsAr: ["Apple Pay", "Google Pay", "محفظة اختبار"],
      limitationsAr: ["قيد محدث"],
      installmentAr: "تقسيط محدث",
      sourceUrl: "https://bank.example.test/card-updated",
    }),
  );
  assert.equal(replacedCard.rating, 4.7, "admin edit keeps the persisted editable rating");
  assert.equal(replacedCard.imageUrl, image("card-replaced"));
  assert.deepEqual(replacedCard.digitalWalletsAr, [
    "Apple Pay",
    "Google Pay",
    "محفظة اختبار",
  ]);
  await assertListed(
    "cards",
    `q=${encodeURIComponent("بطاقة اختبار أولى")}&includeArchived=true`,
    ids.cardOne,
    {
      bankId: ids.bank,
      nameAr: "بطاقة اختبار أولى",
      nameEn: "Admin CRUD Card",
      imageUrl: image("card-replaced"),
      imageAltAr: "صورة بطاقة اختبار",
      network: "visa",
      tier: "signature",
      cardArtColor: "#234567",
      annualFee: 150,
      firstYearFree: true,
      minSalary: 7000,
      cashbackRate: 2.5,
      cashbackMaxMonthly: 250,
      pointsProgram: "نقاط اختبار",
      pointsPerRiyal: 2,
      pointValueSar: 0.01,
      loungeAccess: true,
      loungeVisitsPerYear: 8,
      foreignTxFee: 2.75,
      benefitsAr: ["تأمين سفر"],
      travelBenefitsAr: ["دخول صالات"],
      insuranceBenefitsAr: ["حماية مشتريات"],
      welcomeBonusAr: "مكافأة اختبار",
      currentOfferAr: "عرض اختبار",
      categories: ["travel", "premium"],
      isIslamic: true,
      summaryAr: "ملخص بطاقة اختبار",
      prosAr: ["ميزة أولى"],
      consAr: ["قيد أول"],
      earnRates: {
        dining: 2,
        travel: 3,
        groceries: 1,
        fuel: 1,
        online: 2,
        shopping: 2,
        international: 1,
        other: 0.5,
      },
      rating: 4.7,
      popularityScore: 12,
      cardType: "credit",
      status: "active",
      additionalCardFee: 50,
      cashWithdrawalFeeAr: "20 ريال",
      installmentAr: "تقسيط محدث",
      purchaseProtectionAr: "حماية اختبار",
      travelInsuranceAr: "تأمين اختبار",
      applePay: true,
      samsungPay: false,
      digitalWalletsAr: ["Apple Pay", "Google Pay", "محفظة اختبار"],
      eligibilityAr: "راتب 7000",
      limitationsAr: ["قيد محدث"],
      termsUrl: "https://bank.example.test/card-terms",
      applyUrl: "https://bank.example.test/apply",
      sourceUrl: "https://bank.example.test/card-updated",
    },
  );
  const clearedCard = await ok(
    `/api/admin/cards/${ids.cardOne}`,
    patch({ imageUrl: null }),
  );
  assert.equal(clearedCard.imageUrl, null);

  const company = await ok(
    "/api/admin/companies",
    json({
      slug: `admin-crud-company-${suffix}`,
      nameAr: "شركة اختبار الإدارة",
      nameEn: "Admin CRUD Company",
      category: "travel",
      brandColor: "#345678",
      logoUrl: image("company-initial"),
      logoAltAr: "شعار شركة اختبار",
      website: "https://company.example.test",
      descriptionAr: "وصف شركة اختبار",
      source: "اختبار الإدارة",
      sourceUrl: "https://company.example.test/source",
    }),
  );
  ids.company = company.id;
  const updatedCompany = await ok(
    `/api/admin/companies/${ids.company}`,
    patch({
      nameAr: "شركة اختبار الإدارة بعد التعديل",
      logoUrl: image("company-replaced"),
      logoAltAr: "شعار محدث",
      descriptionAr: "وصف محدث",
      sourceUrl: "https://company.example.test/updated",
    }),
  );
  assert.equal(updatedCompany.logoUrl, image("company-replaced"));
  assert.equal(updatedCompany.descriptionAr, "وصف محدث");
  await assertListed(
    "companies",
    `q=${encodeURIComponent("شركة اختبار الإدارة بعد التعديل")}&includeArchived=true`,
    ids.company,
    {
      nameAr: "شركة اختبار الإدارة بعد التعديل",
      nameEn: "Admin CRUD Company",
      category: "travel",
      brandColor: "#345678",
      logoUrl: image("company-replaced"),
      logoAltAr: "شعار محدث",
      website: "https://company.example.test",
      descriptionAr: "وصف محدث",
      source: "اختبار الإدارة",
      sourceUrl: "https://company.example.test/updated",
    },
  );
  const clearedCompany = await ok(
    `/api/admin/companies/${ids.company}`,
    patch({ logoUrl: null }),
  );
  assert.equal(clearedCompany.logoUrl, null);

  const offer = await ok(
    "/api/admin/offers",
    json({
      companyId: ids.company,
      titleAr: "عرض اختبار الإدارة",
      imageUrl: image("offer-initial"),
      imageAltAr: "صورة عرض اختبار",
      descriptionAr: "وصف عرض اختبار",
      category: "travel",
      discountType: "percent",
      discountPercent: 20,
      discountValueAr: "خصم 20%",
      bankId: ids.bank,
      eligibleCardIds: [ids.cardOne, ids.cardTwo],
      eligibilityAr: "بطاقتا الاختبار",
      promoCode: "ADMINTEST",
      minSpend: 100,
      maxDiscount: 80,
      startsAt: "2026-01-01",
      expiresAt: "2027-01-01",
      termsAr: "شروط اختبار",
      badges: ["new", "exclusive"],
      source: "اختبار الإدارة",
      cashbackPercent: 1,
      maxUses: 3,
      regionsAr: "الرياض",
      sourceUrl: "https://company.example.test/offer-source",
    }),
  );
  ids.offer = offer.id;
  assert.equal(offer.status, "active", "manual offer creation always activates the saved offer");
  const explicitStatusOffer = await ok(
    "/api/admin/offers",
    json({
      companyId: ids.company,
      titleAr: "عرض مسودة صريح",
      descriptionAr: "اختبار",
      category: "travel",
      discountType: "percent",
      discountValueAr: "خصم 10%",
      status: "draft",
    }),
  );
  ids.explicitStatusOffer = explicitStatusOffer.id;
  assert.equal(explicitStatusOffer.status, "draft", "manual offer creation respects explicit status");
  const publicOffersAfterSave = await ok("/api/offers");
  const publicOfferAfterSave = publicOffersAfterSave.find(
    (row: Json) => row.id === ids.offer,
  );
  assert.ok(publicOfferAfterSave, "saved active offers are immediately public");
  assert.equal("decisionReady" in publicOfferAfterSave, false);
  await db.update(offersTable).set({ status: "draft" }).where(eq(offersTable.id, ids.offer));
  assert.deepEqual(
    offer.eligibleCards.map((card: Json) => card.id),
    [ids.cardOne, ids.cardTwo],
  );
  const draftEditOffer = await ok(
    `/api/admin/offers/${ids.offer}`,
    patch({
      imageUrl: image("offer-replaced"),
      eligibleCardIds: [ids.cardTwo, ids.cardOne],
      cashbackPercent: 2,
      maxUses: 9,
      regionsAr: "الرياض وجدة",
      termsAr: "شروط محدثة",
      status: "draft",
    }),
  );
  assert.equal(draftEditOffer.status, "draft", "an explicit draft status is respected");
  const pausedOffer = await ok(
    `/api/admin/offers/${ids.offer}`,
    patch({ status: "paused" }),
  );
  assert.equal(pausedOffer.status, "paused", "an explicit paused status is respected");
  const expiredOffer = await ok(
    `/api/admin/offers/${ids.offer}`,
    patch({ status: "expired" }),
  );
  assert.equal(expiredOffer.status, "expired", "an explicit expired status is respected");
  const editedExpiredOffer = await ok(
    `/api/admin/offers/${ids.offer}`,
    patch({ descriptionAr: "وصف عرض محدث بعد الانتهاء" }),
  );
  assert.equal(
    editedExpiredOffer.status,
    "expired",
    "editing an historically expired offer without a status preserves its lifecycle",
  );
  const updatedOffer = await ok(
    `/api/admin/offers/${ids.offer}`,
    patch({ status: "active" }),
  );
  assert.equal(updatedOffer.status, "active", "an explicit active save status is respected");
  const offerStatusHistory = await db.select().from(fieldHistoryTable).where(and(
    eq(fieldHistoryTable.entityType, "offer"),
    eq(fieldHistoryTable.entityId, ids.offer),
    eq(fieldHistoryTable.field, "status"),
  ));
  assert.ok(
    offerStatusHistory.some((entry) => entry.oldValue === "expired" && entry.newValue === "active"),
    "the explicit expired-to-active transition is retained in field history",
  );
  assert.equal(updatedOffer.imageUrl, image("offer-replaced"));
  assert.deepEqual(
    updatedOffer.eligibleCards.map((card: Json) => card.id).sort((a: number, b: number) => a - b),
    [ids.cardOne, ids.cardTwo].sort((a, b) => a - b),
  );
  assert.equal(updatedOffer.maxUses, 9);
  const listedOffer = await assertListed(
    "offers",
    `q=${encodeURIComponent("عرض اختبار الإدارة")}&includeArchived=true`,
    ids.offer,
    {
      companyId: ids.company,
      titleAr: "عرض اختبار الإدارة",
      imageUrl: image("offer-replaced"),
      imageAltAr: "صورة عرض اختبار",
      descriptionAr: "وصف عرض محدث بعد الانتهاء",
      category: "travel",
      discountType: "percent",
      discountPercent: 20,
      discountValueAr: "خصم 20%",
      bankId: ids.bank,
      eligibilityAr: "بطاقتا الاختبار",
      promoCode: "ADMINTEST",
      minSpend: 100,
      maxDiscount: 80,
      termsAr: "شروط محدثة",
      status: "active",
      cashbackPercent: 2,
      maxUses: 9,
      regionsAr: "الرياض وجدة",
      source: "اختبار الإدارة",
      sourceUrl: "https://company.example.test/offer-source",
    },
  );
  assert.deepEqual(
    listedOffer.eligibleCards.map((card: Json) => card.id).sort((a: number, b: number) => a - b),
    [ids.cardOne, ids.cardTwo].sort((a, b) => a - b),
  );
  const invalidLinks = await api(
    `/api/admin/offers/${ids.offer}`,
    patch({ eligibleCardIds: [ids.cardOne, 999999999] }),
  );
  assert.equal(invalidLinks.status, 400);
  assert.match(String(invalidLinks.body.error), /البطاقات المؤهلة/);
  const clearedOffer = await ok(
    `/api/admin/offers/${ids.offer}`,
    patch({ imageUrl: null }),
  );
  assert.equal(clearedOffer.imageUrl, null);

  const platform = await ok(
    "/api/admin/platforms",
    json({
      slug: `admin-crud-platform-${suffix}`,
      nameAr: "منصة اختبار الإدارة",
      nameEn: "Admin CRUD Platform",
      brandColor: "#456789",
      logoUrl: image("platform-initial"),
      logoAltAr: "شعار منصة اختبار",
      website: "https://platform.example.test",
      types: ["saudi_stocks", "funds"],
      minInvestment: 500,
      feesAr: "رسوم اختبار",
      feePercent: 0.5,
      publishedReturnAr: "من 5% إلى 8%",
      publishedReturnMin: 5,
      publishedReturnMax: 8,
      defaultRateAr: "6%",
      defaultRatePercent: 6,
      riskLevel: "medium",
      liquidity: "high",
      liquidityAr: "عالية",
      termAr: "12 شهراً",
      termMonthsMin: 6,
      termMonthsMax: 24,
      isLicensed: true,
      regulator: "CMA",
      licenseAr: "ترخيص اختبار",
      opportunitiesCount: 4,
      isShariaCompliant: true,
      summaryAr: "ملخص منصة اختبار",
      prosAr: ["ميزة"],
      consAr: ["قيد"],
      rating: 4.2,
      popularityScore: 8,
      companyAr: "شركة تشغيل اختبار",
      marketsAr: ["السعودية", "الخليج"],
      supportsSaudi: true,
      supportsUs: false,
      supportsInternational: true,
      accountOpeningAr: "فتح حساب رقمي",
      depositMethodsAr: ["تحويل بنكي"],
      withdrawalMethodsAr: ["تحويل بنكي"],
      promotionsAr: "عرض منصة",
      riskNotesAr: "ملاحظة مخاطر",
      sourceUrl: "https://platform.example.test/source",
    }),
  );
  ids.platform = platform.id;
  const updatedPlatform = await ok(
    `/api/admin/platforms/${ids.platform}`,
    patch({
      logoUrl: image("platform-replaced"),
      marketsAr: ["السعودية", "الخليج", "أمريكا"],
      depositMethodsAr: ["تحويل بنكي", "بطاقة"],
      supportsUs: true,
      promotionsAr: "عرض محدث",
    }),
  );
  assert.equal(updatedPlatform.logoUrl, image("platform-replaced"));
  assert.deepEqual(updatedPlatform.marketsAr, ["السعودية", "الخليج", "أمريكا"]);
  await assertListed(
    "platforms",
    `q=${encodeURIComponent("منصة اختبار الإدارة")}&includeArchived=true`,
    ids.platform,
    {
      nameAr: "منصة اختبار الإدارة",
      nameEn: "Admin CRUD Platform",
      brandColor: "#456789",
      logoUrl: image("platform-replaced"),
      logoAltAr: "شعار منصة اختبار",
      website: "https://platform.example.test",
      types: ["saudi_stocks", "funds"],
      minInvestment: 500,
      feesAr: "رسوم اختبار",
      feePercent: 0.5,
      publishedReturnAr: "من 5% إلى 8%",
      publishedReturnMin: 5,
      publishedReturnMax: 8,
      defaultRateAr: "6%",
      defaultRatePercent: 6,
      riskLevel: "medium",
      liquidity: "high",
      liquidityAr: "عالية",
      termAr: "12 شهراً",
      termMonthsMin: 6,
      termMonthsMax: 24,
      isLicensed: true,
      regulator: "CMA",
      licenseAr: "ترخيص اختبار",
      isShariaCompliant: true,
      summaryAr: "ملخص منصة اختبار",
      prosAr: ["ميزة"],
      consAr: ["قيد"],
      rating: 4.2,
      popularityScore: 8,
      companyAr: "شركة تشغيل اختبار",
      marketsAr: ["السعودية", "الخليج", "أمريكا"],
      supportsSaudi: true,
      supportsUs: true,
      supportsInternational: true,
      accountOpeningAr: "فتح حساب رقمي",
      depositMethodsAr: ["تحويل بنكي", "بطاقة"],
      withdrawalMethodsAr: ["تحويل بنكي"],
      promotionsAr: "عرض محدث",
      riskNotesAr: "ملاحظة مخاطر",
      sourceUrl: "https://platform.example.test/source",
    },
  );
  const clearedPlatform = await ok(
    `/api/admin/platforms/${ids.platform}`,
    patch({ logoUrl: null }),
  );
  assert.equal(clearedPlatform.logoUrl, null);

  const product = await ok(
    "/api/admin/products",
    json({
      platformId: ids.platform,
      nameAr: "منتج اختبار الإدارة",
      type: "funds",
      expectedReturnAr: "8%",
      expectedReturnPercent: 8,
      termMonths: 12,
      minInvestment: 1000,
      riskLevel: "medium",
      status: "open",
      fundedPercent: 25,
      closesAt: "2027-01-01",
      isShariaCompliant: true,
      source: "اختبار الإدارة",
      sourceUrl: "https://platform.example.test/product-source",
    }),
  );
  ids.product = product.id;
  const updatedProduct = await ok(
    `/api/admin/products/${ids.product}`,
    patch({
      expectedReturnAr: "9%",
      expectedReturnPercent: 9,
      fundedPercent: 40,
      sourceUrl: "https://platform.example.test/product-updated",
    }),
  );
  assert.equal(updatedProduct.expectedReturnPercent, 9);
  assert.equal(updatedProduct.fundedPercent, 40);

  await assertListed(
    "products",
    `q=${encodeURIComponent("منتج اختبار الإدارة")}&includeArchived=true`,
    ids.product,
    {
      platformId: ids.platform,
      platformNameAr: "منصة اختبار الإدارة",
      platformSlug: `admin-crud-platform-${suffix}`,
      nameAr: "منتج اختبار الإدارة",
      type: "funds",
      expectedReturnAr: "9%",
      expectedReturnPercent: 9,
      termMonths: 12,
      minInvestment: 1000,
      riskLevel: "medium",
      status: "open",
      fundedPercent: 40,
      isShariaCompliant: true,
      source: "اختبار الإدارة",
      sourceUrl: "https://platform.example.test/product-updated",
    },
  );

  await assertListed(
    "banks",
    `q=${encodeURIComponent("بنك اختبار الإدارة بعد التعديل")}&includeArchived=true`,
    ids.bank,
    {
      nameAr: "بنك اختبار الإدارة بعد التعديل",
      nameEn: "Admin CRUD Bank",
      shortNameAr: "بعد",
      logoUrl: null,
      brandColor: "#123456",
      isIslamic: true,
      website: "https://bank.example.test",
      source: "اختبار الإدارة",
      sourceUrl: "https://bank.example.test/updated",
    },
  );
  await assertListed("cards", `q=${encodeURIComponent("بطاقة اختبار أولى")}&includeArchived=true`, ids.cardOne, {
    imageUrl: null,
    installmentAr: "تقسيط محدث",
    digitalWalletsAr: ["Apple Pay", "Google Pay", "محفظة اختبار"],
  });
  await assertListed("companies", `q=${encodeURIComponent("شركة اختبار الإدارة بعد التعديل")}&includeArchived=true`, ids.company, {
    logoUrl: null,
    descriptionAr: "وصف محدث",
  });
  await assertListed("offers", `q=${encodeURIComponent("عرض اختبار الإدارة")}&includeArchived=true`, ids.offer, {
    imageUrl: null,
    maxUses: 9,
    regionsAr: "الرياض وجدة",
  });
  await assertListed("platforms", `q=${encodeURIComponent("منصة اختبار الإدارة")}&includeArchived=true`, ids.platform, {
    logoUrl: null,
    supportsUs: true,
    marketsAr: ["السعودية", "الخليج", "أمريكا"],
  });

  for (const [entityType, id] of [
    ["bank", ids.bank],
    ["card", ids.cardOne],
    ["company", ids.company],
    ["offer", ids.offer],
    ["platform", ids.platform],
    ["product", ids.product],
  ] as const) {
    const detail = await ok(`/api/admin/records/${entityType}/${id}`);
    assert.equal(detail.entityId, id);
    assert.ok(detail.history.length > 0, `${entityType} history is empty`);
    assert.ok(
      detail.history.some((row: Json) => row.changedByUserId === userId),
      `${entityType} history has no test admin actor`,
    );
  }

  for (const [entityType, id] of [
    ["bank", ids.bank],
    ["card", ids.cardOne],
    ["company", ids.company],
    ["offer", ids.offer],
    ["platform", ids.platform],
    ["product", ids.product],
  ] as const) {
    await ok(`/api/admin/records/${entityType}/${id}/archive`, { method: "POST" });
  }
  for (const [resource, id, query] of [
    ["banks", ids.bank, "q=بنك"],
    ["cards", ids.cardOne, "q=بطاقة"],
    ["companies", ids.company, "q=شركة"],
    ["offers", ids.offer, "q=عرض"],
    ["platforms", ids.platform, "q=منصة"],
    ["products", ids.product, "q=منتج"],
  ] as const) {
    const row = (await list(resource, `${query}&includeArchived=true`)).find(
      (item) => item.id === id,
    );
    assert.ok(row?.archivedAt, `${resource} was not archived`);
  }
});
