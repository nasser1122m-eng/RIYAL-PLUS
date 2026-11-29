/**
 * «ريال+» calculator — pure functions, no I/O.
 *
 * For one card and one monthly spending profile it works out, in the card's own reward unit:
 *   cash   → riyals back a year (the engine's caps applied) + any welcome cashback;
 *   miles  → miles a year + welcome miles, and what they are worth used for travel (labelled estimate);
 *   points → points a year + welcome points, and their riyal value when a source states one.
 * Every rate and bonus is read from the card's published facts; nothing is guessed. When a riyal
 * value cannot be stated, the riyal fields are null and the card says why.
 */
import { estimateCard, isCashbackCard, hasPointsRewardFacts, type ScorableCard, type SpendCategory, type SpendingProfileInput } from "../scoring";
import { MILE_BEST_USE_AR, MILE_VALUE_BASIS_AR, MILE_VALUE_HIGH_SAR, MILE_VALUE_SAR, categoryCapsFor, pointsProgramFor, pointsValue } from "./programs";

export type RewardKind = "cash" | "miles" | "points";
export type AdvisorPreference = RewardKind | "best";

export const ADVISOR_CATEGORIES: Exclude<SpendCategory, "other">[] = [
  "dining",
  "groceries",
  "fuel",
  "online",
  "shopping",
  "travel",
  "international",
];

export interface AdvisorSpend {
  /** Everything the visitor spends on cards in a month; what the named categories leave is «other». */
  monthlyTotal: number;
  dining: number;
  groceries: number;
  fuel: number;
  online: number;
  shopping: number;
  travel: number;
  international: number;
}

export interface WelcomeBonus {
  miles: number | null;
  points: number | null;
  cashSar: number | null;
  spendTarget: number | null;
  windowDays: number | null;
}

export interface CardRewards {
  cardId: number;
  kind: RewardKind;
  /** «ريال» / «ميل» / «نقطة». */
  unitAr: string;
  programAr: string | null;
  /** Units earned in a year from spending (riyals for cash). */
  yearlyUnits: number;
  /** Welcome units counted in the first year (0 when none or not reachable). */
  welcomeUnits: number;
  /** Welcome cashback in riyals counted in the first year (any card kind). */
  welcomeCashSar: number;
  /** The bank's welcome line, verbatim, when it has one. */
  welcomeAr: string | null;
  /** Whether the profile reaches the welcome spend target in time; null when the bank gives no window. */
  welcomeReached: boolean | null;
  firstYearUnits: number;
  /** SAR one unit is worth; null when no source states it (points). */
  unitValueSar: number | null;
  /** «تقدير ريال+» (miles), the source's wording (points), or «ريال» (cash). */
  valueBasisAr: string | null;
  /** Riyal value of the rewards, before fees; null when the unit has no stated value. */
  yearlySar: number | null;
  firstYearSar: number | null;
  /** First-year value at the top of the range (miles: business class; points: the better of cash or
   *  vouchers); null when there is no range. `firstYearSar` is always the low end. */
  firstYearSarHigh: number | null;
  /** What each end of the range is, e.g. «كاش» / «قسائم», «سياحي» / «أعمال». */
  rangeLowAr: string | null;
  rangeHighAr: string | null;
  annualFee: number | null;
  firstYearFee: number | null;
  /** Expected yearly foreign-transaction fees for the profile; null when the bank does not publish its rate. */
  fxCost: number | null;
  /** Rewards minus fees; null whenever a part is unknown. */
  netFirstYear: number | null;
  netYearly: number | null;
  /** The category that earns most, e.g. «المطاعم». */
  topCategoryAr: string | null;
  bestUseAr: string | null;
  /** Why a riyal figure is missing, when it is. */
  missingAr: string | null;
}

const DIGITS: Record<string, string> = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9" };
const normalize = (t: string): string => t.replace(/[٠-٩]/g, (d) => DIGITS[d] ?? d).replace(/(\d)[,٬](?=\d{3})/g, "$1");

const AR_MONTHS: Record<string, number> = {
  يناير: 0, فبراير: 1, مارس: 2, أبريل: 3, ابريل: 3, مايو: 4, يونيو: 5, يوليو: 6, أغسطس: 7, اغسطس: 7, سبتمبر: 8, أكتوبر: 9, اكتوبر: 9, نوفمبر: 10, ديسمبر: 11,
};

