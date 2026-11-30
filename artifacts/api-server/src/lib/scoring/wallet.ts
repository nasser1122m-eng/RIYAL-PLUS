/**
 * Wallet planner («صمّم محفظتك») — a pure optimisation layer over the single-card
 * engine. It never prices a card itself: every card in a wallet is valued with
 * `estimateCard` on the sub-profile of the categories assigned to it, so caps,
 * fees, FX cost and eligibility rules stay identical to the best-card ranking.
 *
 * Rules (deterministic):
 * - Candidates: cards whose annual fee and reward facts are known, plus a known
 *   FX fee when international spend exists, and that no published salary rule
 *   excludes (no bank publishes a minimum salary, so "unknown" never excludes).
 *   Miles cards are reported separately, never valued.
 * - Categories are assigned to cards by exact subset optimisation (every
 *   subset of categories is priced per card, so caps and FX fees are honoured
 *   exactly); a card in a recommended wallet always holds at least one category.
 * - Each annual fee is counted once; FX cost only hits the card holding
 *   international spend.
 * - A larger wallet is only recommended when it beats the smaller one by at
 *   least WALLET_MIN_GAIN_SAR per year; otherwise «بطاقة واحدة تكفيك».
 * - Every eligible, fully-priced card is searched; nothing is pruned beforehand.
 */
import {
  estimateCard,
  normalizeProfile,
  rankCards,
  SPEND_CATEGORY_LABELS_AR,
  type ScorableCard,
  type SpendCategory,
  type SpendingProfileInput,
} from "./index";

export const WALLET_ENGINE_ID = "wallet-rules-v1";
/** Minimum yearly gain (SAR) before an extra card is worth recommending. */
export const WALLET_MIN_GAIN_SAR = 100;

export type WalletSize = "auto" | "two" | "three";

export interface WalletAssignment {
  category: SpendCategory;
  labelAr: string;
  monthlySpend: number;
  cardId: number;
  ratePercent: number;
  effectiveRatePercent: number;
  yearlyValue: number;
}

export interface WalletCardPlan {
  cardId: number;
  roleAr: string;
  categories: SpendCategory[];
  yearlyRewards: number;
  annualFee: number;
  foreignTxCost: number;
  netValue: number;
}

export interface WalletPlan {
  size: number;
  netValue: number;
  yearlyRewards: number;
  totalFees: number;
  totalForeignTxCost: number;
  cards: WalletCardPlan[];
  assignments: WalletAssignment[];
  reasonsAr: string[];
}

export interface CurrentWalletPlan {
  wallet: WalletPlan | null;
  unvaluedCardIds: number[];
  bestAddition: { cardId: number; gain: number; wallet: WalletPlan } | null;
}

export interface WalletPlanResult {
  verdict: "single" | "two" | "three" | "none";
  recommended: WalletPlan | null;
  singleBest: { cardId: number; netValue: number } | null;
  gainOverSingle: number | null;
  alternatives: { two: WalletPlan | null; three: WalletPlan | null };
  milesCardIds: number[];
  excludedUnknownCount: number;
  candidateCount: number;
  current: CurrentWalletPlan | null;
  reasonsAr: string[];
  minGainSar: number;
}

const CATEGORIES: SpendCategory[] = ["dining", "travel", "groceries", "fuel", "online", "shopping", "international", "other"];

const ROLE_LABELS_AR: Record<SpendCategory, string> = {
  dining: "المطاعم",
  travel: "السفر",
  groceries: "البقالة",
  fuel: "الوقود",
  online: "التسوق الإلكتروني",
  shopping: "التسوق",
  international: "المشتريات الدولية",
  other: "ما تبقى",
};

const round = (n: number, digits = 2): number => Math.round(n * 10 ** digits) / 10 ** digits;
const fmt = (n: number): string => round(n).toLocaleString("en-US");

type Spend = Record<SpendCategory, number>;

/** Per-category rate facts for one candidate, derived from the engine's own estimate. */
interface Candidate {
  card: ScorableCard;
  rates: Partial<Record<SpendCategory, number>>;
  effective: Partial<Record<SpendCategory, number>>;
  singleNet: number;
  /** null = the bank publishes no salary rule (never a reason to leave the card out). */
  eligible: boolean | null;
}

