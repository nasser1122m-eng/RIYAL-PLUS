// Enum string unions shared by several tables. Stored as text columns and
// validated at the API boundary by the generated Zod schemas.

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

export type CardNetwork = "visa" | "mastercard" | "amex" | "mada";

export type CardTier =
  | "classic"
  | "gold"
  | "platinum"
  | "signature"
  | "infinite"
  | "world"
  | "world_elite";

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

export type OfferStatus =
  | "active"
  | "expired"
  | "upcoming"
  | "uncertain"
  | "draft"
  | "paused"
  | "archived";
/** Who a bank accepts as an applicant. null in the card row means «غير معلن». */
export type ApplicantResidency = "saudi" | "resident" | "both";
/** Employment sectors a bank accepts. A null array in the card row means «غير معلن». */
export type EmployerType = "government" | "private" | "military" | "self_employed" | "retired";
/** The visitor's own situation, entered once and reused by every card tool. */
export interface ApplicantSituation {
  nationality?: "saudi" | "resident" | null;
  employer?: EmployerType | null;
  canTransferSalary?: boolean | null;
  monthlySalary?: number | null;
}

export type CardType = "credit" | "debit" | "prepaid" | "charge";
export type CardStatus = "active" | "discontinued" | "upcoming";

export type DiscountType = "percent" | "fixed" | "cashback" | "points" | "other";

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
export type Regulator = "CMA" | "SAMA" | "other" | "none";
export type MetricType =
  | "published_return"
  | "default_rate"
  | "opportunities"
  | "funded_volume";
export type MetricUnit = "percent" | "count" | "sar";
export type ProductStatus = "open" | "funded" | "closed";

export type EntityType =
  | "bank"
  | "card"
  | "company"
  | "offer"
  | "platform"
  | "product";
export type FavoriteEntityType = "card" | "platform" | "company" | "offer";
export type UserRole = "user" | "admin";

export interface EarnRates {
  dining: number;
  travel: number;
  groceries: number;
  fuel: number;
  online: number;
  shopping: number;
  international: number;
  other: number;
}

export interface AlertPrefs {
  newOfferOnMyCards: boolean;
  expiringFavorites: boolean;
  feeChanges: boolean;
  newInvestmentOpportunities: boolean;
  weeklyDigest: boolean;
}

export const DEFAULT_ALERT_PREFS: AlertPrefs = {
  newOfferOnMyCards: true,
  expiringFavorites: true,
  feeChanges: true,
  newInvestmentOpportunities: false,
  weeklyDigest: false,
};

// ---------------------------------------------------------------- AI team
export type AgentKey =
  | "cards_agent"
  | "offers_agent"
  | "investment_agent"
  | "verification_agent"
  | "content_agent"
  | "comparison_agent"
  | "seo_agent"
  | "manager_agent";
export type AgentStatus = "active" | "paused" | "error";
export type ScheduleKind = "manual" | "daily" | "weekly";
export type TaskStatus =
  | "new"
  | "researching"
  | "ready_for_verification"
  | "verifying"
  | "verified"
  | "content_generation"
  | "ready_for_approval"
  | "approved"
  | "published"
  | "rejected"
  | "error"
  | "needs_human_review"
  | "conflict"
  | "expired"
  | "archived";
export type TaskType =
  | "research_entity"
  | "discover_entities"
  | "check_expired_offers"
  | "verify_change_request"
  | "generate_content"
  | "run_comparisons"
  | "draft_seo"
  | "orchestrate";
export type CardRunMode = "add_new" | "update_all";
export type OfferRunMode = "add_new" | "update_all";
export type BankType = "traditional" | "digital" | "foreign" | "other";
export type LogLevel = "info" | "warn" | "error";
export type AgentLogKind =
  | "run_started"
  | "run_finished"
  | "discovered"
  | "proposed"
  | "verified"
  | "needs_review"
  | "conflict"
  | "approved"
  | "rejected"
  | "published"
  | "error"
  | "paused"
  | "resumed"
  | "info";
export type SourceType =
  | "official_website"
  | "official_terms"
  | "regulator"
  | "press_release"
  | "trusted_secondary"
  | "other";
export type FetchStatus = "ok" | "error" | "blocked" | "unchanged";
export type ChangeType = "create" | "update" | "archive";
export type ChangeRequestStatus =
  | "pending"
  | "approved"
  | "applied"
  | "rejected"
  | "superseded"
  | "error";
export type ChangeVerificationStatus =
  | "unverified"
  | "verified"
  | "needs_review"
  | "conflict";
export type VerificationVerdict =
  | "verified"
  | "needs_review"
  | "conflict"
  | "rejected";
export type SeoDraftKind = "article" | "comparison" | "landing";
export type SeoDraftStatus =
  | "draft_needs_approval"
  | "approved"
  | "rejected"
  | "published";
export type CardFeeType =
  | "annual"
  | "additional_card"
  | "foreign_tx"
  | "cash_withdrawal"
  | "late_payment"
  | "replacement"
  | "other";
export type CardBenefitType =
  | "lounge"
  | "travel_insurance"
  | "purchase_protection"
  | "concierge"
  | "valet"
  | "dining"
  | "entertainment"
  | "installments"
  | "wallet"
  | "other";
export type RewardType = "cashback" | "points" | "miles";
export type PlatformFeeType =
  | "subscription"
  | "management"
  | "trading_commission"
  | "deposit"
  | "withdrawal"
  | "fx"
  | "custody"
  | "other";

export interface FieldDiff {
  field: string;
  labelAr: string;
  oldValue: unknown;
  newValue: unknown;
  evidenceQuote?: string | null;
  confidence?: number | null;
}

export interface SourceCheck {
  url: string;
  nameAr: string;
  sourceType: SourceType;
  status: "supports" | "contradicts" | "silent" | "unreachable";
  noteAr?: string | null;
}

export interface AgentConfig {
  model?: string;
  batchSize?: number;
  maxFetchesPerTask?: number;
  autoApproveMinor?: boolean;
  staleAfterDays?: number;
}

export interface ComparisonWeights {
  loungeBonusSar: number;
  ratingWeight: number;
  fxCostWeight: number;
  eligibilityFirst: boolean;
  feeWeight: number;
  shariaBonus: number;
  minInvestmentWeight: number;
  licensedOnly: boolean;
}
