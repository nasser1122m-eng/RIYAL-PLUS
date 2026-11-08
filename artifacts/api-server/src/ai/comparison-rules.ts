import type { ComparisonWeights } from "@workspace/db";

/**
 * Default comparison rules. The comparison agent is deterministic: it only
 * applies these weights (editable by the admin at /admin/comparison-rules)
 * to values already stored in the database. No model is involved.
 *
 * Weight semantics (all scores are in SAR-equivalent points):
 * - feeWeight            × annual fee is subtracted (cards) / × fee percent × 10,000 SAR (platforms).
 * - loungeBonusSar       added once when the card includes airport lounge access.
 * - fxCostWeight         × estimated yearly FX cost (foreignTxFee % of an assumed 5,000 SAR foreign spend) is subtracted.
 * - ratingWeight         × rating (0–5) × 100 is added.
 * - eligibilityFirst     when true, ties are broken by the lower minimum salary (easier to get first).
 * - shariaBonus          added when the card is Islamic / the platform is Sharia-compliant.
 * - minInvestmentWeight  × (minimum investment / 1,000) is subtracted (platforms).
 * - licensedOnly         when true, unlicensed platforms are excluded from the ranking.
 */
export interface ComparisonRuleDefinition {
  key: string;
  nameAr: string;
  descriptionAr: string;
  /** "card" rules rank credit cards, "platform" rules rank investment platforms. */
  target: "card" | "platform";
  weights: ComparisonWeights;
}

const base: ComparisonWeights = {
  loungeBonusSar: 0,
  ratingWeight: 0,
  fxCostWeight: 0,
  eligibilityFirst: true,
  feeWeight: 1,
  shariaBonus: 0,
  minInvestmentWeight: 0,
  licensedOnly: true,
};

export const DEFAULT_COMPARISON_RULES: readonly ComparisonRuleDefinition[] = [
  {
    key: "cards_overall",
    nameAr: "أفضل البطاقات إجمالاً",
    descriptionAr: "القيمة السنوية المقدّرة لملف إنفاق متوازن، ناقص الرسوم السنوية وتكلفة العملات الأجنبية، مع مكافأة لصالات المطار والتقييم.",
    target: "card",
    weights: { ...base, loungeBonusSar: 150, ratingWeight: 0.5, fxCostWeight: 1, feeWeight: 1 },
  },
  {
    key: "cards_cashback",
    nameAr: "أفضل بطاقات الكاش باك",
    descriptionAr: "الكاش باك السنوي المقدّر ضمن السقف الشهري، ناقص الرسوم السنوية. لا تُحتسب مزايا السفر.",
    target: "card",
    weights: { ...base, loungeBonusSar: 0, ratingWeight: 0.25, fxCostWeight: 0, feeWeight: 1 },
  },
  {
    key: "cards_travel",
    nameAr: "أفضل بطاقات السفر",
    descriptionAr: "قيمة الأميال والنقاط المقدّرة مع مكافأة كبيرة لصالات المطار وخصم لرسوم العملات الأجنبية.",
    target: "card",
    weights: { ...base, loungeBonusSar: 400, ratingWeight: 0.25, fxCostWeight: 2, feeWeight: 1 },
  },
  {
    key: "cards_no_fee",
    nameAr: "أفضل البطاقات بدون رسوم سنوية",
    descriptionAr: "تشمل فقط البطاقات التي رسومها السنوية صفر، مرتبة بالقيمة السنوية المقدّرة ثم سهولة الأهلية.",
    target: "card",
    weights: { ...base, loungeBonusSar: 100, ratingWeight: 0.5, fxCostWeight: 1, feeWeight: 0, eligibilityFirst: true },
  },
  {
    key: "platforms_overall",
    nameAr: "أفضل منصات الاستثمار إجمالاً",
    descriptionAr: "المنصات المرخصة فقط، مرتبة بالتقييم ناقص الرسوم والحد الأدنى للاستثمار. لا تُستخدم العوائد المعلنة في الترتيب.",
    target: "platform",
    weights: { ...base, ratingWeight: 1, feeWeight: 1, minInvestmentWeight: 20, licensedOnly: true },
  },
  {
    key: "platforms_beginners",
    nameAr: "أفضل المنصات للمبتدئين",
    descriptionAr: "وزن أعلى لانخفاض الحد الأدنى للاستثمار وانخفاض الرسوم، مع استبعاد المنصات غير المرخصة.",
    target: "platform",
    weights: { ...base, ratingWeight: 0.5, feeWeight: 1.5, minInvestmentWeight: 60, licensedOnly: true },
  },
];

export const COMPARISON_RULE_BY_KEY: Record<string, ComparisonRuleDefinition> = Object.fromEntries(
  DEFAULT_COMPARISON_RULES.map((r) => [r.key, r]),
);

/** Which entity a stored rule ranks; unknown keys default to cards. */
export const ruleTarget = (key: string): "card" | "platform" =>
  COMPARISON_RULE_BY_KEY[key]?.target ?? (key.startsWith("platforms_") ? "platform" : "card");