function activeSpend(input: SpendingProfileInput): { salary: number; spend: Spend; active: SpendCategory[] } {
  const p = normalizeProfile(input);
  const spend: Spend = { dining: p.dining, travel: p.travel, groceries: p.groceries, fuel: p.fuel, online: p.online, shopping: p.shopping, international: p.international, other: p.other };
  return { salary: p.monthlySalary, spend, active: CATEGORIES.filter((c) => spend[c] > 0) };
}

/** A profile that puts only the given categories on a card (the rest are zero). */
function subProfile(salary: number, spend: Spend, categories: SpendCategory[]): SpendingProfileInput {
  const pick = (c: SpendCategory) => (categories.includes(c) ? spend[c] : 0);
  const categorised = pick("dining") + pick("travel") + pick("groceries") + pick("fuel") + pick("online") + pick("shopping") + pick("international");
  return {
    monthlySalary: salary,
    monthlySpend: categorised + pick("other"),
    dining: pick("dining"),
    travel: pick("travel"),
    groceries: pick("groceries"),
    fuel: pick("fuel"),
    online: pick("online"),
    shopping: pick("shopping"),
    international: pick("international"),
  };
}

/** Uncapped per-category rate: estimate one category alone with a 1,000 SAR probe. */
function probeRate(card: ScorableCard, salary: number, category: SpendCategory): number | null {
  const probe: Spend = { dining: 0, travel: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, international: 0, other: 0 };
  probe[category] = 1000;
  // The card's own rate on the category: no monthly cap, and no spend tiers (a 1,000 riyal probe is not a month).
  const est = estimateCard({ ...card, cashbackMaxMonthly: null, spendTiers: null }, subProfile(salary, probe, [category]));
  const item = est.breakdown.find((b) => b.category === category);
  return est.yearlyRewards == null || !item ? null : item.ratePercent;
}

function toCandidate(card: ScorableCard, input: SpendingProfileInput, active: SpendCategory[], salary: number): Candidate | "miles" | "unknown" {
  if (card.milesProgram != null) return "miles";
  const est = estimateCard(card, input);
  // No Saudi bank publishes a minimum salary, so an unknown salary rule never disqualifies a card: the
  // visitor is told to check it with the bank instead. Only a published rule that excludes them does.
  if (est.annualFee == null || est.yearlyRewards == null || est.netValue == null) return "unknown";
  const rates: Partial<Record<SpendCategory, number>> = {};
  const effective: Partial<Record<SpendCategory, number>> = {};
  for (const c of active) {
    const rate = probeRate(card, salary, c);
    if (rate == null) return "unknown";
    rates[c] = rate;
    effective[c] = c === "international" ? rate - (card.foreignTxFee ?? 0) : rate;
  }
  return { card, rates, effective, singleNet: est.netValue, eligible: est.eligible };
}

function priceWallet(cands: Candidate[], assignment: Map<SpendCategory, number>, salary: number, spend: Spend, active: SpendCategory[]): WalletPlan {
  const cards: WalletCardPlan[] = [];
  const assignments: WalletAssignment[] = [];
  for (const cand of cands) {
    const mine = active.filter((c) => assignment.get(c) === cand.card.id);
    const est = estimateCard(cand.card, subProfile(salary, spend, mine));
    const yearlyRewards = est.yearlyRewards ?? 0;
    const annualFee = est.annualFee ?? 0;
    const netValue = est.netValue ?? -annualFee;
    const foreignTxCost = round(yearlyRewards - annualFee - netValue);
    cards.push({ cardId: cand.card.id, roleAr: roleLabel(mine, active), categories: mine, yearlyRewards, annualFee, foreignTxCost, netValue });
    for (const item of est.breakdown) {
      assignments.push({
        category: item.category,
        labelAr: item.labelAr,
        monthlySpend: item.monthlySpend,
        cardId: cand.card.id,
        ratePercent: item.ratePercent,
        effectiveRatePercent: cand.effective[item.category] ?? item.ratePercent,
        yearlyValue: item.yearlyValue,
      });
    }
  }
  assignments.sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));
  const sum = (f: (c: WalletCardPlan) => number) => round(cards.reduce((t, c) => t + f(c), 0));
  return {
    size: cards.length,
    netValue: sum((c) => c.netValue),
    yearlyRewards: sum((c) => c.yearlyRewards),
    totalFees: sum((c) => c.annualFee),
    totalForeignTxCost: sum((c) => c.foreignTxCost),
    cards,
    assignments,
    reasonsAr: [],
  };
}

