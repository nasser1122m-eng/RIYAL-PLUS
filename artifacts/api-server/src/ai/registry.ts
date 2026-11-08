/**
 * Static definitions for the AI team: who the eight employees are, what they
 * are responsible for, and the Arabic labels used everywhere in the admin.
 *
 * Nothing here talks to the database or an LLM — it is pure configuration so
 * both the runtime and the admin API describe the team the same way.
 */
import type {
  AgentConfig,
  AgentKey,
  EntityType,
  ScheduleKind,
  TaskStatus,
  TaskType,
} from "@workspace/db";

export interface AgentDefinition {
  key: AgentKey;
  nameAr: string;
  roleAr: string;
  descriptionAr: string;
  responsibilitiesAr: string[];
  defaultSchedule: ScheduleKind;
  defaultConfig: AgentConfig;
}

const ALL_AGENT_DEFINITIONS: readonly AgentDefinition[] = [
  {
    key: "cards_agent",
    nameAr: "موظف البطاقات",
    roleAr: "متابعة البطاقات الائتمانية",
    descriptionAr:
      "يتابع صفحات البنوك الرسمية، يكتشف البطاقات الجديدة، ويرصد أي تغيير في الرسوم أو المزايا أو الشروط ويقترحه للمراجعة.",
    responsibilitiesAr: [
      "اكتشاف البطاقات الجديدة من صفحات البنوك الرسمية",
      "رصد تغييرات الرسوم السنوية ورسوم البطاقة الإضافية والعمليات الدولية",
      "تحديث المزايا والشروط والحد الأدنى للراتب عند تغيّرها",
      "الإشارة إلى البطاقات التي اختفت من موقع البنك للمراجعة",
    ],
    defaultSchedule: "weekly",
    defaultConfig: { model: "gpt-6-astra", batchSize: 3, maxFetchesPerTask: 4, staleAfterDays: 30 },
  },
  {
    key: "offers_agent",
    nameAr: "موظف العروض",
    roleAr: "متابعة عروض الشركات",
    descriptionAr:
      "يتابع صفحات عروض البنوك والشركات، يكتشف العروض الجديدة، ويميّز العروض المنتهية ويؤرشفها بدل حذفها.",
    responsibilitiesAr: [
      "اكتشاف العروض الجديدة من مصادر الشركات والبنوك",
      "تحديث تفاصيل العروض القائمة (الخصم، الشروط، البطاقات المؤهلة)",
      "رصد العروض المنتهية يومياً وأرشفتها",
      "وضع علامة «غير مؤكد» على العروض التي لا يمكن التأكد منها",
    ],
    defaultSchedule: "daily",
    defaultConfig: { model: "gpt-6-astra", batchSize: 3, maxFetchesPerTask: 4, staleAfterDays: 7 },
  },
  {
    key: "investment_agent",
    nameAr: "موظف منصات الاستثمار",
    roleAr: "متابعة منصات الاستثمار",
    descriptionAr:
      "يتابع المنصات الاستثمارية المرخصة، ويرصد تغييرات الرسوم والحد الأدنى للاستثمار ومتطلبات فتح الحساب.",
    responsibilitiesAr: [
      "متابعة الرسوم (الاشتراك، الإدارة، التداول، الإيداع، السحب)",
      "متابعة الحد الأدنى للاستثمار ومتطلبات فتح الحساب",
      "التحقق من حالة الترخيص لدى هيئة السوق المالية أو البنك المركزي",
      "رصد المنتجات والأسواق الجديدة المتاحة",
    ],
    defaultSchedule: "weekly",
    defaultConfig: { batchSize: 3, maxFetchesPerTask: 4, staleAfterDays: 30 },
  },
  {
    key: "verification_agent",
    nameAr: "موظف التحقق",
    roleAr: "التحقق من صحة البيانات",
    descriptionAr:
      "يعيد فحص كل تغيير مقترح مقابل المصدر الرسمي قبل أن يصل إليك، ويحدد درجة الثقة، ويحوّل ما لا يمكن تأكيده إلى «يحتاج مراجعة».",
    responsibilitiesAr: [
      "مطابقة كل قيمة مقترحة مع نص المصدر الرسمي",
      "ترتيب المصادر حسب الموثوقية: الموقع الرسمي ثم الشروط الرسمية ثم الجهة التنظيمية",
      "اكتشاف التعارض بين المصادر وإيقاف النشر عند وجوده",
      "تسجيل نتيجة التحقق ودرجة الثقة لكل طلب تغيير",
    ],
    defaultSchedule: "daily",
    defaultConfig: { batchSize: 10, maxFetchesPerTask: 3 },
  },
  {
    key: "content_agent",
    nameAr: "موظف المحتوى",
    roleAr: "كتابة الملخصات العربية",
    descriptionAr:
      "يحوّل البيانات الموثقة إلى ملخصات عربية واضحة ونقاط مميزات وعيوب، ولا يكتب أي رقم غير موجود في البيانات.",
    responsibilitiesAr: [
      "كتابة ملخص عربي واضح لكل بطاقة ومنصة من البيانات الموثقة فقط",
      "صياغة المميزات والعيوب بلغة محايدة",
      "عدم اختراع أي رقم أو ميزة غير موجودة في السجل",
      "إرسال المحتوى كطلب تغيير يحتاج موافقتك",
    ],
    defaultSchedule: "weekly",
    defaultConfig: { batchSize: 3 },
  },
  {
    key: "comparison_agent",
    nameAr: "موظف المقارنات",
    roleAr: "حساب الترتيبات والمقارنات",
    descriptionAr:
      "يحسب ترتيب «الأفضل لـ…» بقواعد حسابية ثابتة قابلة للتعديل من الإعدادات، ويكشف البيانات الناقصة التي تمنع المقارنة العادلة.",
    responsibilitiesAr: [
      "حساب أفضل بطاقة لكل فئة (استرداد نقدي، سفر، بدون رسوم…) بقواعد ثابتة",
      "حساب أفضل منصة حسب الرسوم والحد الأدنى والترخيص",
      "الإبلاغ عن السجلات التي تنقصها بيانات أساسية",
      "لا يستخدم الذكاء الاصطناعي في الحساب — القواعد حسابية بالكامل",
    ],
    defaultSchedule: "weekly",
    defaultConfig: {},
  },
  {
    key: "seo_agent",
    nameAr: "موظف SEO",
    roleAr: "اقتراح صفحات ومحتوى للبحث",
    descriptionAr:
      "يقترح صفحات مقارنة ومقالات مبنية على البيانات الموثقة فقط، وكل مسودة تبقى «مسودة تحتاج موافقة» ولا تُنشر تلقائياً.",
    responsibilitiesAr: [
      "اقتراح صفحات مثل «أفضل بطاقة استرداد نقدي في السعودية»",
      "كتابة مسودات عربية مبنية على السجلات الموثقة",
      "اقتراح الكلمات المفتاحية والوصف التعريفي",
      "لا يُنشر أي شيء دون موافقتك",
    ],
    defaultSchedule: "weekly",
    defaultConfig: { batchSize: 2 },
  },
  {
    key: "manager_agent",
    nameAr: "مدير فريق الذكاء الاصطناعي",
    roleAr: "توزيع المهام ومتابعتها",
    descriptionAr:
      "ينشئ المهام ويوزعها على الموظفين، يعيد المحاولة عند الأخطاء الآمنة، يوقف العمل عند التعارض، ويمنع تكرار العمل أو الكتابة فوق نفس السجل.",
    responsibilitiesAr: [
      "إنشاء مهام المتابعة للسجلات القديمة أو غير الموثقة",
      "تحويل المهام بين الموظفين حسب حالتها",
      "إعادة المحاولة عند الأخطاء المؤقتة وإيقاف المهام العالقة",
      "اكتشاف التعارض وتحويله للمراجعة البشرية",
      "كتابة ملخص يومي بما أنجزه الفريق",
    ],
    defaultSchedule: "daily",
    defaultConfig: { batchSize: 5, staleAfterDays: 30 },
  },
];

