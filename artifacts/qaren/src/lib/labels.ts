import {
  CardCategory,
  CardStatus,
  CardType,
  CardNetwork,
  CardTier,
  OfferCategory,
  OfferBadge,
  OfferStatus,
  DiscountType,
  InvestmentType,
  RiskLevel,
  Liquidity,
  Regulator,
  SpendCategory,
  AlertType,
  ProductStatus,
  MetricType,
  CardSort,
  OfferSort,
  PlatformSort,
  UserRole,
  EntityType,
  InsuranceType,
  LoanType,
} from '@workspace/api-client-react';

export const CARD_CATEGORY_LABELS: Record<CardCategory, string> = {
  [CardCategory.cashback]: 'كاش باك',
  [CardCategory.travel]: 'سفر',
  [CardCategory.miles]: 'أميال',
  [CardCategory.no_fee]: 'بدون رسوم سنوية',
  [CardCategory.dining]: 'مطاعم',
  [CardCategory.shopping]: 'تسوق',
  [CardCategory.premium]: 'بريميوم',
  [CardCategory.islamic]: 'متوافقة مع الشريعة',
  [CardCategory.starter]: 'للمبتدئين',
};

export const CARD_NETWORK_LABELS: Record<CardNetwork, string> = {
  [CardNetwork.visa]: 'Visa',
  [CardNetwork.mastercard]: 'Mastercard',
  [CardNetwork.amex]: 'American Express',
  [CardNetwork.mada]: 'مدى',
};

export const CARD_TIER_LABELS: Record<CardTier, string> = {
  [CardTier.classic]: 'كلاسيك',
  [CardTier.gold]: 'ذهبية',
  [CardTier.platinum]: 'بلاتينية',
  [CardTier.signature]: 'سيجنتشر',
  [CardTier.infinite]: 'إنفينيت',
  [CardTier.world]: 'وورلد',
  [CardTier.world_elite]: 'وورلد إيليت',
};

/** Who a card accepts (card side). */
export const APPLICANT_RESIDENCY_LABELS: Record<"saudi" | "resident" | "both", string> = {
  saudi: "السعوديون فقط",
  resident: "المقيمون فقط",
  both: "السعوديون والمقيمون",
};

/** Employment sectors, as the visitor picks them and as a card accepts them. */
export const EMPLOYER_TYPE_LABELS: Record<"government" | "private" | "military" | "self_employed" | "retired", string> = {
  government: "قطاع حكومي",
  private: "قطاع خاص",
  military: "قطاع عسكري",
  self_employed: "عمل حر",
  retired: "متقاعد",
};

export const OFFER_CATEGORY_LABELS: Record<OfferCategory, string> = {
  [OfferCategory.travel]: 'سفر',
  [OfferCategory.hotels]: 'فنادق',
  [OfferCategory.flights]: 'طيران',
  [OfferCategory.dining]: 'مطاعم',
  [OfferCategory.shopping]: 'تسوق',
  [OfferCategory.fashion]: 'أزياء',
  [OfferCategory.electronics]: 'إلكترونيات',
  [OfferCategory.entertainment]: 'ترفيه',
  [OfferCategory.cars]: 'سيارات',
  [OfferCategory.delivery]: 'توصيل',
  [OfferCategory.health_beauty]: 'صحة وجمال',
};

export const OFFER_BADGE_LABELS: Record<OfferBadge, string> = {
  [OfferBadge.new]: 'جديد',
  [OfferBadge.exclusive]: 'لعملاء البنك',
  [OfferBadge.ending_soon]: 'ينتهي قريباً',
  [OfferBadge.top_discount]: 'أعلى خصم',
  [OfferBadge.popular]: 'شائع',
};

export const OFFER_STATUS_LABELS: Record<OfferStatus, string> = {
  [OfferStatus.active]: 'نشط',
  [OfferStatus.expired]: 'منتهي',
  [OfferStatus.upcoming]: 'قادم',
  [OfferStatus.uncertain]: 'غير مؤكد',
  [OfferStatus.draft]: 'مسودة',
  [OfferStatus.paused]: 'موقوف مؤقتاً',
  [OfferStatus.archived]: 'مؤرشف',
};

