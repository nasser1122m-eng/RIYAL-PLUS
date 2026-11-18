import { Clapperboard, Coffee, Fuel, Pill, Shirt, ShoppingCart, Smartphone, Sparkles, Store, Utensils, Wrench, type LucideIcon } from "lucide-react";
import { formatCountAr } from "@/lib/format";

/* ------------------------------------------------------------------ vocabulary */
export type ShopType = "dining" | "cafes" | "groceries" | "fuel" | "pharmacy" | "fashion" | "electronics" | "beauty" | "car_services" | "entertainment" | "other";
export const TYPES: { key: ShopType; label: string; icon: LucideIcon; tone: string }[] = [
  { key: "dining", label: "مطاعم", icon: Utensils, tone: "amber" },
  { key: "cafes", label: "كافيهات", icon: Coffee, tone: "amber" },
  { key: "groceries", label: "سوبرماركت وبقالات", icon: ShoppingCart, tone: "green" },
  { key: "fuel", label: "محطات بنزين", icon: Fuel, tone: "sky" },
  { key: "pharmacy", label: "صيدليات", icon: Pill, tone: "red" },
  { key: "fashion", label: "ملابس وأزياء", icon: Shirt, tone: "indigo" },
  { key: "electronics", label: "إلكترونيات", icon: Smartphone, tone: "sky" },
  { key: "beauty", label: "عناية وصالونات", icon: Sparkles, tone: "indigo" },
  { key: "car_services", label: "خدمات السيارات", icon: Wrench, tone: "green" },
  { key: "entertainment", label: "ترفيه", icon: Clapperboard, tone: "red" },
  { key: "other", label: "غيرها", icon: Store, tone: "green" },
];
export const TYPE_OF = Object.fromEntries(TYPES.map((t) => [t.key, t])) as Record<ShopType, (typeof TYPES)[number]>;

export const CITIES = ["الرياض", "جدة", "مكة المكرمة", "المدينة المنورة", "الدمام", "الخبر", "الظهران", "الطائف", "أبها", "خميس مشيط", "تبوك", "بريدة", "حائل", "جازان", "نجران", "الأحساء", "الجبيل", "ينبع"];
/** Well-known districts offered as suggestions; any district can be typed. */
export const DISTRICTS: Record<string, string[]> = {
  "الرياض": ["العليا", "الملقا", "الياسمين", "النرجس", "حطين", "الصحافة", "العقيق", "الروضة", "السليمانية", "الملز", "قرطبة", "اليرموك", "النخيل", "الربيع", "الندى", "العارض", "القيروان", "ظهرة لبن", "السويدي", "العزيزية", "الشفا", "طويق", "الحمراء", "المروج"],
  "جدة": ["الروضة", "الزهراء", "السلامة", "الشاطئ", "النعيم", "المحمدية", "أبحر الشمالية", "أبحر الجنوبية", "الحمراء", "الأندلس", "الصفا", "المروة", "البوادي", "الفيصلية", "النزهة", "الخالدية"],
  "الدمام": ["الشاطئ", "الفيصلية", "النور", "الروضة", "المزروعية", "الجلوية", "أحد", "الفيحاء"],
  "الخبر": ["العقربية", "الحزام الذهبي", "اليرموك", "الراكة", "الثقبة", "العليا", "الخزامى"],
  "مكة المكرمة": ["العزيزية", "الشوقية", "النسيم", "العوالي", "الزاهر", "الرصيفة"],
  "المدينة المنورة": ["العزيزية", "قباء", "العوالي", "الخالدية", "شوران", "الدفاع"],
};

/** A first guess at a shop's type from its name on the invoice; the visitor can change it. */
export function guessType(name: string): ShopType {
  const n = name.toLowerCase();
  const has = (...w: string[]) => w.some((x) => n.includes(x));
  if (has("كافي", "قهوة", "كوفي", "coffee", "cafe", "محمصة", "roaster")) return "cafes";
  if (has("مطعم", "مطاعم", "مطبخ", "برجر", "بيتزا", "شاورما", "مشويات", "restaurant", "kitchen", "burger", "pizza", "grill")) return "dining";
  if (has("أسواق", "اسواق", "هايبر", "سوبر", "بقالة", "تموينات", "market", "hyper", "العثيم", "بنده", "الدانوب", "التميمي", "لولو", "كارفور")) return "groceries";
  if (has("محطة", "محطات", "بنزين", "بترول", "petrol", "fuel", "الدريس", "ساسكو", "نفط")) return "fuel";
  if (has("صيدلي", "pharmacy", "النهدي", "الدواء")) return "pharmacy";
  if (has("أزياء", "ازياء", "ملابس", "fashion", "apparel", "عبايات")) return "fashion";
  if (has("إلكترون", "الكترون", "جوالات", "electronics", "اكسترا", "جرير")) return "electronics";
  if (has("صالون", "حلاق", "salon", "spa", "تجميل", "عطور")) return "beauty";
  if (has("مغسلة سيارات", "زيوت", "إطارات", "اطارات", "صيانة سيارات", "car wash")) return "car_services";
  if (has("سينما", "ترفيه", "cinema", "ملاهي")) return "entertainment";
  return "other";
}

