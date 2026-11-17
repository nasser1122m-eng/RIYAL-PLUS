import { Router, type IRouter } from "express";
import { ensureShopRewards } from "../seed/loyalty-rewards";
import { asc, eq, sql } from "drizzle-orm";
import {
  db,
  loyaltyClaimsTable as claimsT,
  loyaltyProductOverridesTable as overridesT,
  loyaltyRedemptionsTable as redemptionsT,
  loyaltyRewardsTable as rewardsT,
} from "@workspace/db";
import {
  ApproveAdminLoyaltyClaimBody,
  ApproveAdminLoyaltyClaimResponse,
  CreateAdminLoyaltyRewardBody,
  CreateAdminLoyaltyRewardResponse,
  GetAdminLoyaltySettingsResponse,
  GetLoyaltyProgramResponse,
  GetMyPointsResponse,
  IssueLoyaltyCodeBody,
  IssueLoyaltyCodeResponse,
  ListAdminLoyaltyClaimsQueryParams,
  ListAdminLoyaltyClaimsResponse,
  ListAdminLoyaltyProductsResponse,
  ListAdminLoyaltyRedemptionsQueryParams,
  ListAdminLoyaltyRedemptionsResponse,
  ListAdminLoyaltyRewardsResponse,
  ListLoyaltyRewardsResponse,
  MarkLoyaltyCelebratedBody,
  MarkLoyaltyCelebratedResponse,
  RedeemLoyaltyRewardBody,
  RedeemLoyaltyRewardResponse,
  RejectAdminLoyaltyClaimBody,
  RejectAdminLoyaltyClaimResponse,
  RejectAdminLoyaltyRedemptionBody,
  RejectAdminLoyaltyRedemptionResponse,
  RequestLoyaltyProofUploadUrlBody,
  RequestLoyaltyProofUploadUrlResponse,
  ReverseAdminLoyaltyClaimBody,
  ReverseAdminLoyaltyClaimResponse,
  SendAdminLoyaltyRedemptionBody,
  SendAdminLoyaltyRedemptionResponse,
  SubmitLoyaltyClaimBody,
  SubmitLoyaltyClaimResponse,
  UpdateAdminLoyaltyProductBody,
  UpdateAdminLoyaltyProductResponse,
  UpdateAdminLoyaltyRewardBody,
  UpdateAdminLoyaltyRewardResponse,
  UpdateAdminLoyaltySettingsBody,
  UpdateAdminLoyaltySettingsResponse,
} from "@workspace/api-zod";
import { currentUser, requireAdmin, requireAuth, requireOwner } from "../lib/auth";
import { audit } from "../lib/audit";
import { HttpError, paramInt } from "../lib/http";
import {
  PROOF_EXTENSIONS,
  PROOF_MAX_BYTES,
  adminClaimById,
  adminClaims,
  adminRedemptions,
  approveClaim,
  findLoyaltyProduct,
  getProofStore,
  invalidateCardPoints,
  issueClaimCode,
  listLoyaltyProducts,
  loadOverrides,
  loadSettings,
  markCelebrated,
  markRedemptionSent,
  myPoints,
  pointsContext,
  productPoints,
  redeemReward,
  rejectClaim,
  rejectRedemption,
  reverseClaim,
  saveSettings,
  serializeClaim,
  serializeCode,
  serializeReward,
  rewardEnded,
  rewardValues,
  submitClaim,
} from "../lib/loyalty";

const router: IRouter = Router();

// ---- Public: the program (for the points chip) and the rewards vault. ----

router.get("/loyalty/program", async (_req, res): Promise<void> => {
  const settings = await loadSettings();
  if (!settings.enabled) {
    res.json(GetLoyaltyProgramResponse.parse({ enabled: false, rules: settings.rules, termsAr: settings.termsAr, cards: [], overrides: [] }));
    return;
  }
  const ctx = await pointsContext();
  const cards = [...ctx.cardValues.keys()].map((id) => ({ productType: "card" as const, productId: id, points: productPoints(ctx, "card", id).points }));
  const overrides = [...ctx.overrides.values()]
    .filter((o) => o.points != null)
    .map((o) => ({ productType: o.productType, productId: o.productId, points: o.points! }));
  res.json(GetLoyaltyProgramResponse.parse({ enabled: true, rules: settings.rules, termsAr: settings.termsAr, cards, overrides }));
});

