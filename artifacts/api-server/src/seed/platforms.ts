import { investmentPlatformsTable } from "@workspace/db";

import { DEMO_SOURCE, inDays } from "./helpers";

type InsertInvestmentPlatform = typeof investmentPlatformsTable.$inferInsert;

const base = { source: DEMO_SOURCE, logoUrl: null };
const UNKNOWN = "غير معلن";

export const platforms: InsertInvestmentPlatform[] = [
  {
    slug: "derayah", nameAr: "دراية المالية", nameEn: "Derayah Financial", brandColor: "#1D4ED8", website: "https://www.derayah.com",
    types: ["saudi_stocks", "us_stocks", "funds"], minInvestment: 0, feesAr: "عمولة تداول 0.155% للسوق السعودي، 0.25 دولار للسهم الأمريكي كحد أدنى", feePercent: 0.155,
    publishedReturnAr: UNKNOWN, publishedReturnMin: null, publishedReturnMax: null, defaultRateAr: "لا ينطبق (تداول مباشر)", defaultRatePercent: null,
    riskLevel: "high", liquidity: "high", liquidityAr: "عالية — بيع فوري خلال ساعات التداول", termAr: "بدون مدة محددة", termMonthsMin: null, termMonthsMax: null,
    isLicensed: true, regulator: "CMA", licenseAr: "مرخصة من هيئة السوق المالية — ترخيص رقم 08109-27", opportunitiesCount: null, isShariaCompliant: null,
    summaryAr: "منصة وساطة سعودية للتداول في السوق المحلية والأمريكية والصناديق الاستثمارية، مناسبة لمن يريد إدارة محفظته بنفسه.",
    prosAr: ["بدون حد أدنى للاستثمار", "تداول محلي وأمريكي في حساب واحد", "سيولة عالية"], consAr: ["العائد غير مضمون ويعتمد على السوق", "يتطلب متابعة ومعرفة بالأسهم"],
    rating: 4.4, popularityScore: 90, ...base,
  },
  {
    slug: "sahm", nameAr: "سهم كابيتال", nameEn: "Sahm Capital", brandColor: "#0EA5E9", website: "https://www.sahmcapital.com",
    types: ["saudi_stocks", "us_stocks"], minInvestment: 0, feesAr: "عمولة 0.12% للسوق السعودي، 0.005 دولار للسهم الأمريكي", feePercent: 0.12,
    publishedReturnAr: UNKNOWN, publishedReturnMin: null, publishedReturnMax: null, defaultRateAr: "لا ينطبق (تداول مباشر)", defaultRatePercent: null,
    riskLevel: "high", liquidity: "high", liquidityAr: "عالية", termAr: "بدون مدة محددة", termMonthsMin: null, termMonthsMax: null,
    isLicensed: true, regulator: "CMA", licenseAr: "مرخصة من هيئة السوق المالية", opportunitiesCount: null, isShariaCompliant: null,
    summaryAr: "منصة تداول رقمية بعمولات منخفضة وواجهة حديثة، تركز على المتداولين النشطين في السوقين السعودي والأمريكي.",
    prosAr: ["أقل عمولة تداول في القائمة", "تطبيق سريع مع بيانات لحظية"], consAr: ["مخاطر السوق كاملة على المستثمر", "لا توجد محافظ مُدارة"],
    rating: 4.3, popularityScore: 82, ...base,
  },
  {
    slug: "lendo", nameAr: "لندو", nameEn: "Lendo", brandColor: "#16A34A", website: "https://www.lendo.sa",
    types: ["crowdfunding"], minInvestment: 1000, feesAr: "رسوم 2% من الأرباح المحققة فقط", feePercent: 2,
    publishedReturnAr: "عوائد سنوية معلنة تتراوح بين 12% و 18% (بيانات تجريبية)", publishedReturnMin: 12, publishedReturnMax: 18, defaultRateAr: "معدل تعثر معلن 1.2% (بيانات تجريبية)", defaultRatePercent: 1.2,
    riskLevel: "medium", liquidity: "low", liquidityAr: "منخفضة — يُسترد المبلغ عند سداد الفاتورة", termAr: "من 1 إلى 6 أشهر لكل فرصة", termMonthsMin: 1, termMonthsMax: 6,
    isLicensed: true, regulator: "SAMA", licenseAr: "مرخصة من البنك المركزي السعودي لتمويل الديون الجماعي", opportunitiesCount: 14, isShariaCompliant: true,
    summaryAr: "منصة تمويل جماعي للفواتير التجارية، تتيح تمويل الشركات الصغيرة مقابل عوائد قصيرة الأجل.",
    prosAr: ["مدد قصيرة (1-6 أشهر)", "فرص متوافقة مع الشريعة", "رسوم على الأرباح فقط"], consAr: ["مخاطر تعثر الشركات المقترضة", "لا يمكن التخارج قبل السداد"],
    rating: 4.2, popularityScore: 75, ...base,
  },
  {
    slug: "raqamyah", nameAr: "رقمية", nameEn: "Raqamyah", brandColor: "#7C3AED", website: "https://www.raqamyah.com",
    types: ["crowdfunding"], minInvestment: 1000, feesAr: "رسوم 1.5% سنوياً على المبلغ المستثمر", feePercent: 1.5,
    publishedReturnAr: "عوائد سنوية معلنة تتراوح بين 10% و 16% (بيانات تجريبية)", publishedReturnMin: 10, publishedReturnMax: 16, defaultRateAr: UNKNOWN, defaultRatePercent: null,
    riskLevel: "medium", liquidity: "low", liquidityAr: "منخفضة — أقساط شهرية حتى نهاية المدة", termAr: "من 6 إلى 36 شهراً", termMonthsMin: 6, termMonthsMax: 36,
    isLicensed: true, regulator: "SAMA", licenseAr: "مرخصة من البنك المركزي السعودي", opportunitiesCount: 9, isShariaCompliant: true,
    summaryAr: "تمويل جماعي للمنشآت الصغيرة والمتوسطة بأقساط شهرية، بمدد أطول من تمويل الفواتير.",
    prosAr: ["دخل شهري من الأقساط", "تنويع على عدة منشآت"], consAr: ["معدل التعثر غير معلن", "مدد طويلة نسبياً"],
    rating: 4.0, popularityScore: 63, ...base,
  },
  {
    slug: "manafa", nameAr: "منافع", nameEn: "Manafa", brandColor: "#DC2626", website: "https://www.manafa.co",
    types: ["crowdfunding", "sukuk"], minInvestment: 1000, feesAr: "رسوم اشتراك 1% + 10% من الأرباح", feePercent: 1,
    publishedReturnAr: "عوائد مستهدفة 9% - 14% (بيانات تجريبية)", publishedReturnMin: 9, publishedReturnMax: 14, defaultRateAr: "معدل تعثر معلن 0.8% (بيانات تجريبية)", defaultRatePercent: 0.8,
    riskLevel: "medium", liquidity: "low", liquidityAr: "منخفضة", termAr: "من 3 إلى 24 شهراً", termMonthsMin: 3, termMonthsMax: 24,
    isLicensed: true, regulator: "CMA", licenseAr: "مرخصة من هيئة السوق المالية لطرح أدوات الدين", opportunitiesCount: 6, isShariaCompliant: true,
    summaryAr: "منصة سعودية للتمويل الجماعي بالدين وطرح الصكوك للشركات المتوسطة.",
    prosAr: ["فرص صكوك لا تتوفر للأفراد عادة", "تقارير دورية"], consAr: ["رسوم مركّبة", "سيولة محدودة"],
    rating: 4.1, popularityScore: 58, ...base,
  },
  {
    slug: "aseel", nameAr: "أصيل", nameEn: "Aseel", brandColor: "#B45309", website: "https://www.aseel.sa",
    types: ["real_estate"], minInvestment: 5000, feesAr: "رسوم إدارة 1% سنوياً + 5% رسوم أداء", feePercent: 1,
    publishedReturnAr: "عوائد مستهدفة 8% - 12% سنوياً (بيانات تجريبية)", publishedReturnMin: 8, publishedReturnMax: 12, defaultRateAr: UNKNOWN, defaultRatePercent: null,
    riskLevel: "medium", liquidity: "low", liquidityAr: "منخفضة — حتى تخارج الصندوق أو بيع الأصل", termAr: "من 12 إلى 36 شهراً", termMonthsMin: 12, termMonthsMax: 36,
    isLicensed: true, regulator: "CMA", licenseAr: "مرخصة من هيئة السوق المالية", opportunitiesCount: 3, isShariaCompliant: true,
    summaryAr: "استثمار عقاري جماعي في مشاريع تطوير وتأجير داخل المملكة بحصص صغيرة.",
    prosAr: ["دخول العقار بمبالغ صغيرة", "أصول ملموسة"], consAr: ["سيولة ضعيفة جداً", "العوائد تعتمد على السوق العقاري"],
    rating: 3.9, popularityScore: 50, ...base,
  },
  {
    slug: "abyan", nameAr: "أبيان كابيتال", nameEn: "Abyan Capital", brandColor: "#0F766E", website: "https://www.abyancapital.sa",
    types: ["robo_advisor", "funds"], minInvestment: 500, feesAr: "رسوم إدارة 0.5% سنوياً", feePercent: 0.5,
    publishedReturnAr: UNKNOWN, publishedReturnMin: null, publishedReturnMax: null, defaultRateAr: "لا ينطبق", defaultRatePercent: null,
    riskLevel: "medium", liquidity: "medium", liquidityAr: "متوسطة — استرداد خلال 3-5 أيام عمل", termAr: "مرن، يُنصح بـ 3 سنوات فأكثر", termMonthsMin: null, termMonthsMax: null,
    isLicensed: true, regulator: "CMA", licenseAr: "مرخصة من هيئة السوق المالية", opportunitiesCount: null, isShariaCompliant: true,
    summaryAr: "مستشار آلي يبني محفظة صناديق متنوعة حسب مستوى المخاطر، مناسب للاستثمار الدوري طويل الأجل.",
    prosAr: ["بدون خبرة مطلوبة", "رسوم منخفضة", "استثمار شهري تلقائي"], consAr: ["العائد غير مضمون", "لا يمكن اختيار أسهم بعينها"],
    rating: 4.3, popularityScore: 68, ...base,
  },
  {
    slug: "alrajhi-capital-funds", nameAr: "صناديق الراجحي المالية", nameEn: "Al Rajhi Capital Funds", brandColor: "#1B4D8E", website: "https://www.alrajhi-capital.com",
    types: ["funds", "sukuk", "savings"], minInvestment: 5000, feesAr: "رسوم إدارة من 0.4% إلى 1.75% حسب الصندوق", feePercent: 0.75,
    publishedReturnAr: "صندوق المرابحة بالريال: عائد معلن حوالي 5.1% خلال آخر 12 شهراً (بيانات تجريبية)", publishedReturnMin: 4.5, publishedReturnMax: 5.5, defaultRateAr: "لا ينطبق", defaultRatePercent: null,
    riskLevel: "low", liquidity: "high", liquidityAr: "عالية لصناديق المرابحة (T+1)", termAr: "مرن", termMonthsMin: null, termMonthsMax: null,
    isLicensed: true, regulator: "CMA", licenseAr: "مرخصة من هيئة السوق المالية", opportunitiesCount: null, isShariaCompliant: true,
    summaryAr: "مجموعة صناديق متوافقة مع الشريعة تشمل صناديق مرابحة منخفضة المخاطر وصكوك وأسهم.",
    prosAr: ["خيار منخفض المخاطر للسيولة الفائضة", "سيولة يومية"], consAr: ["حد أدنى 5,000 ر.س", "عوائد متواضعة مقارنة بالأسهم"],
    rating: 4.2, popularityScore: 71, ...base,
  },
];

