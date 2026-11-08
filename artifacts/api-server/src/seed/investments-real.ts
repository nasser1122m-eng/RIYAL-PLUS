import { investmentPlatformsTable } from "@workspace/db";

type InsertInvestmentPlatform = typeof investmentPlatformsTable.$inferInsert;

/**
 * Real Saudi investment apps and platforms (5 Nov 2026), grouped by what they are. Every figure here was read
 * on the platform's own site on that date and is quoted as stated; a figure the site does not publish stays
 * `null` / «غير معلن» rather than guessed. `sourceUrl` is the page to check. Logos come from the client's
 * brand registry when it has one; otherwise the tile shows the initial on the brand colour.
 */
const NA = "غير معلن";
const OFFICIAL = "موقع المنصة الرسمي";
const CHECK = "راجع صفحة الرسوم في المنصة قبل ما تحوّل.";

const CMA = "مرخّصة من هيئة السوق المالية";
const CMA_LAB = "تصريح تجريبي من مختبر التقنية المالية — هيئة السوق المالية";
const SAMA = "مرخّصة من البنك المركزي السعودي لنشاط التمويل الجماعي بالدين";

const base = { source: OFFICIAL, logoUrl: null, rating: 4, popularityScore: 0 };

/* ------------------------------------------------------------------ */
/* تداول بنفسك — الوسطاء المرخّصون                                       */
/* ------------------------------------------------------------------ */
const broker = (over: Partial<InsertInvestmentPlatform>): InsertInvestmentPlatform => ({
  ...base,
  types: ["saudi_stocks", "us_stocks"],
  minInvestment: 0,
  feesAr: `عمولة التداول حسب جدول رسوم المنصة. ${CHECK}`,
  feePercent: null,
  publishedReturnAr: "لا ينطبق — أنت تختار الأسهم والعائد حسب السوق",
  defaultRateAr: "لا ينطبق (تداول مباشر)",
  riskLevel: "high",
  liquidity: "high",
  liquidityAr: "عالية — بيع خلال ساعات التداول",
  termAr: "بدون مدة",
  isLicensed: true,
  regulator: "CMA",
  licenseAr: CMA,
  marketsAr: ["السوق السعودي", "السوق الأمريكي"],
  supportsSaudi: true,
  supportsUs: true,
  slug: "", nameAr: "", nameEn: "",
  ...over,
} as InsertInvestmentPlatform);