router.get("/loyalty/rewards", async (_req, res): Promise<void> => {
  await ensureShopRewards();
  const settings = await loadSettings();
  if (!settings.enabled) {
    res.json([]);
    return;
  }
  const rows = await db.select().from(rewardsT).where(eq(rewardsT.status, "active")).orderBy(asc(rewardsT.sortOrder), asc(rewardsT.pointsCost));
  const now = new Date();
  res.json(ListLoyaltyRewardsResponse.parse(rows.filter((r) => !rewardEnded(r, now)).map(serializeReward)));
});

// ---- Signed-in member. ----

router.get("/me/points", requireAuth, async (req, res): Promise<void> => {
  res.json(GetMyPointsResponse.parse(await myPoints(currentUser(req).id)));
});

router.post("/me/points/codes", requireAuth, async (req, res): Promise<void> => {
  const user = currentUser(req);
  const body = IssueLoyaltyCodeBody.parse(req.body);
  const code = await issueClaimCode(user.id, body.productType, body.productId, body.source);
  res.json(IssueLoyaltyCodeResponse.parse(serializeCode(await pointsContext(), code)));
});

router.post("/me/points/proof-upload-url", requireAuth, async (req, res): Promise<void> => {
  const user = currentUser(req);
  const body = RequestLoyaltyProofUploadUrlBody.parse(req.body);
  if (body.size > PROOF_MAX_BYTES) throw new HttpError(400, "حجم الملف أكبر من 5 ميغابايت.");
  const settings = await loadSettings();
  if (!settings.enabled) throw new HttpError(409, "برنامج النقاط متوقف حالياً.");
  const signed = await getProofStore().signUpload(user.id, PROOF_EXTENSIONS[body.contentType]!);
  res.json(RequestLoyaltyProofUploadUrlResponse.parse(signed));
});

router.post("/me/points/claims", requireAuth, async (req, res): Promise<void> => {
  const user = currentUser(req);
  const body = SubmitLoyaltyClaimBody.parse(req.body);
  const claim = await submitClaim(user.id, body);
  res.json(SubmitLoyaltyClaimResponse.parse(serializeClaim(claim, body.code.trim().toUpperCase())));
});

router.post("/me/points/celebrated", requireAuth, async (req, res): Promise<void> => {
  const user = currentUser(req);
  const { claimIds } = MarkLoyaltyCelebratedBody.parse(req.body);
  await markCelebrated(user.id, claimIds);
  res.json(MarkLoyaltyCelebratedResponse.parse(await myPoints(user.id)));
});

router.post("/me/points/redemptions", requireAuth, async (req, res): Promise<void> => {
  const user = currentUser(req);
  const { rewardId } = RedeemLoyaltyRewardBody.parse(req.body);
  await redeemReward(user.id, rewardId);
  res.json(RedeemLoyaltyRewardResponse.parse(await myPoints(user.id)));
});

// ---- Admin. ----

router.use("/admin/points", requireAdmin);
// Claims carry members' proof files (financial documents). The privacy policy promises that only the
// site owner reviews them, so the whole claims queue, its files and decisions are owner-only.
router.use("/admin/points/claims", requireOwner);

router.get("/admin/points/claims", async (req, res): Promise<void> => {
  const { status } = ListAdminLoyaltyClaimsQueryParams.parse(req.query);
  res.json(ListAdminLoyaltyClaimsResponse.parse(await adminClaims(status)));
});