export interface MetricSeed {
  platformSlug: string;
  metricType: "published_return" | "default_rate" | "opportunities" | "funded_volume";
  period: string;
  value: number;
  unit: "percent" | "count" | "sar";
}

const quarters = ["2025-Q1", "2025-Q2", "2025-Q3", "2025-Q4", "2026-Q1", "2026-Q2"];
const series = (
  platformSlug: string,
  metricType: MetricSeed["metricType"],
  unit: MetricSeed["unit"],
  values: number[],
): MetricSeed[] => values.map((value, i) => ({ platformSlug, metricType, unit, period: quarters[i]!, value }));

export const metrics: MetricSeed[] = [
  ...series("lendo", "published_return", "percent", [13.1, 13.8, 14.2, 14.9, 15.3, 15.0]),
  ...series("lendo", "default_rate", "percent", [0.9, 1.1, 1.0, 1.3, 1.2, 1.2]),
  ...series("lendo", "funded_volume", "sar", [42_000_000, 51_000_000, 58_000_000, 66_000_000, 71_000_000, 78_000_000]),
  ...series("raqamyah", "published_return", "percent", [11.2, 11.9, 12.4, 12.8, 13.1, 13.4]),
  ...series("raqamyah", "opportunities", "count", [5, 6, 8, 7, 9, 9]),
  ...series("manafa", "published_return", "percent", [9.8, 10.4, 10.9, 11.6, 12.0, 12.3]),
  ...series("manafa", "default_rate", "percent", [0.5, 0.6, 0.7, 0.8, 0.8, 0.8]),
  ...series("aseel", "published_return", "percent", [8.4, 8.9, 9.6, 10.1, 10.4, 10.8]),
  ...series("alrajhi-capital-funds", "published_return", "percent", [5.4, 5.3, 5.2, 5.1, 5.0, 5.1]),
];

