import { createHash } from "node:crypto";
import { and, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  db, aiTasksTable, sourcesTable, investmentPlatformsTable, investmentProductsTable,
  investmentAgentRunsTable, investmentAgentRunChangesTable, investmentAgentAssetsTable,
  fieldHistoryTable, type InvestmentPlatformRow, type InvestmentProductRow,
} from "@workspace/db";
import { ObjectStorageService } from "../../lib/objectStorage";
import { downloadOfficialImage } from "./card-images";
import { structuredCompletion } from "../llm";
import { fetchPage } from "../research/fetch";
import { terminalizeInvestmentTask, createTaskTx, reconcileStaleRuns, transition } from "../tasks";
import type { AgentModule, PlanInput, PlanResult, TaskContext } from "../types";
import { fieldLabel } from "../registry";
import { sameSiteUrl } from "./shared";

export type InvestmentMode = "add_new" | "update_all";
export type InvestmentCandidate = {
  entityType: "platform" | "product";
  platformNameAr: string;
  platformNameEn?: string;
  nameAr: string;
  nameEn?: string;
  type: InvestmentPlatformRow["types"][number];
  sourceUrl: string;
  evidenceQuote: string;
  fieldEvidence?: Record<string, string>;
  platform?: Record<string, unknown>;
  product?: Record<string, unknown>;
  imageUrl?: string;
  logoUrl?: string;
  availability?: "available" | "unavailable" | "discontinued" | "closed";
};
type InvestmentOutcome = "added" | "updated" | "archived" | "conflict" | "skipped";