export const CARD_STATUS_LABELS: Record<CardStatus, string> = {
  [CardStatus.active]: 'متاحة',
  [CardStatus.discontinued]: 'متوقفة',
  [CardStatus.upcoming]: 'قادمة',
};

export const CARD_TYPE_LABELS: Record<CardType, string> = {
  [CardType.credit]: 'ائتمانية',
  [CardType.charge]: 'دفع آجل',
  [CardType.prepaid]: 'مسبقة الدفع',
  [CardType.debit]: 'مدى / خصم مباشر',
};

export const DISCOUNT_TYPE_LABELS: Record<DiscountType, string> = {
  [DiscountType.percent]: 'خصم بنسبة',
  [DiscountType.fixed]: 'خصم ثابت',
  [DiscountType.cashback]: 'كاش باك',
  [DiscountType.points]: 'نقاط',
  [DiscountType.other]: 'أخرى',
};

export const INVESTMENT_TYPE_LABELS: Record<InvestmentType, string> = {
  [InvestmentType.saudi_stocks]: 'أسهم سعودية',
  [InvestmentType.us_stocks]: 'أسهم أمريكية',
  [InvestmentType.sukuk]: 'صكوك',
  [InvestmentType.crowdfunding]: 'تمويل جماعي',
  [InvestmentType.real_estate]: 'عقار',
  [InvestmentType.robo_advisor]: 'مستشار آلي',
  [InvestmentType.funds]: 'صناديق استثمارية',
  [InvestmentType.savings]: 'ادخار',
};

export const RISK_LEVEL_LABELS: Record<RiskLevel, string> = {
  [RiskLevel.low]: 'منخفضة',
  [RiskLevel.medium]: 'متوسطة',
  [RiskLevel.high]: 'مرتفعة',
};

export const LIQUIDITY_LABELS: Record<Liquidity, string> = {
  [Liquidity.high]: 'عالية',
  [Liquidity.medium]: 'متوسطة',
  [Liquidity.low]: 'منخفضة',
};

export const REGULATOR_LABELS: Record<Regulator, string> = {
  [Regulator.CMA]: 'هيئة السوق المالية',
  [Regulator.SAMA]: 'البنك المركزي السعودي',
  [Regulator.other]: 'جهة تنظيمية أخرى',
  [Regulator.none]: 'غير مرخصة',
};

export const SPEND_CATEGORY_LABELS: Record<SpendCategory, string> = {
  [SpendCategory.dining]: 'المطاعم',
  [SpendCategory.travel]: 'السفر',
  [SpendCategory.groceries]: 'البقالة',
  [SpendCategory.fuel]: 'البنزين',
  [SpendCategory.online]: 'التسوّق أونلاين',
  [SpendCategory.shopping]: 'التسوّق',
  [SpendCategory.international]: 'الصرف برا',
  [SpendCategory.other]: 'أخرى',
};

export const ALERT_TYPE_LABELS: Record<AlertType, string> = {
  [AlertType.new_offer_on_card]: 'عرض جديد على بطاقتك',
  [AlertType.offer_expiring]: 'عرض ينتهي قريباً',
  [AlertType.fee_updated]: 'تحديث في الرسوم',
  [AlertType.new_opportunity]: 'فرصة استثمارية جديدة',
  [AlertType.system]: 'إشعار من ريال+',
};

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  [ProductStatus.open]: 'متاح للاستثمار',
  [ProductStatus.funded]: 'مكتمل',
  [ProductStatus.closed]: 'مغلق',
};

export const METRIC_TYPE_LABELS: Record<MetricType, string> = {
  [MetricType.published_return]: 'العائد المعلن',
  [MetricType.default_rate]: 'نسبة التعثر المعلنة',
  [MetricType.opportunities]: 'عدد الفرص',
  [MetricType.funded_volume]: 'حجم التمويل',
};