function roleLabel(mine: SpendCategory[], active: SpendCategory[]): string {
  if (mine.length === 0) return "بلا دور في هذا الإنفاق";
  if (mine.includes("other") || (active.length >= 4 && mine.length >= Math.ceil(active.length / 2) + 1)) return "لكل ما تبقى";
  const labels = mine.map((c) => ROLE_LABELS_AR[c]);
  // «لـ» + «ال…» contracts to «لل…» in Arabic: للمطاعم، للسفر.
  const li = (label: string) => (label.startsWith("ال") ? `لل${label.slice(2)}` : `لـ${label}`);
  if (labels.length === 1) return li(labels[0]!);
  if (labels.length === 2) return `${li(labels[0]!)} و${labels[1]}`;
  return `${li(labels[0]!)} و${labels[1]} وغيرها`;
}

/**
 * Net value of a card for every subset of the active categories (bitmask over
 * `active`). Caps couple the categories held by one card, so the subset value
 * is the only safe unit of optimisation; an empty subset costs the annual fee.
 */
type SubsetValues = Float64Array;

function subsetValues(cand: Candidate, salary: number, spend: Spend, active: SpendCategory[]): SubsetValues {
  const size = 1 << active.length;
  const out = new Float64Array(size);
  for (let mask = 0; mask < size; mask++) {
    const cats = active.filter((_, i) => mask & (1 << i));
    const est = estimateCard(cand.card, subProfile(salary, spend, cats));
    out[mask] = est.netValue ?? -(est.annualFee ?? 0);
  }
  return out;
}

const NEG = Number.NEGATIVE_INFINITY;

/**
 * Exact assignment of all active categories to `values.length` cards by
 * subset DP (k × 3^n steps; n ≤ 8). With `allowEmpty` false every card must
 * hold a category, so a k-card result is a genuine k-card wallet. Ties resolve
 * to the first candidate in enumeration order, keeping results deterministic.
 */
function assignExact(values: SubsetValues[], n: number, allowEmpty: boolean): { total: number; masks: number[] } | null {
  const k = values.length;
  const size = 1 << n;
  const full = size - 1;
  const choice: Int32Array[] = [];
  let next = new Float64Array(size).fill(NEG);
  next[0] = 0;
  for (let i = k - 1; i >= 0; i--) {
    const cur = new Float64Array(size).fill(NEG);
    const ch = new Int32Array(size).fill(-1);
    const v = values[i]!;
    for (let mask = 0; mask < size; mask++) {
      for (let s = mask; ; s = (s - 1) & mask) {
        if (allowEmpty || s !== 0) {
          const rest = next[mask ^ s]!;
          if (rest !== NEG) {
            const total = v[s]! + rest;
            if (total > cur[mask]! + 1e-9) {
              cur[mask] = total;
              ch[mask] = s;
            }
          }
        }
        if (s === 0) break;
      }
    }
    choice[i] = ch;
    next = cur;
  }
  if (next[full] === NEG) return null;
  const masks: number[] = [];
  let mask = full;
  for (let i = 0; i < k; i++) {
    const s = choice[i]![mask]!;
    masks.push(s);
    mask ^= s;
  }
  return { total: next[full]!, masks };
}

function masksToAssignment(cands: Candidate[], masks: number[], active: SpendCategory[]): Map<SpendCategory, number> {
  const assignment = new Map<SpendCategory, number>();
  cands.forEach((cand, i) => {
    active.forEach((c, bit) => {
      if (masks[i]! & (1 << bit)) assignment.set(c, cand.card.id);
    });
  });
  return assignment;
}

