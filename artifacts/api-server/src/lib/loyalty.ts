import { createHash, randomInt } from "node:crypto";
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, ne, sql } from "drizzle-orm";
import {
  db,
  creditCardsTable,
  insurancePlansTable,
  investmentPlatformsTable,
  loanProductsTable,
  loyaltyClaimCodesTable as codesT,
  loyaltyClaimsTable as claimsT,
  loyaltyLedgerTable as ledgerT,
  loyaltyProductOverridesTable as overridesT,
  loyaltyRedemptionsTable as redemptionsT,
  loyaltyRewardsTable as rewardsT,
  loyaltySettingsTable as settingsT,
  usersTable,
  type LoyaltyClaimCodeRow,
  type LoyaltyClaimRow,
  type LoyaltyLedgerKind,
  type LoyaltyOverrideRow,
  type LoyaltyRedemptionRow,
  type LoyaltyRewardRow,
  type LoyaltySettingsRow,
} from "@workspace/db";
import {
  DEFAULT_LOYALTY_RULES,
  DEFAULT_SALARY,
  DEFAULT_SPEND,
  levelFor,
  pointsFor,
  type LoyaltyProductType,
  type LoyaltyRules,
  type PointsResult,
} from "@workspace/loyalty-rules";
import { HttpError } from "./http";
import { loadCatalog } from "./catalog";
import { estimateCard } from "./scoring";
import { toScorable } from "../routes/cards";
import { ObjectNotFoundError, ObjectStorageService } from "./objectStorage";
import { logger } from "./logger";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Exec = typeof db | Tx;

export const PROOF_MAX_BYTES = 5 * 1024 * 1024;
export const PROOF_RETENTION_DAYS = 90;
export const CODES_PER_HOUR = 30;
const DAY = 86_400_000;

/* ------------------------------------------------------------------ */
/* Proof storage (swappable in tests).                                 */
/* ------------------------------------------------------------------ */

export interface ProofStore {
  signUpload(userId: number, extension: string): Promise<{ uploadURL: string; objectPath: string }>;
  /** The file bytes, or null when nothing was uploaded at that path. Rejects files above `maxBytes`. */
  read(objectPath: string, maxBytes: number): Promise<Buffer | null>;
  remove(objectPath: string): Promise<void>;
}

const objectStore: ProofStore = {
  signUpload: (userId, extension) => new ObjectStorageService().getLoyaltyProofUploadURL(userId, extension),
  async read(objectPath, maxBytes) {
    try {
      const file = await new ObjectStorageService().getObjectEntityFile(objectPath);
      const [metadata] = await file.getMetadata();
      if (Number(metadata.size ?? 0) > maxBytes) throw new HttpError(400, "حجم الملف أكبر من 5 ميغابايت.");
      const [data] = await file.download();
      return data;
    } catch (err) {
      if (err instanceof ObjectNotFoundError) return null;
      throw err;
    }
  },
  remove: (objectPath) => new ObjectStorageService().deletePrivateObject(objectPath),
};

let proofStore: ProofStore = objectStore;
export function setProofStoreForTests(store: ProofStore | null): void {
  proofStore = store ?? objectStore;
}
export const getProofStore = (): ProofStore => proofStore;