/** The proof file itself: private, owner-only, never cached. */
router.get("/admin/points/claims/:id/proof", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const [claim] = await db.select().from(claimsT).where(eq(claimsT.id, id)).limit(1);
  if (!claim) throw new HttpError(404, "الطلب غير موجود.");
  if (!claim.proofPath || claim.proofDeletedAt) throw new HttpError(410, "حُذف ملف الإثبات بعد مرور 90 يوماً على القرار.");
  const data = await getProofStore().read(claim.proofPath, PROOF_MAX_BYTES);
  if (!data) throw new HttpError(404, "ملف الإثبات غير موجود.");
  res.set({
    "Content-Type": claim.proofContentType,
    // Images open inline; PDFs download, because a sandboxed response cannot run the browser's PDF viewer.
    "Content-Disposition": `${claim.proofContentType === "application/pdf" ? "attachment" : "inline"}; filename="proof-${claim.id}.${PROOF_EXTENSIONS[claim.proofContentType] ?? "bin"}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
  });
  res.send(data);
});

router.post("/admin/points/claims/:id/approve", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const body = ApproveAdminLoyaltyClaimBody.parse(req.body);
  const admin = currentUser(req);
  const claim = await approveClaim(admin.id, id, body);
  await audit(req, {
    action: "loyalty.claim.approve",
    messageAr: `قبل المشرف طلب نقاط «${claim.productNameAr}» بـ ${claim.awardedPoints ?? 0} نقطة.`,
    entityType: "loyalty_claim",
    entityId: claim.id,
  });
  res.json(ApproveAdminLoyaltyClaimResponse.parse(await adminClaimById(id)));
});

router.post("/admin/points/claims/:id/reject", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const { reason } = RejectAdminLoyaltyClaimBody.parse(req.body);
  const claim = await rejectClaim(currentUser(req).id, id, reason);
  await audit(req, { action: "loyalty.claim.reject", messageAr: `رفض المشرف طلب نقاط «${claim.productNameAr}».`, entityType: "loyalty_claim", entityId: claim.id });
  res.json(RejectAdminLoyaltyClaimResponse.parse(await adminClaimById(id)));
});

router.post("/admin/points/claims/:id/reverse", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const { reason } = ReverseAdminLoyaltyClaimBody.parse(req.body);
  const claim = await reverseClaim(currentUser(req).id, id, reason);
  await audit(req, { action: "loyalty.claim.reverse", messageAr: `ألغى المشرف نقاط «${claim.productNameAr}» (${claim.awardedPoints ?? 0} نقطة).`, entityType: "loyalty_claim", entityId: claim.id });
  res.json(ReverseAdminLoyaltyClaimResponse.parse(await adminClaimById(id)));
});

router.get("/admin/points/settings", async (_req, res): Promise<void> => {
  const s = await loadSettings();
  res.json(GetAdminLoyaltySettingsResponse.parse({ enabled: s.enabled, rules: s.rules, termsAr: s.termsAr }));
});

router.put("/admin/points/settings", async (req, res): Promise<void> => {
  const body = UpdateAdminLoyaltySettingsBody.parse(req.body);
  const before = await loadSettings();
  const s = await saveSettings(body);
  await audit(req, {
    action: "loyalty.settings.update",
    messageAr: before.enabled !== s.enabled
      ? (s.enabled ? "شغّل المشرف برنامج «نجوم ريال+»." : "أوقف المشرف برنامج «نجوم ريال+».")
      : "عدّل المشرف قواعد برنامج «نجوم ريال+».",
    entityType: "loyalty_settings",
    entityId: 1,
  });
  res.json(UpdateAdminLoyaltySettingsResponse.parse({ enabled: s.enabled, rules: s.rules, termsAr: s.termsAr }));
});

router.get("/admin/points/products", async (_req, res): Promise<void> => {
  const [ctx, products] = await Promise.all([pointsContext(), listLoyaltyProducts()]);
  res.json(ListAdminLoyaltyProductsResponse.parse(products.map((p) => {
    const o = ctx.overrides.get(`${p.type}:${p.id}`);
    const pts = productPoints(ctx, p.type, p.id);
    return {
      productType: p.type, productId: p.id, productNameAr: p.nameAr, providerNameAr: p.providerNameAr,
      points: pts.points, basis: pts.basis, overridePoints: o?.points ?? null, allowRepeat: o?.allowRepeat ?? false,
    };
  })));
});

router.put("/admin/points/products", async (req, res): Promise<void> => {
  const body = UpdateAdminLoyaltyProductBody.parse(req.body);
  const product = await findLoyaltyProduct(body.productType, body.productId);
  if (!product) throw new HttpError(404, "المنتج غير موجود.");
  if (body.overridePoints == null && !body.allowRepeat) {
    await db.delete(overridesT).where(sql`${overridesT.productType} = ${body.productType} and ${overridesT.productId} = ${body.productId}`);
  } else {
    await db.insert(overridesT).values({ productType: body.productType, productId: body.productId, points: body.overridePoints, allowRepeat: body.allowRepeat })
      .onConflictDoUpdate({ target: [overridesT.productType, overridesT.productId], set: { points: body.overridePoints, allowRepeat: body.allowRepeat, updatedAt: new Date() } });
  }
  invalidateCardPoints();
  await audit(req, {
    action: "loyalty.product.update",
    messageAr: `عدّل المشرف نقاط «${product.nameAr}»: ${body.overridePoints == null ? "حسب القواعد" : `${body.overridePoints} نقطة`}${body.allowRepeat ? "، مع السماح بالتكرار" : ""}.`,
    entityType: `loyalty_${body.productType}`,
    entityId: body.productId,
  });
  const ctx = await pointsContext();
  const pts = productPoints(ctx, body.productType, body.productId);
  const o = (await loadOverrides()).get(`${body.productType}:${body.productId}`);
  res.json(UpdateAdminLoyaltyProductResponse.parse({
    productType: body.productType, productId: body.productId, productNameAr: product.nameAr, providerNameAr: product.providerNameAr,
    points: pts.points, basis: pts.basis, overridePoints: o?.points ?? null, allowRepeat: o?.allowRepeat ?? false,
  }));
});

router.get("/admin/points/rewards", async (_req, res): Promise<void> => {
  const rows = await db.select().from(rewardsT).orderBy(asc(rewardsT.sortOrder), asc(rewardsT.pointsCost));
  res.json(ListAdminLoyaltyRewardsResponse.parse(rows.map(serializeReward)));
});

router.post("/admin/points/rewards", async (req, res): Promise<void> => {
  const body = CreateAdminLoyaltyRewardBody.parse(req.body);
  const [row] = await db.insert(rewardsT).values(rewardValues(body)).returning();
  await audit(req, { action: "loyalty.reward.create", messageAr: `أضاف المشرف مكافأة «${row!.nameAr}».`, entityType: "loyalty_reward", entityId: row!.id });
  res.json(CreateAdminLoyaltyRewardResponse.parse(serializeReward(row!)));
});

router.put("/admin/points/rewards/:id", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const body = UpdateAdminLoyaltyRewardBody.parse(req.body);
  const [row] = await db.update(rewardsT).set({ ...rewardValues(body), updatedAt: new Date() })
    .where(eq(rewardsT.id, id)).returning();
  if (!row) throw new HttpError(404, "المكافأة غير موجودة.");
  await audit(req, { action: "loyalty.reward.update", messageAr: `عدّل المشرف مكافأة «${row.nameAr}».`, entityType: "loyalty_reward", entityId: row.id });
  res.json(UpdateAdminLoyaltyRewardResponse.parse(serializeReward(row)));
});

router.delete("/admin/points/rewards/:id", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const [used] = await db.select({ n: sql<number>`count(*)::int` }).from(redemptionsT).where(eq(redemptionsT.rewardId, id));
  if ((used?.n ?? 0) > 0) throw new HttpError(409, "طُلبت هذه المكافأة من قبل، فلا يمكن حذفها؛ أوقفها بدلاً من ذلك.");
  const [row] = await db.delete(rewardsT).where(eq(rewardsT.id, id)).returning();
  if (!row) throw new HttpError(404, "المكافأة غير موجودة.");
  await audit(req, { action: "loyalty.reward.delete", messageAr: `حذف المشرف مكافأة «${row.nameAr}».`, entityType: "loyalty_reward", entityId: row.id });
  res.status(204).end();
});

router.get("/admin/points/redemptions", async (req, res): Promise<void> => {
  const { status } = ListAdminLoyaltyRedemptionsQueryParams.parse(req.query);
  res.json(ListAdminLoyaltyRedemptionsResponse.parse(await adminRedemptions(status)));
});

router.post("/admin/points/redemptions/:id/send", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const body = SendAdminLoyaltyRedemptionBody.parse(req.body);
  const r = await markRedemptionSent(currentUser(req).id, id, body);
  await audit(req, { action: "loyalty.redemption.send", messageAr: `أرسل المشرف مكافأة «${r.rewardNameAr}».`, entityType: "loyalty_redemption", entityId: r.id });
  res.json(SendAdminLoyaltyRedemptionResponse.parse((await adminRedemptions()).find((x) => x.id === id)));
});

router.post("/admin/points/redemptions/:id/reject", async (req, res): Promise<void> => {
  const id = paramInt(req, "id");
  const { reason } = RejectAdminLoyaltyRedemptionBody.parse(req.body);
  const r = await rejectRedemption(currentUser(req).id, id, reason);
  await audit(req, { action: "loyalty.redemption.reject", messageAr: `رفض المشرف طلب مكافأة «${r.rewardNameAr}» وأعاد النقاط.`, entityType: "loyalty_redemption", entityId: r.id });
  res.json(RejectAdminLoyaltyRedemptionResponse.parse((await adminRedemptions()).find((x) => x.id === id)));
});

export default router;