/** Catalogue records are maintained manually; only editorial automation remains. */
export const AGENT_DEFINITIONS: readonly AgentDefinition[] =
  ALL_AGENT_DEFINITIONS.filter(
    (agent) => agent.key === "content_agent" || agent.key === "seo_agent",
  );

export const AGENT_BY_KEY: Record<AgentKey, AgentDefinition> = Object.fromEntries(
  AGENT_DEFINITIONS.map((a) => [a.key, a]),
) as Record<AgentKey, AgentDefinition>;

export const agentName = (key: AgentKey | null | undefined): string =>
  key ? AGENT_BY_KEY[key]?.nameAr ?? key : "";

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  new: "جديدة",
  researching: "قيد البحث",
  ready_for_verification: "بانتظار التحقق",
  verifying: "قيد التحقق",
  verified: "تم التحقق",
  content_generation: "قيد كتابة المحتوى",
  ready_for_approval: "بانتظار موافقتك",
  approved: "تمت الموافقة",
  published: "تم النشر",
  rejected: "مرفوضة",
  error: "خطأ",
  needs_human_review: "تحتاج مراجعة بشرية",
  conflict: "تعارض",
  expired: "منتهية",
  archived: "مؤرشفة",
};

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  research_entity: "مراجعة سجل",
  discover_entities: "اكتشاف سجلات جديدة",
  check_expired_offers: "فحص العروض المنتهية",
  verify_change_request: "التحقق من تغيير مقترح",
  generate_content: "كتابة محتوى",
  run_comparisons: "حساب المقارنات",
  draft_seo: "مسودة SEO",
  orchestrate: "تنسيق الفريق",
};

