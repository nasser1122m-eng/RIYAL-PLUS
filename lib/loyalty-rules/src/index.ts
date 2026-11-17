/**
 * «نجوم ريال+» points rules, shared by the API (claim approval) and the web
 * app (the points chip on every product). One function decides the number, so
 * the preview a visitor sees and the points the owner approves always agree.
 *
 * Points never feed any ranking, «الأفضل» label or recommendation.
 */

export type LoyaltyProductType = "card" | "loan" | "insurance" | "platform";

export const LOYALTY_PRODUCT_TYPES: readonly LoyaltyProductType[] = ["card", "loan", "insurance", "platform"];

export interface LoanTier {
  /** Financed amounts up to and including this many riyals earn `points`. */
  upTo: number;
  points: number;
}

export interface LoyaltyRules {
  card: {
    /** Points per riyal of the card's estimated yearly net value for the shared default spending. */
    pointsPerSar: number;
    floor: number;
    cap: number;
  };
  loan: {
    /** Ascending tiers by financed amount; amounts above the last tier earn `above`. */
    tiers: LoanTier[];
    above: number;
    cap: number;
  };
  insurance: {
    /** Points per 100 riyals of annual premium. */
    pointsPer100: number;
    floor: number;
    cap: number;
  };
  platform: {
    /** Flat points for opening an investment account. */
    flat: number;
  };
  /** Days a personal claim code stays usable after the click. */
  codeExpiryDays: number;
}

export const DEFAULT_LOYALTY_RULES: LoyaltyRules = {
  card: { pointsPerSar: 2, floor: 300, cap: 3000 },
  loan: {
    tiers: [
      { upTo: 50_000, points: 3000 },
      { upTo: 150_000, points: 6000 },
      { upTo: 500_000, points: 10_000 },
    ],
    above: 15_000,
    cap: 15_000,
  },
  // Insurance and financing earn the most (owner, 2026-10-24): one point per riyal of annual premium.
  insurance: { pointsPer100: 100, floor: 1500, cap: 10_000 },
  platform: { flat: 500 },
  codeExpiryDays: 90,
};

export type PointsInput =
  | { type: "card"; yearlyValue: number | null; override?: number | null }
  | { type: "loan"; amount: number | null; override?: number | null }
  | { type: "insurance"; premium: number | null; override?: number | null }
  | { type: "platform"; override?: number | null };

export interface PointsResult {
  points: number;
  /**
   * override: the owner set this product's points; calculated: from value or
   * amount; minimum: the value or amount is unknown, so the type's floor;
   * flat: investment accounts.
   */
  basis: "override" | "calculated" | "minimum" | "flat";
  /** The most this product can earn under the current rules («حتى …»). */
  cap: number;
}

const whole = (n: number): number => Math.max(0, Math.round(n));
/** Points are shown rounded to the nearest 10 so the numbers stay easy to read. */
const tidy = (n: number): number => whole(Math.round(n / 10) * 10);
const known = (n: number | null | undefined): n is number => n != null && Number.isFinite(n);

function loanFloor(rules: LoyaltyRules): number {
  return rules.loan.tiers[0]?.points ?? rules.loan.above;
}

export function loanPointsForAmount(amount: number, rules: LoyaltyRules): number {
  const tiers = [...rules.loan.tiers].sort((a, b) => a.upTo - b.upTo);
  const tier = tiers.find((t) => amount <= t.upTo);
  return Math.min(tier ? tier.points : rules.loan.above, rules.loan.cap);
}

export function capFor(type: LoyaltyProductType, rules: LoyaltyRules, override?: number | null): number {
  if (known(override)) return whole(override);
  switch (type) {
    case "card":
      return whole(rules.card.cap);
    case "loan":
      return whole(Math.min(rules.loan.cap, Math.max(rules.loan.above, ...rules.loan.tiers.map((t) => t.points))));
    case "insurance":
      return whole(rules.insurance.cap);
    case "platform":
      return whole(rules.platform.flat);
  }
}

/** The single points calculation. Always returns a whole, non-negative number. */
export function pointsFor(input: PointsInput, rules: LoyaltyRules): PointsResult {
  const cap = capFor(input.type, rules, input.override);
  if (known(input.override)) return { points: whole(input.override), basis: "override", cap };
  switch (input.type) {
    case "card": {
      if (!known(input.yearlyValue) || input.yearlyValue <= 0) return { points: whole(rules.card.floor), basis: "minimum", cap };
      const raw = tidy(input.yearlyValue * rules.card.pointsPerSar);
      return { points: Math.min(rules.card.cap, Math.max(rules.card.floor, raw)), basis: "calculated", cap };
    }
    case "loan": {
      if (!known(input.amount) || input.amount <= 0) return { points: whole(loanFloor(rules)), basis: "minimum", cap };
      return { points: whole(loanPointsForAmount(input.amount, rules)), basis: "calculated", cap };
    }
    case "insurance": {
      if (!known(input.premium) || input.premium <= 0) return { points: whole(rules.insurance.floor), basis: "minimum", cap };
      const raw = tidy((input.premium / 100) * rules.insurance.pointsPer100);
      return { points: Math.min(rules.insurance.cap, Math.max(rules.insurance.floor, raw)), basis: "calculated", cap };
    }
    case "platform":
      return { points: whole(rules.platform.flat), basis: "flat", cap };
  }
}

/* ------------------------------------------------------------------ */
/* Levels: visual standing only, no extra perks.                       */
/* ------------------------------------------------------------------ */

export type LoyaltyLevelKey = "bronze" | "silver" | "gold" | "platinum";

export interface LoyaltyLevel {
  key: LoyaltyLevelKey;
  labelAr: string;
  /** Lifetime approved points needed to reach this level. */
  min: number;
}

export const LOYALTY_LEVELS: readonly LoyaltyLevel[] = [
  // 17 Nov 2026: «نقاط ريال+» from store purchases, 100 points = 1 riyal. Levels follow the points ever earned.
  { key: "bronze", labelAr: "برونزي", min: 0 },
  { key: "silver", labelAr: "فضي", min: 5000 },
  { key: "gold", labelAr: "ذهبي", min: 20000 },
  { key: "platinum", labelAr: "بلاتيني", min: 60000 },
];

export function levelFor(lifetimePoints: number): {
  level: LoyaltyLevel;
  next: LoyaltyLevel | null;
  /** 0–1 progress from this level's threshold to the next one (1 at the top level). */
  progress: number;
} {
  const pts = Math.max(0, lifetimePoints);
  let index = 0;
  for (let i = 0; i < LOYALTY_LEVELS.length; i++) if (pts >= LOYALTY_LEVELS[i]!.min) index = i;
  const level = LOYALTY_LEVELS[index]!;
  const next = LOYALTY_LEVELS[index + 1] ?? null;
  const progress = next ? Math.min(1, (pts - level.min) / (next.min - level.min)) : 1;
  return { level, next, progress };
}

/* ------------------------------------------------------------------ */
/* The one site-wide default spending (card points use it too).        */
/* ------------------------------------------------------------------ */

export type DefaultSpendCategory =
  | "dining"
  | "travel"
  | "groceries"
  | "fuel"
  | "online"
  | "shopping"
  | "international"
  | "other";

export const DEFAULT_SALARY = 15_000;

export const DEFAULT_SPEND: Record<DefaultSpendCategory, number> = {
  dining: 1000,
  travel: 0,
  groceries: 1500,
  fuel: 500,
  online: 1000,
  shopping: 1000,
  international: 0,
  other: 1000,
};
