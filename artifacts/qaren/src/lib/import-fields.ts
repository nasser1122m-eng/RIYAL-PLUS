import type { CreateImportJobRequestEntityType } from "@workspace/api-client-react";
import {
  CARD_CATEGORY_LABELS,
  CARD_NETWORK_LABELS,
  CARD_TIER_LABELS,
  DISCOUNT_TYPE_LABELS,
  INVESTMENT_TYPE_LABELS,
  LIQUIDITY_LABELS,
  OFFER_CATEGORY_LABELS,
  PRODUCT_STATUS_LABELS,
  RISK_LEVEL_LABELS,
} from "@/lib/labels";

export type ImportEntity = CreateImportJobRequestEntityType | "bank";

export type ImportFieldKind =
  | "text"
  | "textarea"
  | "number"
  | "boolean"
  | "select"
  | "multiselect"
  | "list"
  | "date";

export interface ImportFieldDef {
  key: string;
  label: string;
  kind: ImportFieldKind;
  options?: Record<string, string>;
  /** Filled from the catalog at render time (bank/company/platform pickers). */
  relation?: "bank" | "company" | "platform" | "card";
  hint?: string;
}

const common = {
  slug: { key: "slug", label: "المعرّف في الرابط (slug)", kind: "text" } satisfies ImportFieldDef,
  website: { key: "website", label: "الموقع الإلكتروني", kind: "text" } satisfies ImportFieldDef,
};

/**
 * The fields the importer understands for each record type, in the order the
 * reviewer should read them. Relationship fields render as pickers backed by
 * the catalog; the names the file used stay visible as evidence.
 */
export const IMPORT_FIELDS: Record<ImportEntity, ImportFieldDef[]> = {
  bank: [
    { key: "nameAr", label: "اسم البنك", kind: "text" },
    { key: "nameEn", label: "الاسم بالإنجليزية", kind: "text" },
    { key: "shortNameAr", label: "الاسم المختصر", kind: "text" },
    { key: "isIslamic", label: "بنك إسلامي", kind: "boolean" },
    common.website,
    common.slug,
  ],
  card: [
    { key: "bankId", label: "البنك", kind: "select", relation: "bank" },
    { key: "nameAr", label: "اسم البطاقة", kind: "text" },
    { key: "nameEn", label: "الاسم بالإنجليزية", kind: "text" },
    { key: "network", label: "الشبكة", kind: "select", options: CARD_NETWORK_LABELS },
    { key: "tier", label: "فئة البطاقة", kind: "select", options: CARD_TIER_LABELS },
    { key: "annualFee", label: "الرسوم السنوية (ريال)", kind: "number" },
    { key: "firstYearFree", label: "السنة الأولى مجانًا", kind: "boolean" },
    { key: "minSalary", label: "الحد الأدنى للراتب", kind: "number" },
    { key: "cashbackRate", label: "نسبة الاسترداد النقدي", kind: "number" },
    { key: "pointsProgram", label: "برنامج النقاط", kind: "text" },
    { key: "loungeAccess", label: "دخول صالات المطارات", kind: "boolean" },
    { key: "categories", label: "التصنيفات", kind: "multiselect", options: CARD_CATEGORY_LABELS },
    { key: "benefitsAr", label: "المزايا", kind: "list", hint: "افصل بين المزايا بفاصلة" },
    { key: "rating", label: "التقييم", kind: "number" },
    common.slug,
  ],
  company: [
    { key: "nameAr", label: "اسم الشركة", kind: "text" },
    { key: "nameEn", label: "الاسم بالإنجليزية", kind: "text" },
    { key: "category", label: "الفئة", kind: "select", options: OFFER_CATEGORY_LABELS },
    { key: "descriptionAr", label: "الوصف", kind: "textarea" },
    { key: "brandColor", label: "لون العلامة", kind: "text" },
    common.website,
    common.slug,
  ],
  offer: [
    { key: "companyId", label: "الشركة", kind: "select", relation: "company" },
    { key: "titleAr", label: "عنوان العرض", kind: "text" },
    { key: "descriptionAr", label: "الوصف", kind: "textarea" },
    { key: "category", label: "الفئة", kind: "select", options: OFFER_CATEGORY_LABELS },
    { key: "discountType", label: "نوع الخصم", kind: "select", options: DISCOUNT_TYPE_LABELS },
    { key: "discountValueAr", label: "قيمة الخصم (نص)", kind: "text" },
    { key: "discountPercent", label: "نسبة الخصم", kind: "number" },
    { key: "bankId", label: "البنك", kind: "select", relation: "bank" },
    { key: "cardIds", label: "البطاقات المؤهلة", kind: "multiselect", relation: "card" },
    { key: "eligibilityAr", label: "شروط الأهلية", kind: "textarea" },
    { key: "promoCode", label: "كود الخصم", kind: "text" },
    { key: "minSpend", label: "الحد الأدنى للإنفاق", kind: "number" },
    { key: "maxDiscount", label: "الحد الأقصى للخصم", kind: "number" },
    { key: "startsAt", label: "تاريخ البداية", kind: "date" },
    { key: "expiresAt", label: "تاريخ الانتهاء", kind: "date" },
    { key: "termsAr", label: "الشروط", kind: "textarea" },
  ],
  platform: [
    { key: "nameAr", label: "اسم المنصة", kind: "text" },
    { key: "nameEn", label: "الاسم بالإنجليزية", kind: "text" },
    { key: "types", label: "أنواع الاستثمار", kind: "multiselect", options: INVESTMENT_TYPE_LABELS },
    { key: "minInvestment", label: "الحد الأدنى للاستثمار", kind: "number" },
    { key: "feesAr", label: "الرسوم", kind: "list", hint: "افصل بين بنود الرسوم بفاصلة" },
    { key: "feePercent", label: "نسبة الرسوم", kind: "number" },
    { key: "riskLevel", label: "مستوى المخاطر", kind: "select", options: RISK_LEVEL_LABELS },
    { key: "liquidity", label: "السيولة", kind: "select", options: LIQUIDITY_LABELS },
    { key: "summaryAr", label: "الملخص", kind: "textarea" },
    common.website,
    common.slug,
  ],
  product: [
    { key: "platformId", label: "منصة الاستثمار", kind: "select", relation: "platform" },
    { key: "nameAr", label: "اسم المنتج", kind: "text" },
    { key: "type", label: "نوع الاستثمار", kind: "select", options: INVESTMENT_TYPE_LABELS },
    { key: "expectedReturnAr", label: "العائد المتوقع (نص)", kind: "text" },
    { key: "expectedReturnPercent", label: "نسبة العائد المتوقع", kind: "number" },
    { key: "termMonths", label: "مدة الاستثمار بالشهور", kind: "number" },
    { key: "minInvestment", label: "الحد الأدنى للاستثمار", kind: "number" },
    { key: "riskLevel", label: "مستوى المخاطر", kind: "select", options: RISK_LEVEL_LABELS },
    { key: "status", label: "حالة المنتج", kind: "select", options: PRODUCT_STATUS_LABELS },
    { key: "fundedPercent", label: "نسبة التمويل", kind: "number" },
    { key: "closesAt", label: "تاريخ الإغلاق", kind: "date" },
    { key: "isShariaCompliant", label: "متوافق مع الشريعة", kind: "boolean" },
  ],
};