/** Statuses after which a task no longer moves. */
export const TERMINAL_TASK_STATUSES: readonly TaskStatus[] = [
  "published",
  "rejected",
  "expired",
  "archived",
];

/** Statuses that mean "someone still has to do something". */
export const OPEN_TASK_STATUSES: readonly TaskStatus[] = [
  "new",
  "researching",
  "ready_for_verification",
  "verifying",
  "verified",
  "content_generation",
  "ready_for_approval",
  "approved",
  "error",
  "needs_human_review",
  "conflict",
];

export const ENTITY_LABELS: Record<EntityType, string> = {
  bank: "بنك",
  card: "بطاقة",
  company: "شركة",
  offer: "عرض",
  platform: "منصة استثمار",
  product: "منتج استثماري",
};

/**
 * Arabic labels for record fields, used in diffs, history and admin tables.
 * Unknown fields fall back to the raw key.
 */
export const FIELD_LABELS: Record<EntityType, Record<string, string>> = {
  bank: {
    nameAr: "الاسم",
    nameEn: "الاسم بالإنجليزية",
    shortNameAr: "الاسم المختصر",
    website: "الموقع",
    isIslamic: "إسلامي",
    logoUrl: "الشعار",
    logoAltAr: "الوصف البديل للشعار",
    sourceUrl: "رابط المصدر",
  },
  company: {
    nameAr: "الاسم",
    nameEn: "الاسم بالإنجليزية",
    category: "الفئة",
    website: "الموقع",
    descriptionAr: "الوصف",
    logoUrl: "الشعار",
    logoAltAr: "الوصف البديل للشعار",
    sourceUrl: "رابط المصدر",
  },
  card: {
    nameAr: "اسم البطاقة",
    nameEn: "الاسم بالإنجليزية",
    imageUrl: "صورة البطاقة",
    imageAltAr: "الوصف البديل للصورة",
    bankId: "البنك",
    network: "الشبكة",
    tier: "الفئة",
    cardType: "نوع البطاقة",
    status: "الحالة",
    annualFee: "الرسوم السنوية",
    firstYearFree: "السنة الأولى مجاناً",
    additionalCardFee: "رسوم البطاقة الإضافية",
    minSalary: "الحد الأدنى للراتب",
    eligibilityAr: "شروط الأهلية",
    cashbackRate: "نسبة الاسترداد النقدي",
    cashbackMaxMonthly: "الحد الأقصى للاسترداد الشهري",
    pointsProgram: "برنامج النقاط",
    pointsPerRiyal: "النقاط لكل ريال",
    pointValueSar: "قيمة النقطة",
    milesProgram: "برنامج الأميال",
    milesPerRiyal: "الأميال لكل ريال",
    loungeAccess: "دخول صالات المطارات",
    loungeVisitsPerYear: "عدد زيارات الصالات سنوياً",
    foreignTxFee: "رسوم العمليات الدولية",
    cashWithdrawalFeeAr: "رسوم السحب النقدي",
    installmentAr: "برنامج التقسيط",
    purchaseProtectionAr: "حماية المشتريات",
    travelInsuranceAr: "تأمين السفر",
    applePay: "Apple Pay",
    samsungPay: "Samsung Pay",
    digitalWalletsAr: "المحافظ الرقمية",
    benefitsAr: "المزايا",
    travelBenefitsAr: "مزايا السفر",
    insuranceBenefitsAr: "مزايا التأمين",
    limitationsAr: "القيود",
    welcomeBonusAr: "المكافأة الترحيبية",
    currentOfferAr: "العرض الحالي",
    categories: "التصنيفات",
    isIslamic: "متوافقة مع الشريعة",
    summaryAr: "الملخص",
    prosAr: "المميزات",
    consAr: "العيوب",
    earnRates: "معدلات الكسب",
    rating: "التقييم",
    termsUrl: "رابط الشروط والأحكام",
    applyUrl: "رابط التقديم",
    sourceUrl: "رابط المصدر الرسمي",
  },
  offer: {
    titleAr: "عنوان العرض",
    imageUrl: "صورة العرض",
    imageAltAr: "الوصف البديل للصورة",
    descriptionAr: "الوصف",
    companyId: "الشركة",
    category: "الفئة",
    discountType: "نوع الخصم",
    discountPercent: "نسبة الخصم",
    discountValueAr: "قيمة الخصم",
    cashbackPercent: "نسبة الاسترداد",
    bankId: "البنك",
    eligibleCardIds: "البطاقات المؤهلة",
    eligibilityAr: "شروط الأهلية",
    promoCode: "كود الخصم",
    minSpend: "الحد الأدنى للإنفاق",
    maxDiscount: "الحد الأقصى للخصم",
    maxUses: "عدد مرات الاستخدام",
    regionsAr: "النطاق الجغرافي",
    startsAt: "تاريخ البداية",
    expiresAt: "تاريخ الانتهاء",
    termsAr: "الشروط",
    status: "الحالة",
    sourceUrl: "رابط المصدر",
  },
  platform: {
    nameAr: "اسم المنصة",
    nameEn: "الاسم بالإنجليزية",
    logoUrl: "الشعار",
    logoAltAr: "الوصف البديل للشعار",
    companyAr: "الشركة المشغلة",
    website: "الموقع",
    types: "أنواع الاستثمار",
    marketsAr: "الأسواق",
    supportsSaudi: "السوق السعودي",
    supportsUs: "السوق الأمريكي",
    supportsInternational: "أسواق دولية",
    minInvestment: "الحد الأدنى للاستثمار",
    accountOpeningAr: "متطلبات فتح الحساب",
    feesAr: "الرسوم",
    feePercent: "نسبة الرسوم",
    depositMethodsAr: "طرق الإيداع",
    withdrawalMethodsAr: "طرق السحب",
    publishedReturnAr: "العائد المعلن",
    publishedReturnMin: "أدنى عائد معلن",
    publishedReturnMax: "أعلى عائد معلن",
    defaultRateAr: "نسبة التعثر",
    riskLevel: "مستوى المخاطر",
    liquidity: "السيولة",
    termAr: "المدة",
    isLicensed: "مرخصة",
    regulator: "الجهة التنظيمية",
    licenseAr: "الترخيص",
    isShariaCompliant: "متوافقة مع الشريعة",
    promotionsAr: "العروض الترويجية",
    riskNotesAr: "ملاحظات المخاطر",
    summaryAr: "الملخص",
    prosAr: "المميزات",
    consAr: "العيوب",
    rating: "التقييم",
    sourceUrl: "رابط المصدر الرسمي",
  },
  product: {
    nameAr: "اسم المنتج",
    platformId: "منصة الاستثمار",
    type: "نوع الاستثمار",
    expectedReturnAr: "العائد المتوقع",
    expectedReturnPercent: "نسبة العائد المتوقع",
    termMonths: "مدة الاستثمار بالشهور",
    minInvestment: "الحد الأدنى للاستثمار",
    riskLevel: "مستوى المخاطر",
    status: "حالة المنتج",
    fundedPercent: "نسبة التمويل",
    closesAt: "تاريخ الإغلاق",
    isShariaCompliant: "متوافق مع الشريعة",
    source: "المصدر",
    sourceUrl: "رابط المصدر الرسمي",
  },
};