interface Pricing {
  salary: number;
  spend: Spend;
  active: SpendCategory[];
  valuesOf: (cand: Candidate) => SubsetValues;
}

function makePricing(salary: number, spend: Spend, active: SpendCategory[]): Pricing {
  const cache = new Map<number, SubsetValues>();
  return {
    salary,
    spend,
    active,
    valuesOf: (cand) => {
      let v = cache.get(cand.card.id);
      if (!v) {
        v = subsetValues(cand, salary, spend, active);
        cache.set(cand.card.id, v);
      }
      return v;
    },
  };
}

/** Optimal assignment for a fixed set of cards; unused cards keep costing their fee (current-wallet valuation). */
function planCombination(cands: Candidate[], pricing: Pricing): WalletPlan {
  const { salary, spend, active } = pricing;
  const exact = assignExact(cands.map(pricing.valuesOf), active.length, true);
  const masks = exact ? exact.masks : cands.map(() => 0);
  return priceWallet(cands, masksToAssignment(cands, masks, active), salary, spend, active);
}

/**
 * Best 2-card and 3-card wallets over the whole pool in one pass: a knapsack-style
 * DP over (cards seen, cards used, categories covered) where every used card
 * holds at least one category. Cost is pool × 3 × 3^n with n ≤ 8, so no
 * candidate pruning is needed and the optimum is exact across all eligible cards.
 */
function searchWallets(pool: Candidate[], pricing: Pricing): Partial<Record<2 | 3, WalletPlan>> {
  const { salary, spend, active } = pricing;
  const n = active.length;
  const size = 1 << n;
  const full = size - 1;
  const MAX = 3;
  // best[j][mask]: best total using exactly j cards covering exactly mask.
  const best: Float64Array[] = Array.from({ length: MAX + 1 }, () => new Float64Array(size).fill(NEG));
  best[0]![0] = 0;
  // choice[i][j][mask] = subset given to card i when it is the j-th card completing mask (−1 = card i unused).
  const choice: Int32Array[][] = [];
  pool.forEach((cand, i) => {
    const v = pricing.valuesOf(cand);
    const rows: Int32Array[] = [];
    for (let j = MAX; j >= 1; j--) {
      const prev = best[j - 1]!;
      const cur = best[j]!;
      const ch = new Int32Array(size).fill(-1);
      for (let mask = 1; mask <= full; mask++) {
        let top = cur[mask]!;
        let pick = -1;
        for (let sub = mask; sub !== 0; sub = (sub - 1) & mask) {
          const rest = prev[mask ^ sub]!;
          if (rest === NEG) continue;
          const total = v[sub]! + rest;
          if (total > top + 1e-9) {
            top = total;
            pick = sub;
          }
        }
        if (pick >= 0) {
          cur[mask] = top;
          ch[mask] = pick;
        }
      }
      rows[j] = ch;
    }
    choice[i] = rows;
  });
  const out: Partial<Record<2 | 3, WalletPlan>> = {};
  for (const k of [2, 3] as const) {
    if (best[k]![full] === NEG) continue;
    // Walk the cards backwards: the last card that improved the current state is
    // the one whose update produced its value, and that update was computed from
    // the (j−1) state as of the cards before it — so the chain stays consistent.
    const picked: { cand: Candidate; mask: number }[] = [];
    let j: number = k;
    let mask = full;
    for (let i = pool.length - 1; i >= 0 && j > 0; i--) {
      const sub = choice[i]![j]![mask]!;
      if (sub < 0) continue;
      picked.push({ cand: pool[i]!, mask: sub });
      mask ^= sub;
      j -= 1;
    }
    if (j !== 0) continue;
    picked.reverse();
    const cands = picked.map((p) => p.cand);
    out[k] = priceWallet(cands, masksToAssignment(cands, picked.map((p) => p.mask), active), salary, spend, active);
  }
  return out;
}