export interface ProductSeed {
  platformSlug: string;
  nameAr: string;
  type: "saudi_stocks" | "us_stocks" | "sukuk" | "crowdfunding" | "real_estate" | "robo_advisor" | "funds" | "savings";
  expectedReturnAr: string;
  expectedReturnPercent: number | null;
  termMonths: number | null;
  minInvestment: number | null;
  riskLevel: "low" | "medium" | "high";
  status: "open" | "funded" | "closed";
  fundedPercent: number | null;
  closesAt: string | null;
  isShariaCompliant: boolean | null;
}

export const products: ProductSeed[] = [
  { platformSlug: "lendo", nameAr: "تمويل فاتورة — شركة مقاولات (الرياض)", type: "crowdfunding", expectedReturnAr: "14.5% سنوياً", expectedReturnPercent: 14.5, termMonths: 3, minInvestment: 1000, riskLevel: "medium", status: "open", fundedPercent: 62, closesAt: inDays(4), isShariaCompliant: true },
  { platformSlug: "lendo", nameAr: "تمويل فاتورة — مورد أغذية (جدة)", type: "crowdfunding", expectedReturnAr: "13% سنوياً", expectedReturnPercent: 13, termMonths: 2, minInvestment: 1000, riskLevel: "low", status: "open", fundedPercent: 88, closesAt: inDays(2), isShariaCompliant: true },
  { platformSlug: "lendo", nameAr: "تمويل فاتورة — شركة لوجستية", type: "crowdfunding", expectedReturnAr: "16% سنوياً", expectedReturnPercent: 16, termMonths: 6, minInvestment: 1000, riskLevel: "medium", status: "funded", fundedPercent: 100, closesAt: inDays(-3), isShariaCompliant: true },
  { platformSlug: "raqamyah", nameAr: "تمويل توسع — سلسلة مطاعم", type: "crowdfunding", expectedReturnAr: "12.5% سنوياً", expectedReturnPercent: 12.5, termMonths: 24, minInvestment: 1000, riskLevel: "medium", status: "open", fundedPercent: 41, closesAt: inDays(12), isShariaCompliant: true },
  { platformSlug: "raqamyah", nameAr: "تمويل رأس مال عامل — مصنع تغليف", type: "crowdfunding", expectedReturnAr: "14% سنوياً", expectedReturnPercent: 14, termMonths: 12, minInvestment: 1000, riskLevel: "medium", status: "open", fundedPercent: 17, closesAt: inDays(20), isShariaCompliant: true },
  { platformSlug: "manafa", nameAr: "صكوك شركة تقنية — الإصدار الثالث", type: "sukuk", expectedReturnAr: "11% سنوياً", expectedReturnPercent: 11, termMonths: 18, minInvestment: 1000, riskLevel: "medium", status: "open", fundedPercent: 73, closesAt: inDays(6), isShariaCompliant: true },
  { platformSlug: "manafa", nameAr: "تمويل عقود حكومية — مقاول", type: "crowdfunding", expectedReturnAr: "10% سنوياً", expectedReturnPercent: 10, termMonths: 9, minInvestment: 1000, riskLevel: "low", status: "closed", fundedPercent: 100, closesAt: inDays(-30), isShariaCompliant: true },
  { platformSlug: "aseel", nameAr: "صندوق تطوير سكني — شمال الرياض", type: "real_estate", expectedReturnAr: "10% - 12% سنوياً (مستهدف)", expectedReturnPercent: 11, termMonths: 24, minInvestment: 5000, riskLevel: "medium", status: "open", fundedPercent: 55, closesAt: inDays(25), isShariaCompliant: true },
  { platformSlug: "aseel", nameAr: "صندوق دخل تأجيري — مستودعات الدمام", type: "real_estate", expectedReturnAr: "8.5% سنوياً (مستهدف)", expectedReturnPercent: 8.5, termMonths: 36, minInvestment: 5000, riskLevel: "low", status: "funded", fundedPercent: 100, closesAt: inDays(-10), isShariaCompliant: true },
  { platformSlug: "alrajhi-capital-funds", nameAr: "صندوق الراجحي للمرابحة بالريال", type: "savings", expectedReturnAr: "حوالي 5% سنوياً (تاريخي، غير مضمون)", expectedReturnPercent: 5.1, termMonths: null, minInvestment: 5000, riskLevel: "low", status: "open", fundedPercent: null, closesAt: null, isShariaCompliant: true },
  { platformSlug: "alrajhi-capital-funds", nameAr: "صندوق الراجحي للصكوك", type: "sukuk", expectedReturnAr: "غير معلن", expectedReturnPercent: null, termMonths: null, minInvestment: 5000, riskLevel: "low", status: "open", fundedPercent: null, closesAt: null, isShariaCompliant: true },
  { platformSlug: "abyan", nameAr: "محفظة النمو المتوازن", type: "robo_advisor", expectedReturnAr: "غير معلن — يعتمد على أداء السوق", expectedReturnPercent: null, termMonths: null, minInvestment: 500, riskLevel: "medium", status: "open", fundedPercent: null, closesAt: null, isShariaCompliant: true },
];
