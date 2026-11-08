import type {
  AgentKey,
  AgentStatus,
  ChangeRequestStatus,
  ChangeType,
  DetailLineKind,
  EmailDigestRun,
  EntityType,
  ScheduleKind,
  SeoDraftKind,
  SeoDraftStatus,
} from "@workspace/api-client-react";
import type { ChipTone } from "@/components/rp/primitives";

/** Weekly email («عروضك هذا الأسبوع») run results. */
export const EMAIL_DIGEST_RUN_LABELS: Record<EmailDigestRun["status"], string> = {
  running: "جارٍ الإرسال",
  done: "اكتمل",
  partial: "اكتمل جزئياً",
  no_provider: "لم تُربط خدمة البريد",
  failed: "فشل",
};
export const EMAIL_DIGEST_RUN_TONES: Record<EmailDigestRun["status"], ChipTone> = {
  running: "neutral",
  done: "green",
  partial: "amber",
  no_provider: "red",
  failed: "red",
};

/** «نجوم ريال+» claim and redemption states in admin tables. */
export const POINTS_CLAIM_TONES: Record<"pending" | "approved" | "rejected" | "reversed", ChipTone> = {
  pending: "amber",
  approved: "green",
  rejected: "red",
  reversed: "neutral",
};
export const POINTS_REDEMPTION_TONES: Record<"requested" | "sent" | "rejected", ChipTone> = {
  requested: "amber",
  sent: "green",
  rejected: "neutral",
};
export const POINTS_BASIS_LABELS: Record<"override" | "calculated" | "minimum" | "flat", string> = {
  override: "رقم يدوي",
  calculated: "حسب القيمة",
  minimum: "الحد الأدنى",
  flat: "مبلغ ثابت",
};
/** The page a claim code was issued from (the `source` recorded with the outbound click). */
export const POINTS_SOURCE_LABELS: Record<string, string> = {
  cards_list: "قائمة البطاقات",
  card_page: "صفحة البطاقة",
  compare: "مقارنة البطاقات",
  home: "الرئيسية",
  bank_page: "صفحة البنك",
  current_card: "قارن بطاقتك",
  best_card: "أفضل بطاقة لك",
  wallet: "صمّم محفظتك",
  travel: "السفر",
  where_to_pay: "وين أدفع اليوم؟",
  search: "البحث",
  favorites: "المفضلة",
  loans_list: "قائمة التمويل",
  loan_page: "صفحة التمويل",
  loans_compare: "مقارنة التمويل",
  insurance_list: "قائمة التأمين",
  insurance_page: "صفحة التأمين",
  insurance_compare: "مقارنة التأمين",
  platforms_list: "قائمة المنصات",
  platform_page: "صفحة المنصة",
  platforms_compare: "مقارنة المنصات",
  company_page: "صفحة الشركة",
  banks_directory: "دليل البنوك",
};

/** Agent keys ↔ URL slugs (`/admin/ai-team/cards-agent`). */
export const AGENT_SLUGS: Record<AgentKey, string> = {
  cards_agent: "cards-agent",
  offers_agent: "offers-agent",
  investment_agent: "investment-agent",
  verification_agent: "verification-agent",
  content_agent: "content-agent",
  comparison_agent: "comparison-agent",
  seo_agent: "seo-agent",
  manager_agent: "manager-agent",
};

export const AGENT_KEY_BY_SLUG: Record<string, AgentKey> = Object.fromEntries(
  Object.entries(AGENT_SLUGS).map(([k, v]) => [v, k as AgentKey]),
);

export const AGENT_NAMES: Record<AgentKey, string> = {
  cards_agent: "موظف البطاقات",
  offers_agent: "موظف العروض",
  investment_agent: "موظف منصات الاستثمار",
  verification_agent: "موظف التحقق",
  content_agent: "موظف المحتوى",
  comparison_agent: "موظف المقارنات",
  seo_agent: "موظف SEO",
  manager_agent: "مدير فريق الذكاء الاصطناعي",
};

export const AGENT_ORDER: AgentKey[] = ["content_agent", "seo_agent"];

