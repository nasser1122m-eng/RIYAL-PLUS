/**
 * Real catalogue snapshot taken from the running API on 2026-10-20
 * (GET /api/cards?sort=best, /api/home, /api/market/snapshot, /api/banks).
 * Nothing here is invented: helpers only format or rank the saved records.
 */
import cardsJson from "../_data/cards.json";
import homeJson from "../_data/home.json";
import marketJson from "../_data/market.json";
import banksJson from "../_data/banks.json";
import recoJson from "../_data/recommend-default.json";

/**
 * POST /api/recommendations/cards with the site's default spending profile
 * (salary 15,000; dining 1,000; groceries 1,500; fuel 500; online 1,000;
 * shopping 1,000; travel 0; international 0 — lib/spending.ts DEFAULT_SPEND).
 */
export const RECO = recoJson as {
  profileSummaryAr: string;
  results: { rank: number; slug: string; yearlyRewards: number; annualFee: number; fxCost: number; netValue: number; reasonsAr: string[] }[];
};
export const recoFor = (slug: string) => RECO.results.find((r) => r.slug === slug);

export type Bank = {
  id: number;
  slug: string;
  nameAr: string;
  nameEn: string;
  shortNameAr: string | null;
  logoUrl: string | null;
  brandColor: string | null;
  website?: string | null;
};

export type Card = {
  id: number;
  slug: string;
  bank: Bank;
  nameAr: string;
  nameEn: string;
  imageUrl: string | null;
  network: "visa" | "mastercard" | "amex" | "mada" | null;
  tier: string | null;
  cardArtColor: string;
  annualFee: number | null;
  firstYearFree: boolean;
  minSalary: number | null;
  cashbackRate: number | null;
  cashbackMaxMonthly: number | null;
  pointsProgram: string | null;
  pointsPerRiyal: number | null;
  pointValueSar: number | null;
  milesProgram: string | null;
  milesPerRiyal: number | null;
  loungeAccess: boolean;
  loungeVisitsPerYear: number | null;
  foreignTxFee: number | null;
  benefitsAr: string[];
  travelBenefitsAr: string[];
  insuranceBenefitsAr: string[];
  welcomeBonusAr: string | null;
  currentOfferAr: string | null;
  categories: string[];
  isIslamic: boolean;
  summaryAr: string | null;
  prosAr: string[];
  consAr: string[];
  earnRates: Record<string, number> | null;
  updatedAt: string;
};

/** Ordered exactly as the live «الأفضل» sort returns them. */
export const CARDS = cardsJson as unknown as Card[];
export const BANKS = banksJson as unknown as Bank[];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const HOME = homeJson as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const MARKET = marketJson as any;

export const NETWORK_LABELS: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  mada: "مدى",
};
export const TIER_LABELS: Record<string, string> = {
  classic: "كلاسيك",
  gold: "ذهبية",
  platinum: "بلاتينية",
  signature: "سيجنتشر",
  infinite: "إنفينيت",
  world: "وورلد",
  world_elite: "وورلد إيليت",
};
export const CARD_CATEGORY_LABELS: Record<string, string> = {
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
export const SPEND_LABELS: Record<string, string> = {
  dining: "مطاعم",
  travel: "سفر",
  groceries: "بقالة",
  fuel: "وقود",
  online: "تسوق إلكتروني",
  shopping: "تسوق",
  international: "مشتريات دولية",
  other: "أخرى",
};
export const SORT_LABELS: Record<string, string> = {
  best: "الأفضل",
  cashback: "أعلى كاش باك",
  annual_fee: "أقل رسوم سنوية",
  newest: "الأحدث",
};

const num = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
export const formatNumber = (n: number) => num.format(n);
export const formatSAR = (n: number) => `${num.format(n)} ر.س`;
export const formatPercent = (n: number) => `${num.format(n)}%`;
export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(iso));
}
export const NA = "غير معلن";

export function annualFeeText(c: Card): { value: string; sub?: string } {
  if (c.annualFee == null) return { value: NA };
  if (c.annualFee === 0) return { value: "بدون رسوم" };
  return { value: formatSAR(c.annualFee), sub: c.firstYearFree ? "السنة الأولى مجاناً" : undefined };
}

/** Same rule as the live ProductRow: cashback range, else points, else miles. */
export function rewardHeadline(c: Card): { value: string; sub?: string } {
  if (c.cashbackRate !== null) {
    const rates = Object.values(c.earnRates ?? {}).filter((r) => r > 0);
    const max = rates.length ? Math.max(...rates) : c.cashbackRate;
    const value =
      max > c.cashbackRate
        ? `${formatPercent(c.cashbackRate)}–${formatPercent(max)}`
        : formatPercent(c.cashbackRate);
    return { value, sub: "كاش باك" };
  }
  if (c.pointsProgram) {
    return c.pointsPerRiyal
      ? { value: `${formatNumber(c.pointsPerRiyal)} نقطة / ر.س`, sub: c.pointsProgram }
      : { value: c.pointsProgram, sub: "نقاط" };
  }
  if (c.milesProgram) {
    return c.milesPerRiyal
      ? { value: `${formatNumber(c.milesPerRiyal)} ميل / ر.س`, sub: c.milesProgram }
      : { value: c.milesProgram, sub: "أميال" };
  }
  return { value: NA };
}