/** Arabic/URL normalization deliberately removes presentation differences only. */
export function normalizeInvestmentIdentity(value: unknown): string {
  return String(value ?? "").toLocaleLowerCase("ar").normalize("NFKC")
    .replace(/[\u064B-\u065F]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي")
    .replace(/[^a-z0-9\u0600-\u06ff]+/gi, " ").trim().replace(/\s+/g, " ");
}
export function normalizeInvestmentUrl(value: string): string {
  try {
    const u = new URL(value); u.hash = ""; u.hostname = u.hostname.toLowerCase();
    u.pathname = u.pathname.replace(/\/+$/, "") || "/";
    return u.toString().replace(/\/$/, "");
  } catch { return value.trim().toLowerCase().replace(/\/+$/, ""); }
}
export function investmentIdentity(name: string, url?: string | null): string {
  return `${normalizeInvestmentIdentity(name)}|${url ? normalizeInvestmentUrl(url) : ""}`;
}

function candidatePlatformWebsite(
  candidate: InvestmentCandidate,
  platforms: InvestmentPlatformRow[],
): string | null {
  const explicit = typeof candidate.platform?.website === "string" ? candidate.platform.website : null;
  if (explicit) return explicit;
  const sameName = platforms.filter((platform) =>
    normalizeInvestmentIdentity(platform.nameAr) === normalizeInvestmentIdentity(candidate.platformNameAr));
  const sameSite = sameName.find((platform) =>
    platform.website && sameSiteUrl(candidate.sourceUrl, platform.website));
  return sameSite?.website ?? null;
}

function numericTokens(value: string): number[] {
  const ascii = value.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
  return (ascii.match(/(?:\d{1,3}(?:[,\s]\d{3})+|\d+)(?:\.\d+)?/g) ?? [])
    .map((token) => Number(token.replace(/[,\s]/g, "")))
    .filter(Number.isFinite);
}

const InvestmentTypeSchema = z.enum(["saudi_stocks", "us_stocks", "sukuk", "crowdfunding", "real_estate", "robo_advisor", "funds", "savings"]);
const RiskLevelSchema = z.enum(["low", "medium", "high"]);
const LiquiditySchema = z.enum(["low", "medium", "high"]);
const RegulatorSchema = z.enum(["none", "cma", "sama"]);
const nullableNumber = (schema: z.ZodNumber = z.number().finite()) => schema.nullable().optional();
const nullableText = z.string().max(5000).nullable().optional();
const stringList = z.array(z.string().min(1).max(500)).max(50).optional();

const PlatformCandidateSchema = z.object({
  nameAr: z.string().min(1).max(200).optional(),
  nameEn: z.string().min(1).max(200).optional(),
  brandColor: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  logoAltAr: z.string().max(300).nullable().optional(),
  website: z.string().url().optional(),
  types: z.array(InvestmentTypeSchema).max(8).optional(),
  minInvestment: nullableNumber(z.number().finite().nonnegative()),
  feesAr: z.string().max(2000).optional(),
  feePercent: nullableNumber(z.number().finite().min(0).max(100)),
  publishedReturnAr: z.string().max(2000).optional(),
  publishedReturnMin: nullableNumber(z.number().finite().min(-100).max(10000)),
  publishedReturnMax: nullableNumber(z.number().finite().min(-100).max(10000)),
  defaultRateAr: z.string().max(2000).optional(),
  defaultRatePercent: nullableNumber(z.number().finite().min(0).max(100)),
  riskLevel: RiskLevelSchema.optional(),
  liquidity: LiquiditySchema.optional(),
  liquidityAr: z.string().max(1000).optional(),
  termAr: z.string().max(1000).optional(),
  termMonthsMin: nullableNumber(z.number().int().min(0).max(1200)),
  termMonthsMax: nullableNumber(z.number().int().min(0).max(1200)),
  isLicensed: z.boolean().optional(),
  regulator: RegulatorSchema.optional(),
  licenseAr: z.string().max(2000).optional(),
  opportunitiesCount: nullableNumber(z.number().int().nonnegative()),
  isShariaCompliant: z.boolean().nullable().optional(),
  summaryAr: z.string().max(5000).optional(),
  prosAr: stringList,
  consAr: stringList,
  companyAr: nullableText,
  marketsAr: stringList,
  supportsSaudi: z.boolean().nullable().optional(),
  supportsUs: z.boolean().nullable().optional(),
  supportsInternational: z.boolean().nullable().optional(),
  accountOpeningAr: nullableText,
  depositMethodsAr: stringList,
  withdrawalMethodsAr: stringList,
  promotionsAr: nullableText,
  riskNotesAr: nullableText,
}).strict();

const ProductCandidateSchema = z.object({
  nameAr: z.string().min(1).max(300).optional(),
  type: InvestmentTypeSchema.optional(),
  descriptionAr: nullableText,
  feesAr: nullableText,
  feePercent: nullableNumber(z.number().finite().min(0).max(100)),
  liquidity: LiquiditySchema.nullable().optional(),
  liquidityAr: nullableText,
  prosAr: stringList,
  consAr: stringList,
  expectedReturnAr: z.string().max(2000).optional(),
  expectedReturnPercent: nullableNumber(z.number().finite().min(-100).max(10000)),
  termMonths: nullableNumber(z.number().int().min(0).max(1200)),
  minInvestment: nullableNumber(z.number().finite().nonnegative()),
  riskLevel: RiskLevelSchema.optional(),
  status: z.enum(["open", "closed", "funded"]).optional(),
  fundedPercent: nullableNumber(z.number().finite().min(0).max(100)),
  closesAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  isShariaCompliant: z.boolean().nullable().optional(),
}).strict();

const CandidateSchema = z.object({
  entityType: z.enum(["platform", "product"]), platformNameAr: z.string().min(1),
  platformNameEn: z.string().optional(), nameAr: z.string().min(1),
  nameEn: z.string().optional(),
  type: InvestmentTypeSchema,
  sourceUrl: z.string().url(),
  evidenceQuote: z.string().min(8), fieldEvidence: z.record(z.string(), z.string()).optional(),
  platform: PlatformCandidateSchema.optional(), product: ProductCandidateSchema.optional(),
  imageUrl: z.string().url().optional(), logoUrl: z.string().url().optional(),
  availability: z.enum(["available", "unavailable", "discontinued", "closed"]).optional(),
}).strict();

export function parseInvestmentCandidate(payload: Record<string, unknown>): InvestmentCandidate | null {
  const result = CandidateSchema.safeParse(payload.candidate ?? payload.extracted);
  if (!result.success || !result.data.evidenceQuote.trim()) return null;
  const candidate = result.data as InvestmentCandidate;
  // Financial/regulatory fields are accepted only when the quote was supplied.
  for (const field of ["feePercent", "minInvestment", "expectedReturnPercent", "termMonths", "isLicensed", "regulator", "licenseAr"]) {
    if (candidate.fieldEvidence?.[field] === undefined) {
      delete candidate.platform?.[field]; delete candidate.product?.[field];
    }
  }
  return candidate;
}

export function validateInvestmentEvidence(candidate: InvestmentCandidate, pageText: string, sourceType?: string): boolean {
  if (!pageText.includes(candidate.evidenceQuote)) return false;
  const normalizedPage = normalizeInvestmentIdentity(pageText);
  const requiredName = candidate.entityType === "product" ? candidate.nameAr : candidate.platformNameAr;
  if (!normalizedPage.includes(normalizeInvestmentIdentity(requiredName))) return false;
  const editorialFields = new Set(["summaryAr", "descriptionAr", "prosAr", "consAr", "riskNotesAr"]);
  const records = [candidate.platform ?? {}, candidate.product ?? {}];
  for (const record of records) {
    for (const [field, value] of Object.entries(record)) {
      if (value === undefined) continue;
      if (!candidate.fieldEvidence?.[field] && !editorialFields.has(field)) return false;
      if (editorialFields.has(field) && !candidate.fieldEvidence?.[field]) {
        const prose = Array.isArray(value) ? value.join(" ") : String(value);
        if (/[\d٠-٩]|عائد|ربح|رسوم|مرخص|ترخيص|ضمان|مضمون|٪|%/i.test(prose)) return false;
      }
    }
  }
  const validateValue = (field: string, value: unknown, quote: string): boolean => {
    if (typeof value === "number") {
      if (!numericTokens(quote).some((token) => token === value)) return false;
    }
    if (["isLicensed", "regulator", "licenseAr"].includes(field) &&
        sourceType !== "regulator" &&
        !/مرخص|ترخيص|هيئة|بنك مركزي|authorized|licen[cs]e/i.test(quote)) return false;
    if (field === "isLicensed" && typeof value === "boolean") {
      const explicitlyLicensed = /مرخص|حاصل على ترخيص|authorized|licen[cs]ed/i.test(quote);
      const explicitlyUnlicensed = /غير مرخص|دون ترخيص|not (?:authorized|licen[cs]ed)/i.test(quote);
      if ((value && (!explicitlyLicensed || explicitlyUnlicensed)) || (!value && !explicitlyUnlicensed)) return false;
    }
    if (typeof value === "boolean" && field !== "isLicensed") {
      const booleanEvidence: Record<string, { positive: RegExp; negative: RegExp }> = {
        isShariaCompliant: {
          positive: /متوافق(?:ة)? مع الشريعة|متوافق(?:ة)? شرعياً|shariah?-compliant/i,
          negative: /غير متوافق(?:ة)? مع الشريعة|غير شرعي|not shariah?-compliant/i,
        },
        supportsSaudi: {
          positive: /يدعم .{0,20}(?:السوق السعودي|السعودية)|متاح .{0,20}(?:السعودية|للسعوديين)/i,
          negative: /لا يدعم .{0,20}(?:السوق السعودي|السعودية)|غير متاح .{0,20}(?:السعودية|للسعوديين)/i,
        },
        supportsUs: {
          positive: /يدعم .{0,20}(?:السوق الأمريكي|الأسهم الأمريكية)|متاح .{0,20}(?:السوق الأمريكي|الأسهم الأمريكية)/i,
          negative: /لا يدعم .{0,20}(?:السوق الأمريكي|الأسهم الأمريكية)|غير متاح .{0,20}(?:السوق الأمريكي|الأسهم الأمريكية)/i,
        },
        supportsInternational: {
          positive: /يدعم .{0,20}(?:الأسواق الدولية|الأسواق العالمية)|متاح .{0,20}(?:دولياً|عالمياً)/i,
          negative: /لا يدعم .{0,20}(?:الأسواق الدولية|الأسواق العالمية)|غير متاح .{0,20}(?:دولياً|عالمياً)/i,
        },
      };
      const rules = booleanEvidence[field];
      if (!rules) return false;
      const positive = rules.positive.test(quote);
      const negative = rules.negative.test(quote);
      if ((value && (!positive || negative)) || (!value && !negative)) return false;
    }
    if (value !== undefined && typeof value !== "number" && typeof value !== "boolean") {
      const token = normalizeInvestmentIdentity(String(value));
      const mapped: Record<string, Record<string, string[]>> = {
        regulator: { cma: ["هيئة السوق المالية", "cma"], sama: ["البنك المركزي السعودي", "ساما", "sama"], none: ["غير مرخص", "لا يخضع"] },
        riskLevel: { low: ["منخفض"], medium: ["متوسط"], high: ["عال", "مرتفع"] },
        liquidity: { low: ["منخفض"], medium: ["متوسط"], high: ["عال", "مرتفع"] },
        status: { open: ["مفتوح", "متاح"], closed: ["مغلق"], funded: ["ممول", "مكتمل التمويل"] },
      };
      const quoteToken = normalizeInvestmentIdentity(quote);
      const aliases = mapped[field]?.[String(value)] ?? [];
      if (!quoteToken.includes(token) && !aliases.some((x) => quoteToken.includes(normalizeInvestmentIdentity(x)))) return false;
    }
    return true;
  };
  for (const [field, quote] of Object.entries(candidate.fieldEvidence ?? {})) {
    if (!pageText.includes(quote)) return false;
    const values = records.flatMap((record) =>
      Object.prototype.hasOwnProperty.call(record, field) ? [record[field]] : [],
    );
    if (field !== "availability" && values.some((value) => !validateValue(field, value, quote))) return false;
  }
  if (candidate.availability && candidate.availability !== "available") {
    const quote = candidate.fieldEvidence?.availability;
    if (!quote || !pageText.includes(quote)) return false;
    const patterns: Record<NonNullable<InvestmentCandidate["availability"]>, RegExp> = {
      available: /متاح|available/i,
      unavailable: /غير متاح|لم يعد متاح|unavailable/i,
      discontinued: /متوقف|تم إيقاف|discontinued/i,
      closed: /مغلق|أغلق|إغلاق|اغلاق|closed/i,
    };
    const contradictions: Partial<Record<NonNullable<InvestmentCandidate["availability"]>, RegExp>> = {
      unavailable: /ليس غير متاح|ما زال متاح|still available|not unavailable/i,
      discontinued: /غير متوقف|لم يتوقف|مستمر|not discontinued|still (?:active|available)/i,
      closed: /غير مغلق|لم يغلق|ما زال مفتوح|not closed|still open/i,
    };
    if (contradictions[candidate.availability]?.test(quote)) return false;
    if (!patterns[candidate.availability].test(quote)) return false;
  }
  return true;
}

type InvestmentImageStorage = Pick<
  ObjectStorageService,
  "savePublicContentImage" | "deletePublicContentImage"
>;

export async function persistDownloadedInvestmentImage(
  image: { data: Buffer; contentType: string; finalUrl: string },
  storage: InvestmentImageStorage = new ObjectStorageService(),
): Promise<string> {
  const sha256 = createHash("sha256").update(image.data).digest("hex");
  const ext = image.contentType === "image/jpeg" ? "jpg" : image.contentType.slice(6);
  let uploadedPath: string | null = null;
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('investment_agent_apply'))`);
      const [existing] = await tx.select().from(investmentAgentAssetsTable)
        .where(eq(investmentAgentAssetsTable.sha256, sha256))
        .limit(1);
      if (existing) return existing.objectPath;

      uploadedPath = await storage.savePublicContentImage(
        image.data,
        ext,
        image.contentType,
      );
      const [inserted] = await tx.insert(investmentAgentAssetsTable).values({
        sha256,
        objectPath: uploadedPath,
        sourceUrl: image.finalUrl,
        contentType: image.contentType,
        byteSize: image.data.length,
      }).onConflictDoNothing({
        target: investmentAgentAssetsTable.sha256,
      }).returning();
      if (inserted) return inserted.objectPath;

      const [winner] = await tx.select().from(investmentAgentAssetsTable)
        .where(eq(investmentAgentAssetsTable.sha256, sha256))
        .limit(1);
      if (!winner) throw new Error("تعذر تسجيل أصل الصورة الاستثمارية.");
      await storage.deletePublicContentImage(uploadedPath);
      uploadedPath = null;
      return winner.objectPath;
    });
  } catch (error) {
    if (uploadedPath) {
      await storage.deletePublicContentImage(uploadedPath).catch(() => undefined);
    }
    throw error;
  }
}

async function persistImage(rawUrl: string | undefined, sourceUrl: string): Promise<string | null> {
  if (!rawUrl || !sameSiteUrl(rawUrl, sourceUrl)) return null;
  const image = await downloadOfficialImage(rawUrl);
  return persistDownloadedInvestmentImage(image);
}

export const INVESTMENT_ASSET_ORPHAN_GRACE_MS = 60 * 60 * 1000;

export async function cleanupOrphanedInvestmentAssets(input: {
  now?: Date;
  graceMs?: number;
  storage?: Pick<ObjectStorageService, "deletePublicContentImage">;
} = {}): Promise<{ deleted: number; relinked: number; failed: number }> {
  const result = { deleted: 0, relinked: 0, failed: 0 };
  const cutoff = new Date(
    (input.now ?? new Date()).getTime() -
      (input.graceMs ?? INVESTMENT_ASSET_ORPHAN_GRACE_MS),
  );
  const storage = input.storage ?? new ObjectStorageService();

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('investment_agent'))`);
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('investment_agent_apply'))`);
    const [activeRun] = await tx.select({ id: investmentAgentRunsTable.id })
      .from(investmentAgentRunsTable)
      .where(eq(investmentAgentRunsTable.status, "running"))
      .limit(1);
    if (activeRun) return result;
    const candidates = await tx.select({ id: investmentAgentAssetsTable.id })
      .from(investmentAgentAssetsTable)
      .where(and(
        isNull(investmentAgentAssetsTable.platformId),
        isNull(investmentAgentAssetsTable.productId),
        lte(investmentAgentAssetsTable.createdAt, cutoff),
      ));

    for (const candidate of candidates) {
      try {
        const [asset] = await tx.select().from(investmentAgentAssetsTable)
          .where(eq(investmentAgentAssetsTable.id, candidate.id))
          .for("update");
        if (!asset || asset.platformId || asset.productId || asset.createdAt > cutoff) continue;

        const [[platform], [product]] = await Promise.all([
          tx.select({ id: investmentPlatformsTable.id })
            .from(investmentPlatformsTable)
            .where(eq(investmentPlatformsTable.logoUrl, asset.objectPath))
            .limit(1),
          tx.select({ id: investmentProductsTable.id })
            .from(investmentProductsTable)
            .where(eq(investmentProductsTable.imageUrl, asset.objectPath))
            .limit(1),
        ]);
        if (platform || product) {
          await tx.update(investmentAgentAssetsTable).set({
            platformId: platform?.id ?? null,
            productId: product?.id ?? null,
          }).where(eq(investmentAgentAssetsTable.id, asset.id));
          result.relinked++;
          continue;
        }

        await storage.deletePublicContentImage(asset.objectPath);
        const removed = await tx.delete(investmentAgentAssetsTable)
          .where(and(
            eq(investmentAgentAssetsTable.id, asset.id),
            isNull(investmentAgentAssetsTable.platformId),
            isNull(investmentAgentAssetsTable.productId),
          ))
          .returning({ id: investmentAgentAssetsTable.id });
        if (removed.length) result.deleted++;
      } catch {
        result.failed++;
      }
    }
    return result;
  });
}

const PLATFORM_FIELDS = new Set([
  "brandColor", "logoAltAr", "types",
  "minInvestment", "feesAr", "feePercent", "publishedReturnAr", "publishedReturnMin",
  "publishedReturnMax", "defaultRateAr", "defaultRatePercent", "riskLevel", "liquidity",
  "liquidityAr", "termAr", "termMonthsMin", "termMonthsMax", "isLicensed", "regulator",
  "licenseAr", "opportunitiesCount", "isShariaCompliant", "summaryAr", "prosAr", "consAr",
  "companyAr", "marketsAr", "supportsSaudi", "supportsUs", "supportsInternational",
  "accountOpeningAr", "depositMethodsAr", "withdrawalMethodsAr", "promotionsAr", "riskNotesAr",
]);
const PRODUCT_FIELDS = new Set([
  "descriptionAr", "feesAr", "feePercent", "liquidity",
  "liquidityAr", "prosAr", "consAr", "expectedReturnAr", "expectedReturnPercent",
  "termMonths", "minInvestment", "riskLevel", "status", "fundedPercent", "closesAt",
  "isShariaCompliant",
]);
function patchValues(values: Record<string, unknown>, allowed: Set<string>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).filter(([key, value]) => allowed.has(key) && value !== undefined));
}

export async function applyInvestmentCandidate(ctx: TaskContext, candidate: InvestmentCandidate, runId: number): Promise<InvestmentOutcome> {
  const [platforms, products] = await Promise.all([
    db.select().from(investmentPlatformsTable),
    db.select().from(investmentProductsTable),
  ]);
  if (ctx.task.payload.sourceType && !["official_website", "official_terms", "regulator"].includes(String(ctx.task.payload.sourceType))) return "conflict";
  const normalizedName = normalizeInvestmentIdentity(candidate.platformNameAr);
  const canonicalWebsite = candidatePlatformWebsite(candidate, platforms);
  if (!canonicalWebsite) return "conflict";
  const normalizedUrl = normalizeInvestmentUrl(canonicalWebsite);
  const identityConflicts = platforms.filter((p) =>
    normalizeInvestmentIdentity(p.nameAr) === normalizedName ||
    (p.website && normalizeInvestmentUrl(p.website) === normalizedUrl),
  ).filter((p) => investmentIdentity(p.nameAr, p.website) !== investmentIdentity(candidate.platformNameAr, normalizedUrl));
  if (identityConflicts.length) return "conflict";
  const platformMatches = platforms.filter((p) =>
    investmentIdentity(p.nameAr, p.website) === investmentIdentity(candidate.platformNameAr, canonicalWebsite));
  if (platformMatches.length > 1) return "conflict";
  const productMatches = products.filter((p) => p.platformId === platformMatches[0]?.id &&
    normalizeInvestmentIdentity(p.nameAr) === normalizeInvestmentIdentity(candidate.nameAr) &&
    p.type === candidate.type);
  if (productMatches.length > 1) return "conflict";
  if (candidate.availability && candidate.availability !== "available" && candidate.evidenceQuote) {
    return db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('investment_agent_apply'))`);
      const lockedPlatforms = await tx.select().from(investmentPlatformsTable);
      const lockedPlatformMatches = lockedPlatforms.filter((p) =>
        investmentIdentity(p.nameAr, p.website) === investmentIdentity(candidate.platformNameAr, canonicalWebsite));
      const lockedProducts = await tx.select().from(investmentProductsTable);
      const lockedProductMatches = lockedProducts.filter((p) => p.platformId === lockedPlatformMatches[0]?.id &&
        normalizeInvestmentIdentity(p.nameAr) === normalizeInvestmentIdentity(candidate.nameAr) && p.type === candidate.type);
      const targets = candidate.entityType === "product" ? lockedProductMatches : lockedPlatformMatches;
      for (const target of targets) {
        if (target.archivedAt) continue;
        const table = candidate.entityType === "product" ? investmentProductsTable : investmentPlatformsTable;
        const [row] = await tx.update(table).set({ archivedAt: new Date(), updatedAt: new Date() })
          .where(and(eq(table.id, target.id), isNull(table.archivedAt))).returning();
        if (row) {
          await tx.insert(investmentAgentRunChangesTable).values({ runId, entityType: candidate.entityType, entityId: row.id, beforeData: target as unknown as Record<string, unknown>, afterData: row as unknown as Record<string, unknown>, changedFields: ["archivedAt"], sourceUrl: candidate.sourceUrl });
          await tx.insert(fieldHistoryTable).values({ entityType: candidate.entityType, entityId: row.id, field: "archivedAt", labelAr: fieldLabel(candidate.entityType, "archivedAt"), oldValue: null, newValue: row.archivedAt, sourceUrl: candidate.sourceUrl, changedByAgent: "investment_agent", evidenceQuote: candidate.evidenceQuote, evidenceConfidence: 0.95 });
          return "archived";
        }
      }
      return "skipped";
    });
  }
  const logo = await persistImage(candidate.logoUrl, candidate.sourceUrl).catch(() => null);
  const image = await persistImage(candidate.imageUrl, candidate.sourceUrl).catch(() => null);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('investment_agent_apply'))`);
    const lockedPlatforms = await tx.select().from(investmentPlatformsTable);
    const lockedProducts = await tx.select().from(investmentProductsTable);
    const lockedConflicts = lockedPlatforms.filter((p) =>
      normalizeInvestmentIdentity(p.nameAr) === normalizedName ||
      (p.website && normalizeInvestmentUrl(p.website) === normalizedUrl),
    ).filter((p) => investmentIdentity(p.nameAr, p.website) !== investmentIdentity(candidate.platformNameAr, normalizedUrl));
    if (lockedConflicts.length) return "conflict";
    const platformMatches = lockedPlatforms.filter((p) =>
      investmentIdentity(p.nameAr, p.website) === investmentIdentity(candidate.platformNameAr, canonicalWebsite));
    if (platformMatches.length > 1) return "conflict";
    const productMatches = lockedProducts.filter((p) => p.platformId === platformMatches[0]?.id &&
      normalizeInvestmentIdentity(p.nameAr) === normalizeInvestmentIdentity(candidate.nameAr) && p.type === candidate.type);
    if (productMatches.length > 1) return "conflict";
    const now = new Date();
    const createdPlatform = !platformMatches.length;
    const [platform] = platformMatches.length ? [platformMatches[0]] : await tx.insert(investmentPlatformsTable).values({
      slug: normalizeInvestmentIdentity(candidate.platformNameAr).replace(/\s+/g, "-").slice(0, 90),
      identityKey: investmentIdentity(candidate.platformNameAr, canonicalWebsite),
      nameAr: candidate.platformNameAr, nameEn: candidate.platformNameEn ?? candidate.platformNameAr,
      website: canonicalWebsite, source: "مصدر رسمي", sourceUrl: candidate.sourceUrl,
      logoUrl: logo, updatedAt: now,
      ...patchValues(candidate.platform ?? {}, PLATFORM_FIELDS),
    } as any).returning();
    if (!platform) throw new Error("تعذر حفظ منصة الاستثمار.");
    const platformValues = {
      ...(candidate.entityType === "platform" ? patchValues(candidate.platform ?? {}, PLATFORM_FIELDS) : {}),
      ...(logo ? { logoUrl: logo } : {}),
      sourceUrl: candidate.sourceUrl,
      updatedAt: now,
    };
    const beforePlatform = createdPlatform ? null : platform as unknown as Record<string, unknown>;
    const [updatedPlatform] = platformMatches.length ? await tx.update(investmentPlatformsTable).set(platformValues).where(eq(investmentPlatformsTable.id, platform.id)).returning() : [platform];
    const afterPlatform = updatedPlatform ?? platform;
    const changedPlatformFields = Object.keys(platformValues)
      .filter((field) => JSON.stringify(beforePlatform?.[field] ?? null) !== JSON.stringify((afterPlatform as unknown as Record<string, unknown>)[field] ?? null));
    const targetProduct = productMatches[0];
    const hasProduct = candidate.entityType === "product";
    const productValues = {
      ...patchValues(candidate.product ?? {}, PRODUCT_FIELDS),
      nameAr: candidate.nameAr, type: candidate.type, platformId: platform.id,
      source: "مصدر رسمي", sourceUrl: candidate.sourceUrl,
      ...(image ? { imageUrl: image } : {}),
      updatedAt: now,
    };
    const [product] = hasProduct
      ? (targetProduct ? await tx.update(investmentProductsTable).set(productValues).where(eq(investmentProductsTable.id, targetProduct.id)).returning() : await tx.insert(investmentProductsTable).values(productValues as any).returning())
      : [null];
    if (hasProduct && !product) throw new Error("تعذر حفظ المنتج الاستثماري.");
    const entity = candidate.entityType === "platform" ? updatedPlatform ?? platform : product;
    if (!entity) throw new Error("تعذر تحديد الكيان الاستثماري.");
    const entityId = entity.id;
    const before = candidate.entityType === "platform" ? beforePlatform : (targetProduct as unknown as Record<string, unknown> | undefined) ?? null;
    const after = entity as unknown as Record<string, unknown>;
    const changedFields = Object.keys(candidate.entityType === "platform" ? platformValues : productValues)
      .filter((field) => JSON.stringify(before?.[field] ?? null) !== JSON.stringify(after[field] ?? null));
    if (createdPlatform) await tx.insert(investmentAgentRunChangesTable).values({ runId, entityType: "platform", entityId: platform.id, beforeData: null, afterData: platform as unknown as Record<string, unknown>, changedFields: Object.keys(platform), sourceUrl: candidate.sourceUrl });
    if (!createdPlatform && changedPlatformFields.length) await tx.insert(investmentAgentRunChangesTable).values({
      runId, entityType: "platform", entityId: platform.id, beforeData: beforePlatform,
      afterData: afterPlatform as unknown as Record<string, unknown>,
      changedFields: changedPlatformFields, sourceUrl: candidate.sourceUrl,
    });
    if ((!createdPlatform || candidate.entityType !== "platform") && changedFields.length) await tx.insert(investmentAgentRunChangesTable).values({ runId, entityType: candidate.entityType, entityId, beforeData: before, afterData: after, changedFields, sourceUrl: candidate.sourceUrl });
    if (logo) await tx.update(investmentAgentAssetsTable).set({ platformId: platform.id }).where(and(eq(investmentAgentAssetsTable.objectPath, logo), isNull(investmentAgentAssetsTable.platformId)));
    if (image && product) await tx.update(investmentAgentAssetsTable).set({ productId: product.id }).where(and(eq(investmentAgentAssetsTable.objectPath, image), isNull(investmentAgentAssetsTable.productId)));
    const evidenceFields = changedFields.filter((f) => f === "nameAr" || f === "type" || candidate.fieldEvidence?.[f]);
    if (evidenceFields.length) await tx.insert(fieldHistoryTable).values(evidenceFields.map((field) => ({ entityType: candidate.entityType, entityId, field, labelAr: fieldLabel(candidate.entityType, field), oldValue: before?.[field] ?? null, newValue: after[field], sourceUrl: candidate.sourceUrl, changedByAgent: "investment_agent" as const, evidenceQuote: candidate.fieldEvidence?.[field] ?? candidate.evidenceQuote, evidenceConfidence: 0.9 })));
    return candidate.entityType === "product" && !targetProduct ? "added"
      : !createdPlatform && changedFields.every((field) => ["sourceUrl", "updatedAt"].includes(field)) ? "skipped"
      : targetProduct || platformMatches.length ? "updated" : "added";
  });
}

export function isCandidateForInvestmentTarget(
  candidate: InvestmentCandidate,
  target: { entityType: "platform" | "product"; platformNameAr: string; productNameAr?: string; type?: string },
): boolean {
  if (normalizeInvestmentIdentity(candidate.platformNameAr) !== normalizeInvestmentIdentity(target.platformNameAr)) return false;
  if (target.entityType === "platform") return candidate.entityType === "platform";
  return candidate.entityType === "product" &&
    normalizeInvestmentIdentity(candidate.nameAr) === normalizeInvestmentIdentity(target.productNameAr ?? "") &&
    candidate.type === target.type;
}

async function terminalize(ctx: TaskContext, outcome: string, result: Record<string, unknown> = {}): Promise<void> {
  if (ctx.task.payload.runId) {
    const counted = outcome === "added" || outcome === "updated" || outcome === "archived" || outcome === "conflict" || outcome === "skipped" || outcome === "failed" ? outcome : "updated";
    const counts = result.counts as { added?: number; updated?: number; archived?: number; skipped?: number; conflicts?: number; failed?: number } | undefined;
    await terminalizeInvestmentTask({ taskId: ctx.task.id, runId: Number(ctx.task.payload.runId), status: outcome === "conflict" || outcome === "failed" ? "archived" : "published", outcome: counted, result, summary: String(result.message ?? outcome), details: result.message ? [String(result.message)] : [], increments: counts });
  } else {
    await transition(ctx.task.id, outcome === "conflict" ? "conflict" : outcome === "failed" ? "error" : "published", { result, resultSummaryAr: String(result.message ?? outcome) });
  }
}

export const investmentAgent: AgentModule = {
  key: "investment_agent",
  async plan(input: PlanInput): Promise<PlanResult> {
    const mode = (input.scope?.mode ?? "update_all") as InvestmentMode;
    await reconcileStaleRuns();
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('investment_agent'))`);
      const [busy] = await tx.select({ id: investmentAgentRunsTable.id }).from(investmentAgentRunsTable).where(eq(investmentAgentRunsTable.status, "running")).limit(1);
      if (busy) return { overlap: true as const, runId: busy.id, taskIds: [] as number[] };
      const [run] = await tx.insert(investmentAgentRunsTable).values({ mode, lockKey: "investment_agent", createdByUserId: input.userId ?? null }).returning();
      const tasks = [];
      if (mode === "update_all") {
        const ps = await tx.select().from(investmentPlatformsTable).where(isNull(investmentPlatformsTable.archivedAt));
        const xs = await tx.select().from(investmentProductsTable).where(isNull(investmentProductsTable.archivedAt));
        for (const row of [...ps.map((r) => ["platform", r.id, r.nameAr] as const), ...xs.map((r) => ["product", r.id, r.nameAr] as const)]) tasks.push(await createTaskTx(tx, { agentKey: "investment_agent", originAgentKey: "investment_agent", type: "research_entity", entityType: row[0], entityId: row[1], entityNameAr: row[2], payload: { runId: run!.id, directApply: true, mode }, createdByUserId: input.userId, allowDuplicate: true }));
      } else {
        const sources = await tx.select().from(sourcesTable).where(and(eq(sourcesTable.isActive, true), eq(sourcesTable.isListing, true), inArray(sourcesTable.sourceType, ["official_website", "official_terms", "regulator"]), or(eq(sourcesTable.entityType, "platform"), eq(sourcesTable.entityType, "product"))));
        for (const source of sources) tasks.push(await createTaskTx(tx, { agentKey: "investment_agent", originAgentKey: "investment_agent", type: "discover_entities", entityType: "platform", entityId: source.entityId ?? undefined, entityNameAr: source.nameAr, payload: { runId: run!.id, sourceId: source.id, directApply: true, mode }, createdByUserId: input.userId, allowDuplicate: true }));
      }
      await tx.update(investmentAgentRunsTable).set({ total: tasks.length, ...(tasks.length ? {} : { status: "completed", lockKey: null, finishedAt: new Date() }) }).where(eq(investmentAgentRunsTable.id, run!.id));
      return { overlap: false as const, runId: run!.id, taskIds: tasks.map((t) => t.id) };
    });
    return { createdTasks: result.taskIds.length, summaryAr: result.overlap ? "يوجد تشغيل لوكيل الاستثمار حالياً، ولم يبدأ تشغيل متداخل." : `بدأ تشغيل ${mode === "add_new" ? "إضافة الجديد" : "تحديث الكل"} بعدد ${result.taskIds.length} مهمة.`, details: result };
  },
  async handleTask(ctx: TaskContext): Promise<void> {
    await transition(ctx.task.id, "researching", { keepLock: true });
    const supplied = parseInvestmentCandidate(ctx.task.payload);
    const suppliedText = typeof ctx.task.payload.pageText === "string" ? ctx.task.payload.pageText : "";
    if (supplied && suppliedText && validateInvestmentEvidence(supplied, suppliedText)) {
      const outcome = await applyInvestmentCandidate(ctx, supplied, Number(ctx.task.payload.runId));
      await terminalize(ctx, outcome, { outcome });
      return;
    }
    let sourceId = Number(ctx.task.payload.sourceId);
    if (!Number.isFinite(sourceId) && ctx.task.entityId != null) {
      const table = ctx.task.entityType === "product" ? investmentProductsTable : investmentPlatformsTable;
      const [target] = await db.select().from(table).where(eq(table.id, ctx.task.entityId)).limit(1);
      if (!target || target.archivedAt) { await terminalize(ctx, "skipped", { message: "السجل غير موجود أو مؤرشف." }); return; }
      const targetUrl = target.sourceUrl;
      const [targetSource] = await db.select().from(sourcesTable).where(and(eq(sourcesTable.entityType, ctx.task.entityType!), eq(sourcesTable.entityId, ctx.task.entityId), eq(sourcesTable.isActive, true))).limit(1);
      let verifiedFallback = false;
      if (!targetSource && targetUrl) {
        const platform = ctx.task.entityType === "platform"
          ? target as InvestmentPlatformRow
          : (await db.select().from(investmentPlatformsTable).where(eq(investmentPlatformsTable.id, (target as InvestmentProductRow).platformId)).limit(1))[0];
        verifiedFallback = !!platform && !!platform.website &&
          !!sameSiteUrl(targetUrl, platform.website);
      }
      sourceId = targetSource?.id ?? (verifiedFallback ? -1 : NaN);
      if (sourceId === -1) {
        const source = { id: null, nameAr: "المصدر الرسمي للسجل", url: targetUrl!, sourceType: "official_website" as const };
        const page = await fetchPage(source.url);
        if (page.status !== "ok") throw new Error(page.error ?? "تعذر جلب المصدر الرسمي");
        if (!sameSiteUrl(page.finalUrl, source.url)) {
          await terminalize(ctx, "conflict", { message: "أعاد المصدر التوجيه إلى نطاق غير رسمي." });
          return;
        }
        const extracted = await structuredCompletion({ model: "gpt-6-astra", purpose: "investment:direct-extraction", schema: z.array(CandidateSchema), system: "استخرج حقائق الاستثمار من المصدر الرسمي فقط.", user: `${page.finalUrl}\n${page.text.slice(0, 60000)}` });
        const platformName = ctx.task.entityType === "product"
          ? (await db.select({ nameAr: investmentPlatformsTable.nameAr }).from(investmentPlatformsTable)
              .where(eq(investmentPlatformsTable.id, (target as InvestmentProductRow).platformId)).limit(1))[0]?.nameAr
          : target.nameAr;
        const candidates = extracted.data.filter((item) =>
          validateInvestmentEvidence({ ...item, sourceUrl: page.finalUrl } as InvestmentCandidate, page.text, source.sourceType) &&
          normalizeInvestmentIdentity(item.platformNameAr) === normalizeInvestmentIdentity(platformName) &&
          (ctx.task.entityType !== "product" ||
            (normalizeInvestmentIdentity(item.nameAr) === normalizeInvestmentIdentity((target as InvestmentProductRow).nameAr) &&
             item.type === (target as InvestmentProductRow).type)));
        const counts = { added: 0, updated: 0, archived: 0, skipped: 0, conflicts: 0, failed: 0 };
        if (!candidates.length) counts.skipped++;
        for (const candidate of candidates) {
          const outcome = await applyInvestmentCandidate(ctx, { ...candidate, sourceUrl: page.finalUrl } as InvestmentCandidate, Number(ctx.task.payload.runId));
          counts[outcome === "conflict" ? "conflicts" : outcome]++;
        }
        await terminalize(ctx, counts.conflicts ? "conflict" : "published", { counts });
        return;
      }
    }
    const [source] = await db.select().from(sourcesTable).where(eq(sourcesTable.id, sourceId)).limit(1);
    if (!source || !["official_website", "official_terms", "regulator"].includes(source.sourceType)) { await terminalize(ctx, "conflict", { message: "المصدر ليس رسمياً." }); return; }
    const page = await fetchPage(source.url);
    if (page.status !== "ok") throw new Error(page.error ?? "تعذر جلب المصدر الرسمي");
    if (!sameSiteUrl(page.finalUrl, source.url)) {
      await terminalize(ctx, "conflict", { message: "أعاد المصدر التوجيه إلى نطاق غير رسمي." });
      return;
    }
    const extracted = await structuredCompletion({ model: "gpt-6-astra", purpose: "investment:direct-extraction", schema: z.array(CandidateSchema), system: "استخرج منصات ومنتجات استثمارية من المصدر الرسمي فقط. لا تخترع عائداً أو ضماناً أو ترخيصاً؛ أرفق اقتباساً حرفياً لكل حقيقة مالية أو تنظيمية.", user: `${page.finalUrl}\n${page.text.slice(0, 60000)}` });
    const counts = { added: 0, updated: 0, archived: 0, skipped: 0, conflicts: 0, failed: 0 };
    let candidates = extracted.data as InvestmentCandidate[];
    if (ctx.task.payload.mode === "update_all" && ctx.task.entityId != null) {
      const target = ctx.task.entityType === "product"
        ? (await db.select().from(investmentProductsTable).where(eq(investmentProductsTable.id, ctx.task.entityId)).limit(1))[0]
        : (await db.select().from(investmentPlatformsTable).where(eq(investmentPlatformsTable.id, ctx.task.entityId)).limit(1))[0];
      if (!target) { await terminalize(ctx, "skipped", { message: "السجل المستهدف غير موجود." }); return; }
      const platformNameAr = ctx.task.entityType === "product"
        ? (await db.select({ nameAr: investmentPlatformsTable.nameAr }).from(investmentPlatformsTable)
            .where(eq(investmentPlatformsTable.id, (target as InvestmentProductRow).platformId)).limit(1))[0]?.nameAr ?? ""
        : target.nameAr;
      candidates = candidates.filter((candidate) => isCandidateForInvestmentTarget(candidate, {
        entityType: ctx.task.entityType as "platform" | "product",
        platformNameAr,
        productNameAr: ctx.task.entityType === "product" ? target.nameAr : undefined,
        type: ctx.task.entityType === "product" ? (target as InvestmentProductRow).type : undefined,
      }));
    }
    for (const candidate of candidates) {
      const evidencedCandidate = { ...candidate, sourceUrl: page.finalUrl } as InvestmentCandidate;
      if (!validateInvestmentEvidence(evidencedCandidate, page.text, source.sourceType)) { counts.conflicts++; continue; }
      const outcome = await applyInvestmentCandidate(ctx, evidencedCandidate, Number(ctx.task.payload.runId));
      counts[outcome === "conflict" ? "conflicts" : outcome]++;
    }
    if (!candidates.length) counts.skipped++;
    await terminalize(ctx, counts.conflicts ? "conflict" : "published", { counts });
  },
};