import { createHash } from "crypto";
import { spawn } from "node:child_process";
import path from "path";
import JSZip from "jszip";
import mammoth from "mammoth";
import * as XLSX from "xlsx";
import { z } from "zod";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import {
  banksTable,
  companiesTable,
  creditCardsTable,
  db,
  importFieldHistoryTable,
  importJobsTable,
  importResultLinksTable,
  importRowsTable,
  investmentPlatformsTable,
  investmentProductsTable,
  offerCardsTable,
  offersTable,
  fieldHistoryTable,
  insertBankSchema,
  insertCompanySchema,
  insertCreditCardSchema,
  insertOfferSchema,
  insertInvestmentPlatformSchema,
  insertInvestmentProductSchema,
  type ImportJobRow,
  type ImportRow,
} from "@workspace/db";
import { structuredCompletion } from "../ai/llm";
import { DEFAULT_COMPARISON_RULES } from "../ai/comparison-rules";
import { scoreCard } from "../ai/agents/scoring";
import { ObjectStorageService } from "./objectStorage";
import { cleanPdfText, extractPdfImages, type ExtractedPdfImage } from "./pdfImages";
import { fieldLabel } from "../ai/registry";
import { logger } from "./logger";

export const MAX_IMPORT_BYTES = 50 * 1024 * 1024;
const MAX_IMPORT_ROWS = 1_000;
const MAX_IMPORT_COLUMNS = 200;
const MAX_ZIP_ENTRIES = 1_000;
const MAX_ZIP_UNCOMPRESSED = 200 * 1024 * 1024;
const storage = new ObjectStorageService();

export const IMPORT_TYPES: Record<string, { extension: string; mime: string }> = {
  ".pdf": { extension: "pdf", mime: "application/pdf" },
  ".xlsx": {
    extension: "xlsx",
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
  ".xls": { extension: "xls", mime: "application/vnd.ms-excel" },
  ".csv": { extension: "csv", mime: "text/csv" },
  ".docx": {
    extension: "docx",
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  ".doc": { extension: "doc", mime: "application/msword" },
  ".jpg": { extension: "jpg", mime: "image/jpeg" },
  ".jpeg": { extension: "jpg", mime: "image/jpeg" },
  ".png": { extension: "png", mime: "image/png" },
  ".webp": { extension: "webp", mime: "image/webp" },
  ".zip": { extension: "zip", mime: "application/zip" },
};

export const validateImportFile = (name: string, size: number, contentType: string) => {
  const ext = path.extname(name).toLowerCase();
  const type = IMPORT_TYPES[ext];
  const acceptedMime =
    ext === ".csv" ? ["text/csv", "application/csv"] : [type?.mime];
  if (!type || !acceptedMime.includes(contentType) || size < 1 || size > MAX_IMPORT_BYTES) {
    throw new Error(
      "صيغة الملف غير مدعومة أو حجمه يتجاوز 50 ميغابايت. تأكد من تطابق الامتداد ونوع المحتوى.",
    );
  }
  return type;
};

type EntityType = "bank" | "card" | "company" | "offer" | "platform" | "product";
const ENTITIES: EntityType[] = ["bank", "card", "company", "offer", "platform", "product"];
const entityTables = {
  bank: banksTable,
  card: creditCardsTable,
  company: companiesTable,
  offer: offersTable,
  platform: investmentPlatformsTable,
  product: investmentProductsTable,
} as const;
const entityFields: Record<EntityType, string[]> = {
  bank: ["slug", "nameAr", "nameEn", "shortNameAr", "logoUrl", "brandColor", "isIslamic", "website", "source", "sourceUrl"],
  card: ["slug", "bankId", "bankName", "nameAr", "nameEn", "imageUrl", "network", "tier", "annualFee", "firstYearFree", "minSalary", "cashbackRate", "pointsProgram", "loungeAccess", "benefitsAr", "categories", "rating", "source", "sourceUrl"],
  company: ["slug", "nameAr", "nameEn", "category", "brandColor", "logoUrl", "website", "descriptionAr", "source", "sourceUrl"],
  offer: ["companyId", "companyName", "titleAr", "imageUrl", "descriptionAr", "category", "discountType", "discountPercent", "discountValueAr", "bankId", "eligibilityAr", "promoCode", "minSpend", "maxDiscount", "startsAt", "expiresAt", "termsAr", "source", "sourceUrl", "cardIds", "cardNames"],
  platform: ["slug", "nameAr", "nameEn", "logoUrl", "website", "types", "minInvestment", "feesAr", "feePercent", "riskLevel", "liquidity", "summaryAr", "source", "sourceUrl"],
  product: ["platformId", "platformName", "nameAr", "type", "expectedReturnAr", "expectedReturnPercent", "termMonths", "minInvestment", "riskLevel", "status", "fundedPercent", "closesAt", "isShariaCompliant", "source", "sourceUrl"],
};

const aliases: Record<string, string> = {
  entity: "entityType", type: "entityType", entitytype: "entityType", النوع: "entityType",
  name: "nameAr", namear: "nameAr", الاسم: "nameAr", اسم: "nameAr",
  nameen: "nameEn", englishname: "nameEn", الاسمبالانجليزية: "nameEn",
  title: "titleAr", titlear: "titleAr", العنوان: "titleAr", العرض: "titleAr",
  id: "id", entityid: "id", المعرف: "id",
  slug: "slug", الرابط: "slug", bankid: "bankId", companyid: "companyId",
  bankname: "bankName", البنك: "bankName", companyname: "companyName", الشركة: "companyName",
  cardids: "cardIds", eligiblecardids: "cardIds",
  cardnames: "cardNames", cards: "cardNames", البطاقات: "cardNames", البطاقاتالمؤهلة: "cardNames",
  category: "category", الفئة: "category", network: "network", tier: "tier",
  categories: "categories", الفئات: "categories", التصنيفات: "categories",
  rating: "rating", التقييم: "rating",
  annualfee: "annualFee", الرسومالسنوية: "annualFee", discounttype: "discountType",
  discountpercent: "discountPercent", نسبةالخصم: "discountPercent",
  discountvaluear: "discountValueAr", القيمة: "discountValueAr",
  website: "website", sourceurl: "sourceUrl", المصدر: "sourceUrl", imageurl: "imageUrl", الصورة: "imageUrl",
  logo: "logoUrl", logourl: "logoUrl", الشعار: "logoUrl",
  platformid: "platformId", platformname: "platformName", المنصة: "platformName",
  expectedreturnar: "expectedReturnAr", العائد: "expectedReturnAr",
  expectedreturnpercent: "expectedReturnPercent", نسبةالعائد: "expectedReturnPercent",
  termmonths: "termMonths", المدة: "termMonths", mininvestment: "minInvestment", الحدالادنى: "minInvestment",
  risklevel: "riskLevel", المخاطر: "riskLevel", status: "status", الحالة: "status",
  fundedpercent: "fundedPercent", نسبةالتمويل: "fundedPercent", closesat: "closesAt", تاريخالاغلاق: "closesAt",
  // Investment products: "type" alone is the record type, so the product's
  // investment type needs its own headers.
  investmenttype: "type", producttype: "type", نوعالاستثمار: "type", نوعالمنتج: "type",
  اسمالمنتج: "nameAr", productname: "nameAr", منصةالاستثمار: "platformName", اسمالمنصة: "platformName",
  expectedreturn: "expectedReturnAr", العائدالمتوقع: "expectedReturnAr",
  الحدالأدنى: "minInvestment", الحدالأدنىللاستثمار: "minInvestment", الحدالادنىللاستثمار: "minInvestment",
  isshariacompliant: "isShariaCompliant", shariacompliant: "isShariaCompliant", متوافقمعالشريعة: "isShariaCompliant",
};
const numericFields = new Set([
  "bankId", "companyId", "annualFee", "minSalary", "cashbackRate", "discountPercent",
  "minSpend", "maxDiscount", "feePercent", "minInvestment",
]);
const booleanFields = new Set(["firstYearFree", "loungeAccess", "isIslamic", "isShariaCompliant"]);
const arrayFields = new Set(["cardIds", "cardNames", "benefitsAr", "types", "feesAr"]);

function coerceImportedValue(field: string, value: unknown): unknown {
  if (typeof value !== "string") return value;
  const text = value.trim();
  if (!text && (field === "startsAt" || field === "expiresAt")) return null;
  if (!text) return undefined;
  if (arrayFields.has(field)) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return field === "cardIds" ? parsed.map(Number) : parsed;
    } catch {
      // Accept the common spreadsheet form: "first, second".
    }
    return text.split(/[|,،]/).map((item) => item.trim()).filter(Boolean);
  }
  if (numericFields.has(field)) {
    if (!text) return undefined;
    const numeric = Number(text);
    return Number.isFinite(numeric) ? numeric : value;
  }
  if (booleanFields.has(field)) {
    if (/^(true|yes|نعم|نعمّ|1)$/i.test(text)) return true;
    if (/^(false|no|لا|0)$/i.test(text)) return false;
  }
  return value;
}