export function salaryText(c: Card): string {
  return c.minSalary == null ? NA : formatSAR(c.minSalary);
}
export function fxText(c: Card): string {
  if (c.foreignTxFee == null) return NA;
  return c.foreignTxFee === 0 ? "بدون رسوم" : formatPercent(c.foreignTxFee);
}
export function loungeText(c: Card): string {
  if (!c.loungeAccess) return "غير متاح";
  if (c.loungeVisitsPerYear === null) return "غير محدود";
  return `${c.loungeVisitsPerYear} زيارة / سنة`;
}
export function earnList(c: Card): [string, number][] {
  return Object.entries(c.earnRates ?? {})
    .filter(([, r]) => r > 0)
    .sort((a, b) => b[1] - a[1]);
}
/** «بطاقة الأهلي إنفينيت» → «الأهلي إنفينيت» for tight card faces. */
export function shortCardName(c: Card): string {
  return c.nameAr.replace(/^بطاقة\s+/, "");
}

/**
 * «الأفضل لـ…» labels — each one states an objective criterion computed from
 * the saved records. A criterion with a tie for first place is skipped
 * (no arbitrary winner), and each card receives at most one label.
 */
const PICK_FOR: Record<string, string> = {
  dining: "الأفضل للمطاعم",
  groceries: "الأفضل للبقالة",
  online: "الأفضل للتسوق الإلكتروني",
  fuel: "الأفضل للوقود",
  travel: "الأفضل للسفر",
};

export function computePicks(cards: Card[]): Map<number, string> {
  const picks = new Map<number, string>();
  const give = (id: number | undefined, label: string) => {
    if (id != null && !picks.has(id)) picks.set(id, label);
  };
  const uniqueBest = (
    pool: Card[],
    score: (c: Card) => number | null,
    dir: "max" | "min",
  ): Card | undefined => {
    const scored = pool
      .map((c) => [c, score(c)] as const)
      .filter((x): x is readonly [Card, number] => x[1] != null);
    if (!scored.length) return undefined;
    const best = dir === "max" ? Math.max(...scored.map((x) => x[1])) : Math.min(...scored.map((x) => x[1]));
    const winners = scored.filter((x) => x[1] === best);
    return winners.length === 1 ? winners[0][0] : undefined;
  };
  // 1. Rank 1 of the live «الأفضل» sort.
  if (cards[0]?.earnRates) give(cards[0].id, "الأفضل إجمالاً — أعلى صافي قيمة لإنفاق نموذجي");
  const cashback = cards.filter((c) => c.cashbackRate !== null);
  // 2. Highest published category rate, per spending category.
  for (const cat of ["dining", "groceries", "online", "fuel", "travel"]) {
    const w = uniqueBest(cashback.filter((c) => !picks.has(c.id)), (c) => c.earnRates?.[cat] ?? null, "max");
    if (w) give(w.id, `${PICK_FOR[cat]} — أعلى كاش باك منشور (${formatPercent(w.earnRates![cat])})`);
  }
  // 3. No annual fee: highest base cashback among free cards.
  const free = uniqueBest(cashback.filter((c) => c.annualFee === 0 && !picks.has(c.id)), (c) => c.cashbackRate, "max");
  if (free) give(free.id, "الأفضل بدون رسوم سنوية — أعلى كاش باك أساسي");
  // 4. Lowest published foreign-transaction fee.
  const fx = uniqueBest(cards.filter((c) => !picks.has(c.id)), (c) => c.foreignTxFee, "min");
  if (fx) give(fx.id, `الأفضل للمشتريات الدولية — أقل رسوم منشورة (${fxText(fx)})`);
  // 5. Unlimited airport lounges, lowest fee among them.
  const lounge = uniqueBest(
    cards.filter((c) => c.loungeAccess && c.loungeVisitsPerYear === null && !picks.has(c.id)),
    (c) => c.annualFee,
    "min",
  );
  if (lounge) give(lounge.id, "الأفضل لصالات المطارات — دخول غير محدود بأقل رسوم");
  // 6. Miles: the card with the most miles per riyal (never valued in riyals).
  const miles = uniqueBest(cards.filter((c) => c.milesProgram && !picks.has(c.id)), (c) => c.milesPerRiyal, "max");
  if (miles) give(miles.id, `الأفضل للأميال — أعلى أميال لكل ريال (${miles.milesProgram})`);
  return picks;
}

export const PICKS = computePicks(CARDS);
/** Newest updatedAt among the cards shown — the list's «آخر تحديث». */
export const CARDS_UPDATED_AT = CARDS.map((c) => c.updatedAt).sort().at(-1)!;

export const img = (name: string) => `/__mockup/images/riyal-v2/${name}`;
