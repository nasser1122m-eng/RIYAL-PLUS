/**
 * LLM extraction with evidence checks.
 *
 * The model is only allowed to *read* a fetched page and report values with
 * a verbatim quote. Before anything becomes a proposal we check, in code,
 * that the quote really exists in the page and that every number in the
 * proposed value appears in that quote. Anything that fails is dropped — the
 * model never gets the benefit of the doubt on a financial figure.
 */
import { z } from "zod";
import type { EntityType } from "@workspace/db";
import {
  UpdateBankBody,
  UpdateCardBody,
  UpdateCompanyBody,
  UpdateOfferBody,
  UpdatePlatformBody,
  UpdateInvestmentProductBody,
} from "@workspace/api-zod";
import { extractNumbers, normalizeDigits, structuredCompletion } from "../llm";
import { ENTITY_LABELS, RESEARCHABLE_FIELDS, fieldLabel } from "../registry";

const UPDATE_SCHEMAS: Record<EntityType, z.ZodObject<z.ZodRawShape>> = {
  bank: UpdateBankBody as unknown as z.ZodObject<z.ZodRawShape>,
  card: UpdateCardBody as unknown as z.ZodObject<z.ZodRawShape>,
  company: UpdateCompanyBody as unknown as z.ZodObject<z.ZodRawShape>,
  offer: UpdateOfferBody as unknown as z.ZodObject<z.ZodRawShape>,
  platform: UpdatePlatformBody as unknown as z.ZodObject<z.ZodRawShape>,
  product: UpdateInvestmentProductBody as unknown as z.ZodObject<z.ZodRawShape>,
};

interface FieldSpec {
  field: string;
  labelAr: string;
  type: string;
}

function unwrap(schema: z.ZodTypeAny): z.ZodTypeAny {
  let s = schema;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const def = s._def as { typeName?: string; innerType?: z.ZodTypeAny; schema?: z.ZodTypeAny };
    if (def.typeName === "ZodOptional" || def.typeName === "ZodNullable" || def.typeName === "ZodDefault") {
      s = def.innerType!;
    } else if (def.typeName === "ZodEffects") {
      s = def.schema!;
    } else return s;
  }
}

function describeType(schema: z.ZodTypeAny): string {
  const inner = unwrap(schema);
  const def = inner._def as { typeName?: string; values?: string[]; type?: z.ZodTypeAny; coerce?: boolean };
  switch (def.typeName) {
    case "ZodNumber":
      return "number";
    case "ZodBoolean":
      return "boolean";
    case "ZodString":
      return "string";
    case "ZodDate":
      return "date (YYYY-MM-DD)";
    case "ZodEnum":
      return `enum: ${(def.values ?? []).join(" | ")}`;
    case "ZodArray": {
      const item = def.type ? describeType(def.type) : "string";
      return `array of ${item}`;
    }
    default:
      return "string";
  }
}

/** Researchable fields of an entity with their expected JSON type, derived from the API schema. */
export function fieldSpecs(entityType: EntityType): FieldSpec[] {
  const shape = UPDATE_SCHEMAS[entityType].shape;
  return RESEARCHABLE_FIELDS[entityType]
    .filter((f) => f in shape)
    .map((f) => ({ field: f, labelAr: fieldLabel(entityType, f), type: describeType(shape[f] as z.ZodTypeAny) }));
}

/** Validate one proposed field value against the API schema; returns the coerced value or undefined. */
export function coerceField(entityType: EntityType, field: string, value: unknown): unknown {
  const shape = UPDATE_SCHEMAS[entityType].shape;
  const schema = shape[field] as z.ZodTypeAny | undefined;
  if (!schema) return undefined;
  const parsed = schema.safeParse(value);
  if (!parsed.success) return undefined;
  return parsed.data;
}

// ------------------------------------------------------------------ evidence