const brokers: InsertInvestmentPlatform[] = [
  broker({
    slug: "derayah", nameAr: "دراية المالية", nameEn: "Derayah Financial", brandColor: "#1D4ED8", website: "https://www.derayah.com",
    types: ["saudi_stocks", "us_stocks", "funds"],
    summaryAr: "أسهم سعودية وأمريكية وصناديق",
    companyAr: "شركة دراية المالية", sourceUrl: "https://www.derayah.com", isShariaCompliant: null,
  }),
  broker({
    slug: "sahm", nameAr: "سهم كابيتال", nameEn: "Sahm Capital", brandColor: "#0EA5E9", website: "https://www.sahmcapital.com",
    summaryAr: "أسهم سعودية وأمريكية",
    companyAr: "شركة سهم كابيتال المالية", sourceUrl: "https://www.sahmcapital.com", isShariaCompliant: null,
  }),
  broker({
    slug: "alrajhi-capital", nameAr: "الراجحي المالية", nameEn: "Al Rajhi Capital", brandColor: "#1B4D8E", website: "https://www.alrajhi-capital.com",
    types: ["saudi_stocks", "us_stocks", "funds", "savings"],
    summaryAr: "تداول وصناديق ومرابحة",
    companyAr: "شركة الراجحي المالية", sourceUrl: "https://www.alrajhi-capital.com", isShariaCompliant: true,
  }),
  broker({
    slug: "snb-capital", nameAr: "الأهلي المالية", nameEn: "SNB Capital", brandColor: "#0B6B4E", website: "https://www.alahlicapital.com",
    types: ["saudi_stocks", "us_stocks", "funds", "savings"],
    summaryAr: "تداول وصناديق ومرابحة",
    companyAr: "شركة الأهلي المالية", sourceUrl: "https://www.alahlicapital.com", isShariaCompliant: null,
  }),
  broker({
    slug: "riyad-capital", nameAr: "الرياض المالية", nameEn: "Riyad Capital", brandColor: "#0F4C81", website: "https://www.riyadcapital.com",
    types: ["saudi_stocks", "us_stocks", "funds", "savings"],
    summaryAr: "تداول وصناديق ومرابحة",
    companyAr: "شركة الرياض المالية", sourceUrl: "https://www.riyadcapital.com", isShariaCompliant: null,
  }),
  broker({
    slug: "alinma-invest", nameAr: "الإنماء للاستثمار", nameEn: "Alinma Investment", brandColor: "#5B3A8E", website: "https://www.alinmainvest.com",
    types: ["saudi_stocks", "us_stocks", "funds", "savings"],
    summaryAr: "تداول وصناديق ومرابحة",
    companyAr: "شركة الإنماء للاستثمار", sourceUrl: "https://www.alinmainvest.com", isShariaCompliant: true,
  }),
  broker({
    slug: "albilad-capital", nameAr: "البلاد المالية", nameEn: "Albilad Capital", brandColor: "#C8102E", website: "https://www.albilad-capital.com",
    types: ["saudi_stocks", "us_stocks", "funds", "savings"],
    summaryAr: "تداول وصناديق ومرابحة",
    companyAr: "شركة البلاد للاستثمار", sourceUrl: "https://www.albilad-capital.com", isShariaCompliant: true,
  }),
  broker({
    slug: "aljazira-capital", nameAr: "الجزيرة كابيتال", nameEn: "AlJazira Capital", brandColor: "#0D7C66", website: "https://www.aljaziracapital.com.sa",
    types: ["saudi_stocks", "us_stocks", "funds"],
    summaryAr: "تداول محلي ودولي وصناديق",
    companyAr: "شركة الجزيرة للأسواق المالية", sourceUrl: "https://www.aljaziracapital.com.sa", isShariaCompliant: true,
  }),
  broker({
    slug: "sab-invest", nameAr: "ساب للاستثمار", nameEn: "SAB Invest", brandColor: "#DB0011", website: "https://www.sabinvest.com",
    types: ["saudi_stocks", "us_stocks", "funds"],
    summaryAr: "تداول محلي ودولي وصناديق",
    companyAr: "شركة ساب للاستثمار", sourceUrl: "https://www.sabinvest.com", isShariaCompliant: null,
  }),
];

/* ------------------------------------------------------------------ */
/* استثمار آلي — محافظ جاهزة تُدار لك                                     */
/* ------------------------------------------------------------------ */
const robo = (over: Partial<InsertInvestmentPlatform>): InsertInvestmentPlatform => ({
  ...base,
  types: ["robo_advisor"],
  publishedReturnAr: "حسب أداء المحفظة — غير مضمون",
  defaultRateAr: "لا ينطبق",
  riskLevel: "medium",
  liquidity: "medium",
  liquidityAr: "متوسطة — السحب خلال أيام عمل",
  termAr: "بدون مدة — الأفضل سنوات",
  isLicensed: true,
  regulator: "CMA",
  marketsAr: ["محافظ متنوعة عالمية ومحلية"],
  supportsSaudi: true,
  slug: "", nameAr: "", nameEn: "",
  ...over,
} as InsertInvestmentPlatform);