export const CARD_SORT_LABELS: Record<CardSort, string> = {
  [CardSort.best]: 'الأفضل',
  [CardSort.cashback]: 'الأعلى كاش باك',
  [CardSort.lowest_fee]: 'الأقل رسوماً',
  [CardSort.popular]: 'الأكثر شيوعاً',
  [CardSort.newest]: 'الأحدث',
};

export const OFFER_SORT_LABELS: Record<OfferSort, string> = {
  [OfferSort.newest]: 'الأحدث',
  [OfferSort.highest_discount]: 'الأعلى خصماً',
  [OfferSort.expiring_soon]: 'الأقرب انتهاءً',
  [OfferSort.popular]: 'الأكثر مشاهدة',
  [OfferSort.lowest_min_spend]: 'الأقل حداً أدنى',
};

export const PLATFORM_SORT_LABELS: Record<PlatformSort, string> = {
  [PlatformSort.best]: 'الأفضل',
  [PlatformSort.lowest_fee]: 'الأقل رسوماً',
  [PlatformSort.lowest_min]: 'الأقل حداً أدنى',
  [PlatformSort.popular]: 'الأكثر شيوعاً',
  [PlatformSort.newest]: 'الأحدث',
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.user]: 'مستخدم',
  [UserRole.admin]: 'مشرف',
};

export const ENTITY_TYPE_LABELS: Record<EntityType, string> = {
  [EntityType.bank]: 'بنك',
  [EntityType.card]: 'بطاقة',
  [EntityType.company]: 'شركة',
  [EntityType.offer]: 'عرض',
  [EntityType.platform]: 'منصة استثمارية',
  [EntityType.product]: 'منتج استثماري',
};

export const INSURANCE_TYPE_LABELS: Record<InsuranceType, string> = {
  [InsuranceType.motor_comprehensive]: 'تأمين شامل للمركبات',
  [InsuranceType.motor_tpl]: 'تأمين ضد الغير',
  [InsuranceType.medical]: 'تأمين طبي',
  [InsuranceType.travel]: 'تأمين سفر',
  [InsuranceType.home]: 'تأمين المنازل',
};

/** Short labels for chips and the type picker. */
export const INSURANCE_TYPE_SHORT_LABELS: Record<InsuranceType, string> = {
  [InsuranceType.motor_comprehensive]: 'مركبات شامل',
  [InsuranceType.motor_tpl]: 'ضد الغير',
  [InsuranceType.medical]: 'طبي',
  [InsuranceType.travel]: 'سفر',
  [InsuranceType.home]: 'منازل',
};

export const LOAN_TYPE_LABELS: Record<LoanType, string> = {
  [LoanType.personal]: 'تمويل شخصي',
  [LoanType.auto]: 'تمويل سيارات',
  [LoanType.home]: 'تمويل عقاري',
};

/* «نجوم ريال+» — wording shared by the member pages and admin. */
export const POINTS_PRODUCT_TYPE_LABELS: Record<"card" | "loan" | "insurance" | "platform", string> = {
  card: "بطاقة",
  loan: "تمويل",
  insurance: "تأمين",
  platform: "منصة استثمار",
};
export const POINTS_CLAIM_STATUS_LABELS: Record<"pending" | "approved" | "rejected" | "reversed", string> = {
  pending: "قيد المراجعة",
  approved: "مقبول",
  rejected: "مرفوض",
  reversed: "أُلغيت نقاطه",
};
export const POINTS_LEDGER_KIND_LABELS: Record<"earn" | "reverse" | "reserve" | "spend" | "refund", string> = {
  earn: "نقاط مكتسبة",
  reverse: "نقاط ملغاة",
  reserve: "محجوزة لمكافأة",
  spend: "مكافأة أُرسلت",
  refund: "نقاط مُعادة",
};
export const POINTS_REDEMPTION_STATUS_LABELS: Record<"requested" | "sent" | "rejected", string> = {
  requested: "قيد التجهيز",
  sent: "أُرسلت",
  rejected: "رُفضت وأُعيدت النقاط",
};