function explain(plan: WalletPlan, cardName: (id: number) => string, single: { cardId: number; netValue: number } | null): string[] {
  const reasons: string[] = [];
  for (const card of plan.cards) {
    const cats = card.categories.map((c) => SPEND_CATEGORY_LABELS_AR[c]).join(" و");
    reasons.push(`${cardName(card.cardId)} ${card.roleAr}: ${cats} بعائد ${fmt(card.yearlyRewards)} ريال سنوياً${card.annualFee > 0 ? ` مقابل رسوم ${fmt(card.annualFee)} ريال` : " بلا رسوم سنوية"}.`);
  }
  if (plan.totalForeignTxCost > 0) {
    const holder = plan.cards.find((c) => c.categories.includes("international"));
    if (holder) reasons.push(`رسوم المشتريات الدولية (${fmt(plan.totalForeignTxCost)} ريال سنوياً) تُحتسب على ${cardName(holder.cardId)} فقط لأنها البطاقة التي تحمل الإنفاق الدولي.`);
  } else if (plan.assignments.some((a) => a.category === "international")) {
    reasons.push("لا رسوم على المشتريات الدولية في هذه المحفظة.");
  }
  if (single) {
    const gain = round(plan.netValue - single.netValue);
    reasons.push(
      gain > 0
        ? `تزيد ${fmt(gain)} ريال في السنة عن الاكتفاء بـ${cardName(single.cardId)} وحدها.`
        : `لا تزيد عن الاكتفاء بـ${cardName(single.cardId)} وحدها؛ الرسوم الإضافية تلتهم الفرق.`,
    );
  }
  return reasons;
}

export interface WalletPlanOptions {
  size?: WalletSize;
  ownedCardIds?: number[];
}

export function planWallet(cards: ScorableCard[], input: SpendingProfileInput, options: WalletPlanOptions = {}): WalletPlanResult {
  const size = options.size ?? "auto";
  const { salary, spend, active } = activeSpend(input);
  const byId = new Map(cards.map((c) => [c.id, c]));
  const cardName = (id: number) => byId.get(id)?.nameAr ?? `#${id}`;

  const milesCardIds: number[] = [];
  let excludedUnknownCount = 0;
  const candidates: Candidate[] = [];
  // Owned cards are valued even when the salary rule says «غير مؤهل»: the visitor already holds them.
  const valuedCards: Candidate[] = [];
  for (const card of cards) {
    const c = toCandidate(card, input, active, salary);
    if (c === "miles") milesCardIds.push(card.id);
    else if (c === "unknown") excludedUnknownCount++;
    else {
      valuedCards.push(c);
      if (c.eligible !== false) candidates.push(c);
    }
  }
  candidates.sort((a, b) => b.singleNet - a.singleNet || a.card.id - b.card.id);

  const ranked = rankCards(cards, input).filter((r) => r.eligible !== false && r.netValue != null && !byId.get(r.cardId)?.milesProgram);
  const singleBest = ranked[0] ? { cardId: ranked[0].cardId, netValue: ranked[0].netValue! } : null;

  const result: WalletPlanResult = {
    verdict: "none",
    recommended: null,
    singleBest,
    gainOverSingle: null,
    alternatives: { two: null, three: null },
    milesCardIds,
    excludedUnknownCount,
    candidateCount: candidates.length,
    current: null,
    reasonsAr: [],
    minGainSar: WALLET_MIN_GAIN_SAR,
  };

  if (active.length === 0) {
    result.reasonsAr.push("لم تُدخل أي إنفاق شهري بعد، فلا يمكن تصميم محفظة.");
    return finishCurrent(result, candidates, valuedCards, options.ownedCardIds, salary, spend, active, cardName);
  }
  if (candidates.length === 0) {
    result.reasonsAr.push("لا توجد بطاقة مؤهلة ومعلومة الرسوم والمكافآت لهذا الراتب والإنفاق.");
    return finishCurrent(result, candidates, valuedCards, options.ownedCardIds, salary, spend, active, cardName);
  }

  // Every eligible, fully-priced card takes part: pruning to "top performers" or
  // rate leaders can drop a capped or specialist card that only shines in a wallet.
  const pool = [...candidates].sort((a, b) => a.card.id - b.card.id);
  const pricing = makePricing(salary, spend, active);
  const search = searchWallets(pool, pricing);
  const two = search[2] ?? null;
  const three = search[3] ?? null;
  if (two) two.reasonsAr = explain(two, cardName, singleBest);
  if (three) three.reasonsAr = explain(three, cardName, singleBest);
  result.alternatives = { two, three };

  const singleNet = singleBest?.netValue ?? -Infinity;
  if (size === "two") {
    result.verdict = two ? "two" : "none";
    result.recommended = two;
    if (!two) result.reasonsAr.push("لا توجد بطاقتان مؤهلتان يمكن الجمع بينهما لهذا الإنفاق.");
  } else if (size === "three") {
    result.verdict = three ? "three" : "none";
    result.recommended = three;
    if (!three) result.reasonsAr.push("لا توجد ثلاث بطاقات مؤهلة يمكن الجمع بينها لهذا الإنفاق.");
  } else {
    let chosen: WalletPlan | null = null;
    let verdict: WalletPlanResult["verdict"] = "single";
    if (two && two.netValue - singleNet >= WALLET_MIN_GAIN_SAR) {
      chosen = two;
      verdict = "two";
      if (three && three.netValue - two.netValue >= WALLET_MIN_GAIN_SAR) {
        chosen = three;
        verdict = "three";
      }
    }
    if (!chosen && !singleBest) verdict = "none";
    result.verdict = verdict;
    result.recommended = chosen;
    if (verdict === "single" && singleBest) {
      result.reasonsAr.push(
        `بطاقة واحدة تكفيك: ${cardName(singleBest.cardId)} تحقق ${fmt(singleBest.netValue)} ريال سنوياً، وأفضل محفظة من بطاقتين لا تزيد عنها بـ${WALLET_MIN_GAIN_SAR} ريال على الأقل.`,
      );
    }
  }
  if (result.recommended && singleBest) result.gainOverSingle = round(result.recommended.netValue - singleBest.netValue);
  if (milesCardIds.length > 0) result.reasonsAr.push("بطاقات الأميال لا تدخل في المحفظة لأن قيمة الميل بالريال غير متاحة.");

  return finishCurrent(result, candidates, valuedCards, options.ownedCardIds, salary, spend, active, cardName);
}