export const fieldLabel = (entityType: EntityType, field: string): string =>
  FIELD_LABELS[entityType]?.[field] ?? field;

/**
 * Fields whose change always needs explicit human approval. Anything that a
 * reader could lose money by trusting is major.
 */
export const MAJOR_FIELDS: Record<EntityType, ReadonlySet<string>> = {
  bank: new Set(["nameAr", "isIslamic"]),
  company: new Set(["nameAr", "category"]),
  card: new Set([
    "annualFee",
    "firstYearFree",
    "additionalCardFee",
    "minSalary",
    "cashbackRate",
    "cashbackMaxMonthly",
    "pointsPerRiyal",
    "pointValueSar",
    "milesPerRiyal",
    "foreignTxFee",
    "cashWithdrawalFeeAr",
    "loungeAccess",
    "loungeVisitsPerYear",
    "welcomeBonusAr",
    "status",
    "isIslamic",
    "eligibilityAr",
  ]),
  offer: new Set([
    "discountPercent",
    "discountValueAr",
    "cashbackPercent",
    "minSpend",
    "maxDiscount",
    "expiresAt",
    "startsAt",
    "status",
    "promoCode",
    "eligibleCardIds",
  ]),
  platform: new Set([
    "minInvestment",
    "feesAr",
    "feePercent",
    "publishedReturnAr",
    "publishedReturnMin",
    "publishedReturnMax",
    "defaultRateAr",
    "isLicensed",
    "regulator",
    "licenseAr",
    "isShariaCompliant",
    "riskLevel",
  ]),
  product: new Set([
    "expectedReturnAr",
    "expectedReturnPercent",
    "termMonths",
    "minInvestment",
    "riskLevel",
    "status",
    "fundedPercent",
    "closesAt",
    "isShariaCompliant",
  ]),
};

