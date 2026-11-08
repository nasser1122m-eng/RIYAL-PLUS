import type {
  CardCategory,
  CardNetwork,
  CardTier,
  InvestmentType,
  Liquidity,
  OfferBadge,
  OfferCategory,
  RiskLevel,
  SpendCategory,
} from "./api-types";

export const CARD_CATEGORY_LABELS: Record<CardCategory, string> = {
  cashback: "كاش باك",
  travel: "سفر",
  miles: "أميال",
  no_fee: "بدون رسوم سنوية",
  dining: "مطاعم",
  shopping: "تسوق",
  premium: "بريميوم",
  islamic: "متوافقة مع الشريعة",
  starter: "للمبتدئين",
};

export const CARD_NETWORK_LABELS: Record<CardNetwork, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  mada: "مدى",
};

export const CARD_TIER_LABELS: Record<CardTier, string> = {
  classic: "كلاسيك",
  gold: "ذهبية",
  platinum: "بلاتينية",
  signature: "سيجنتشر",
  infinite: "إنفينيت",
  world: "وورلد",
  world_elite: "وورلد إيليت",
};

export const OFFER_CATEGORY_LABELS: Record<OfferCategory, string> = {
  travel: "سفر",
  hotels: "فنادق",
  flights: "طيران",
  dining: "مطاعم",
  shopping: "تسوق",
  fashion: "أزياء",
  electronics: "إلكترونيات",
  entertainment: "ترفيه",
  cars: "سيارات",
  delivery: "توصيل",
  health_beauty: "صحة وجمال",
};

export const OFFER_BADGE_LABELS: Record<OfferBadge, string> = {
  new: "جديد",
  exclusive: "حصري",
  ending_soon: "ينتهي قريباً",
  top_discount: "أعلى خصم",
  popular: "شائع",
};

export const INVESTMENT_TYPE_LABELS: Record<InvestmentType, string> = {
  saudi_stocks: "أسهم سعودية",
  us_stocks: "أسهم أمريكية",
  sukuk: "صكوك",
  crowdfunding: "تمويل جماعي",
  real_estate: "عقار",
  robo_advisor: "مستشار آلي",
  funds: "صناديق استثمارية",
  savings: "ادخار",
};

export const RISK_LEVEL_LABELS: Record<RiskLevel, string> = {
  low: "منخفضة",
  medium: "متوسطة",
  high: "مرتفعة",
};

export const LIQUIDITY_LABELS: Record<Liquidity, string> = {
  high: "عالية",
  medium: "متوسطة",
  low: "منخفضة",
};

export const SPEND_CATEGORY_LABELS: Record<SpendCategory, string> = {
  dining: "مطاعم",
  travel: "سفر",
  groceries: "بقالة",
  fuel: "وقود",
  online: "تسوق إلكتروني",
  shopping: "تسوق",
  international: "مشتريات دولية",
  other: "أخرى",
};