const squash = (s: string): string =>
  normalizeDigits(s)
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "") // tashkeel + tatweel
    .replace(/[إأآا]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** True when `quote` appears in `text` (whitespace/diacritics/digit-form insensitive). */
export function quoteExistsIn(quote: string, text: string): boolean {
  const q = squash(quote);
  if (q.length < 4) return false;
  return squash(text).includes(q);
}

/** True when every number in `value` also appears in `quote`. */
export function numbersSupported(value: unknown, quote: string): boolean {
  const inQuote = extractNumbers(quote);
  const needed = new Set<string>();
  const walk = (v: unknown): void => {
    if (typeof v === "number") needed.add(String(v));
    else if (typeof v === "string") for (const n of extractNumbers(v)) needed.add(n);
    else if (Array.isArray(v)) v.forEach(walk);
  };
  walk(value);
  for (const n of needed) {
    if (inQuote.has(n)) continue;
    // 2.5% written as 2,5 or "2.50" — compare numerically as a fallback.
    const num = Number(n);
    if ([...inQuote].some((q) => Math.abs(Number(q) - num) < 1e-9)) continue;
    return false;
  }
  return true;
}

// ------------------------------------------------------------------ extraction

const ExtractedField = z.object({
  field: z.string(),
  value: z.unknown(),
  evidenceQuote: z.string().min(1),
  confidence: z.number().min(0).max(1),
});

const ExtractionOutput = z.object({
  pageMatchesEntity: z.boolean(),
  entityMentioned: z.boolean().optional(),
  fields: z.array(ExtractedField).optional(),
  notesAr: z.string().optional(),
  possiblyDiscontinued: z.boolean().optional(),
});

export interface ExtractedValue {
  field: string;
  labelAr: string;
  value: unknown;
  evidenceQuote: string;
  confidence: number;
}

export interface ExtractionResult {
  pageMatchesEntity: boolean;
  possiblyDiscontinued: boolean;
  accepted: ExtractedValue[];
  rejected: { field: string; reason: string }[];
  notesAr: string;
  model: string;
}

export interface ExtractFieldsInput {
  entityType: EntityType;
  entityNameAr: string;
  entityNameEn?: string | null;
  /** Current values of researchable fields (for context; the model reports what the page says regardless). */
  current: Record<string, unknown>;
  pageText: string;
  pageUrl: string;
  model?: string;
}

/**
 * Read a source page and extract researchable fields with evidence. Only
 * values whose quote is really on the page (and covers every number) are
 * returned in `accepted`.
 */
export async function extractFields(input: ExtractFieldsInput): Promise<ExtractionResult> {
  const specs = fieldSpecs(input.entityType);
  const fieldList = specs.map((s) => `- ${s.field} (${s.labelAr}) — ${s.type}`).join("\n");
  const label = ENTITY_LABELS[input.entityType];

  const system = `أنت محلل بيانات مالية سعودي دقيق يعمل لموقع مقارنة. مهمتك قراءة نص صفحة مصدر واستخراج القيم المتعلقة بـ${label} محدد فقط.
قواعد صارمة:
1. لا تخمّن ولا تستنتج ولا تكمل من معرفتك العامة. كل قيمة يجب أن تكون مذكورة حرفياً في النص.
2. لكل حقل أعد "evidenceQuote": اقتباساً حرفياً قصيراً (10–200 حرف) منسوخاً من النص كما هو، يحتوي القيمة نفسها.
3. إذا لم تُذكر قيمة الحقل في النص، لا تُدرج الحقل إطلاقاً.
4. الأرقام بالريال السعودي كأرقام فقط دون عملة. النسب كأرقام (2.5 وليس "2.5%"). التواريخ بصيغة YYYY-MM-DD.
5. القيم النصية العربية تكون قصيرة ومباشرة. المصفوفات قوائم قصيرة.
6. إذا كانت الصفحة لا تتحدث عن هذا ${label} تحديداً، أعد pageMatchesEntity=false ولا تُدرج حقولاً.
7. إذا ذُكر صراحةً أن المنتج توقّف أو لم يعد متاحاً، ضع possiblyDiscontinued=true.
8. confidence بين 0 و1: 0.9+ عندما تكون القيمة صريحة ومباشرة، أقل عندما تكون مشروطة أو غامضة.
9. إذا كانت الصفحة قائمة منتجات تذكر هذا ${label} ضمن غيره، فأعد pageMatchesEntity=true واستخرج فقط القيم المرتبطة به صراحةً؛ أعد false فقط إذا لم يُذكر إطلاقاً.
10. حقل imageUrl: في نهاية النص قسم [روابط صور واردة صراحة في الصفحة الرسمية] كل سطر فيه بصيغة «رابط | وصف». أعد imageUrl فقط عندما يدل الوصف أو اسم الملف بوضوح على هذا ${label} تحديداً، واجعل evidenceQuote هو ذلك السطر كاملاً. لا تختر شعار الجهة أو صورة عامة، ولا تُدرج الحقل عند الشك.

صيغة الرد: {"pageMatchesEntity": boolean, "possiblyDiscontinued": boolean, "fields": [{"field": string, "value": any, "evidenceQuote": string, "confidence": number}], "notesAr": string}`;

  const user = `${label}: «${input.entityNameAr}»${input.entityNameEn ? ` (${input.entityNameEn})` : ""}
رابط الصفحة: ${input.pageUrl}

الحقول المسموح استخراجها وأنواعها:
${fieldList}

القيم الحالية في قاعدة البيانات (للسياق فقط — أبلغ عمّا تقوله الصفحة حتى لو كان مطابقاً):
${JSON.stringify(input.current, null, 0).slice(0, 4000)}

نص الصفحة:
"""
${input.pageText}
"""`;

  const { data, model } = await structuredCompletion({
    schema: ExtractionOutput,
    system,
    user,
    model: input.model,
    purpose: `extract:${input.entityType}`,
  });

  const accepted: ExtractedValue[] = [];
  const rejected: { field: string; reason: string }[] = [];
  const allowed = new Set(RESEARCHABLE_FIELDS[input.entityType]);
  const seen = new Set<string>();

  for (const f of data.fields ?? []) {
    if (!allowed.has(f.field) || seen.has(f.field)) continue;
    seen.add(f.field);
    if (!quoteExistsIn(f.evidenceQuote, input.pageText)) {
      rejected.push({ field: f.field, reason: "الاقتباس غير موجود في نص الصفحة" });
      continue;
    }
    if (!numbersSupported(f.value, f.evidenceQuote)) {
      rejected.push({ field: f.field, reason: "القيمة تحتوي أرقاماً غير موجودة في الاقتباس" });
      continue;
    }
    const coerced = coerceField(input.entityType, f.field, f.value);
    if (coerced === undefined) {
      rejected.push({ field: f.field, reason: "القيمة لا تطابق نوع الحقل" });
      continue;
    }
    accepted.push({
      field: f.field,
      labelAr: fieldLabel(input.entityType, f.field),
      value: coerced,
      evidenceQuote: f.evidenceQuote,
      confidence: f.confidence,
    });
  }

  return {
    pageMatchesEntity: data.pageMatchesEntity,
    possiblyDiscontinued: data.possiblyDiscontinued ?? false,
    accepted,
    rejected,
    notesAr: data.notesAr ?? "",
    model,
  };
}

// ------------------------------------------------------------------ discovery

const DiscoveryOutput = z.object({
  candidates: z
    .array(
      z.object({
        nameAr: z.string().min(1),
        nameEn: z.string().nullable().optional(),
        url: z.string().nullable().optional(),
        logoUrl: z.string().nullable().optional(),
        productsUrl: z.string().nullable().optional(),
        network: z
          .enum(["visa", "mastercard", "amex", "mada"])
          .nullable()
          .optional(),
        networkEvidenceQuote: z.string().nullable().optional(),
        tier: z
          .enum([
            "classic",
            "gold",
            "platinum",
            "signature",
            "infinite",
            "world",
            "world_elite",
          ])
          .nullable()
          .optional(),
        tierEvidenceQuote: z.string().nullable().optional(),
        evidenceQuote: z.string().min(1),
        summaryAr: z.string().optional(),
      }),
    )
    .optional(),
  notesAr: z.string().optional(),
});

export interface DiscoveredCandidate {
  nameAr: string;
  nameEn: string | null;
  url: string | null;
  logoUrl: string | null;
  productsUrl: string | null;
  network: "visa" | "mastercard" | "amex" | "mada" | null;
  networkEvidenceQuote: string | null;
  tier:
    | "classic"
    | "gold"
    | "platinum"
    | "signature"
    | "infinite"
    | "world"
    | "world_elite"
    | null;
  tierEvidenceQuote: string | null;
  evidenceQuote: string;
  summaryAr: string;
}

/**
 * Find products on a listing page that are not in `knownNames`. Names must be
 * quoted from the page; matches against known names are removed in code.
 */
export async function discoverEntities(input: {
  entityType: EntityType;
  ownerNameAr: string;
  knownNames: string[];
  pageText: string;
  pageUrl: string;
  model?: string;
}): Promise<{ candidates: DiscoveredCandidate[]; notesAr: string }> {
  const label = ENTITY_LABELS[input.entityType];
  const scopeRule =
    input.entityType === "offer"
      ? `المطلوب هو عروض البطاقات البنكية فقط: عرض يُمنح عند الدفع ببطاقة بنك أو شبكة محددة (مثل «خصم 15% لحاملي بطاقات الراجحي» أو «كاش باك مع بطاقات مدى»). تجاهل التخفيضات العامة والشحن المجاني وعروض الاشتراك التي لا ترتبط ببطاقة بنكية. إن لم تذكر الصفحة أي بنك أو بطاقة، أعد قائمة فارغة.`
      : `تجاهل الروابط العامة والأقسام وأسماء الخدمات التي ليست ${label}اً فعلياً.`;
  const { data } = await structuredCompletion({
    schema: DiscoveryOutput,
    system: `أنت محلل بيانات مالية سعودي. اقرأ نص صفحة قائمة منتجات وأعد فقط أسماء ${label === "عرض" ? "العروض" : `${label}ات`} المذكورة صراحةً في النص، مع اقتباس حرفي لكل اسم.
 لا تخترع أسماء. ${scopeRule} إن وُجد رابط للمنتج في النص أعده في url.
 للبنوك: logoUrl هو رابط شعار رسمي ظاهر في الصفحة وproductsUrl هو رابط صفحة المنتجات/البطاقات.
 للبطاقات: logoUrl هو رابط صورة البطاقة الرسمية الظاهر في الصفحة. أعد network وtier فقط مع اقتباس حرفي مستقل يثبتهما في networkEvidenceQuote وtierEvidenceQuote.
 لا تستنتج أي رابط أو معلومة غير موجودة صراحةً.
 صيغة الرد: {"candidates":[{"nameAr":string,"nameEn":string|null,"url":string|null,"logoUrl":string|null,"productsUrl":string|null,"network":string|null,"networkEvidenceQuote":string|null,"tier":string|null,"tierEvidenceQuote":string|null,"evidenceQuote":string,"summaryAr":string}],"notesAr":string}`,
    user: `الجهة: ${input.ownerNameAr}
الصفحة: ${input.pageUrl}
${label}ات المعروفة لدينا بالفعل (لا تُدرجها): ${input.knownNames.join("، ") || "لا شيء"}

نص الصفحة:
"""
${input.pageText}
"""`,
    model: input.model,
    purpose: `discover:${input.entityType}`,
  });

  const known = new Set(input.knownNames.map(squash));
  const candidates: DiscoveredCandidate[] = [];
  const seen = new Set<string>();
  for (const c of data.candidates ?? []) {
    const key = squash(c.nameAr);
    if (!key || seen.has(key) || known.has(key)) continue;
    if (!quoteExistsIn(c.evidenceQuote, input.pageText)) continue;
    if (!quoteExistsIn(c.nameAr, input.pageText) && !(c.nameEn && quoteExistsIn(c.nameEn, input.pageText))) continue;
    seen.add(key);
    candidates.push({
      nameAr: c.nameAr,
      nameEn: c.nameEn ?? null,
      url: c.url ?? null,
      logoUrl: c.logoUrl ?? null,
      productsUrl: c.productsUrl ?? null,
      network:
        c.network &&
        c.networkEvidenceQuote &&
        quoteExistsIn(c.networkEvidenceQuote, input.pageText)
          ? c.network
          : null,
      networkEvidenceQuote: c.networkEvidenceQuote ?? null,
      tier:
        c.tier &&
        c.tierEvidenceQuote &&
        quoteExistsIn(c.tierEvidenceQuote, input.pageText)
          ? c.tier
          : null,
      tierEvidenceQuote: c.tierEvidenceQuote ?? null,
      evidenceQuote: c.evidenceQuote,
      summaryAr: c.summaryAr ?? "",
    });
  }
  return { candidates, notesAr: data.notesAr ?? "" };
}

const ProductPageOutput = z.object({
  url: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  reasonAr: z.string().optional(),
});

export interface ResolveProductPageInput {
  entityType: EntityType;
  entityNameAr: string;
  entityNameEn: string | null;
  issuerNameAr: string | null;
  links: Array<{ url: string; text: string }>;
  model?: string;
}

/**
 * Pick, from the links an official page actually contained, the one that is
 * this product's own page. Anchor text on bank sites is usually generic
 * ("لمعرفة المزيد", "Apply now") and the product is identified by the URL
 * path, so a deterministic name match is not enough. The answer is only
 * accepted when it is one of the given URLs.
 */
export async function resolveProductPage(
  input: ResolveProductPageInput,
): Promise<{ url: string | null; confidence: number }> {
  const label = ENTITY_LABELS[input.entityType];
  const candidates = input.links.slice(0, 200);
  if (!candidates.length) return { url: null, confidence: 0 };
  const system = `أنت تساعد موقع مقارنة سعودياً في العثور على صفحة المنتج الرسمية لـ${label} محدد على موقع الجهة المصدرة.
ستحصل على قائمة روابط واردة فعلاً في صفحة رسمية بصيغة «رابط | نص الرابط». اختر الرابط الذي يخص هذا ${label} تحديداً (صفحة المنتج نفسها)، مستعيناً بنص الرابط ومسار العنوان.
قواعد: لا تخترع رابطاً غير موجود في القائمة. لا تختر صفحة قائمة عامة أو صفحة مقارنة أو شروطاً عامة أو ملف PDF. إذا كان هناك أكثر من منتج مشابه ولا يمكنك التمييز، أعد null. confidence 0.9+ عندما يطابق اسم المنتج بوضوح، وأقل عندما يكون التطابق جزئياً.
صيغة الرد: {"url": string|null, "confidence": number, "reasonAr": string}`;
  const user = `${label}: «${input.entityNameAr}»${input.entityNameEn ? ` (${input.entityNameEn})` : ""}${input.issuerNameAr ? `\nالجهة: ${input.issuerNameAr}` : ""}
الروابط:
${candidates.map((l) => `${l.url} | ${l.text}`).join("\n")}`;
  const { data } = await structuredCompletion({
    schema: ProductPageOutput,
    system,
    user,
    model: input.model,
    purpose: `product-page:${input.entityType}`,
  });
  if (!data.url) return { url: null, confidence: 0 };
  const match = candidates.find((l) => l.url === data.url || l.url.replace(/\/$/, "") === data.url!.replace(/\/$/, ""));
  return match ? { url: match.url, confidence: data.confidence } : { url: null, confidence: 0 };
}