/**
 * Fields an agent is allowed to propose from a web source. Anything else
 * (ids, colours, ratings, internal scores) is admin-only.
 */
export const RESEARCHABLE_FIELDS: Record<EntityType, readonly string[]> = {
  bank: ["nameEn", "website", "isIslamic"],
  company: ["nameEn", "website", "descriptionAr"],
  card: [
    "nameEn",
    "imageUrl",
    "network",
    "tier",
    "cardType",
    "status",
    "annualFee",
    "firstYearFree",
    "additionalCardFee",
    "minSalary",
    "eligibilityAr",
    "cashbackRate",
    "cashbackMaxMonthly",
    "pointsProgram",
    "pointsPerRiyal",
    "milesProgram",
    "milesPerRiyal",
    "loungeAccess",
    "loungeVisitsPerYear",
    "foreignTxFee",
    "cashWithdrawalFeeAr",
    "installmentAr",
    "purchaseProtectionAr",
    "travelInsuranceAr",
    "applePay",
    "samsungPay",
    "digitalWalletsAr",
    "benefitsAr",
    "travelBenefitsAr",
    "insuranceBenefitsAr",
    "limitationsAr",
    "welcomeBonusAr",
    "currentOfferAr",
    "isIslamic",
    "termsUrl",
    "applyUrl",
  ],
  offer: [
    "titleAr",
    "descriptionAr",
    "discountType",
    "discountPercent",
    "discountValueAr",
    "cashbackPercent",
    "eligibilityAr",
    "promoCode",
    "minSpend",
    "maxDiscount",
    "maxUses",
    "regionsAr",
    "startsAt",
    "expiresAt",
    "termsAr",
    "status",
  ],
  platform: [
    "nameEn",
    "companyAr",
    "website",
    "types",
    "marketsAr",
    "supportsSaudi",
    "supportsUs",
    "supportsInternational",
    "minInvestment",
    "accountOpeningAr",
    "feesAr",
    "feePercent",
    "depositMethodsAr",
    "withdrawalMethodsAr",
    "publishedReturnAr",
    "publishedReturnMin",
    "publishedReturnMax",
    "defaultRateAr",
    "riskLevel",
    "liquidity",
    "termAr",
    "isLicensed",
    "regulator",
    "licenseAr",
    "isShariaCompliant",
    "promotionsAr",
  ],
  product: [
    "nameAr",
    "type",
    "expectedReturnAr",
    "expectedReturnPercent",
    "termMonths",
    "minInvestment",
    "riskLevel",
    "status",
    "fundedPercent",
    "closesAt",
    "isShariaCompliant",
    "sourceUrl",
  ],
};

/** Text fields the content agent is allowed to (re)write. */
export const CONTENT_FIELDS: Record<EntityType, readonly string[]> = {
  bank: [],
  company: ["descriptionAr"],
  card: ["summaryAr", "prosAr", "consAr"],
  offer: ["descriptionAr"],
  platform: ["summaryAr", "prosAr", "consAr", "riskNotesAr"],
  product: [],
};

/** Source trust order — lower is more trusted. */
export const SOURCE_PRIORITY: Record<string, number> = {
  official_website: 1,
  official_terms: 2,
  regulator: 3,
  press_release: 4,
  trusted_secondary: 5,
  other: 6,
};

export const SOURCE_TYPE_LABELS: Record<string, string> = {
  official_website: "الموقع الرسمي",
  official_terms: "الشروط والأحكام الرسمية",
  regulator: "الجهة التنظيمية",
  press_release: "بيان صحفي",
  trusted_secondary: "مصدر ثانوي موثوق",
  other: "مصدر آخر",
};

export const DEFAULT_MODEL = "gpt-6-astra";
export const CHEAP_MODEL = "gpt-5.4-mini";