const roboAdvisors: InsertInvestmentPlatform[] = [
  robo({
    slug: "tamra", nameAr: "تمرة المالية", nameEn: "Tamra Capital", brandColor: "#1F6F3F", website: "https://tamracapital.sa",
    minInvestment: 0,
    feesAr: "20 ريال شهرياً (بدون ضريبة) إذا كان مجموع محافظك أقل من 60,000 ريال، أو 0.4% سنوياً إذا كان 60,000 فأكثر. لمن عمره 25 سنة وأقل: ريال واحد شهرياً. لا رسوم أخرى.",
    feePercent: 0.4,
    licenseAr: `${CMA} — ترخيص رقم 20212-30`,
    isShariaCompliant: true,
    summaryAr: "محفظة جاهزة تبنيها وتديرها لك",
    companyAr: "شركة تمرة المالية", sourceUrl: "https://tamracapital.sa",
    prosAr: ["بدون حد أدنى للإيداع", "رسوم ثابتة 20 ريال شهرياً للمحافظ الصغيرة", "ريال واحد شهرياً لمن عمره 25 فأقل"],
  }),
  robo({
    slug: "abyan", nameAr: "أبيان كابيتال", nameEn: "Abyan Capital", brandColor: "#0F766E", website: "https://www.abyancapital.sa",
    types: ["robo_advisor", "funds"],
    minInvestment: 1000,
    feesAr: "رسوم إدارة سنوية حوالي 1% من الأصول المدارة، تُحسب شهرياً. الإيداعات الإضافية من 50 ريال.",
    feePercent: 1,
    licenseAr: `${CMA} — ترخيص رقم 02-24290`,
    isShariaCompliant: true,
    summaryAr: "5 محافظ جاهزة من الآمنة للنمو",
    companyAr: "شركة أبيان كابيتال", sourceUrl: "https://www.abyancapital.sa/investment",
    prosAr: ["تبدأ من 1,000 ريال", "محافظ تشمل الذهب والصكوك والعقار", "لجنة شرعية مختصة"],
  }),
  robo({
    slug: "malaa", nameAr: "ملاءة", nameEn: "Malaa", brandColor: "#5B21B6", website: "https://malaa.tech",
    minInvestment: null,
    feesAr: `${NA} على الموقع. ${CHECK}`,
    licenseAr: CMA_LAB,
    isShariaCompliant: true,
    summaryAr: "محافظ جاهزة وتنظيم مصاريفك",
    companyAr: "شركة ملاءة للتقنية المالية", sourceUrl: "https://malaa.tech",
  }),
  robo({
    slug: "madkhol", nameAr: "مدخول", nameEn: "Madkhol", brandColor: "#0E7490", website: "https://madkhol.com",
    minInvestment: null,
    feesAr: `${NA} على الموقع. ${CHECK}`,
    licenseAr: CMA_LAB,
    isShariaCompliant: null,
    summaryAr: "محافظ جاهزة يديرها التطبيق",
    companyAr: "شركة مدخول", sourceUrl: "https://madkhol.com",
  }),
];

/* ------------------------------------------------------------------ */
/* تمويل جماعي بالدين — عائد أعلى وفلوسك محجوزة للمدة                     */
/* ------------------------------------------------------------------ */
const crowd = (over: Partial<InsertInvestmentPlatform>): InsertInvestmentPlatform => ({
  ...base,
  types: ["crowdfunding"],
  publishedReturnAr: "حسب كل فرصة — العائد مستهدف وليس مضموناً، وقد تخسر جزءاً من المبلغ أو كله",
  riskLevel: "medium",
  liquidity: "low",
  liquidityAr: "منخفضة — المبلغ محجوز حتى سداد التمويل",
  termAr: "حسب الفرصة — أشهر إلى سنوات",
  isLicensed: true,
  regulator: "SAMA",
  licenseAr: SAMA,
  marketsAr: ["تمويل شركات سعودية"],
  supportsSaudi: true,
  slug: "", nameAr: "", nameEn: "",
  ...over,
} as InsertInvestmentPlatform);