/** «محفظتي الحالية»: value the owned cards together, then the single best addition. */
function finishCurrent(
  result: WalletPlanResult,
  candidates: Candidate[],
  valuedCards: Candidate[],
  ownedCardIds: number[] | undefined,
  salary: number,
  spend: Spend,
  active: SpendCategory[],
  cardName: (id: number) => string,
): WalletPlanResult {
  if (!ownedCardIds) return result;
  const owned = Array.from(new Set(ownedCardIds)).sort((a, b) => a - b);
  const ownedCands = owned.map((id) => valuedCards.find((c) => c.card.id === id) ?? null);
  const valued = ownedCands.filter((c): c is Candidate => c !== null);
  const unvaluedCardIds = owned.filter((id, i) => ownedCands[i] === null);
  const current: CurrentWalletPlan = { wallet: null, unvaluedCardIds, bestAddition: null };
  if (valued.length > 0 && active.length > 0) {
    const pricing = makePricing(salary, spend, active);
    const wallet = planCombination(valued, pricing);
    wallet.reasonsAr = explain(wallet, cardName, null);
    current.wallet = wallet;
    let best: CurrentWalletPlan["bestAddition"] = null;
    for (const cand of candidates) {
      if (owned.includes(cand.card.id)) continue;
      const plan = planCombination([...valued, cand], pricing);
      const gain = round(plan.netValue - wallet.netValue);
      if (gain >= WALLET_MIN_GAIN_SAR && (!best || gain > best.gain + 0.005)) {
        plan.reasonsAr = explain(plan, cardName, null);
        best = { cardId: cand.card.id, gain, wallet: plan };
      }
    }
    current.bestAddition = best;
  }
  result.current = current;
  return result;
}