/** The last date an offer runs to («… – 30 نوفمبر 2026», «حتى 31 ديسمبر 2026»), or null. */
export function welcomeEndsAt(text: string): Date | null {
  const t = normalize(text);
  let last: Date | null = null;
  for (const m of t.matchAll(/(\d{1,2})\s+(يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر)\s+(\d{4})/g)) {
    const d = new Date(Date.UTC(Number(m[3]), AR_MONTHS[m[2]], Number(m[1]), 23, 59));
    if (!last || d > last) last = d;
  }
  return last;
}

/** «حتى 100,000 نقطة», «ما يصل إلى 90,000»: the most the offer can reach, not what he gets. («حتى 31 ديسمبر» is a date.) */
const CEILING = /حتى\s*\d+\s*(?:ميل|أميال|نقطة|نقاط|ريال|ر\.?\s?س)|(?:ما\s*)?[يت]صل\s*إلى/;
/** A bonus that comes back every year or every few months, or at renewal: not a welcome. */
const RECURRING = /عند\s+التجديد|كل\s+(?:سنة|عام|شهر)|كل\s+\d+\s*(?:أشهر|شهور|شهر)/;
const SPEND_WORD = /إنفاق|الإنفاق|انفاق|صرف\s/;

/** One clause of a welcome line («25,000 ميل عند إنفاق 10,000 ريال خلال 90 يوماً») into numbers, or null when it is not a bonus the calculator can read. */
function readTier(clause: string, tierUnit: "miles" | "points" | null): WelcomeBonus | null {
  // «حتى 100,000 نقطة … عند إنفاق حتى …» is a ceiling, not a bonus; a yearly or renewal bonus is not a welcome.
  if (CEILING.test(clause) || RECURRING.test(clause)) return null;
  // What is given is written before its condition («… عند إنفاق», «… بعد أول عملية»); the condition's own figures are not the bonus.
  const what = clause.split(/\s(?:عند|بعد|لدى)\s/)[0];
  let miles = /(\d+)\s*(?:ميل|أميال)/.exec(what)?.[1] ?? null;
  let points = /(\d+)\s*(?:نقطة|نقاط)/.exec(what)?.[1] ?? null;
  // Riyals back, or riyals of the partner's own credit («250 ريال رصيد نون»), which spend like riyals in its shop.
  const cash =
    /(\d+)\s*(?:ريال|ر\.?\s?س)\s*(?:كاش\s*باك|استرداد\s*نقدي|رصيد)/.exec(what)?.[1] ??
    /(?:كاش\s*باك|استرداد\s*نقدي)\s*(?:بقيمة)?\s*(\d+)\s*(?:ريال|ر\.?\s?س)/.exec(what)?.[1] ??
    null;
  if (tierUnit && !miles && !points && !cash) {
    const first = /(\d+)/.exec(what)?.[1] ?? null;
    if (tierUnit === "miles") miles = first;
    else points = first;
  }
  if (!miles && !points && !cash) return null;
  // The spend condition: «إنفاق 5,000 ريال», «صرف 10 آلاف», «الإنفاق بقيمة 10,000», «ما لا يقل عن SAR 10,000».
  const target = /(?:إنفاق|الإنفاق|انفاق|صرف)\s*(?:ما\s*لا\s*يقل\s*عن|بقيمة|مبلغ|بمبلغ)?\s*(?:SAR\s*)?(\d+(?:\.\d+)?)\s*(آلاف|ألف|الاف|الف)?\s*(?:ر\.?\s?س|ريال|SAR)?/i.exec(clause);
  // A spend condition Rayyan cannot read is never assumed met.
  if (!target && SPEND_WORD.test(clause)) return null;
  const days = /(?:أول|خلال)\s*(\d+)\s*(?:يوم|أيام)/.exec(clause);
  const months = /(?:أول|خلال)\s*(\d+)\s*(?:شهر|أشهر|شهور)/.exec(clause);
  const wordMonths = /(?:خلال|أول)?\s*(?:ال)?(شهرين|الشهرين|الشهر الأول|شهر واحد|ثلاثة أشهر|ثلاث أشهر|الثلاث أشهر)/.exec(clause);
  const wordMonthDays = wordMonths ? (/شهرين/.test(wordMonths[1]) ? 60 : /ثلاث/.test(wordMonths[1]) ? 90 : 30) : null;
  const firstYear = /خلال\s*(?:ال)?سنة\s*(?:ال)?أولى/.test(clause);
  const targetSar = target ? Number(target[1]) * (target[2] ? 1000 : 1) : null;
  return {
    miles: miles ? Number(miles) : null,
    points: points ? Number(points) : null,
    cashSar: cash ? Number(cash) : null,
    spendTarget: targetSar,
    windowDays: days ? Number(days[1]) : months ? Number(months[1]) * 30 : wordMonthDays ?? (firstYear ? 365 : null),
  };
}

