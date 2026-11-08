export type VerificationStatus = "demo" | "verified" | "pending_review";
export type CardNetwork = "visa" | "mastercard" | "amex" | "mada";
export type CardTier =
  | "classic"
  | "gold"
  | "platinum"
  | "signature"
  | "infinite"
  | "world"
  | "world_elite";
export type CardCategory =
  | "cashback"
  | "travel"
  | "miles"
  | "no_fee"
  | "dining"
  | "shopping"
  | "premium"
  | "islamic"
  | "starter";
export type SpendCategory =
  | "dining"
  | "travel"
  | "groceries"
  | "fuel"
  | "online"
  | "shopping"
  | "international"
  | "other";
export type OfferCategory =
  | "travel"
  | "hotels"
  | "flights"
  | "dining"
  | "shopping"
  | "fashion"
  | "electronics"
  | "entertainment"
  | "cars"
  | "delivery"
  | "health_beauty";
export type OfferBadge =
  | "new"
  | "exclusive"
  | "ending_soon"
  | "top_discount"
  | "popular";
export type InvestmentType =
  | "saudi_stocks"
  | "us_stocks"
  | "sukuk"
  | "crowdfunding"
  | "real_estate"
  | "robo_advisor"
  | "funds"
  | "savings";
export type RiskLevel = "low" | "medium" | "high";
export type Liquidity = "high" | "medium" | "low";

export interface Bank {
  nameAr: string;
  website?: string | null;
}

export interface CreditCard {
  id: number;
  slug: string;
  bank: Bank;
  nameAr: string;
  network: CardNetwork;
  tier: CardTier;
  cardArtColor: string;
  rating: number;
  annualFee: number;
  firstYearFree: boolean;
  minSalary: number;
  cashbackRate: number | null;
  cashbackMaxMonthly: number | null;
  pointsProgram: string | null;
  pointsPerRiyal: number | null;
  pointValueSar: number | null;
  milesProgram: string | null;
  milesPerRiyal: number | null;
  currentOfferAr: string | null;
  welcomeBonusAr: string | null;
  categories: CardCategory[];
  earnRates: Partial<Record<SpendCategory, number>>;
  foreignTxFee: number;
  loungeAccess: boolean;
  loungeVisitsPerYear: number | null;
  insuranceBenefitsAr: string[];
  benefitsAr: string[];
  travelBenefitsAr: string[];
  summaryAr: string;
  prosAr: string[];
  consAr: string[];
  isIslamic: boolean;
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string | null;
  updatedAt: string;
  source: string | null;
}

export interface Company {
  id: number;
  slug: string;
  nameAr: string;
  brandColor: string;
  offersCount: number;
  maxDiscountPercent?: number | null;
}

export interface Offer {
  id: number;
  company: Company;
  titleAr: string;
  category: OfferCategory;
  discountValueAr: string | null;
  eligibilityAr: string;
  daysLeft: number | null;
  badges: OfferBadge[];
  maxDiscount: number | null;
  minSpend: number | null;
  promoCode: string | null;
  eligibleCards: unknown[];
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string | null;
  updatedAt: string;
  source: string | null;
}

export interface InvestmentPlatform {
  id: number;
  slug: string;
  nameAr: string;
  brandColor: string;
  types: InvestmentType[];
  rating: number;
  isLicensed: boolean;
  licenseAr: string;
  website: string | null;
  minInvestment: number | null;
  feesAr: string | null;
  liquidityAr?: string | null;
  liquidity: Liquidity;
  riskLevel: RiskLevel;
  publishedReturnAr: string | null;
  defaultRateAr: string | null;
  isShariaCompliant: boolean | null;
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string | null;
  updatedAt: string;
  source: string | null;
}

export interface HomeData {
  topCashbackCard: CreditCard;
  bestTravelCard: CreditCard;
  bestOffer: Offer;
  mostViewedOffer: Offer;
  featuredPlatform: InvestmentPlatform;
  endingSoon: Offer[];
  trending: Offer[];
  newestOffers: Offer[];
  topCompanies: Company[];
  popularSearches: Array<{ term: string; count: number }>;
  stats: {
    cardsCount: number;
    offersCount: number;
    companiesCount: number;
    platformsCount: number;
    banksCount: number;
  };
}

export interface UserCard {
  id: number;
}