/** Names the file used for related records; shown as evidence, never edited directly. */
export const RELATION_NAME_LABELS: Record<string, string> = {
  bankName: "البنك كما ورد في الملف",
  companyName: "الشركة كما وردت في الملف",
  platformName: "المنصة كما وردت في الملف",
  cardNames: "البطاقات كما وردت في الملف",
  unmatchedCardNames: "بطاقات لم يُعثر عليها",
};

/** Fields the importer manages elsewhere (image panel, relation evidence). */
export const HIDDEN_IMPORT_FIELDS = new Set([
  "bankName",
  "companyName",
  "platformName",
  "cardNames",
  "imageUrl",
  "logoUrl",
  "id",
]);

export function importFieldsFor(entity: string | null | undefined): ImportFieldDef[] {
  return IMPORT_FIELDS[(entity ?? "card") as ImportEntity] ?? [];
}

/** Convert what the reviewer typed into the value type the importer expects for that field. */
export function coerceImportInput(def: ImportFieldDef, raw: string | string[] | boolean): unknown {
  if (def.kind === "boolean") return Boolean(raw);
  if (def.kind === "multiselect") {
    const values = Array.isArray(raw) ? raw : [];
    return def.relation === "card" ? values.map(Number).filter((n) => Number.isFinite(n)) : values;
  }
  if (def.kind === "list") {
    return String(raw).split(/[,،|]/).map((item) => item.trim()).filter(Boolean);
  }
  if (def.kind === "number" || def.relation) {
    if (raw === "" || raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : raw;
  }
  if (def.kind === "date") return raw === "" ? null : raw;
  return raw;
}
