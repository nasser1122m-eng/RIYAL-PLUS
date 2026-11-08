import {
  CardCategory, CardSort, OfferCategory, OfferSort, InvestmentType, PlatformSort,
  type SearchIntent,
} from "@workspace/api-zod";

export function normalizeArabic(text: string): string {
  return text.toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
    .replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) >= 0x6f0 ? d.charCodeAt(0) - 0x6f0 : d.charCodeAt(0) - 0x660))
    .replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim()
    .split(" ").map((word) => word.startsWith("ال") ? word.slice(2) : word).join(" ");
}

export function parseSearchIntent(query: string): SearchIntent | null {
  const valid = (values: Record<string, string>, value: string) => Object.values(values).includes(value);
  const text = normalizeArabic(query);
  const has = (pattern: string) => new RegExp(`(?:^|\\s)(?:${pattern})(?=\\s|$)`).test(text);
  const cashback = has("كاش باك|كاشباك|استرداد|استرداد نقدي");
  const kind: SearchIntent["kind"] | null =
    has("عرض|عروض|خصم|خصومات") ? "offers" :
    has("استثمار|استثماري|منصه|منصات|صندوق|صناديق|تمويل جماعي|ادخار|صكوك|اسهم") ? "investments" :
    has("بطاقه|بطاقات|كرت|كروت") || cashback ? "cards" : null;
  if (!kind) return null;
  const filters: SearchIntent["filters"] = {};
  const labels: string[] = [kind === "cards" ? "بطاقات" : kind === "offers" ? "عروض" : "منصات الاستثمار"];
  const categories: [string, string, string][] = [
    ["سفر|سياحه", "travel", "السفر"], ["مطاعم|مطعم|طعام", "dining", "المطاعم"],
    ["تسوق|مشتريات", "shopping", "التسوق"], ["فنادق|فندق", "hotels", "الفنادق"],
    ["طيران|رحلات", "flights", "الطيران"], ["الكترونيات|اجهزه", "electronics", "الإلكترونيات"],
    ["ترفيه|سينما", "entertainment", "الترفيه"], ["ازياء|ملابس", "fashion", "الأزياء"],
    ["توصيل", "delivery", "التوصيل"], ["سيارات", "cars", "السيارات"],
  ];
  const category = cashback && kind === "cards" ? ["cashback", "الكاش باك"] :
    categories.find(([words]) => has(words))?.slice(1);
  if (category) {
    if (kind !== "investments" && valid(kind === "cards" ? CardCategory : OfferCategory, category[0]!)) {
      filters.category = category[0]; labels.push(category[1]!);
    }
  }
  if (kind === "cards") {
    if (has("بدون رسوم|بلا رسوم|مجانيه|مجاني")) { filters.maxFee = 0; labels.push("بدون رسوم سنوية"); }
    if (has("صالات|صاله")) { filters.hasLounge = true; labels.push("مع دخول الصالات"); }
    if (has("اسلاميه|اسلامي|شرعيه|شرعي")) { filters.isIslamic = true; labels.push("المتوافقة مع الشريعة"); }
    const sort = cashback && has("اعلي|افضل") ? "cashback" : has("ارخص|اقل رسوم") ? "lowest_fee" : undefined;
    if (sort && valid(CardSort, sort)) {
      filters.sort = sort;
      labels.push(sort === "cashback" ? "حسب أعلى نسبة كاش باك منشورة" : "حسب أقل رسوم سنوية");
    }
  } else if (kind === "investments") {
    const types: [string, string, string][] = [
      ["تمويل جماعي", "crowdfunding", "التمويل الجماعي"], ["ادخار|توفير", "savings", "الادخار"],
      ["صندوق|صناديق", "funds", "الصناديق"], ["صكوك", "sukuk", "الصكوك"],
      ["عقار|عقارات|عقاري", "real_estate", "العقار"], ["اسهم امريكيه", "us_stocks", "الأسهم الأمريكية"],
      ["اسهم|اسهم سعوديه", "saudi_stocks", "الأسهم السعودية"],
    ];
    const type = types.find(([words]) => has(words));
    if (type && valid(InvestmentType, type[1])) { filters.type = type[1]; labels.push(type[2]); }
    if (has("ارخص|اقل رسوم") && valid(PlatformSort, "lowest_fee")) filters.sort = "lowest_fee";
  } else if (has("اعلي|اكبر") && valid(OfferSort, "highest_discount")) filters.sort = "highest_discount";
  const params = new URLSearchParams();
  for (const key of ["category", "type", "sort", "maxFee"] as const) {
    if (filters[key] != null) params.set(key, String(filters[key]));
  }
  if (filters.hasLounge) params.set("lounge", "1");
  if (filters.isIslamic) params.set("islamic", "1");
  return { kind, filters, labelAr: labels.join(" "), href: `/${kind}${params.size ? `?${params}` : ""}` };
}