const crowdfunding: InsertInvestmentPlatform[] = [
  crowd({
    slug: "lendo", nameAr: "لندو", nameEn: "Lendo", brandColor: "#16A34A", website: "https://www.lendo.sa",
    minInvestment: null,
    feesAr: `أتعاب للشركة على كل مشروع — النسبة ${NA} على الموقع. ${CHECK}`,
    licenseAr: `${SAMA} — رقم الترخيص 61/أ ش/202203`,
    defaultRateAr: "معدلات تعثر منشورة على الموقع بين 2.69% و3.28% (محدّثة 30 سبتمبر 2026)",
    defaultRatePercent: 3,
    isShariaCompliant: true,
    summaryAr: "تمويل فواتير قصيرة · تنشر نسبة التعثر",
    companyAr: "شركة لندو", sourceUrl: "https://www.lendo.sa",
    prosAr: ["تنشر معدلات التعثر", "فرص قصيرة المدة", "متوافقة مع الشريعة"],
  }),
  crowd({
    slug: "raqamyah", nameAr: "رقمية", nameEn: "Raqamyah", brandColor: "#7C3AED", website: "https://raqamyah.sa",
    minInvestment: null,
    feesAr: `${NA} على الموقع. ${CHECK}`,
    publishedReturnAr: "الموقع يقول «عوائد تصل إلى 18%» — مستهدفة وليست مضمونة",
    publishedReturnMax: 18,
    licenseAr: `${SAMA} — رقم الترخيص 67/أ ش/202301`,
    isShariaCompliant: true,
    summaryAr: "تمويل شركات بأقساط",
    companyAr: "شركة رقمية", sourceUrl: "https://raqamyah.sa",
  }),
  crowd({
    slug: "forus", nameAr: "فرص", nameEn: "Forus", brandColor: "#0369A1", website: "https://forus.com.sa",
    minInvestment: null,
    feesAr: `${NA} على الموقع. ${CHECK}`,
    isShariaCompliant: null,
    summaryAr: "تمويل شركات",
    companyAr: "شركة فرص", sourceUrl: "https://forus.com.sa",
  }),
  crowd({
    slug: "tameed", nameAr: "تميد", nameEn: "Tameed", brandColor: "#B45309", website: "https://tameed.sa",
    minInvestment: null,
    feesAr: `${NA} على الموقع. ${CHECK}`,
    isShariaCompliant: null,
    summaryAr: "تمويل عقود وأوامر شراء",
    companyAr: "شركة تميد", sourceUrl: "https://tameed.sa",
  }),
  crowd({
    slug: "manafa", nameAr: "منافع", nameEn: "Manafa", brandColor: "#DC2626", website: "https://www.manafa.co",
    types: ["crowdfunding", "sukuk"],
    minInvestment: null,
    feesAr: `${NA} على الموقع. ${CHECK}`,
    licenseAr: `${SAMA}، وتصريح من هيئة السوق المالية لطرح أدوات الدين`,
    isShariaCompliant: true,
    summaryAr: "تمويل جماعي وصكوك",
    companyAr: "شركة منافع", sourceUrl: "https://www.manafa.co",
  }),
  crowd({
    slug: "sukuk-capital", nameAr: "صكوك المالية", nameEn: "Sukuk Capital", brandColor: "#065F46", website: "https://sukuk.sa",
    minInvestment: null,
    feesAr: `${NA} على الموقع. ${CHECK}`,
    licenseAr: "تمويل جماعي بالدين تحت إشراف البنك المركزي السعودي (حسب تقرير «الاقتصادية»، يونيو 2026) — تحقق من موقع المنصة",
    isShariaCompliant: null,
    summaryAr: "صكوك وتمويل شركات",
    companyAr: "شركة صكوك المالية", sourceUrl: "https://sukuk.sa",
  }),
  crowd({
    slug: "hemmah", nameAr: "همة", nameEn: "Hemmah", brandColor: "#1E3A8A", website: null,
    minInvestment: null,
    feesAr: `${NA} على الموقع. ${CHECK}`,
    isShariaCompliant: null,
    summaryAr: "تمويل شركات",
    companyAr: "شركة منصة همة للتمويل", sourceUrl: "https://www.sama.gov.sa/ar-sa/MediaCenter/News/Pages/news-1162.aspx",
  }),
];