function keyOf(value: string): string {
  // Excel's "CSV UTF-8" export prefixes the first header with a byte-order
  // mark, which would otherwise hide the first column from header matching.
  return value.toLowerCase().replace(/[\uFEFF\u200B-\u200F]/g, "").replace(/[\s_\-./:()[\]{}]/g, "").replace(/[؟?]/g, "");
}
export function normalize(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

function normalizeImportedValue(field: string, value: unknown): unknown {
  if (field === "categories" && typeof value === "string") {
    return value
      .split(/[,،|]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (
    ["rating", "annualFee", "minSalary", "cashbackRate", "expectedReturnPercent", "termMonths", "minInvestment", "fundedPercent"].includes(field) &&
    typeof value === "string" &&
    value.trim() !== ""
  ) {
    const number = Number(value.replace(/[^\d.-]/g, ""));
    return Number.isFinite(number) ? number : value;
  }
  return value;
}

/**
 * Spreadsheet dates are untrusted input. Return ISO dates for valid values and
 * null for blank/invalid values; callers separately flag nonblank invalid
 * values as unresolved so they cannot silently clear a stored date.
 */
export function normalizeImportDate(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  }
  const text = String(value).trim();
  if (!text) return null;
  const match = /^(\d{4}-\d{2}-\d{2})(?:T|$)/.exec(text);
  if (match) {
    const date = new Date(`${match[1]}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === match[1]
      ? match[1]
      : null;
  }
  const parts = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(text);
  if (!parts) return null;
  const first = Number(parts[1]);
  const second = Number(parts[2]);
  const yearValue = Number(parts[3]);
  const year = yearValue < 100 ? 2000 + yearValue : yearValue;
  const month = second > 12 && first <= 12 ? first : first > 12 && second <= 12 ? second : null;
  const day = second > 12 && first <= 12 ? second : first > 12 && second <= 12 ? first : null;
  if (!month || !day || month > 12 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date.toISOString().slice(0, 10)
    : null;
}

function normalizeEntityFields(entity: EntityType, input: Record<string, unknown>) {
  const fields = { ...input };
  if (entity === "offer") {
    if ("startsAt" in fields) {
      const value = normalizeImportDate(fields.startsAt);
      fields.startsAt = hasInvalidImportDate(fields.startsAt) ? fields.startsAt : value;
    }
    if ("expiresAt" in fields) {
      const value = normalizeImportDate(fields.expiresAt);
      fields.expiresAt = hasInvalidImportDate(fields.expiresAt) ? fields.expiresAt : value;
    }
  }
  return fields;
}

function hasInvalidImportDate(value: unknown): boolean {
  if (value === undefined || value === null || (typeof value === "string" && !value.trim())) return false;
  return normalizeImportDate(value) === null;
}

function hasInvalidOfferDate(fields: Record<string, unknown>): boolean {
  return hasInvalidImportDate(fields.startsAt) || hasInvalidImportDate(fields.expiresAt);
}

function plannedIdentity(entity: EntityType, fields: Record<string, unknown>): string | null {
  const owner = entity === "card" ? fields.bankId : entity === "offer" ? fields.companyId : undefined;
  const stable = fields.slug || (entity === "offer" ? fields.titleAr : fields.nameAr) || fields.nameEn;
  const normalizedStable = normalize(stable);
  return normalizedStable ? `${entity}:${normalize(owner)}:${normalizedStable}` : null;
}
function asRecord(row: unknown[]): Record<string, unknown> {
  return Object.fromEntries(row.map((value, i) => [`column${i + 1}`, value]));
}

interface ParsedDocument {
  rows: Record<string, unknown>[];
  text: string;
  images: Array<{ data: Buffer; extension: string; contentType: string; name: string }>;
  ocr?: PdfOcrResult;
}

interface ParseBudget {
  depth: number;
  entries: number;
  uncompressedBytes: number;
  rows: number;
  images: number;
}

const PDF_PARSE_ERROR_MESSAGE =
  "تعذر قراءة ملف PDF النصي في بيئة الخادم. تأكد من أن الملف غير تالف وغير محمي بكلمة مرور، ثم أعد المحاولة.";
export const PDF_PARSE_TIMEOUT_MESSAGE =
  "انتهت مهلة تحليل ملف PDF قبل اكتماله. أعد المحاولة، أو استخدم ملفًا أصغر.";
export const PDF_PARSE_LIMITS = {
  /** Keep a pathological PDF from occupying the API worker indefinitely. */
  timeoutMs: 30_000,
} as const;

export const PDF_OCR_LIMITS = {
  /** OCR is deliberately stricter than ordinary import parsing. */
  maxPdfBytes: 25 * 1024 * 1024,
  maxPages: 10,
  maxImages: 10,
  maxBytesPerImage: 8 * 1024 * 1024,
  maxTextBytesPerPage: 512 * 1024,
  timeoutMs: 20_000,
  language: "ara+eng",
} as const;

export type PdfOcrStatus = "not_needed" | "completed" | "unavailable" | "empty" | "limited";
export interface PdfOcrResult {
  status: PdfOcrStatus;
  pagesAttempted: number;
  pagesWithText: number;
  maxPages: number;
  message?: string;
}

const OCR_REVIEW_MESSAGE =
  "استُخرج هذا الصف عبر OCR؛ راجع كل الحقول المستخرجة وأكدها يدويًا قبل التنفيذ.";
const OCR_UNAVAILABLE_MESSAGE =
  "هذا PDF لا يحتوي على نص قابل للاستخراج، وOCR غير متاح على الخادم. أدخل الحقول يدويًا أو ارفع نسخة نصية.";
const OCR_NO_TEXT_MESSAGE =
  "هذا PDF لا يحتوي على نص قابل للاستخراج ولم ينتج OCR نصًا قابلًا للمراجعة. أدخل الحقول يدويًا أو استبعد الملف.";
let tesseractAvailability: Promise<{ available: boolean; message?: string }> | undefined;

function runTesseract(image: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.env.TESSERACT_PATH ?? "tesseract",
      ["stdin", "stdout", "-l", PDF_OCR_LIMITS.language, "--psm", "6"],
      { stdio: ["pipe", "pipe", "pipe"] },
    );
    const output: Buffer[] = [];
    let outputBytes = 0;
    let settled = false;
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(new Error("انتهت مهلة OCR"));
    }, PDF_OCR_LIMITS.timeoutMs);
    timer.unref();

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(Buffer.concat(output).toString("utf8"));
    };

    child.stdout.on("data", (chunk: Buffer) => {
      outputBytes += chunk.byteLength;
      if (outputBytes > PDF_OCR_LIMITS.maxTextBytesPerPage) {
        child.kill("SIGKILL");
        finish(new Error("تجاوز OCR حد النص المسموح للصفحة"));
        return;
      }
      output.push(chunk);
    });
    child.stderr.resume();
    child.once("error", (error) => finish(error));
    child.once("close", (code) => {
      if (code === 0) finish();
      else finish(new Error(`فشل OCR برمز ${code ?? "غير معروف"}`));
    });
    child.stdin.once("error", (error) => finish(error));
    child.stdin.end(image);
  });
}

async function isTesseractAvailable() {
  if (!tesseractAvailability) {
    tesseractAvailability = new Promise((resolve) => {
      const child = spawn(process.env.TESSERACT_PATH ?? "tesseract", ["--list-langs"], {
        stdio: ["ignore", "pipe", "pipe"],
      });
      let output = "";
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        resolve({ available: false, message: OCR_UNAVAILABLE_MESSAGE });
      }, 5_000);
      timer.unref();
      child.stdout.on("data", (chunk: Buffer) => {
        output += chunk.toString("utf8");
      });
      child.stderr.resume();
      child.once("error", () => {
        clearTimeout(timer);
        resolve({ available: false, message: OCR_UNAVAILABLE_MESSAGE });
      });
      child.once("close", (code) => {
        clearTimeout(timer);
        const languages = new Set(output.split(/\r?\n/).map((line) => line.trim()));
        const available = code === 0 && languages.has("ara") && languages.has("eng");
        resolve({
          available,
          message: available
            ? undefined
            : "OCR غير متاح على الخادم لأن حزم اللغات العربية والإنجليزية غير مكتملة.",
        });
      });
    });
  }
  return tesseractAvailability;
}

async function ocrPdfImages(images: ExtractedPdfImage[]): Promise<{
  rows: Record<string, unknown>[];
  text: string;
  ocr: PdfOcrResult;
}> {
  const availability = await isTesseractAvailable();
  if (!availability.available) {
    return {
      rows: [{ ocrMarker: true }],
      text: "",
      ocr: {
        status: "unavailable",
        pagesAttempted: 0,
        pagesWithText: 0,
        maxPages: PDF_OCR_LIMITS.maxPages,
        message: availability.message ?? OCR_UNAVAILABLE_MESSAGE,
      },
    };
  }

  const rows: Record<string, unknown>[] = [];
  const textParts: string[] = [];
  let pagesWithText = 0;
  let failed = false;
  const pageImages = [...new Map(images.map((image) => [image.pageNumber, image])).values()]
    .slice(0, PDF_OCR_LIMITS.maxPages);
  for (const image of pageImages) {
    try {
      const text = cleanPdfText(await runTesseract(image.data)).trim();
      if (!text) continue;
      pagesWithText++;
      textParts.push(`صفحة ${image.pageNumber}\n${text}`);
      rows.push({
        text,
        pageNumber: image.pageNumber,
        ocr: true,
      });
    } catch (error) {
      failed = true;
      logger.warn({ err: error, page: image.pageNumber }, "pdf OCR page failed");
    }
  }
  const limited = images.length >= PDF_OCR_LIMITS.maxImages;
  if (!rows.length) {
    return {
      rows: [{ ocrMarker: true }],
      text: "",
      ocr: {
        status: "empty",
        pagesAttempted: pageImages.length,
        pagesWithText: 0,
        maxPages: PDF_OCR_LIMITS.maxPages,
        message: OCR_NO_TEXT_MESSAGE,
      },
    };
  }
  return {
    rows,
    text: textParts.join("\n"),
    ocr: {
      status: limited ? "limited" : "completed",
      pagesAttempted: pageImages.length,
      pagesWithText,
      maxPages: PDF_OCR_LIMITS.maxPages,
      message: limited
        ? `تمت قراءة أول ${PDF_OCR_LIMITS.maxPages} صفحات فقط عبر OCR؛ راجع النتائج قبل التنفيذ.`
        : "تم استخراج نص OCR؛ راجع كل النتائج قبل التنفيذ.",
    },
  };
}

function tableRows(rows: unknown[][]): Record<string, unknown>[] {
  if (!rows.length) return [];
  if (rows.length - 1 > MAX_IMPORT_ROWS) throw new Error("عدد الصفوف يتجاوز الحد المسموح");
  if (rows[0].length > MAX_IMPORT_COLUMNS) throw new Error("عدد الأعمدة يتجاوز الحد المسموح");
  const headers = rows[0].slice(0, MAX_IMPORT_COLUMNS).map((v, i) => String(v || `column${i + 1}`).trim());
  return rows.slice(1, MAX_IMPORT_ROWS + 1).filter((r) => r.some((v) => String(v ?? "").trim())).map((r) =>
    Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""])),
  );
}

function isPdfPageMarker(line: string): boolean {
  return /^--\s*\d+\s+of\s+\d+\s*--$/.test(line);
}

class PdfParseTimeoutError extends Error {
  constructor() {
    super(PDF_PARSE_TIMEOUT_MESSAGE);
    this.name = "PdfParseTimeoutError";
  }
}

async function getPdfTextWithTimeout<T>(
  operation: Promise<T>,
  cancel: () => Promise<void>,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancellation: Promise<void> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        cancellation = cancel();
        void cancellation.finally(() => reject(new PdfParseTimeoutError()));
      }, PDF_PARSE_LIMITS.timeoutMs);
      timer.unref?.();
    });
    return await Promise.race([operation, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
    if (cancellation) await cancellation;
  }
}

export async function parseOne(
  data: Buffer,
  name: string,
  contentType: string,
  budget: ParseBudget = { depth: 0, entries: 0, uncompressedBytes: 0, rows: 0, images: 0 },
): Promise<ParsedDocument> {
  const ext = path.extname(name).toLowerCase();
  if (ext === ".csv" || ext === ".xlsx" || ext === ".xls") {
    // Excel's "CSV UTF-8" export starts with a byte-order mark. Left in place
    // it defeats the explicit UTF-8 codepage and turns Arabic into mojibake.
    const hasUtf8Bom = ext === ".csv" && data.length >= 3 && data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf;
    const workbook = XLSX.read(hasUtf8Bom ? data.subarray(3) : data, {
      type: "buffer",
      cellDates: true,
      raw: false,
      codepage: 65001,
    });
    const rows = workbook.SheetNames.flatMap((sheetName) =>
      tableRows(XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
        header: 1,
        defval: "",
        raw: false,
      })),
    );
    budget.rows += rows.length;
    if (budget.rows > MAX_IMPORT_ROWS) throw new Error("عدد الصفوف يتجاوز الحد المسموح");
    return { rows, text: rows.map((r) => JSON.stringify(r)).join("\n"), images: [] };
  }
  if (ext === ".docx") {
    const result = await mammoth.extractRawText({ buffer: data });
    const lines = result.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    budget.rows += lines.length;
    if (budget.rows > MAX_IMPORT_ROWS) throw new Error("عدد الصفوف يتجاوز الحد المسموح");
    return { rows: lines.map((line) => ({ text: line })), text: result.value, images: [] };
  }
  if (ext === ".doc") {
    // Legacy binary Word files do not have a safe XML representation. Keep
    // printable runs as evidence rather than reconstructing missing content.
    const text = data
      .toString("latin1")
      .replace(/[^\x20-\x7e\u0600-\u06ff\r\n]+/g, " ");
    const lines = text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length >= 3);
    budget.rows += lines.length;
    if (budget.rows > MAX_IMPORT_ROWS) throw new Error("عدد الصفوف يتجاوز الحد المسموح");
    return { rows: lines.map((line) => ({ text: line })), text, images: [] };
  }
  if (ext === ".pdf") {
    // Keep PDF.js out of the API startup path. Text extraction does not need
    // any canvas or image decoder support, and explicitly disabling those
    // features keeps the parser compatible with the server runtime.
    let parser: InstanceType<(typeof import("pdf-parse"))["PDFParse"]> | undefined;
    let parserDestroy: Promise<void> | undefined;
    const pdfStartedAt = Date.now();
    let pdfPageCount: number | null = null;
    let pdfParseFailure: unknown;
    let pdfTimedOut = false;
    try {
      ensurePdfTextRuntime();
      const { PDFParse } = await import("pdf-parse");
      // Keep the worker package external to esbuild: it contains an optional
      // native canvas binding that must never be bundled into the API.
      const workerModule = await import(["pdf-parse", "worker"].join("/"));
      const { getData: getPdfWorkerData } = workerModule as { getData: () => string };
      PDFParse.setWorker(getPdfWorkerData());
      parser = new PDFParse({
        data,
        verbosity: 0,
        disableFontFace: true,
        disableRange: true,
        isImageDecoderSupported: false,
        isOffscreenCanvasSupported: false,
        useSystemFonts: false,
        useWasm: false,
        useWorkerFetch: false,
      });
      const destroyParser = () => {
        if (!parserDestroy) {
          parserDestroy = parser?.destroy().catch(() => undefined) ?? Promise.resolve();
        }
        return parserDestroy;
      };
      const result = await getPdfTextWithTimeout(parser.getText(), destroyParser);
      pdfPageCount = result.total;
      const lines = result.text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !isPdfPageMarker(line));
      budget.rows += lines.length;
      if (budget.rows > MAX_IMPORT_ROWS) throw new Error("عدد الصفوف يتجاوز الحد المسموح");
      if (lines.length) {
        return {
          rows: lines.map((line) => ({ text: line })),
          text: result.text,
          images: [],
          ocr: { status: "not_needed", pagesAttempted: 0, pagesWithText: 0, maxPages: PDF_OCR_LIMITS.maxPages },
        };
      }
      ensurePdfTextRuntime();
      const images = await extractPdfImages(data, PDF_OCR_LIMITS);
      const ocr = images.length
        ? await ocrPdfImages(images)
        : {
            rows: [{ ocrMarker: true }],
            text: "",
            ocr: {
              status: "unavailable" as const,
              pagesAttempted: 0,
              pagesWithText: 0,
              maxPages: PDF_OCR_LIMITS.maxPages,
              message: data.byteLength > PDF_OCR_LIMITS.maxPdfBytes
                ? `هذا PDF أكبر من حد OCR البالغ ${PDF_OCR_LIMITS.maxPdfBytes / (1024 * 1024)} ميغابايت. ${OCR_UNAVAILABLE_MESSAGE}`
                : OCR_UNAVAILABLE_MESSAGE,
            },
          };
      return { ...ocr, images };
    } catch (error) {
      pdfParseFailure = error;
      pdfTimedOut = error instanceof PdfParseTimeoutError;
      if (error instanceof Error && error.message === "عدد الصفوف يتجاوز الحد المسموح") {
        throw error;
      }
      if (pdfTimedOut) throw error;
      throw pdfParseError(error);
    } finally {
      await parserDestroy;
      await parser?.destroy().catch(() => undefined);
      const log = pdfParseFailure || pdfTimedOut ? logger.warn.bind(logger) : logger.info.bind(logger);
      log({
        bytes: data.byteLength,
        pages: pdfPageCount,
        durationMs: Math.max(0, Date.now() - pdfStartedAt),
        timedOut: pdfTimedOut,
        outcome: pdfTimedOut ? "timeout" : pdfParseFailure ? "error" : "success",
      }, pdfTimedOut ? "pdf text analysis timed out" : pdfParseFailure ? "pdf text analysis failed" : "pdf text analysis completed");
    }
  }
  if (ext === ".zip") {
    // Read only the central directory here. CRC validation would inflate every
    // member before our declared-size guard can run.
    const zip = await JSZip.loadAsync(data, { createFolders: false, checkCRC32: false });
    if (budget.depth >= 1) throw new Error("ZIP متداخل غير مدعوم لأسباب أمنية");
    const entries = Object.values(zip.files);
    const files = entries.filter((entry) => !entry.dir);
    if (files.length > MAX_ZIP_ENTRIES) throw new Error("ZIP يحتوي على عدد كبير جداً من الملفات");
    let declaredTotal = 0;
    for (const entry of files) {
      const declared = Number(
        (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? -1,
      );
      if (!Number.isFinite(declared) || declared < 0 || declared > MAX_IMPORT_BYTES) {
        throw new Error("تعذر التحقق من حجم ملف داخل ZIP قبل فك الضغط");
      }
      declaredTotal += declared;
      if (declaredTotal > MAX_ZIP_UNCOMPRESSED) {
        throw new Error("حجم ZIP بعد فك الضغط يتجاوز الحد المسموح");
      }
    }
    const allRows: Record<string, unknown>[] = [];
    const texts: string[] = [];
    const images: ParsedDocument["images"] = [];
    for (const entry of files) {
      const safeName = entry.name.replaceAll("\\", "/");
      budget.entries++;
      if (budget.entries > MAX_ZIP_ENTRIES) throw new Error("ZIP يحتوي على عدد كبير جداً من الملفات");
      if (safeName.startsWith("/") || safeName.split("/").some((p) => p === "..")) {
        throw new Error("يحتوي ZIP على مسار ملف غير آمن");
      }
      const declared = Number(
        (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0,
      );
      const bytes = await entry.async("nodebuffer");
      budget.uncompressedBytes += Math.max(declared, bytes.byteLength);
      if (budget.uncompressedBytes > MAX_ZIP_UNCOMPRESSED) throw new Error("حجم ZIP بعد فك الضغط يتجاوز الحد المسموح");
      if (bytes.byteLength > MAX_IMPORT_BYTES) {
        throw new Error("ملف داخل ZIP يتجاوز الحجم المسموح");
      }
      const info = IMPORT_TYPES[path.extname(safeName).toLowerCase()];
      if (!info) continue;
      if (info.extension === "jpg" || info.extension === "png" || info.extension === "webp") {
        budget.images++;
        if (budget.images > MAX_ZIP_ENTRIES) throw new Error("ZIP يحتوي على عدد كبير جداً من الصور");
        images.push({ data: bytes, extension: info.extension, contentType: info.mime, name: safeName });
        continue;
      }
      const parsed = await parseOne(bytes, safeName, info.mime, { ...budget, depth: budget.depth + 1 });
      allRows.push(...parsed.rows);
      texts.push(parsed.text);
      budget.rows += parsed.rows.length;
      if (budget.rows > MAX_IMPORT_ROWS) throw new Error("عدد الصفوف يتجاوز الحد المسموح");
    }
    return { rows: allRows, text: texts.join("\n"), images };
  }
  // An image has no trustworthy text without OCR. Its filename remains the
  // only evidence, so it is deliberately represented as unresolved.
  return { rows: [{ fileName: path.basename(name), contentType }], text: "", images: [{ data, extension: ext.slice(1), contentType, name }] };
}

const valueSchema = z.union([z.string(), z.number(), z.boolean(), z.array(z.unknown()), z.null()]);
function completionSchema(): z.ZodTypeAny {
  const fields = Object.fromEntries(
    ENTITIES.flatMap((entity) => entityFields[entity]).map((field) => [field, valueSchema.optional()]),
  );
  return z.object({
    rows: z.array(z.object({
      entityType: z.enum(ENTITIES as [EntityType, ...EntityType[]]),
      fields: z.object(fields).partial().strict(),
      evidence: z.record(z.string(), z.string()).default({}),
    }).strict()).max(1000),
  }).strict();
}

export function deterministicRow(raw: Record<string, unknown>): { entityType: EntityType | null; fields: Record<string, unknown> } {
  const fields: Record<string, unknown> = {};
  let entityType: EntityType | null = null;
  for (const [rawKey, value] of Object.entries(raw)) {
    const alias = aliases[keyOf(rawKey)] ?? rawKey;
    if (alias === "entityType" && ENTITIES.includes(String(value) as EntityType)) entityType = String(value) as EntityType;
    else if (typeof alias === "string" && ENTITIES.some((e) => entityFields[e].includes(alias))) {
      fields[alias] = normalizeImportedValue(alias, coerceImportedValue(alias, value));
    }
  }
  return { entityType, fields };
}

/** Whitespace-free NFKC form used to check that a value really occurs in its source row. */
const compactForMatch = (value: unknown) => String(value ?? "").normalize("NFKC").replace(/\s+/g, "");

function normalizationContract(targetEntity?: EntityType | null): string {
  const keysByEntity = ENTITIES.map((entity) => `${entity}: ${entityFields[entity].join(", ")}`).join("\n");
  return [
    "أنت مطبع بيانات مالي. صنّف كل صف إلى كيان معلوم فقط، وأعد الحقول الموجودة حرفياً في الصف. لا تخترع أي قيمة أو رقم أو تاريخ. اترك الحقل غائباً إن لم يوجد. أعد evidence باقتباس حرفي من الصف لكل قيمة.",
    'أعد JSON بهذا الشكل فقط: {"rows":[{"entityType":"card","fields":{},"evidence":{}}]} بعدد عناصر مساوٍ لعدد الصفوف الخام وبترتيبها نفسه.',
    `قيم entityType المسموحة حرفياً: ${ENTITIES.join(", ")}.${targetEntity ? ` المشرف يستورد سجلات من نوع "${targetEntity}"، فاستخدمه ما لم يكن الصف بوضوح من نوع آخر.` : ""}`,
    "مفاتيح fields المسموحة لكل نوع (استخدمها بهذا الشكل الحرفي ولا تضف أي مفتاح آخر؛ العناوين والملاحظات والصفوف الفارغة تُعاد بلا حقول):",
    keysByEntity,
    "قد تصل الكلمات العربية من ملفات PDF مقطعة بمسافات داخل الكلمة الواحدة (مثل «بطا قة»)؛ أعد كتابتها بحروفها نفسها متصلة دون تغيير المعنى، ولا تعدّل الأرقام.",
  ].join("\n");
}

async function normalizedRows(
  rawRows: Record<string, unknown>[],
  sourceText: string,
  instructions = "",
  targetEntity?: EntityType | null,
) {
  const deterministic = rawRows.map(deterministicRow);
  // Explicitly typed spreadsheet rows do not need an AI round trip. This
  // keeps repeatable imports deterministic and preserves the exact values
  // supplied by the operator.
  if (deterministic.every((row) => row.entityType)) {
    return deterministic.map((row) => ({ ...row, evidence: {} }));
  }
  const promptRows = rawRows.map((raw, i) => ({ rowNumber: i + 1, raw }));
  const completion = await structuredCompletion({
    schema: completionSchema(),
    system: normalizationContract(targetEntity),
    user: `نوع العملية المطلوب: ${instructions || "استخرج الصفوف الخاصة بنوع العملية المحدد فقط."}
الصفوف الخام:
${JSON.stringify(promptRows).slice(0, 120000)}
النص المصدر:
${sourceText.slice(0, 120000)}`,
    purpose: "smart-import:normalize",
    maxOutputTokens: 12000,
  });
  return rawRows.map((raw, i) => {
    const model = completion.data.rows[i];
    const base = deterministic[i];
    if (!model) return { ...base, evidence: {} };
    const modelEntity = model.entityType as EntityType;
    const allowed = new Set(entityFields[modelEntity]);
    const fields: Record<string, unknown> = {};
    // A model may only retain a value that can be found in the source row.
    // The comparison ignores whitespace and glyph shaping so words that PDF
    // extraction split apart still count as present, while invented values
    // (letters or digits absent from the row) are still rejected.
    const source = compactForMatch(Object.values(raw).map(String).join(" "));
    for (const [key, value] of Object.entries(model.fields)) {
      const present = value == null || (Array.isArray(value)
        ? value.every((item) => source.includes(compactForMatch(item)))
        : source.includes(compactForMatch(value)));
      if (allowed.has(key) && present) fields[key] = value;
    }
    return {
      entityType: model.entityType,
      fields: Object.keys(fields).length ? fields : base.fields,
      evidence: model.evidence,
    };
  });
}

const REQUIRED_FIELDS: Record<EntityType, string[]> = {
  bank: ["slug", "nameAr", "nameEn"],
  card: ["slug", "bankId", "nameAr", "network", "tier"],
  company: ["slug", "nameAr", "nameEn", "category"],
  offer: ["companyId", "titleAr", "category", "discountType", "discountValueAr"],
  platform: ["slug", "nameAr", "nameEn"],
  product: ["platformId", "nameAr", "type"],
};

/** Arabic labels for the required keys, so the reviewer is told what to fill rather than "fields missing". */
const REQUIRED_FIELD_LABELS: Record<string, string> = {
  slug: "المعرّف (slug)",
  nameAr: "الاسم بالعربية",
  nameEn: "الاسم بالإنجليزية",
  network: "الشبكة",
  tier: "المستوى",
  category: "الفئة",
  bankId: "البنك",
  companyId: "الشركة",
  platformId: "منصة الاستثمار",
  titleAr: "عنوان العرض",
  discountType: "نوع الخصم",
  discountValueAr: "قيمة الخصم",
  type: "نوع المنتج",
};

function missingRequired(entity: EntityType, fields: Record<string, unknown>): string[] {
  return REQUIRED_FIELDS[entity].filter((key) => fields[key] === undefined || fields[key] === null || fields[key] === "");
}

function requiredFor(entity: EntityType, fields: Record<string, unknown>): boolean {
  return missingRequired(entity, fields).length === 0;
}

/** Names the parent record the file referred to, or lists the required fields still empty. */
export function incompleteRowMessage(
  entity: EntityType,
  fields: Record<string, unknown>,
  evidence: Record<string, unknown> = {},
): string {
  const relation = relationErrorMessage(entity, fields, evidence);
  if (relation) return relation;
  const missing = missingRequired(entity, fields);
  if (missing.length === 0) return "الحقول الإلزامية غير مكتملة";
  return `الحقول الإلزامية الناقصة: ${missing.map((key) => REQUIRED_FIELD_LABELS[key] ?? key).join("، ")}`;
}

const insertSchemas = {
  bank: insertBankSchema,
  card: insertCreditCardSchema,
  company: insertCompanySchema,
  offer: insertOfferSchema,
  platform: insertInvestmentPlatformSchema,
  product: insertInvestmentProductSchema,
} as const;

function databaseFields(entity: EntityType, input: Record<string, unknown>) {
  const normalizedInput = normalizeEntityFields(entity, input);
  const fields = Object.fromEntries(
    Object.entries(normalizedInput).filter(([key]) =>
      entityFields[entity].includes(key) && key !== "bankName" && key !== "companyName" &&
      key !== "cardNames" && key !== "cardIds" && key !== "platformName" && key !== "id",
    ),
  );
  const parsed = insertSchemas[entity].safeParse(fields);
  return parsed.success ? { fields: parsed.data as Record<string, unknown> } : {
    fields,
    error: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("، "),
  };
}

/** Column that receives a published import image; investment products carry no image. */
export function imageFieldFor(entity: EntityType): "imageUrl" | "logoUrl" | null {
  if (entity === "product") return null;
  return entity === "card" || entity === "offer" ? "imageUrl" : "logoUrl";
}

/** Evidence keys that remember which related record the file named but the catalog lacks. */
export const RELATION_EVIDENCE_KEYS = ["bankName", "companyName", "platformName", "unmatchedCardNames"] as const;

/**
 * A row cannot be imported without its parent record. Instead of the generic
 * "required fields missing" message, name the bank/company/platform the file
 * referred to so the reviewer knows whether to create it or pick another one.
 */
export function relationErrorMessage(
  entity: EntityType,
  fields: Record<string, unknown>,
  evidence: Record<string, unknown> = {},
): string | null {
  const quoted = (key: string) => {
    const value = evidence[key];
    return typeof value === "string" && value.trim() ? ` «${value.trim()}»` : "";
  };
  const missing = (key: string) => fields[key] === undefined || fields[key] === null || fields[key] === "";
  // Headings, table headers and page footers come out of PDFs as rows with
  // no usable values; blaming a missing bank for them would mislead the reviewer.
  if (Object.keys(fields).every(missing)) {
    return "لا توجد بيانات قابلة للاستيراد في هذا الصف (عنوان أو سطر توضيحي)؛ استبعده أو أدخل حقوله يدويًا";
  }
  if (entity === "card" && missing("bankId")) {
    return `البنك${quoted("bankName")} غير موجود في النظام؛ أضف البنك أولًا أو اختر البنك الصحيح من القائمة`;
  }
  if (entity === "offer" && missing("companyId")) {
    return `الشركة${quoted("companyName")} غير موجودة في النظام؛ أضف الشركة أولًا أو اختر الشركة الصحيحة من القائمة`;
  }
  if (entity === "product" && missing("platformId")) {
    return `منصة الاستثمار${quoted("platformName")} غير موجودة في النظام؛ أضف المنصة أولًا أو اختر المنصة الصحيحة من القائمة`;
  }
  return null;
}

function unmatchedCardsMessage(names: string[]): string {
  return `تعذر ربط البطاقات ${names.map((name) => `«${name}»`).join("، ")} بالعرض؛ أنشئ هذه البطاقات أولًا أو اختر البطاقات الصحيحة من القائمة`;
}

function displayField(entity: EntityType): string[] {
  return entity === "offer" ? ["titleAr"] : ["nameAr", "nameEn"];
}

export function naturalImportKey(entity: EntityType, fields: Record<string, unknown>): string | null {
  const name = normalize(fields[entity === "offer" ? "titleAr" : "nameAr"]);
  if (!name) return null;
  if (entity === "card") {
    const bank = fields.bankId != null
      ? `id:${String(fields.bankId)}`
      : `name:${normalize(fields.bankName)}`;
    return `${entity}:${bank}:${name}`;
  }
  if (entity === "offer") {
    const company = fields.companyId != null
      ? `id:${String(fields.companyId)}`
      : `name:${normalize(fields.companyName)}`;
    return `${entity}:${company}:${name}`;
  }
  if (entity === "product") {
    const platform = fields.platformId != null
      ? `id:${String(fields.platformId)}`
      : `name:${normalize(fields.platformName)}`;
    return `${entity}:${platform}:${name}`;
  }
  return `${entity}:${name}`;
}

async function findTarget(entity: EntityType, fields: Record<string, unknown>) {
  const table = entityTables[entity];
  const all = await db.select().from(table);
  const names = displayField(entity).map((field) => normalize(fields[field])).filter(Boolean);
  if (!names.length) return { target: null, ambiguous: false };
  let best: (typeof all)[number] | null = null;
  let score = 0;
  let matchingIds: number[] = [];
  let cardBankId: number | null = null;
  if (entity === "card" && fields.bankId !== undefined) {
    cardBankId = Number.isInteger(Number(fields.bankId)) ? Number(fields.bankId) : null;
    if (!cardBankId) return { target: null, ambiguous: false };
  } else if (entity === "card" && fields.bankName) {
    const banks = await db.select({ id: banksTable.id, nameAr: banksTable.nameAr }).from(banksTable);
    const bank = banks.find((candidate) => normalize(candidate.nameAr) === normalize(fields.bankName));
    cardBankId = bank?.id ?? null;
    if (!cardBankId) return { target: null, ambiguous: false };
  }
  let offerCompanyId: number | null = null;
  if (entity === "offer" && fields.companyId !== undefined) {
    offerCompanyId = Number.isInteger(Number(fields.companyId)) ? Number(fields.companyId) : null;
    if (!offerCompanyId) return { target: null, ambiguous: false };
  } else if (entity === "offer" && fields.companyName) {
    const companies = await db
      .select({ id: companiesTable.id, nameAr: companiesTable.nameAr, nameEn: companiesTable.nameEn })
      .from(companiesTable);
    const company = companies.find(
      (candidate) =>
        normalize(candidate.nameAr) === normalize(fields.companyName) ||
        normalize(candidate.nameEn) === normalize(fields.companyName),
    );
    offerCompanyId = company?.id ?? null;
    if (!offerCompanyId) return { target: null, ambiguous: false };
  }
  let productPlatformId: number | null = null;
  if (entity === "product" && fields.platformId !== undefined) {
    productPlatformId = Number.isInteger(Number(fields.platformId))
      ? Number(fields.platformId)
      : null;
    if (!productPlatformId) return { target: null, ambiguous: false };
  } else if (entity === "product" && fields.platformName) {
    const platforms = await db
      .select({
        id: investmentPlatformsTable.id,
        nameAr: investmentPlatformsTable.nameAr,
        nameEn: investmentPlatformsTable.nameEn,
        slug: investmentPlatformsTable.slug,
      })
      .from(investmentPlatformsTable);
    const platform = platforms.find(
      (candidate) =>
        normalize(candidate.nameAr) === normalize(fields.platformName) ||
        normalize(candidate.nameEn) === normalize(fields.platformName) ||
        normalize(candidate.slug) === normalize(fields.platformName),
    );
    productPlatformId = platform?.id ?? null;
    if (!productPlatformId) return { target: null, ambiguous: false };
  }
  const constrainedRows = all.filter((row) =>
    (entity !== "card" || cardBankId === (row as { bankId: number }).bankId) &&
    (entity !== "offer" || offerCompanyId === (row as { companyId: number }).companyId) &&
    (entity !== "product" || productPlatformId === (row as { platformId: number }).platformId),
  );
  const stableSlug = entity !== "offer" ? normalize(fields.slug) : "";
  if (stableSlug) {
    const slugMatches = constrainedRows.filter(
      (row) => normalize((row as Record<string, unknown>).slug) === stableSlug,
    );
    if (slugMatches.length === 1) return { target: slugMatches[0], ambiguous: false };
    if (slugMatches.length > 1) return { target: null, ambiguous: true };
  }
  for (const row of constrainedRows) {
    const rowNames = displayField(entity).map((field) => normalize((row as Record<string, unknown>)[field])).filter(Boolean);
    const current = Math.max(...names.flatMap((name) => rowNames.map((candidate) => {
      if (name === candidate) return 1;
    // Import matching is deliberately exact after Arabic canonicalisation.
    // Similarity and substring matches are unsafe for financial records.
      return 0;
    })), 0);
    if (current > score) {
      score = current;
      best = row;
      matchingIds = [(row as { id: number }).id];
    } else if (current === score && current === 1) {
      matchingIds.push((row as { id: number }).id);
    }
  }
  return {
    target: score >= 0.92 && matchingIds.length === 1 ? best : null,
    ambiguous: score >= 0.92 && matchingIds.length > 1,
  };
}

export function serializeJob(job: ImportJobRow, rows: ImportRow[] = []) {
  const result = job.resultJson && typeof job.resultJson === "object" ? job.resultJson : null;
  return {
    id: job.id,
    status: job.status,
    fileName: job.fileName,
    contentType: job.contentType,
    fileSize: job.fileSize,
    imageCount: job.imageCount,
    linkCount: job.linkCount,
    errorMessage: job.errorMessage,
    rowCount: rows.length,
    result: job.resultJson,
    ocr: result && "ocr" in result ? result.ocr : null,
    progress: job.progress,
    stage: job.stage,
    counts: { create: job.createCount, update: job.updateCount, noChange: job.noChangeCount, unresolved: job.unresolvedCount },
    ...(rows.length ? { rows } : {}),
  };
}

/**
 * The importer's proposal with the reviewer's saved edits layered on top. A
 * null override means "do not import this value": the key is dropped, so a
 * create falls back to the column default and an update keeps the stored value.
 */
export function effectiveImportFields(row: {
  proposedFields: Record<string, unknown>;
  overrideFields?: Record<string, unknown> | null;
}): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...row.proposedFields };
  for (const [key, value] of Object.entries(row.overrideFields ?? {})) {
    if (value === null) delete merged[key];
    else merged[key] = value;
  }
  return merged;
}

export async function reclassifyImportRows(jobId: number) {
  const rows = await db.select().from(importRowsTable).where(eq(importRowsTable.jobId, jobId));
  const counts = { create: 0, update: 0, no_change: 0, unresolved: 0 };
  const seenImportKeys = new Set<string>();
  const plannedCreates = new Set<string>();
  for (const row of rows) {
    if (!row.entityType) continue;
    const entity = row.entityType as EntityType;
      const sourceFields = effectiveImportFields(row);
      const evidence = row.evidence as Record<string, unknown>;
      const ocrFields = Array.isArray(evidence.__ocrFields)
        ? evidence.__ocrFields.filter((field): field is string => typeof field === "string")
        : [];
      const overrideFields = row.overrideFields ?? {};
      const ocrNeedsManualReview = evidence.__ocr === true &&
        ocrFields.some((field) => !Object.prototype.hasOwnProperty.call(overrideFields, field));
      const invalidOfferDate = entity === "offer" && hasInvalidOfferDate(sourceFields);
      const rawFields = normalizeEntityFields(entity, sourceFields);
    const validated = databaseFields(entity, rawFields);
    const targetId = row.overriddenEntityId ?? row.targetEntityId;
    let operation: ImportRow["operation"] = "unresolved";
    const hasStagedImage = row.imageUrls.some((url) => url.startsWith("/objects/imports/staged/"));
      let errorMessage = ocrNeedsManualReview
        ? OCR_REVIEW_MESSAGE
        : invalidOfferDate
      ? "تاريخ العرض غير صالح؛ استخدم YYYY-MM-DD أو تاريخًا واضحًا"
      : hasStagedImage && row.rawRow.fileName
        ? undefined
        : validated.error
          ? (missingRequired(entity, rawFields).length > 0
            ? incompleteRowMessage(entity, rawFields, row.evidence)
            : (relationErrorMessage(entity, rawFields, row.evidence) ?? validated.error))
          : undefined;
    let target: Record<string, unknown> | undefined;
      let relationshipNeedsUpdate = false;
      if (entity === "offer" && Array.isArray(rawFields.cardIds)) {
        const requestedIds = rawFields.cardIds.map(Number);
        if (requestedIds.some((id) => !Number.isInteger(id) || id < 1)) {
          errorMessage = "روابط البطاقات غير صحيحة";
        } else if (targetId) {
          const currentLinks = await db.select({ cardId: offerCardsTable.cardId })
            .from(offerCardsTable).where(eq(offerCardsTable.offerId, targetId));
          const currentIds = currentLinks.map((link) => link.cardId).sort((a, b) => a - b);
          const nextIds = [...new Set(requestedIds)].sort((a, b) => a - b);
          relationshipNeedsUpdate = JSON.stringify(currentIds) !== JSON.stringify(nextIds);
        }
      }
    const imageOnly = Boolean(row.rawRow.fileName) &&
      hasStagedImage;
      if (ocrNeedsManualReview) {
        operation = "unresolved";
      } else if (imageOnly && targetId) {
      const [found] = await db.select().from(entityTables[entity]).where(eq(entityTables[entity].id, targetId)).limit(1);
      target = found as Record<string, unknown> | undefined;
      if (!target) errorMessage = `السجل ${entity}:${targetId} غير موجود`;
      else if (!errorMessage) operation = "update";
    } else if (!errorMessage && requiredFor(entity, rawFields)) {
      if (targetId) {
        const [found] = await db.select().from(entityTables[entity]).where(eq(entityTables[entity].id, targetId)).limit(1);
        target = found as Record<string, unknown> | undefined;
        if (!target) errorMessage = `السجل ${entity}:${targetId} غير موجود`;
        else {
          const imageNeedsUpdate = imageFieldFor(entity) !== null
            && row.imageUrls.some((url) => url.startsWith("/objects/imports/staged/"));
          operation = relationshipNeedsUpdate || imageNeedsUpdate || Object.entries(validated.fields).some(([key, value]) =>
            JSON.stringify(target?.[key]) !== JSON.stringify(value),
          ) ? "update" : "no_change";
        }
      } else {
        operation = "create";
        const identity = plannedIdentity(entity, validated.fields);
        if (row.included && identity && plannedCreates.has(identity)) {
          operation = "unresolved";
          errorMessage = "السجل مكرر داخل الملف نفسه";
        } else if (row.included && identity) {
          plannedCreates.add(identity);
        }
      }
    } else if (!errorMessage) {
      errorMessage = imageOnly
        ? "صورة مستخرجة بلا سجل؛ اربطها بسجل موجود أو بصف آخر في المعاينة أو استبعدها"
        : incompleteRowMessage(entity, rawFields, row.evidence);
    }
    const importKey = naturalImportKey(entity, rawFields);
    if (row.included && importKey && seenImportKeys.has(importKey)) {
      operation = "unresolved";
      errorMessage = "تكرر هذا المنتج داخل الملف نفسه؛ راجع الصفوف قبل التنفيذ.";
    } else if (row.included && importKey && operation !== "unresolved") {
      seenImportKeys.add(importKey);
    }
    if (!row.included) {
      await db.update(importRowsTable).set({ operation, errorMessage: errorMessage ?? null, updatedAt: new Date() })
        .where(eq(importRowsTable.id, row.id));
      continue;
    }
    counts[operation]++;
    await db.update(importRowsTable).set({ operation, errorMessage: errorMessage ?? null, updatedAt: new Date() })
      .where(eq(importRowsTable.id, row.id));
  }
  // Only a job still under review may be re-marked ready; a job that was
  // executed (or failed) in the meantime must not become executable again.
  await db.update(importJobsTable).set({
    status: "ready",
    createCount: counts.create,
    updateCount: counts.update,
    noChangeCount: counts.no_change,
    unresolvedCount: counts.unresolved,
    updatedAt: new Date(),
  }).where(and(eq(importJobsTable.id, jobId), inArray(importJobsTable.status, ["preview", "ready"])));
}

export async function analyzeImport(job: ImportJobRow): Promise<ImportJobRow> {
  await db.update(importJobsTable).set({ status: "analyzing", stage: "reading", progress: 5, errorMessage: null, updatedAt: new Date() }).where(eq(importJobsTable.id, job.id));
  const stagedImages: string[] = [];
  try {
    const object = await storage.getObjectEntityFile(job.objectPath);
    const [metadata] = await object.getMetadata();
    if (metadata.size != null && Number(metadata.size) > MAX_IMPORT_BYTES) {
      throw new Error("حجم الملف يتجاوز 50 ميغابايت");
    }
    const [data] = await object.download();
    if (
      data.byteLength > MAX_IMPORT_BYTES ||
      data.byteLength !== job.fileSize ||
      (metadata.size != null && Number(metadata.size) !== job.fileSize)
    ) {
      throw new Error("حجم أو نوع الملف المرفوع لا يطابق البيانات المعلنة");
    }
    const hash = createHash("sha256").update(data).digest("hex");
    const duplicate = await db.select({ id: importJobsTable.id, status: importJobsTable.status }).from(importJobsTable)
      .where(eq(importJobsTable.contentHash, hash));
    const activeDuplicate = duplicate.find((row) =>
      row.id !== job.id && row.status !== "failed" && row.status !== "error",
    );
    if (activeDuplicate) throw new Error("هذا الملف مستورد مسبقاً");
    if (duplicate.some((row) => row.id !== job.id && (row.status === "failed" || row.status === "error"))) {
      await db.update(importJobsTable).set({ contentHash: null, updatedAt: new Date() })
        .where(and(
          eq(importJobsTable.contentHash, hash),
          or(eq(importJobsTable.status, "failed"), eq(importJobsTable.status, "error")),
        ));
    }
    await db.update(importJobsTable).set({ status: "analyzing", stage: "parsing", progress: 25, contentHash: hash, updatedAt: new Date() }).where(eq(importJobsTable.id, job.id));
    const parsed = await parseOne(data, job.fileName, job.contentType);
    const sourceExtension = path.extname(job.fileName).toLowerCase();
    if (sourceExtension === ".pdf") {
      // Presentation-form Arabic folds back to real letters for matching and
      // review; embedded artwork is staged privately so the admin can attach
      // it to the right record before anything is published.
      parsed.text = cleanPdfText(parsed.text);
      parsed.rows = parsed.rows.map((row) =>
        Object.fromEntries(Object.entries(row).map(([key, value]) =>
          [key, typeof value === "string" ? cleanPdfText(value) : value],
        )),
      );
      if (parsed.images.length === 0 && parsed.ocr?.status === "not_needed") {
        await db.update(importJobsTable).set({ stage: "images", progress: 35, updatedAt: new Date() })
          .where(eq(importJobsTable.id, job.id));
        parsed.images.push(...await extractPdfImages(data));
      }
    }
    const previousRows = await db.select({ imageUrls: importRowsTable.imageUrls })
      .from(importRowsTable).where(eq(importRowsTable.jobId, job.id));
    await Promise.all(previousRows.flatMap((row) =>
      row.imageUrls.filter((url) => url.startsWith("/objects/imports/staged/"))
        .map((url) => storage.deletePrivateObject(url).catch(() => undefined)),
    ));
    const persistedImages: Array<{ name: string; url: string }> = [];
    for (const image of parsed.images) {
      const privateUrl = await storage.savePrivateImportImage(image.data, image.extension, image.contentType);
      stagedImages.push(privateUrl);
      persistedImages.push({
        name: path.basename(image.name, path.extname(image.name)),
        url: privateUrl,
      });
    }
    let normalized: Array<{ entityType: EntityType | null; fields: Record<string, unknown>; evidence: Record<string, string> }>;
    if (parsed.text) {
      try {
        normalized = await normalizedRows(parsed.rows, parsed.text, job.instructions, job.entityType);
      } catch {
        // LLMs are a normalization aid only. A provider outage must not turn
        // raw evidence into guessed data or lose an otherwise parseable table.
        normalized = parsed.rows.map((raw) => ({
          ...deterministicRow(raw),
          evidence: {},
        }));
      }
    } else {
      normalized = parsed.rows.map((raw) => ({ ...deterministicRow(raw), evidence: {} }));
    }
    if ((sourceExtension === ".zip" || sourceExtension === ".pdf") && parsed.images.length) {
      const imageRows = parsed.images.filter((image) => {
        const stem = normalize(path.basename(image.name, path.extname(image.name)));
        return !parsed.rows.some((row) =>
          Object.entries(row).some(([key, value]) => {
            const alias = aliases[keyOf(key)] ?? key;
            const isDisplayKey = job.entityType === "offer"
              ? alias === "titleAr"
              : alias === "nameAr" || alias === "nameEn";
            return isDisplayKey && normalize(value) === stem;
          }),
        );
      }).map((image) => ({
          fileName: path.basename(image.name),
          contentType: image.contentType,
        }));
      parsed.rows.push(...imageRows);
      normalized.push(...imageRows.map(() => ({
        entityType: null,
        fields: {},
        evidence: {},
      })));
    }
    if (!parsed.rows.length) {
      throw new Error("لم يتم العثور على صفوف أو صور قابلة للمعاينة في الملف");
    }
    await db.delete(importRowsTable).where(eq(importRowsTable.jobId, job.id));
    const rows: Array<typeof importRowsTable.$inferInsert> = [];
    let counts = { create: 0, update: 0, no_change: 0, unresolved: 0 };
    const seenImportKeys = new Set<string>();
    const plannedCreates = new Set<string>();
    let links = 0;
    for (let i = 0; i < normalized.length; i++) {
      const item = normalized[i];
      const fields = { ...item.fields };
      let entity = item.entityType === job.entityType ? item.entityType : null;
      const ocrRow = parsed.rows[i]?.ocr === true;
      const ocrMarker = parsed.rows[i]?.ocrMarker === true;
      if ((ocrRow || ocrMarker) && !entity) entity = job.entityType;
      const fileNameValue = String(parsed.rows[i]?.fileName ?? "");
      const imageOnly = !ocrMarker && !ocrRow && !entity && parsed.images.length > 0 && fileNameValue.length > 0;
      if (imageOnly) {
        entity = job.entityType;
        fields[job.entityType === "offer" ? "titleAr" : "nameAr"] =
          path.basename(fileNameValue, path.extname(fileNameValue));
      }
      const matchingFields = { ...fields };
      let cardLinkResolutionFailed = false;
      // Names the file used for related records that the catalog does not
      // contain. Kept as evidence so the reviewer sees exactly what was
      // referenced when they pick or create the right parent record.
      const relationEvidence: Record<string, string | string[]> = {};
      if (entity === "card" && fields.bankName && fields.bankId === undefined) {
        const bankRows = await db
          .select({ id: banksTable.id, nameAr: banksTable.nameAr })
          .from(banksTable);
        const exactBank = bankRows.find(
          (bank) => normalize(bank.nameAr) === normalize(fields.bankName),
        );
        if (exactBank) fields.bankId = exactBank.id;
        else relationEvidence.bankName = String(fields.bankName);
      }
      if (entity === "offer" && fields.companyName && fields.companyId === undefined) {
        const companies = await db
          .select({ id: companiesTable.id, nameAr: companiesTable.nameAr, nameEn: companiesTable.nameEn })
          .from(companiesTable);
        const exactCompany = companies.find(
          (company) =>
            normalize(company.nameAr) === normalize(fields.companyName) ||
            normalize(company.nameEn) === normalize(fields.companyName),
        );
        if (exactCompany) fields.companyId = exactCompany.id;
        else relationEvidence.companyName = String(fields.companyName);
      }
      if (entity === "product" && fields.platformName && fields.platformId === undefined) {
        const platforms = await db
          .select({ id: investmentPlatformsTable.id, nameAr: investmentPlatformsTable.nameAr, nameEn: investmentPlatformsTable.nameEn })
          .from(investmentPlatformsTable);
        const exactPlatform = platforms.find(
          (platform) =>
            normalize(platform.nameAr) === normalize(fields.platformName) ||
            normalize(platform.nameEn) === normalize(fields.platformName),
        );
        if (exactPlatform) fields.platformId = exactPlatform.id;
        else relationEvidence.platformName = String(fields.platformName);
      }
      let unmatchedCardNames: string[] = [];
      if (entity === "offer" && Array.isArray(fields.cardNames)) {
        const cards = await db
          .select({ id: creditCardsTable.id, nameAr: creditCardsTable.nameAr, nameEn: creditCardsTable.nameEn })
          .from(creditCardsTable);
        const names = fields.cardNames.map(String).filter(Boolean);
        const resolved = names.map((name) =>
          cards.find(
            (card) =>
              normalize(card.nameAr) === normalize(name) ||
              normalize(card.nameEn) === normalize(name),
          ),
        );
        unmatchedCardNames = names.filter((_, index) => !resolved[index]);
        cardLinkResolutionFailed = unmatchedCardNames.length > 0;
        if (!cardLinkResolutionFailed) fields.cardIds = resolved.map((card) => card!.id);
        else relationEvidence.unmatchedCardNames = unmatchedCardNames;
      }
      // bankName is matching evidence, never a database column.
      delete fields.bankName;
      delete fields.companyName;
      delete fields.cardNames;
      delete fields.platformName;
      const invalidOfferDate = entity === "offer" && hasInvalidOfferDate(fields);
      const normalizedFields = entity ? normalizeEntityFields(entity, fields) : fields;
      const match = entity ? await findTarget(entity, matchingFields) : { target: null, ambiguous: false };
      const target = match.target;
      const displayName = entity === "offer" ? normalizedFields.titleAr : normalizedFields.nameAr;
      const matchedImage = displayName
        ? persistedImages.find((image) => normalize(image.name) === normalize(displayName))
        : undefined;
      const imageNeedsUpdate = Boolean(matchedImage && target && entity && imageFieldFor(entity) &&
        (target as Record<string, unknown>).imageUrl !== matchedImage.url);
      const importKey = entity ? naturalImportKey(entity, fields) : null;
      const duplicateInFile = Boolean(importKey && seenImportKeys.has(importKey) && !imageOnly);
      let operation: ImportRow["operation"] = ocrRow || ocrMarker || !entity || match.ambiguous || cardLinkResolutionFailed ||
          invalidOfferDate || duplicateInFile ||
          (imageOnly && target && matchedImage ? false : !requiredFor(entity, normalizedFields))
        ? "unresolved"
        : target
          ? imageNeedsUpdate || Object.entries(normalizedFields).some(([k, v]) => k !== "id" && v !== undefined && JSON.stringify((target as Record<string, unknown>)[k]) !== JSON.stringify(v)) ? "update" : "no_change"
          : "create";
      let errorMessage: string | null = ocrMarker
        ? parsed.ocr?.message ?? OCR_UNAVAILABLE_MESSAGE
        : ocrRow
          ? OCR_REVIEW_MESSAGE
          : duplicateInFile
            ? "تكرر هذا السجل داخل الملف نفسه؛ راجع الصفوف قبل التنفيذ."
            : null;
      if (operation === "create") {
        const identity = entity ? plannedIdentity(entity, normalizedFields) : null;
        if (identity && plannedCreates.has(identity)) {
          operation = "unresolved";
          errorMessage = "السجل مكرر داخل الملف نفسه";
        } else if (identity) {
          plannedCreates.add(identity);
        }
      }
      if (operation === "unresolved" && !errorMessage) {
        errorMessage = invalidOfferDate
          ? "تاريخ العرض غير صالح؛ استخدم YYYY-MM-DD أو تاريخًا واضحًا"
          : match.ambiguous
            ? "توجد مطابقة غير محسومة لهذا السجل"
            : cardLinkResolutionFailed
              ? unmatchedCardsMessage(unmatchedCardNames)
              : !entity
                ? "تعذر تحديد نوع السجل"
                : imageOnly
                  ? "صورة مستخرجة بلا سجل؛ اربطها بسجل موجود أو بصف آخر في المعاينة أو استبعدها"
                  : incompleteRowMessage(entity, normalizedFields, relationEvidence);
      }
      if (importKey && operation !== "unresolved") seenImportKeys.add(importKey);
      counts[operation]++;
      const rawText = Object.values(parsed.rows[i] ?? {}).map(String).join(" ");
      links += (rawText.match(/https?:\/\/[^\s"'<>]+/g) ?? []).length;
      rows.push({
        jobId: job.id,
        rowNumber: i + 1,
        entityType: entity,
        operation,
        included: operation !== "unresolved",
        rawRow: parsed.rows[i] ?? {},
        evidence: {
          ...item.evidence,
          ...relationEvidence,
          ...(ocrRow || ocrMarker
            ? { __ocr: true, __ocrFields: Object.keys(normalizedFields) }
            : {}),
        },
        proposedFields: normalizedFields,
        targetEntityId: target ? Number((target as { id: number }).id) : null,
        imageUrls: matchedImage ? [matchedImage.url] : [],
        errorMessage,
      });
    }
    if (!rows.length) {
      throw new Error("لم يتم العثور على سجلات قابلة للاستيراد في الملف");
    }
    await db.insert(importRowsTable).values(rows);
    const [updated] = await db.update(importJobsTable).set({
      status: "preview",
      stage: "preview",
      progress: 100,
      imageCount: parsed.images.length,
      linkCount: links,
      createCount: counts.create,
      updateCount: counts.update,
      noChangeCount: counts.no_change,
      unresolvedCount: counts.unresolved,
      extractedText: parsed.text.slice(0, 2_000_000),
      resultJson: parsed.ocr ? { ocr: parsed.ocr } : null,
      finishedAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(importJobsTable.id, job.id)).returning();
    if (!updated) throw new Error("تعذر حفظ نتيجة التحليل");
    return updated;
  } catch (error) {
    await Promise.all(stagedImages.map((image) => storage.deletePrivateObject(image).catch(() => undefined)));
    const message = error instanceof Error ? error.message : String(error);
    const [failed] = await db.update(importJobsTable).set({
      status: "failed",
      stage: "error",
      errorMessage: message.slice(0, 1000),
      contentHash: null,
      updatedAt: new Date(),
    }).where(eq(importJobsTable.id, job.id)).returning();
    throw Object.assign(new Error(message), { job: failed });
  }
}

async function calculateCardScoreSummary() {
  const cards = await db
    .select()
    .from(creditCardsTable)
    .where(isNull(creditCardsTable.archivedAt));

  return DEFAULT_COMPARISON_RULES
    .filter((rule) => rule.target === "card")
    .map((rule) => {
      const ranked = cards
        .map((card) => scoreCard(card, rule.key, rule.weights))
        .filter((item): item is NonNullable<typeof item> => Boolean(item))
        .sort((a, b) => b.score - a.score);
      return {
        key: rule.key,
        nameAr: rule.nameAr,
        top: ranked.slice(0, 10).map(({ id, nameAr, score }) => ({
          id,
          nameAr,
          score,
        })),
      };
    });
}

export async function executeImport(jobId: number, userId: number): Promise<ImportJobRow> {
  const publishedImages: string[] = [];
  const stagedImages: string[] = [];
  try {
    const result = await db.transaction(async (tx) => {
    const locked = await tx.execute(sql`SELECT id FROM import_jobs WHERE id = ${jobId} FOR UPDATE`);
    if (!locked.rows.length) throw new Error("مهمة الاستيراد غير موجودة");
    const [job] = await tx.select().from(importJobsTable).where(eq(importJobsTable.id, jobId));
    if (!job) throw new Error("مهمة الاستيراد غير موجودة");
    if (job.status === "completed") return job;
    if (job.status !== "preview" && job.status !== "ready") throw new Error("لا يمكن تنفيذ المهمة قبل اعتماد المعاينة");
    await tx.update(importJobsTable).set({ status: "executing", stage: "executing", progress: 5, startedAt: new Date(), updatedAt: new Date() }).where(eq(importJobsTable.id, jobId));
    const rows = await tx.select().from(importRowsTable)
      .where(eq(importRowsTable.jobId, jobId))
      .for("update");
    stagedImages.push(...rows.flatMap((row) =>
      row.imageUrls.filter((url) => url.startsWith("/objects/imports/staged/")),
    ));
    if (rows.some((row) => row.included && (row.operation === "unresolved" || !row.entityType))) {
      throw new Error("لا يمكن تنفيذ الاستيراد مع وجود صفوف مشمولة غير محسومة. استبعدها أو أكمل مطابقتها أولاً.");
    }
    const resultLinks: Array<typeof importResultLinksTable.$inferInsert> = [];
    const counts = { create: 0, update: 0, no_change: 0, unresolved: 0 };
    for (const row of rows) {
      if (!row.included) continue;
      if (row.operation === "unresolved" || !row.entityType) {
        counts.unresolved++;
        continue;
      }
      if (row.operation === "no_change") {
        counts.no_change++;
        continue;
      }
      const entity = row.entityType as EntityType;
      const table = entityTables[entity];
      const rawFields = effectiveImportFields(row);
      const overrideFields = (row.overrideFields ?? {}) as Record<string, unknown>;
      const stagedImage = row.imageUrls.find((url) => url.startsWith("/objects/imports/staged/"));
      const imageOnly = Boolean(row.rawRow.fileName && stagedImage);
      const executionFields = { ...rawFields };
      const displayField = entity === "offer" ? "titleAr" : "nameAr";
      if (imageOnly && !(displayField in overrideFields)) {
        delete executionFields[displayField];
      }
      if (entity === "offer" && row.errorMessage?.startsWith("تاريخ العرض غير صالح")) {
        throw new Error(`الصف ${row.rowNumber}: ${row.errorMessage}`);
      }
      const normalizedExecutionFields = normalizeEntityFields(entity, executionFields);
      const cardIds = Array.isArray(normalizedExecutionFields.cardIds)
        ? normalizedExecutionFields.cardIds.filter((id): id is number => Number.isInteger(id) && id > 0)
        : undefined;
      let targetId = row.overriddenEntityId ?? row.targetEntityId;
      if (!targetId && row.operation === "create" && entity === "card") {
        const bankId = Number(executionFields.bankId);
        const nameAr = normalize(executionFields.nameAr);
        if (Number.isInteger(bankId) && bankId > 0 && nameAr) {
          const sameBankCards = await tx
            .select({ id: creditCardsTable.id, nameAr: creditCardsTable.nameAr })
            .from(creditCardsTable)
            .where(eq(creditCardsTable.bankId, bankId));
          const duplicate = sameBankCards.find((card) => normalize(card.nameAr) === nameAr);
          if (duplicate) targetId = duplicate.id;
        }
      }
      let entityId = targetId;
      let finalFields: Record<string, unknown> = {};
      if (row.operation === "create" && !targetId) {
        const validated = databaseFields(entity, normalizedExecutionFields);
        if (validated.error) throw new Error(`الصف ${row.rowNumber}: ${validated.error}`);
        finalFields = validated.fields;
        const imageField = imageFieldFor(entity);
        if (stagedImage && imageField && finalFields[imageField] === undefined) {
          finalFields[imageField] = await storage.promotePrivateImportImage(stagedImage);
          publishedImages.push(finalFields[imageField] as string);
        }
        const [created] = await tx.insert(table).values(finalFields as never).returning({ id: table.id });
        entityId = created?.id ?? null;
        counts.create++;
        if (entityId) {
          const createdId = entityId;
          await tx.insert(fieldHistoryTable).values(
            Object.entries(finalFields).map(([field, value]) => ({
              entityType: entity as "bank" | "card" | "company" | "offer" | "platform" | "product",
              entityId: createdId,
              field,
              labelAr: fieldLabel(entity, field),
              oldValue: null,
              newValue: value,
              sourceNameAr: "المستورد المالي الذكي",
              changedByUserId: userId,
            })),
          );
        }
      } else if (targetId) {
        const [current] = await tx.select().from(table).where(eq(table.id, targetId)).limit(1);
        if (!current) throw new Error(`السجل ${entity}:${targetId} غير موجود`);
        const validated = insertSchemas[entity].partial().safeParse(
          Object.fromEntries(Object.entries(normalizedExecutionFields).filter(([key]) =>
            entityFields[entity].includes(key) && key !== "bankName" && key !== "companyName" &&
            key !== "cardNames" && key !== "cardIds" && key !== "platformName" && key !== "id",
          )),
        );
        if (!validated.success) {
          throw new Error(`الصف ${row.rowNumber}: ${validated.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("، ")}`);
        }
        finalFields = validated.data as Record<string, unknown>;
        const imageField = imageFieldFor(entity);
        if (stagedImage && imageField && finalFields[imageField] === undefined) {
          finalFields[imageField] = await storage.promotePrivateImportImage(stagedImage);
          publishedImages.push(finalFields[imageField] as string);
        }
        await tx.update(table).set({ ...finalFields, updatedAt: new Date() } as never).where(eq(table.id, targetId));
        counts.update++;
        for (const [field, value] of Object.entries(finalFields)) {
          if (JSON.stringify((current as Record<string, unknown>)[field]) === JSON.stringify(value)) continue;
          await tx.insert(importFieldHistoryTable).values({
            jobId, rowId: row.id, entityType: entity, entityId: targetId,
            field, oldValue: (current as Record<string, unknown>)[field] ?? null, newValue: value,
            evidence: String((row.evidence as Record<string, unknown>)[field] ?? ""), changedBy: userId,
          });
          await tx.insert(fieldHistoryTable).values({
            entityType: entity,
            entityId: targetId,
            field,
            labelAr: fieldLabel(entity, field),
            oldValue: (current as Record<string, unknown>)[field] ?? null,
            newValue: value,
            sourceNameAr: "المستورد المالي الذكي",
            changedByUserId: userId,
          });
        }
      }
      if (!entityId) throw new Error(`تعذر إنشاء ${entity}`);
      resultLinks.push({
        jobId,
        rowId: row.id,
        kind: "entity",
        url: `/admin/records/${entity}/${entityId}`,
        entityType: entity,
        entityId,
      });
      const links = String(finalFields.sourceUrl ?? "").match(/https?:\/\/[^\s]+/g) ?? [];
      for (const url of links) resultLinks.push({ jobId, rowId: row.id, kind: "source", url, entityType: entity, entityId });
      if (entity === "offer" && cardIds) {
        const cards = await tx
          .select({ id: creditCardsTable.id })
          .from(creditCardsTable)
          .where(inArray(creditCardsTable.id, cardIds));
        if (cards.length !== new Set(cardIds).size) {
          throw new Error("يتضمن العرض بطاقة غير موجودة");
        }
        await tx.delete(offerCardsTable).where(eq(offerCardsTable.offerId, entityId as number));
        if (cardIds.length) {
          await tx.insert(offerCardsTable)
            .values([...new Set(cardIds)].map((cardId) => ({ offerId: entityId as number, cardId })))
            .onConflictDoNothing();
        }
      }
    }
    if (resultLinks.length) await tx.insert(importResultLinksTable).values(resultLinks);
    const [finished] = await tx.update(importJobsTable).set({
      status: "completed",
      stage: "completed",
      progress: 100,
      createCount: counts.create,
      updateCount: counts.update,
      noChangeCount: counts.no_change,
      unresolvedCount: counts.unresolved,
      resultJson: { links: resultLinks.length, counts },
      finishedAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(importJobsTable.id, jobId)).returning();
    if (!finished) throw new Error("تعذر حفظ نتيجة الاستيراد");
    return finished;
    });
    await Promise.all(stagedImages.map((image) => storage.deletePrivateObject(image).catch(() => undefined)));
    const scoreSummary = await calculateCardScoreSummary();
    const [scoredResult] = await db
      .update(importJobsTable)
      .set({
        resultJson: {
          ...((result.resultJson ?? {}) as Record<string, unknown>),
          scoreSummary,
        },
        updatedAt: new Date(),
      })
      .where(eq(importJobsTable.id, result.id))
      .returning();
    return scoredResult ?? result;
  } catch (error) {
    await Promise.all(publishedImages.map((image) => storage.deletePublicContentImage(image).catch(() => undefined)));
    await Promise.all(stagedImages.map((image) => storage.deletePrivateObject(image).catch(() => undefined)));
    await db.update(importJobsTable).set({
      status: "failed",
      errorMessage: error instanceof Error ? error.message.slice(0, 1000) : "فشل تنفيذ الاستيراد",
      contentHash: null,
      updatedAt: new Date(),
    }).where(eq(importJobsTable.id, jobId));
    throw error;
  }
}

type PdfMatrix = {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  translate: (x: number, y: number) => PdfMatrix;
  scale: (x: number, y?: number) => PdfMatrix;
  multiply: (other: PdfMatrix) => PdfMatrix;
};

function pdfParseError(error: unknown): Error {
  const cause = error instanceof Error ? error : new Error(String(error));
  const message = /password|encrypted|كلمة مرور/i.test(cause.message)
    ? "ملف PDF محمي بكلمة مرور ولا يمكن استخراج النص منه. أعد رفع نسخة غير محمية ثم أعد المحاولة."
    : PDF_PARSE_ERROR_MESSAGE;
  return Object.assign(new Error(message), { cause });
}

function ensurePdfTextRuntime() {
  const globals = globalThis as PdfRuntimeGlobals;
  if (globals.DOMMatrix) return;

  // PDF.js constructs DOMMatrix during module initialization even when the
  // caller only requests text. Install this tiny 2D implementation lazily so
  // API startup remains independent of browser/canvas globals.
  class ServerDOMMatrix implements PdfMatrix {
    a = 1;
    b = 0;
    c = 0;
    d = 1;
    e = 0;
    f = 0;

    constructor(init?: number[] | Partial<PdfMatrix>) {
      if (Array.isArray(init)) {
        [this.a, this.b, this.c, this.d, this.e, this.f] = init;
      } else if (init) {
        this.a = init.a ?? this.a;
        this.b = init.b ?? this.b;
        this.c = init.c ?? this.c;
        this.d = init.d ?? this.d;
        this.e = init.e ?? this.e;
        this.f = init.f ?? this.f;
      }
    }

    translate(x: number, y: number) {
      this.e += this.a * x + this.c * y;
      this.f += this.b * x + this.d * y;
      return this;
    }

    scale(x: number, y = x) {
      this.a *= x;
      this.b *= x;
      this.c *= y;
      this.d *= y;
      return this;
    }

    multiply(other: PdfMatrix) {
      return new ServerDOMMatrix([
        this.a * other.a + this.c * other.b,
        this.b * other.a + this.d * other.b,
        this.a * other.c + this.c * other.d,
        this.b * other.c + this.d * other.d,
        this.a * other.e + this.c * other.f + this.e,
        this.b * other.e + this.d * other.f + this.f,
      ]);
    }
  }

  globals.DOMMatrix = ServerDOMMatrix;
}

type PdfRuntimeGlobals = typeof globalThis & {
  DOMMatrix?: new (init?: number[] | Partial<PdfMatrix>) => PdfMatrix;
};