export const agentHref = (key: AgentKey): string =>
  `/admin/ai-team/${AGENT_SLUGS[key]}`;

export const AGENT_STATUS_LABELS: Record<AgentStatus, string> = {
  active: "نشط",
  paused: "متوقف مؤقتاً",
  error: "خطأ",
};

export const AGENT_STATUS_TONES: Record<AgentStatus, ChipTone> = {
  active: "green",
  paused: "neutral",
  error: "red",
};

export const SCHEDULE_LABELS: Record<ScheduleKind, string> = {
  manual: "يدوي فقط",
  daily: "يومياً",
  weekly: "أسبوعياً",
};

export const CHANGE_REQUEST_STATUS_LABELS: Record<ChangeRequestStatus, string> = {
  pending: "بانتظار المراجعة",
  approved: "معتمدة",
  applied: "منشورة",
  rejected: "مرفوضة",
  superseded: "تم تجاوزها",
  error: "خطأ",
};

export const CHANGE_REQUEST_STATUS_TONES: Record<ChangeRequestStatus, ChipTone> =
  {
    pending: "amber",
    approved: "green",
    applied: "green",
    rejected: "neutral",
    superseded: "neutral",
    error: "red",
  };

export const CHANGE_TYPE_LABELS: Record<ChangeType, string> = {
  create: "إضافة سجل جديد",
  update: "تحديث",
  archive: "أرشفة",
};

export const SEO_KIND_LABELS: Record<SeoDraftKind, string> = {
  article: "مقال",
  comparison: "صفحة مقارنة",
  landing: "صفحة هبوط",
};

export const SEO_STATUS_LABELS: Record<SeoDraftStatus, string> = {
  draft_needs_approval: "مسودة تحتاج موافقة",
  approved: "معتمدة",
  rejected: "مرفوضة",
  published: "منشورة",
};

export const SEO_STATUS_TONES: Record<SeoDraftStatus, ChipTone> = {
  draft_needs_approval: "amber",
  approved: "green",
  rejected: "neutral",
  published: "green",
};

export const ENTITY_LABELS: Record<EntityType, string> = {
  bank: "بنك",
  card: "بطاقة",
  company: "شركة",
  offer: "عرض",
  platform: "منصة استثمار",
  product: "منتج استثماري",
};

export const ENTITY_PLURAL_LABELS: Record<EntityType, string> = {
  bank: "البنوك",
  card: "البطاقات",
  company: "الشركات",
  offer: "العروض",
  platform: "منصات الاستثمار",
  product: "المنتجات الاستثمارية",
};

export const DETAIL_LINE_LABELS: Record<DetailLineKind, string> = {
  fee: "رسم",
  benefit: "ميزة",
  reward: "مكافأة",
  platform_fee: "رسم المنصة",
};

/** Admin route that lists records of a type. */
export const ENTITY_LIST_HREF: Record<EntityType, string> = {
  bank: "/admin/banks",
  card: "/admin/cards",
  company: "/admin/companies",
  offer: "/admin/offers",
  platform: "/admin/investment-platforms",
  product: "/admin/investment-products",
};

export const recordHref = (entityType: EntityType, id: number): string =>
  `/admin/records/${entityType}/${id}`;

/** Render any JSON value (old/new field values) as short Arabic text. */
export function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "نعم" : "لا";
  if (typeof value === "number") return new Intl.NumberFormat("ar-SA-u-nu-latn").format(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    return value.map((v) => formatValue(v)).join("، ");
  }
  if (typeof value === "object") return JSON.stringify(value);
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    const d = new Date(text);
    if (!Number.isNaN(d.getTime()))
      return new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }).format(d);
  }
  return text;
}

export function formatConfidence(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${Math.round(value * 100)}%`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const diffMs = Date.now() - d.getTime();
  if (Number.isNaN(diffMs)) return "—";
  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 1) return "الآن";
  if (minutes < 60) return `قبل ${minutes} دقيقة`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `قبل ${hours} ساعة`;
  const days = Math.round(hours / 24);
  if (days < 30) return `قبل ${days} يوم`;
  return formatDateTime(iso);
}