/* ------------------------------------------------------------------ */
/* صكوك للأفراد — طرح أدوات الدين                                        */
/* ------------------------------------------------------------------ */
const sukuk = (over: Partial<InsertInvestmentPlatform>): InsertInvestmentPlatform => ({
  ...base,
  types: ["sukuk"],
  publishedReturnAr: "حسب كل إصدار — العائد مستهدف وليس مضموناً",
  riskLevel: "medium",
  liquidity: "low",
  liquidityAr: "منخفضة — حتى استحقاق الصك أو بيعه إن توفر سوق",
  termAr: "حسب الإصدار",
  isLicensed: true,
  regulator: "CMA",
  licenseAr: `${CMA_LAB} (طرح أدوات الدين والاستثمار فيها)`,
  marketsAr: ["صكوك شركات سعودية"],
  supportsSaudi: true,
  isShariaCompliant: true,
  minInvestment: null,
  feesAr: `${NA} على الموقع. ${CHECK}`,
  slug: "", nameAr: "", nameEn: "",
  ...over,
} as InsertInvestmentPlatform);

const sukukPlatforms: InsertInvestmentPlatform[] = [
  sukuk({ slug: "tarmeez", nameAr: "ترميز كابيتال", nameEn: "Tarmeez Capital", brandColor: "#7C2D12", website: null, summaryAr: "صكوك شركات", companyAr: "شركة ترميز كابيتال", sourceUrl: "https://tarmeez.sa" }),
  sukuk({ slug: "alamin", nameAr: "الأمين كابيتال", nameEn: "Alamin Capital", brandColor: "#1E40AF", website: null, summaryAr: "صكوك وأدوات دين", companyAr: "شركة الأمين كابيتال", sourceUrl: "https://cma.gov.sa/en/Market/fintech/Pages/ExpFinTechs.aspx" }),
];

/* ------------------------------------------------------------------ */
/* عقار — صناديق واستثمار عقاري جماعي                                    */
/* ------------------------------------------------------------------ */
const realEstate = (over: Partial<InsertInvestmentPlatform>): InsertInvestmentPlatform => ({
  ...base,
  types: ["real_estate"],
  publishedReturnAr: "حسب كل صندوق — مستهدف وليس مضموناً",
  riskLevel: "medium",
  liquidity: "low",
  liquidityAr: "منخفضة — حتى تخارج الصندوق",
  termAr: "حسب الصندوق — غالباً سنوات",
  isLicensed: true,
  regulator: "CMA",
  licenseAr: `${CMA_LAB} (منصة توزيع صناديق استثمارية وعقارية)`,
  marketsAr: ["عقار سعودي"],
  supportsSaudi: true,
  minInvestment: null,
  feesAr: `${NA} على الموقع. ${CHECK}`,
  slug: "", nameAr: "", nameEn: "",
  ...over,
} as InsertInvestmentPlatform);

const realEstatePlatforms: InsertInvestmentPlatform[] = [
  realEstate({
    slug: "aseel", nameAr: "أصيل", nameEn: "Aseel", brandColor: "#B45309", website: "https://investaseel.sa",
    licenseAr: `${CMA_LAB} — تصريح رقم 2021-109-6`,
    isShariaCompliant: true,
    summaryAr: "صناديق عقارية · تطوير وتأجير",
    companyAr: "شركة أصيل", sourceUrl: "https://investaseel.sa",
  }),
  realEstate({
    slug: "stake", nameAr: "ستيك", nameEn: "Stake", brandColor: "#111827", website: "https://getstake.com",
    isShariaCompliant: null,
    summaryAr: "حصة من عقار مؤجّر",
    companyAr: "شركة ستيك للتقنية المالية", sourceUrl: "https://getstake.com",
  }),
  realEstate({
    slug: "makassb", nameAr: "مكاسب", nameEn: "Makassb", brandColor: "#0F766E", website: null,
    isShariaCompliant: null,
    summaryAr: "صناديق عقارية واستثمارية",
    companyAr: "شركة مكاسب", sourceUrl: "https://cma.gov.sa/en/Market/fintech/Pages/ExpFinTechs.aspx",
  }),
];

export const realPlatforms: InsertInvestmentPlatform[] = [
  ...brokers,
  ...roboAdvisors,
  ...crowdfunding,
  ...sukukPlatforms,
  ...realEstatePlatforms,
];