/* ------------------------------------------------------------------ what the server sends */
export interface LevelStep { level: number; nameAr: string; from: number; percent: number }
export interface Mine {
  bills: number;
  level: number;
  levelNameAr: string;
  /** What the next bill is paid at. */
  percent: number;
  toNext: number | null;
  nextLevelNameAr: string | null;
  nextPercent: number | null;
  dropsAt: string | null;
  activeUntil: string | null;
}
export interface Shop {
  id: number; nameAr: string; type: ShopType; city: string; district: string | null; basePercent: number; maxPercent: number;
  maxCashback: number | null; mapUrl: string | null; demo: boolean; levels: LevelStep[]; mine?: Mine;
}
export interface ClaimOut {
  id: number; shopId: number; shopNameAr: string; amount: number; cashbackPercent: number; cashbackSar: number; visit: number; level: number;
  levelNameAr: string; status: "pending" | "confirmed" | "rejected"; confirmsAt: string; createdAt: string; demo: boolean;
}
export type ClaimResult =
  | { kind: "claimed"; again: boolean; claim: ClaimOut; shop: Shop }
  | { kind: "not_partner"; sellerName: string; vatNumber: string; total: number };
export interface Wallet {
  demo: boolean; totals: { pendingSar: number; confirmedSar: number; bills: number }; shops: Shop[]; recent: ClaimOut[]; confirmDays: number; windowDays: number;
}
export interface Wanted { shopName: string; type: ShopType | null; city: string | null; district: string | null; votes: number; demo?: boolean }
export interface CardLine { cardId: number; slug: string; nameAr: string; bankNameAr: string | null; rewardKind: string; ratePercent: number | null; rewardSar: number | null; capApplied: boolean }
export interface CardAnswer { amount: number; type: ShopType; best: CardLine[]; mine: CardLine | null; cardsCompared: number }

/* ------------------------------------------------------------------ the device account */
const ACCOUNT_KEY = "rp-cashback-account";
export function getAccount(): string | null {
  try {
    return localStorage.getItem(ACCOUNT_KEY);
  } catch {
    return null;
  }
}
export function setAccount(token: string | null): void {
  try {
    if (token) localStorage.setItem(ACCOUNT_KEY, token);
    else localStorage.removeItem(ACCOUNT_KEY);
  } catch {
    // private mode: the account lasts for this visit only
  }
}

export class CashbackApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** One call to the cashback API. Sends the device account when there is one; a refused account is forgotten. */
export async function cb<T>(path: string, opts: { method?: "POST" | "PATCH"; body?: unknown; account?: string | null; admin?: string } = {}): Promise<T> {
  const account = opts.account === undefined ? getAccount() : opts.account;
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (account) headers["x-rp-customer"] = account;
  if (opts.admin) headers["x-rp-admin"] = opts.admin;
  const res = await fetch(`/api/cashback/${path}`, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers,
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  if (!res.ok) {
    const info = (await res.json().catch(() => null)) as { error?: string; messageAr?: string } | null;
    if (res.status === 401 && account && account === getAccount()) setAccount(null);
    throw new CashbackApiError(info?.messageAr ?? "تعذر الاتصال، جرّب مرة ثانية.", info?.error ?? "error", res.status);
  }
  return (await res.json()) as T;
}
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : "تعذر الاتصال، جرّب مرة ثانية.");

/* ------------------------------------------------------------------ words */
export const billsWord = (n: number) => formatCountAr(n, ["فاتورة واحدة", "فاتورتين", "فواتير", "فاتورة"]);
export const shopsWord = (n: number) => formatCountAr(n, ["محل واحد", "محلين", "محلات", "محل"]);
export const votesWord = (n: number) => formatCountAr(n, ["طلب واحد", "طلبين", "طلبات", "طلب"]);
export const daysWord = (n: number) => formatCountAr(n, ["يوم", "يومين", "أيام", "يوم"]);

/** «باقي 47 ساعة» for a time ahead; null once it has passed. */
export function timeLeft(iso: string | null | undefined, now = Date.now()): string | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - now;
  if (!(ms > 0)) return null;
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 48) return `باقي ${daysWord(Math.floor(hours / 24))}`;
  if (hours >= 1) return `باقي ${formatCountAr(hours, ["ساعة", "ساعتين", "ساعات", "ساعة"])}`;
  return `باقي ${formatCountAr(Math.max(1, Math.round(ms / 60_000)), ["دقيقة", "دقيقتين", "دقائق", "دقيقة"])}`;
}

export function timeOfDay(iso: string): string {
  return new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Riyadh" }).format(new Date(iso));
}