/**
 * Read a bank's welcome line into numbers, tier by tier, in the order written. Nothing is guessed: a missing figure
 * stays null, and a tier the calculator cannot read is left out (it is never counted).
 *
 * 29 Nov 2026 (the owner: «the Cards engine is not calculating the welcoming points… double check it»). Until then
 * only the first clause was read. Three kinds of line came out wrong: «50 نقطة عند التفعيل و800 نقطة إضافية عند
 * إنفاق 8,000 ريال» took the second part's condition for the first; «حتى 150,000 نقطة: 50,000 عند أول عملية، و50,000
 * عند إنفاق 15,000 ريال خلال 90 يوماً، …» counted 50,000 whatever he spends; and a date in another sentence (a fee
 * offer's) ended the welcome with it. Now every tier is read with its own condition, and each counts on its own.
 */
export function parseWelcomeTiers(text: string | null | undefined, today: Date = new Date()): WelcomeBonus[] {
  if (!text) return [];
  const t = normalize(text).trim();
  // The welcome is the first sentence; a later one that opens another offer («عرض: إصدار مجاني … حتى 31 ديسمبر») has
  // its own dates. An offer whose last date has passed is not counted.
  const sentences = t.split(/\.\s+(?=\S)/);
  const scope = sentences.filter((s, i) => i === 0 || !/^عرض[^:]{0,24}:/.test(s.trim())).join(". ");
  const ends = welcomeEndsAt(scope);
  if (ends && ends < today) return [];
  const head = sentences[0];
  // Lines the bank itself leaves open («حسب الشريك», «مثل …», conflicting figures) are never counted.
  if (/متعارض|حسب الشريك|\(مثل|مثل\s+\d/.test(head)) return [];
  // «حتى 45,000 ميل: 15,000 عند إنفاق …، و15,000 عند …» → the tiers after the colon, in the unit named before it.
  let body = head;
  let tierUnit: "miles" | "points" | null = null;
  const tiered = /^(?:حتى|تصل إلى|يصل إلى|ما يصل إلى)\s*\d+\s*(ميل|أميال|نقطة|نقاط)[^:]*:\s*(.+)$/.exec(head);
  if (tiered) {
    tierUnit = /ميل|أميال/.test(tiered[1]) ? "miles" : "points";
    body = tiered[2];
  } else if (/^(?:حتى|تصل إلى|يصل إلى|ما يصل إلى)/.test(head)) {
    return []; // an «up to» figure without tiers is a ceiling, not a bonus
  }
  // A tier ends at a comma, or at an «و» written onto the next tier's figure («… عند التفعيل و800 نقطة إضافية …»).
  const clauses = body
    .split(/[،؛]|\s+و(?=\d)/)
    .map((c) => c.trim().replace(/^و\s*(?=\d)/, ""))
    .filter((c) => c.length > 0);
  const tiers: WelcomeBonus[] = [];
  for (const clause of clauses) {
    const tier = readTier(clause, tierUnit);
    if (tier) tiers.push(tier);
  }
  return tiers;
}

/** The first tier of a bank's welcome line (the one a new cardholder meets first), or null. */
export function parseWelcome(text: string | null | undefined, today: Date = new Date()): WelcomeBonus | null {
  return parseWelcomeTiers(text, today)[0] ?? null;
}

export const CATEGORY_AR: Record<SpendCategory, string> = {
  dining: "المطاعم",
  groceries: "البقالة",
  fuel: "البنزين",
  online: "التسوّق أونلاين",
  shopping: "التسوّق",
  travel: "حجوزات السفر",
  international: "المشتريات برا السعودية",
  other: "باقي مصاريفك",
};

export function toProfile(spend: AdvisorSpend): SpendingProfileInput {
  const named = ADVISOR_CATEGORIES.reduce((s, c) => s + Math.max(0, spend[c]), 0);
  return {
    monthlySalary: 0,
    monthlySpend: Math.max(spend.monthlyTotal, named),
    dining: spend.dining,
    groceries: spend.groceries,
    fuel: spend.fuel,
    online: spend.online,
    shopping: spend.shopping,
    travel: spend.travel,
    international: spend.international,
  };
}

export function monthlyByCategory(spend: AdvisorSpend): [SpendCategory, number][] {
  const named = ADVISOR_CATEGORIES.map((c) => [c, Math.max(0, spend[c])] as [SpendCategory, number]);
  const namedTotal = named.reduce((s, [, v]) => s + v, 0);
  return [...named, ["other", Math.max(0, spend.monthlyTotal - namedTotal)]];
}

export function rewardKind(card: ScorableCard): RewardKind | null {
  if (card.milesProgram) return "miles";
  if (hasPointsRewardFacts(card)) return "points";
  if (isCashbackCard(card)) return "cash";
  return null;
}

const finiteRate = (r: number | null | undefined): number | null => (r != null && Number.isFinite(r) && r >= 0 ? r : null);
const roundTo = (n: number, step: number) => Math.round(n / step) * step;

/** Units a year per category for miles/points cards: published category rate, else the headline rate. */
function unitsPerCategory(card: ScorableCard, spend: AdvisorSpend, headline: number | null): { total: number; known: boolean; top: SpendCategory | null } {
  let total = 0;
  let known = false;
  let top: SpendCategory | null = null;
  let topUnits = 0;
  for (const [cat, monthly] of monthlyByCategory(spend)) {
    if (monthly <= 0) continue;
    const rate = finiteRate(card.earnRates?.[cat] ?? headline);
    if (rate == null) continue;
    known = true;
    const units = monthly * 12 * rate;
    total += units;
    if (cat !== "other" && units > topUnits) {
      topUnits = units;
      top = cat;
    }
  }
  // Miles and points read better rounded to tens («32,000», not «31,997»): rates like 0.3333 are thirds.
  return { total: total >= 1000 ? roundTo(total, 10) : Math.round(total), known, top };
}

function welcomeReach(w: WelcomeBonus, monthlyTotal: number): boolean | null {
  if (w.spendTarget == null) return true;
  if (w.windowDays == null) return null;
  return (monthlyTotal * w.windowDays) / 30 >= w.spendTarget;
}

/** One card's rewards for a profile; null when the card has no reward model the calculator can read. */
export function cardRewards(card: ScorableCard, spend: AdvisorSpend): CardRewards | null {
  const kind = rewardKind(card);
  if (!kind) return null;
  const profile = toProfile(spend);
  const caps = card.categoryCapsMonthly ?? categoryCapsFor(card.nameAr);
  const est = estimateCard(caps ? { ...card, categoryCapsMonthly: caps } : card, profile);
  const annualFee = est.annualFee;
  const firstYearFee = annualFee == null ? null : card.firstYearFree ? 0 : annualFee;
  const fxCost = est.fxCost;

  // Every tier of the welcome line counts on its own: when the spend put on this card reaches its condition in time.
  const tiers = parseWelcomeTiers(card.welcomeBonusAr);
  const reach = tiers.map((w) => welcomeReach(w, spend.monthlyTotal));
  const got = tiers.filter((_, i) => reach[i] === true);
  const reached: boolean | null = tiers.length === 0 ? null : got.length > 0 ? true : reach.includes(null) ? null : false;
  const sumOf = (pick: (w: WelcomeBonus) => number | null) => got.reduce((t, w) => t + (pick(w) ?? 0), 0);
  const welcomeCashSar = sumOf((w) => w.cashSar);

  let yearlyUnits = 0;
  let welcomeUnits = 0;
  let unitValueSar: number | null = null;
  let valueBasisAr: string | null = null;
  let programAr: string | null = null;
  let bestUseAr: string | null = null;
  let missingAr: string | null = null;
  let topCategory: SpendCategory | null = null;
  let unitAr = "ريال";
  let highValueSar: number | null = null;
  let rangeLowAr: string | null = null;
  let rangeHighAr: string | null = null;

  if (kind === "cash") {
    if (est.yearlyRewards == null) return null;
    yearlyUnits = Math.round(est.yearlyRewards);
    unitValueSar = 1;
    valueBasisAr = "ريال";
    const top = [...est.breakdown].filter((b) => b.category !== "other").sort((a, b) => b.yearlyValue - a.yearlyValue)[0];
    topCategory = top ? top.category : null;
    bestUseAr = "الكاش باك ينزل على بطاقتك مباشرة، ما يحتاج تستبدل شي.";
  } else if (kind === "miles") {
    unitAr = "ميل";
    programAr = card.milesProgram;
    const r = unitsPerCategory(card, spend, finiteRate(card.milesPerRiyal));
    if (!r.known) return null;
    yearlyUnits = r.total;
    topCategory = r.top;
    // Airline «points» (Avios) are the miles unit of that card.
    welcomeUnits = sumOf((w) => w.miles ?? w.points);
    unitValueSar = MILE_VALUE_SAR;
    highValueSar = MILE_VALUE_HIGH_SAR;
    rangeLowAr = "سياحي";
    rangeHighAr = "درجة أعمال";
    valueBasisAr = MILE_VALUE_BASIS_AR;
    bestUseAr = MILE_BEST_USE_AR;
  } else {
    unitAr = "نقطة";
    programAr = card.pointsProgram;
    const facts = pointsProgramFor(card.pointsProgram, card.nameAr);
    const r = unitsPerCategory(card, spend, finiteRate(card.pointsPerRiyal));
    if (!r.known) return null;
    yearlyUnits = r.total;
    topCategory = r.top;
    welcomeUnits = sumOf((w) => w.points);
    const cardValue = finiteRate(card.pointValueSar);
    const value = pointsValue(facts);
    if (value) {
      unitValueSar = value.lowSar;
      valueBasisAr = value.basisAr;
      if (value.highSar > value.lowSar * 1.02) {
        highValueSar = value.highSar;
        rangeLowAr = value.lowLabelAr;
        rangeHighAr = value.highLabelAr;
      }
    } else if (cardValue != null && cardValue > 0) {
      unitValueSar = cardValue;
      valueBasisAr = "قيمة النقطة المعلنة من البنك";
    } else {
      missingAr = "البنك ما ينشر كم تساوي النقطة بالريال، فما حسبنا قيمتها.";
    }
    bestUseAr = facts?.bestUseAr ?? null;
  }

  const firstYearUnits = yearlyUnits + welcomeUnits;
  const yearlySar = unitValueSar == null ? null : Math.round(yearlyUnits * unitValueSar);
  const firstYearSar = unitValueSar == null ? null : Math.round(firstYearUnits * unitValueSar) + welcomeCashSar;
  const firstYearSarHigh = highValueSar == null ? null : Math.round(firstYearUnits * highValueSar) + welcomeCashSar;
  const net = (sar: number | null, fee: number | null) =>
    sar == null || fee == null || fxCost == null ? null : Math.round(sar - fee - fxCost);

  return {
    cardId: card.id,
    kind,
    unitAr,
    programAr,
    yearlyUnits,
    welcomeUnits,
    welcomeCashSar,
    welcomeAr: card.welcomeBonusAr?.trim() || null,
    welcomeReached: reached,
    firstYearUnits,
    unitValueSar,
    valueBasisAr,
    yearlySar,
    firstYearSar,
    firstYearSarHigh,
    rangeLowAr,
    rangeHighAr,
    annualFee,
    firstYearFee,
    fxCost,
    netFirstYear: net(firstYearSar, firstYearFee),
    netYearly: net(yearlySar, annualFee),
    topCategoryAr: topCategory ? CATEGORY_AR[topCategory] : null,
    bestUseAr,
    missingAr,
  };
}

export interface AdvisorResult {
  preference: AdvisorPreference;
  /** Best cards first, by what they leave you over two years after fees (`twoYearNet`). */
  picks: CardRewards[];
  /** Cards of the asked kind left out because their riyal value cannot be stated (points without a published value). */
  unvaluedCount: number;
  monthlyTotal: number;
}

/** What a card leaves over its first two years after fees: the first year (welcome bonus included) plus a normal year. */
export const twoYearNet = (r: CardRewards): number => (r.netFirstYear ?? 0) + (r.netYearly ?? r.netFirstYear ?? 0);

/** Rank the catalogue for a profile and a preference. Only cards whose first-year net is known are ranked. */
export function advise(cards: ScorableCard[], spend: AdvisorSpend, preference: AdvisorPreference, limit = 3): AdvisorResult {
  const rows = cards.map((c) => cardRewards(c, spend)).filter((r): r is CardRewards => r != null);
  const ofKind = preference === "best" ? rows : rows.filter((r) => r.kind === preference);
  const valued = ofKind.filter((r) => r.netFirstYear != null);
  const unvaluedCount = ofKind.length - valued.length;
  valued.sort((a, b) => twoYearNet(b) - twoYearNet(a) || b.netFirstYear! - a.netFirstYear!);
  return { preference, picks: valued.slice(0, limit), unvaluedCount, monthlyTotal: spend.monthlyTotal };
}

/** Round a figure for speech: «1,240» stays, big numbers keep three significant digits. */
export const speakable = (n: number): number => (Math.abs(n) >= 100_000 ? roundTo(n, 1000) : Math.abs(n) >= 10_000 ? roundTo(n, 100) : Math.round(n));