/** Proof files are recognised by their first bytes, never by the name or the browser's claim. */
export function sniffProofType(data: Buffer): "image/jpeg" | "image/png" | "image/webp" | "application/pdf" | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (data.length >= 12 && data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (data.length >= 5 && data.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  return null;
}

export const PROOF_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/* ------------------------------------------------------------------ */
/* Settings, rules and overrides.                                      */
/* ------------------------------------------------------------------ */

export const DEFAULT_TERMS_AR = [
  "يدير برنامج «نجوم ريال+» موقع ريال+ وحده، ولا تديره البنوك ولا الشركات المعروضة ولا علاقة لها به.",
  "تُمنح النقاط بعد أن نراجع إثبات فتح المنتج يدوياً، ولنا أن نرفض أي طلب لا يتضح إثباته.",
  "النقطة لا تُصرف نقداً ولا تُحوَّل لشخص آخر، وتُستبدل بالمكافآت المعروضة في «خزنة النقاط» ما دامت متوفرة.",
  "قد نعدّل البرنامج أو قيم النقاط أو نوقفه، ونعلن ذلك في هذه الصفحة.",
  "النقاط لا تؤثر في ترتيب المنتجات ولا في توصياتنا، ولا تكفي سبباً لاختيار منتج مالي؛ اختر ما يناسب وضعك المالي أولاً.",
].join("\n");

/** Stored rules merged over the defaults, so a newer rule field never arrives empty. */
export function normalizeRules(stored: Partial<LoyaltyRules> | null | undefined): LoyaltyRules {
  const d = DEFAULT_LOYALTY_RULES;
  return {
    card: { ...d.card, ...(stored?.card ?? {}) },
    loan: { ...d.loan, ...(stored?.loan ?? {}), tiers: [...(stored?.loan?.tiers ?? d.loan.tiers)].sort((a, b) => a.upTo - b.upTo) },
    insurance: { ...d.insurance, ...(stored?.insurance ?? {}) },
    platform: { ...d.platform, ...(stored?.platform ?? {}) },
    codeExpiryDays: stored?.codeExpiryDays ?? d.codeExpiryDays,
  };
}

export async function loadSettings(exec: Exec = db): Promise<LoyaltySettingsRow & { rules: LoyaltyRules }> {
  await exec.insert(settingsT)
    .values({ id: 1, enabled: true, rules: DEFAULT_LOYALTY_RULES, termsAr: DEFAULT_TERMS_AR })
    .onConflictDoNothing();
  const [row] = await exec.select().from(settingsT).where(eq(settingsT.id, 1)).limit(1);
  return { ...row!, rules: normalizeRules(row!.rules) };
}

export async function saveSettings(input: { enabled: boolean; rules: LoyaltyRules; termsAr: string }) {
  await loadSettings();
  const rules = normalizeRules(input.rules);
  const [row] = await db.update(settingsT)
    .set({ enabled: input.enabled, rules, termsAr: input.termsAr.trim() || DEFAULT_TERMS_AR, updatedAt: new Date() })
    .where(eq(settingsT.id, 1)).returning();
  invalidateCardPoints();
  return { ...row!, rules };
}

const overrideKey = (type: LoyaltyProductType, id: number) => `${type}:${id}`;

export async function loadOverrides(exec: Exec = db): Promise<Map<string, LoyaltyOverrideRow>> {
  const rows = await exec.select().from(overridesT);
  return new Map(rows.map((r) => [overrideKey(r.productType, r.productId), r]));
}

/* ------------------------------------------------------------------ */
/* Card values at the shared default spending.                         */
/* ------------------------------------------------------------------ */

const DEFAULT_PROFILE = {
  ...DEFAULT_SPEND,
  monthlySalary: DEFAULT_SALARY,
  monthlySpend: Object.values(DEFAULT_SPEND).reduce((a, b) => a + b, 0),
};

let cardValueCache: { at: number; values: Map<number, number | null> } | null = null;
export function invalidateCardPoints(): void {
  cardValueCache = null;
}

/** Each public card's yearly net value for the default spending (null when unknown or miles-only). */
export async function cardYearlyValues(): Promise<Map<number, number | null>> {
  if (cardValueCache && Date.now() - cardValueCache.at < 60_000) return cardValueCache.values;
  const catalog = await loadCatalog();
  const values = new Map<number, number | null>();
  for (const card of catalog.cards) {
    values.set(card.id, card.milesProgram != null ? null : estimateCard(toScorable(card), DEFAULT_PROFILE).netValue);
  }
  cardValueCache = { at: Date.now(), values };
  return values;
}

export interface PointsContext {
  rules: LoyaltyRules;
  overrides: Map<string, LoyaltyOverrideRow>;
  cardValues: Map<number, number | null>;
}

export async function pointsContext(): Promise<PointsContext> {
  const [settings, overrides, cardValues] = await Promise.all([loadSettings(), loadOverrides(), cardYearlyValues()]);
  return { rules: settings.rules, overrides, cardValues };
}

/** The shared engine applied to one product; `amount` is the financed amount or annual premium. */
export function productPoints(ctx: PointsContext, type: LoyaltyProductType, id: number, amount: number | null = null): PointsResult {
  const override = ctx.overrides.get(overrideKey(type, id))?.points ?? null;
  switch (type) {
    case "card":
      return pointsFor({ type, yearlyValue: ctx.cardValues.get(id) ?? null, override }, ctx.rules);
    case "loan":
      return pointsFor({ type, amount, override }, ctx.rules);
    case "insurance":
      return pointsFor({ type, premium: amount, override }, ctx.rules);
    case "platform":
      return pointsFor({ type, override }, ctx.rules);
  }
}

export const needsAmount = (type: LoyaltyProductType): boolean => type === "loan" || type === "insurance";

/* ------------------------------------------------------------------ */
/* Products that can earn points (public, not archived).               */
/* ------------------------------------------------------------------ */

export interface LoyaltyProductInfo {
  type: LoyaltyProductType;
  id: number;
  nameAr: string;
  providerNameAr: string;
}

export async function listLoyaltyProducts(): Promise<LoyaltyProductInfo[]> {
  const [catalog, loans, plans, platforms] = await Promise.all([
    loadCatalog(),
    db.select({ id: loanProductsTable.id, nameAr: loanProductsTable.nameAr, provider: loanProductsTable.providerNameAr })
      .from(loanProductsTable).where(isNull(loanProductsTable.archivedAt)),
    db.select({ id: insurancePlansTable.id, nameAr: insurancePlansTable.nameAr, provider: insurancePlansTable.providerNameAr })
      .from(insurancePlansTable).where(isNull(insurancePlansTable.archivedAt)),
    db.select({ id: investmentPlatformsTable.id, nameAr: investmentPlatformsTable.nameAr })
      .from(investmentPlatformsTable).where(isNull(investmentPlatformsTable.archivedAt)),
  ]);
  return [
    ...catalog.cards.map((c) => ({ type: "card" as const, id: c.id, nameAr: c.nameAr, providerNameAr: c.bank.nameAr })),
    ...loans.map((l) => ({ type: "loan" as const, id: l.id, nameAr: l.nameAr, providerNameAr: l.provider })),
    ...plans.map((p) => ({ type: "insurance" as const, id: p.id, nameAr: p.nameAr, providerNameAr: p.provider })),
    ...platforms.map((p) => ({ type: "platform" as const, id: p.id, nameAr: p.nameAr, providerNameAr: "" })),
  ];
}

export async function findLoyaltyProduct(type: LoyaltyProductType, id: number): Promise<LoyaltyProductInfo | null> {
  switch (type) {
    case "card": {
      const [row] = await db.select({ nameAr: creditCardsTable.nameAr }).from(creditCardsTable)
        .where(and(eq(creditCardsTable.id, id), isNull(creditCardsTable.archivedAt), eq(creditCardsTable.status, "active"))).limit(1);
      return row ? { type, id, nameAr: row.nameAr, providerNameAr: "" } : null;
    }
    case "loan": {
      const [row] = await db.select({ nameAr: loanProductsTable.nameAr, p: loanProductsTable.providerNameAr }).from(loanProductsTable)
        .where(and(eq(loanProductsTable.id, id), isNull(loanProductsTable.archivedAt))).limit(1);
      return row ? { type, id, nameAr: row.nameAr, providerNameAr: row.p } : null;
    }
    case "insurance": {
      const [row] = await db.select({ nameAr: insurancePlansTable.nameAr, p: insurancePlansTable.providerNameAr }).from(insurancePlansTable)
        .where(and(eq(insurancePlansTable.id, id), isNull(insurancePlansTable.archivedAt))).limit(1);
      return row ? { type, id, nameAr: row.nameAr, providerNameAr: row.p } : null;
    }
    case "platform": {
      const [row] = await db.select({ nameAr: investmentPlatformsTable.nameAr }).from(investmentPlatformsTable)
        .where(and(eq(investmentPlatformsTable.id, id), isNull(investmentPlatformsTable.archivedAt))).limit(1);
      return row ? { type, id, nameAr: row.nameAr, providerNameAr: "" } : null;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Ledger: per-member lock, balance never below zero.                  */
/* ------------------------------------------------------------------ */

/** Serialise every balance change of one member inside the current transaction. */
export async function lockMember(tx: Tx, userId: number): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('loyalty-member'), ${userId})`);
}

export async function balanceOf(exec: Exec, userId: number): Promise<number> {
  const [row] = await exec.select({ total: sql<string>`coalesce(sum(${ledgerT.points}), 0)` }).from(ledgerT).where(eq(ledgerT.userId, userId));
  return Number(row?.total ?? 0);
}

export async function lifetimeOf(exec: Exec, userId: number): Promise<number> {
  const [row] = await exec.select({ total: sql<string>`coalesce(sum(${ledgerT.points}), 0)` }).from(ledgerT)
    .where(and(eq(ledgerT.userId, userId), inArray(ledgerT.kind, ["earn", "reverse"])));
  return Math.max(0, Number(row?.total ?? 0));
}

export async function appendLedger(tx: Tx, entry: {
  userId: number; kind: LoyaltyLedgerKind; points: number; claimId?: number | null; redemptionId?: number | null; noteAr: string; createdBy?: number | null;
}): Promise<void> {
  await tx.insert(ledgerT).values({
    userId: entry.userId, kind: entry.kind, points: entry.points, claimId: entry.claimId ?? null,
    redemptionId: entry.redemptionId ?? null, noteAr: entry.noteAr, createdBy: entry.createdBy ?? null,
  });
  if ((await balanceOf(tx, entry.userId)) < 0) {
    // Defence in depth: every caller checks first; this keeps a bug from ever committing a negative balance.
    throw new HttpError(409, "لا يكفي الرصيد لهذه العملية.");
  }
}

/* ------------------------------------------------------------------ */
/* Claim codes.                                                        */
/* ------------------------------------------------------------------ */

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function newClaimCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `RP-${s}`;
}
export const normalizeCode = (raw: string): string => raw.trim().toUpperCase().replace(/\s+/g, "");

export async function issueClaimCode(userId: number, type: LoyaltyProductType, productId: number, source: string, now = new Date()): Promise<LoyaltyClaimCodeRow> {
  const settings = await loadSettings();
  if (!settings.enabled) throw new HttpError(409, "برنامج النقاط متوقف حالياً.");
  const product = await findLoyaltyProduct(type, productId);
  if (!product) throw new HttpError(404, "المنتج غير موجود.");
  // One open code per product: clicking «قدّم الآن» again shows the same code instead of piling up new ones.
  const [open] = await db.select().from(codesT).where(and(
    eq(codesT.userId, userId), eq(codesT.productType, type), eq(codesT.productId, productId),
    isNull(codesT.usedAt), gte(codesT.expiresAt, now),
  )).orderBy(desc(codesT.createdAt)).limit(1);
  if (open) return open;
  const [recent] = await db.select({ n: sql<number>`count(*)::int` }).from(codesT)
    .where(and(eq(codesT.userId, userId), gte(codesT.createdAt, new Date(now.getTime() - 3_600_000))));
  if ((recent?.n ?? 0) >= CODES_PER_HOUR) throw new HttpError(429, "طلبت رموزاً كثيرة خلال ساعة؛ حاول لاحقاً.");
  const expiresAt = new Date(now.getTime() + settings.rules.codeExpiryDays * DAY);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [row] = await db.insert(codesT).values({
        code: newClaimCode(), userId, productType: type, productId, productNameAr: product.nameAr, source, createdAt: now, expiresAt,
      }).returning();
      return row!;
    } catch (err) {
      const code = (err as { cause?: { code?: string }; code?: string }).cause?.code ?? (err as { code?: string }).code;
      if (code !== "23505") throw err;
    }
  }
  throw new HttpError(500, "تعذر إنشاء رمز؛ حاول مرة أخرى.");
}

/* ------------------------------------------------------------------ */
/* Claims.                                                             */
/* ------------------------------------------------------------------ */

export async function submitClaim(userId: number, input: { code: string; proofPath: string; declaredAmount?: number | null }, now = new Date()): Promise<LoyaltyClaimRow> {
  const settings = await loadSettings();
  if (!settings.enabled) throw new HttpError(409, "برنامج النقاط متوقف حالياً.");
  const [code] = await db.select().from(codesT).where(and(eq(codesT.code, normalizeCode(input.code)), eq(codesT.userId, userId))).limit(1);
  if (!code) throw new HttpError(404, "هذا الرمز غير موجود في حسابك.");
  if (code.usedAt) throw new HttpError(409, "استُخدم هذا الرمز من قبل؛ كل رمز يُستخدم مرة واحدة.");
  if (code.expiresAt < now) throw new HttpError(409, "انتهت صلاحية هذا الرمز.");
  const amount = input.declaredAmount ?? null;
  if (needsAmount(code.productType) && (amount == null || amount <= 0)) {
    throw new HttpError(400, code.productType === "loan" ? "اكتب مبلغ التمويل كما في الإثبات." : "اكتب قيمة القسط السنوي كما في الإثبات.");
  }
  const prefix = `/objects/loyalty-proofs/u${userId}/`;
  if (!input.proofPath.startsWith(prefix) || input.proofPath.includes("..")) throw new HttpError(400, "ملف الإثبات غير صالح؛ ارفعه من جديد.");

  const data = await proofStore.read(input.proofPath, PROOF_MAX_BYTES);
  if (!data) throw new HttpError(400, "لم يصل ملف الإثبات؛ ارفعه من جديد.");
  const contentType = data.length > PROOF_MAX_BYTES ? null : sniffProofType(data);
  if (!contentType) {
    await proofStore.remove(input.proofPath).catch(() => undefined);
    throw new HttpError(400, data.length > PROOF_MAX_BYTES ? "حجم الملف أكبر من 5 ميغابايت." : "الإثبات يجب أن يكون صورة (JPG أو PNG أو WebP) أو ملف PDF.");
  }
  const hash = createHash("sha256").update(data).digest("hex");
  const [dupe] = await db.select({ id: claimsT.id }).from(claimsT).where(eq(claimsT.proofHash, hash)).orderBy(claimsT.id).limit(1);
  const ctx = await pointsContext();
  const expected = productPoints(ctx, code.productType, code.productId, amount).points;

  return db.transaction(async (tx) => {
    const [used] = await tx.update(codesT).set({ usedAt: now }).where(and(eq(codesT.id, code.id), isNull(codesT.usedAt))).returning({ id: codesT.id });
    if (!used) throw new HttpError(409, "استُخدم هذا الرمز من قبل؛ كل رمز يُستخدم مرة واحدة.");
    const [claim] = await tx.insert(claimsT).values({
      codeId: code.id, userId, productType: code.productType, productId: code.productId, productNameAr: code.productNameAr,
      status: "pending", declaredAmount: needsAmount(code.productType) ? amount : null, expectedPoints: expected,
      proofPath: input.proofPath, proofHash: hash, proofContentType: contentType, proofSize: data.length,
      duplicateOfClaimId: dupe?.id ?? null, createdAt: now,
    }).returning();
    return claim!;
  });
}

async function lockedClaim(tx: Tx, claimId: number): Promise<LoyaltyClaimRow> {
  const [peek] = await tx.select({ userId: claimsT.userId }).from(claimsT).where(eq(claimsT.id, claimId)).limit(1);
  if (!peek) throw new HttpError(404, "الطلب غير موجود.");
  await lockMember(tx, peek.userId);
  const [claim] = await tx.select().from(claimsT).where(eq(claimsT.id, claimId)).for("update").limit(1);
  return claim!;
}

export async function approveClaim(adminId: number, claimId: number, input: { points?: number | null; declaredAmount?: number | null; note?: string }): Promise<LoyaltyClaimRow> {
  const ctx = await pointsContext();
  return db.transaction(async (tx) => {
    const claim = await lockedClaim(tx, claimId);
    if (claim.status !== "pending") throw new HttpError(409, "اتُّخذ قرار في هذا الطلب من قبل.");
    const override = ctx.overrides.get(overrideKey(claim.productType, claim.productId));
    if (!override?.allowRepeat) {
      const [prior] = await tx.select({ n: sql<number>`count(*)::int` }).from(claimsT).where(and(
        eq(claimsT.userId, claim.userId), eq(claimsT.productType, claim.productType), eq(claimsT.productId, claim.productId),
        eq(claimsT.status, "approved"), ne(claimsT.id, claim.id),
      ));
      if ((prior?.n ?? 0) > 0) throw new HttpError(409, "حصل هذا العضو على نقاط هذا المنتج من قبل. اسمح بالتكرار لهذا المنتج من إعدادات النقاط إن كان ذلك مقصوداً.");
    }
    const amount = needsAmount(claim.productType) ? (input.declaredAmount ?? claim.declaredAmount) : null;
    const points = input.points ?? productPoints(ctx, claim.productType, claim.productId, amount).points;
    const now = new Date();
    if (points > 0) {
      await appendLedger(tx, { userId: claim.userId, kind: "earn", points, claimId: claim.id, noteAr: `نقاط ${claim.productNameAr}`, createdBy: adminId });
    }
    const [row] = await tx.update(claimsT).set({
      status: "approved", awardedPoints: points, declaredAmount: amount, ownerNote: input.note?.trim() || null,
      decidedAt: now, decidedBy: adminId, celebratedAt: points > 0 ? null : now,
    }).where(eq(claimsT.id, claim.id)).returning();
    return row!;
  });
}

export async function rejectClaim(adminId: number, claimId: number, reason: string): Promise<LoyaltyClaimRow> {
  return db.transaction(async (tx) => {
    const claim = await lockedClaim(tx, claimId);
    if (claim.status !== "pending") throw new HttpError(409, "اتُّخذ قرار في هذا الطلب من قبل.");
    const [row] = await tx.update(claimsT).set({ status: "rejected", rejectReason: reason.trim(), decidedAt: new Date(), decidedBy: adminId })
      .where(eq(claimsT.id, claim.id)).returning();
    return row!;
  });
}

/** Take back approved points. The claim and its ledger lines stay; a negative line is added. */
export async function reverseClaim(adminId: number, claimId: number, reason: string): Promise<LoyaltyClaimRow> {
  return db.transaction(async (tx) => {
    const claim = await lockedClaim(tx, claimId);
    if (claim.status !== "approved") throw new HttpError(409, "يمكن إلغاء نقاط طلب مقبول فقط.");
    const points = claim.awardedPoints ?? 0;
    if (points > 0) {
      if ((await balanceOf(tx, claim.userId)) < points) {
        throw new HttpError(409, "رصيد العضو المتاح أقل من هذه النقاط لأنه حجزها لمكافأة. ارفض طلب المكافأة أولاً لتعود النقاط، ثم ألغِ هذه النقاط.");
      }
      await appendLedger(tx, { userId: claim.userId, kind: "reverse", points: -points, claimId: claim.id, noteAr: `إلغاء نقاط ${claim.productNameAr}: ${reason.trim()}`, createdBy: adminId });
    }
    const note = [claim.ownerNote, `أُلغيت النقاط: ${reason.trim()}`].filter(Boolean).join("\n");
    const [row] = await tx.update(claimsT).set({ status: "reversed", ownerNote: note, rejectReason: reason.trim() })
      .where(eq(claimsT.id, claim.id)).returning();
    return row!;
  });
}

/* ------------------------------------------------------------------ */
/* Rewards and redemptions.                                            */
/* ------------------------------------------------------------------ */

export async function redeemReward(userId: number, rewardId: number): Promise<LoyaltyRedemptionRow> {
  const settings = await loadSettings();
  if (!settings.enabled) throw new HttpError(409, "برنامج النقاط متوقف حالياً.");
  return db.transaction(async (tx) => {
    await lockMember(tx, userId);
    const [reward] = await tx.select().from(rewardsT).where(eq(rewardsT.id, rewardId)).for("update").limit(1);
    if (!reward || reward.status !== "active") throw new HttpError(409, "هذه المكافأة غير متاحة الآن.");
    if (rewardEnded(reward)) throw new HttpError(409, "انتهى هذا العرض.");
    if (reward.stock <= 0) throw new HttpError(409, "نفدت هذه المكافأة.");
    const balance = await balanceOf(tx, userId);
    if (balance < reward.pointsCost) throw new HttpError(409, "رصيدك لا يكفي لهذه المكافأة.");
    const [redemption] = await tx.insert(redemptionsT).values({
      userId, rewardId: reward.id, rewardNameAr: reward.nameAr, points: reward.pointsCost, status: "requested",
    }).returning();
    await appendLedger(tx, { userId, kind: "reserve", points: -reward.pointsCost, redemptionId: redemption!.id, noteAr: `حجز لمكافأة ${reward.nameAr}` });
    await tx.update(rewardsT).set({ stock: reward.stock - 1, updatedAt: new Date() }).where(eq(rewardsT.id, reward.id));
    return redemption!;
  });
}

async function lockedRedemption(tx: Tx, id: number): Promise<LoyaltyRedemptionRow> {
  const [peek] = await tx.select({ userId: redemptionsT.userId }).from(redemptionsT).where(eq(redemptionsT.id, id)).limit(1);
  if (!peek) throw new HttpError(404, "طلب المكافأة غير موجود.");
  await lockMember(tx, peek.userId);
  const [row] = await tx.select().from(redemptionsT).where(eq(redemptionsT.id, id)).for("update").limit(1);
  if (row!.status !== "requested") throw new HttpError(409, "اتُّخذ قرار في هذا الطلب من قبل.");
  return row!;
}

export async function markRedemptionSent(adminId: number, id: number, input: { voucherCode?: string; note?: string }): Promise<LoyaltyRedemptionRow> {
  return db.transaction(async (tx) => {
    const r = await lockedRedemption(tx, id);
    await appendLedger(tx, { userId: r.userId, kind: "spend", points: 0, redemptionId: r.id, noteAr: `أُرسلت مكافأة ${r.rewardNameAr}`, createdBy: adminId });
    const [row] = await tx.update(redemptionsT).set({
      status: "sent", voucherCode: input.voucherCode?.trim() || null, ownerNote: input.note?.trim() || null, decidedAt: new Date(), decidedBy: adminId,
    }).where(eq(redemptionsT.id, r.id)).returning();
    return row!;
  });
}

export async function rejectRedemption(adminId: number, id: number, reason: string): Promise<LoyaltyRedemptionRow> {
  return db.transaction(async (tx) => {
    const r = await lockedRedemption(tx, id);
    await appendLedger(tx, { userId: r.userId, kind: "refund", points: r.points, redemptionId: r.id, noteAr: `أُعيدت نقاط ${r.rewardNameAr}: ${reason.trim()}`, createdBy: adminId });
    await tx.update(rewardsT).set({ stock: sql`${rewardsT.stock} + 1`, updatedAt: new Date() }).where(eq(rewardsT.id, r.rewardId));
    const [row] = await tx.update(redemptionsT).set({ status: "rejected", rejectReason: reason.trim(), decidedAt: new Date(), decidedBy: adminId })
      .where(eq(redemptionsT.id, r.id)).returning();
    return row!;
  });
}

/* ------------------------------------------------------------------ */
/* Member account summary.                                             */
/* ------------------------------------------------------------------ */

export const serializeReward = (r: LoyaltyRewardRow) => ({
  id: r.id, nameAr: r.nameAr, descriptionAr: r.descriptionAr, imageUrl: r.imageUrl, pointsCost: r.pointsCost,
  stock: r.stock, status: r.status, isExample: r.isExample, sortOrder: r.sortOrder,
  category: r.category, faceValueSar: r.faceValueSar, regularPointsCost: r.regularPointsCost, endsAt: r.endsAt,
});

/** A time-limited deal whose end has passed leaves «سوق النقاط» and can no longer be taken. */
export const rewardEnded = (r: Pick<LoyaltyRewardRow, "endsAt">, now = new Date()): boolean => r.endsAt != null && r.endsAt <= now;

/** Admin input → row values. A struck-through usual cost is only kept when it is above the deal cost. */
export function rewardValues(body: {
  nameAr: string; descriptionAr: string; imageUrl: string | null; pointsCost: number; stock: number;
  status: LoyaltyRewardRow["status"]; sortOrder: number; category?: LoyaltyRewardRow["category"];
  faceValueSar?: number | null; regularPointsCost?: number | null; endsAt?: Date | null;
}) {
  return {
    nameAr: body.nameAr.trim(), descriptionAr: body.descriptionAr.trim(), imageUrl: body.imageUrl, pointsCost: body.pointsCost,
    stock: body.stock, status: body.status, sortOrder: body.sortOrder, category: body.category ?? "other",
    faceValueSar: body.faceValueSar ?? null,
    regularPointsCost: body.regularPointsCost != null && body.regularPointsCost > body.pointsCost ? body.regularPointsCost : null,
    endsAt: body.endsAt ?? null,
  };
}

export const serializeClaim = (c: LoyaltyClaimRow, code: string) => ({
  id: c.id, code, productType: c.productType, productId: c.productId, productNameAr: c.productNameAr, status: c.status,
  declaredAmount: c.declaredAmount, expectedPoints: c.expectedPoints, awardedPoints: c.awardedPoints,
  rejectReason: c.rejectReason, createdAt: c.createdAt, decidedAt: c.decidedAt,
});

export const serializeRedemption = (r: LoyaltyRedemptionRow) => ({
  id: r.id, rewardId: r.rewardId, rewardNameAr: r.rewardNameAr, points: r.points, status: r.status,
  voucherCode: r.status === "sent" ? r.voucherCode : null, rejectReason: r.rejectReason, createdAt: r.createdAt, decidedAt: r.decidedAt,
});

export function serializeCode(ctx: PointsContext, c: LoyaltyClaimCodeRow) {
  const p = productPoints(ctx, c.productType, c.productId);
  return {
    id: c.id, code: c.code, productType: c.productType, productId: c.productId, productNameAr: c.productNameAr, source: c.source,
    createdAt: c.createdAt, expiresAt: c.expiresAt, usedAt: c.usedAt, expectedPoints: p.points, maxPoints: p.cap, needsAmount: needsAmount(c.productType),
  };
}

const levelInfo = (l: { key: string; labelAr: string; min: number }) => ({ key: l.key as "bronze", labelAr: l.labelAr, min: l.min });

export async function myPoints(userId: number) {
  const [settings, ctx] = await Promise.all([loadSettings(), pointsContext()]);
  const [balance, lifetime, codes, claims, ledger, redemptions] = await Promise.all([
    balanceOf(db, userId),
    lifetimeOf(db, userId),
    db.select().from(codesT).where(eq(codesT.userId, userId)).orderBy(desc(codesT.createdAt)).limit(100),
    db.select({ claim: claimsT, code: codesT.code }).from(claimsT).innerJoin(codesT, eq(codesT.id, claimsT.codeId))
      .where(eq(claimsT.userId, userId)).orderBy(desc(claimsT.createdAt)).limit(100),
    db.select().from(ledgerT).where(eq(ledgerT.userId, userId)).orderBy(desc(ledgerT.createdAt), desc(ledgerT.id)).limit(100),
    db.select().from(redemptionsT).where(eq(redemptionsT.userId, userId)).orderBy(desc(redemptionsT.createdAt)).limit(100),
  ]);
  const { level, next, progress } = levelFor(lifetime);
  return {
    enabled: settings.enabled,
    balance,
    pendingPoints: claims.filter((c) => c.claim.status === "pending").reduce((s, c) => s + c.claim.expectedPoints, 0),
    lifetime,
    level: levelInfo(level),
    nextLevel: next ? levelInfo(next) : null,
    levelProgress: progress,
    codes: codes.map((c) => serializeCode(ctx, c)),
    claims: claims.map((c) => serializeClaim(c.claim, c.code)),
    ledger: ledger.map((l) => ({ id: l.id, kind: l.kind, points: l.points, noteAr: l.noteAr, createdAt: l.createdAt })),
    redemptions: redemptions.map(serializeRedemption),
    celebrate: claims
      .filter((c) => c.claim.status === "approved" && !c.claim.celebratedAt && (c.claim.awardedPoints ?? 0) > 0)
      .map((c) => ({ claimId: c.claim.id, points: c.claim.awardedPoints!, productNameAr: c.claim.productNameAr })),
  };
}

export async function markCelebrated(userId: number, claimIds: number[]): Promise<void> {
  if (!claimIds.length) return;
  await db.update(claimsT).set({ celebratedAt: new Date() })
    .where(and(eq(claimsT.userId, userId), inArray(claimsT.id, claimIds), isNull(claimsT.celebratedAt)));
}

/* ------------------------------------------------------------------ */
/* Admin listing helpers.                                              */
/* ------------------------------------------------------------------ */

export async function adminClaims(status?: LoyaltyClaimRow["status"]) {
  const ctx = await pointsContext();
  const rows = await db.select({ claim: claimsT, code: codesT, user: { id: usersTable.id, email: usersTable.email, displayName: usersTable.displayName } })
    .from(claimsT)
    .innerJoin(codesT, eq(codesT.id, claimsT.codeId))
    .innerJoin(usersTable, eq(usersTable.id, claimsT.userId))
    .where(status ? eq(claimsT.status, status) : undefined)
    .orderBy(status === "pending" ? claimsT.createdAt : desc(claimsT.createdAt))
    .limit(200);
  const approvedCounts = await db.select({ userId: claimsT.userId, productType: claimsT.productType, productId: claimsT.productId, n: sql<number>`count(*)::int` })
    .from(claimsT).where(eq(claimsT.status, "approved")).groupBy(claimsT.userId, claimsT.productType, claimsT.productId);
  const countKey = (u: number, t: string, p: number) => `${u}:${t}:${p}`;
  const approvedMap = new Map(approvedCounts.map((r) => [countKey(r.userId, r.productType, r.productId), r.n]));
  const counts = await db.select({ status: claimsT.status, n: sql<number>`count(*)::int` }).from(claimsT).groupBy(claimsT.status);
  const [requested] = await db.select({ n: sql<number>`count(*)::int` }).from(redemptionsT).where(eq(redemptionsT.status, "requested"));
  return {
    claims: rows.map(({ claim, code, user }) => {
      const p = productPoints(ctx, claim.productType, claim.productId, claim.declaredAmount);
      const approved = approvedMap.get(countKey(claim.userId, claim.productType, claim.productId)) ?? 0;
      return {
        ...serializeClaim(claim, code.code),
        userId: user.id, userEmail: user.email, userName: user.displayName ?? "",
        codeSource: code.source, codeCreatedAt: code.createdAt,
        proofContentType: claim.proofContentType, proofSize: claim.proofSize, proofAvailable: !!claim.proofPath && !claim.proofDeletedAt,
        duplicateOfClaimId: claim.duplicateOfClaimId,
        sameProductApprovedCount: claim.status === "approved" ? approved - 1 : approved,
        allowRepeat: ctx.overrides.get(overrideKey(claim.productType, claim.productId))?.allowRepeat ?? false,
        calculatedPoints: p.points, maxPoints: p.cap, ownerNote: claim.ownerNote, celebratedAt: claim.celebratedAt,
      };
    }),
    counts: {
      pending: counts.find((c) => c.status === "pending")?.n ?? 0,
      approved: counts.find((c) => c.status === "approved")?.n ?? 0,
      rejected: counts.find((c) => c.status === "rejected")?.n ?? 0,
      reversed: counts.find((c) => c.status === "reversed")?.n ?? 0,
    },
    requestedRedemptions: requested?.n ?? 0,
  };
}

export async function adminClaimById(claimId: number) {
  const list = await adminClaims();
  const found = list.claims.find((c) => c.id === claimId);
  if (found) return found;
  const [row] = await db.select({ status: claimsT.status }).from(claimsT).where(eq(claimsT.id, claimId)).limit(1);
  if (!row) throw new HttpError(404, "الطلب غير موجود.");
  return (await adminClaims(row.status)).claims.find((c) => c.id === claimId)!;
}

export async function adminRedemptions(status?: LoyaltyRedemptionRow["status"]) {
  const rows = await db.select({ r: redemptionsT, user: { id: usersTable.id, email: usersTable.email, displayName: usersTable.displayName } })
    .from(redemptionsT).innerJoin(usersTable, eq(usersTable.id, redemptionsT.userId))
    .where(status ? eq(redemptionsT.status, status) : undefined)
    .orderBy(status === "requested" ? redemptionsT.createdAt : desc(redemptionsT.createdAt)).limit(200);
  const balances = new Map<number, number>();
  for (const { r } of rows) if (!balances.has(r.userId)) balances.set(r.userId, await balanceOf(db, r.userId));
  return rows.map(({ r, user }) => ({
    ...serializeRedemption(r), voucherCode: r.voucherCode,
    userId: user.id, userEmail: user.email, userName: user.displayName ?? "", ownerNote: r.ownerNote, balanceAfter: balances.get(r.userId) ?? 0,
  }));
}

/* ------------------------------------------------------------------ */
/* Proof clean-up: files are deleted 90 days after the decision.       */
/* ------------------------------------------------------------------ */

export async function cleanupOldProofs(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - PROOF_RETENTION_DAYS * DAY);
  const due = await db.select({ id: claimsT.id, path: claimsT.proofPath }).from(claimsT).where(and(
    ne(claimsT.status, "pending"), isNotNull(claimsT.decidedAt), lt(claimsT.decidedAt, cutoff),
    isNotNull(claimsT.proofPath), isNull(claimsT.proofDeletedAt),
  )).limit(200);
  let removed = 0;
  for (const row of due) {
    try {
      await proofStore.remove(row.path!);
      await db.update(claimsT).set({ proofPath: null, proofDeletedAt: now }).where(eq(claimsT.id, row.id));
      removed++;
    } catch (err) {
      logger.warn({ err, claimId: row.id }, "تعذر حذف ملف إثبات قديم");
    }
  }
  return removed;
}

let lastCleanup = 0;
/** Throttled: any API request may trigger the hourly clean-up (the server can sleep between visits). */
export function loyaltyTick(): void {
  if (Date.now() - lastCleanup < 3_600_000) return;
  lastCleanup = Date.now();
  cleanupOldProofs().catch((err: unknown) => logger.warn({ err }, "تعذر تشغيل تنظيف ملفات الإثبات"));
}
