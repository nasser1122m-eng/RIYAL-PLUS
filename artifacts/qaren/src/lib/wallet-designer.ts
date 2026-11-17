import type {
  CreditCard,
  SpendCategory,
  SpendingProfile,
  WalletCardPlan,
  WalletPlan,
  WalletPlanResponse,
  WalletSize,
} from "@workspace/api-client-react";
import { SPEND_CATEGORY_LABELS } from "./labels";
import { formatSAR } from "./format";
import { TRAVEL_CATEGORIES, milesEstimateSar, rankMilesCards } from "./miles";
import { welcomeMilesOutlook, type WelcomeMilesOutlook } from "./welcome-bonus";

/**
 * «صمّم محفظتك» on the cards page: three chip questions become one wallet-plan request, and the
 * response is mapped to the boxes the page shows. Every riyal figure here comes from the API response;
 * the only client-side arithmetic is the miles total (published rate × spend) and its labelled estimate.
 */

export type WalletCount = 1 | 2 | 3;
/** The «كم بطاقة؟» answer: a count, or «الأفضل لي» — the engine's own min-gain rule picks the count. */
export type WalletChoice = WalletCount | "auto";
export type WalletFocus = "cash" | "miles" | "both";
export type SpendBucket = 3000 | 6000 | 8000 | 12000;

export const SPEND_BUCKETS: SpendBucket[] = [3000, 6000, 8000, 12000];
export const DEFAULT_BUCKET: SpendBucket = 8000;

export const COUNT_LABELS: Record<WalletCount, string> = { 1: "بطاقة وحدة", 2: "بطاقتين", 3: "ثلاث" };
export const CHOICE_LABELS: Record<WalletChoice, string> = { auto: "الأفضل لي", ...COUNT_LABELS };
/** The count as the result heading says it: «محفظتك: ثلاث بطاقات لإنفاق…». */
export const COUNT_HEADING: Record<WalletCount, string> = { 1: "بطاقة وحدة", 2: "بطاقتين", 3: "ثلاث بطاقات" };
export const FOCUS_LABELS: Record<WalletFocus, string> = { cash: "كاش باك", miles: "أميال وسفر", both: "الاثنين" };

/** «3,000 ريال» / «12,000+ ريال» chip text. */
export function bucketLabel(bucket: SpendBucket): string {
  return bucket === 12000 ? "12,000+ ريال" : formatSAR(bucket);
}

/**
 * A monthly total spread with the engine's reference proportions (the fixed 8,000 SAR catalogue profile:
 * dining 12.5%, travel 12.5%, groceries 18.75%, fuel 9.4%, online 12.5%, shopping 12.5%, international 9.4%,
 * the rest «other»). Salary is 1.8× the spend, rounded to 500.
 */
export function profileFromBucket(total: number): SpendingProfile {
  const share = (p: number) => Math.round(total * p);
  return {
    monthlySalary: Math.round((total * 1.8) / 500) * 500,
    monthlySpend: total,
    dining: share(0.125),
    travel: share(0.125),
    groceries: share(0.1875),
    fuel: share(0.094),
    online: share(0.125),
    shopping: share(0.125),
    international: share(0.094),
  };
}

export function profileTotal(profile: SpendingProfile): number {
  return profile.monthlySpend ?? profile.dining + profile.travel + profile.groceries + profile.fuel + profile.online + profile.shopping + profile.international;
}

/** The request size for a choice: one card still asks the engine for everything («auto») so `singleBest` is filled. */
export function sizeForCount(choice: WalletChoice): WalletSize {
  return choice === "auto" || choice === 1 ? "auto" : choice === 2 ? "two" : "three";
}

/** The count a choice resolves to: «الأفضل لي» reads the engine's verdict (its own min-gain rule). */
export function countForChoice(data: WalletPlanResponse, choice: WalletChoice): WalletCount {
  if (choice !== "auto") return choice;
  return data.verdict === "two" ? 2 : data.verdict === "three" ? 3 : 1;
}

/** Why «الأفضل لي» landed on this count, from the engine's own figures; null when the response has no basis for a sentence. */
function chosenNote(data: WalletPlanResponse, count: WalletCount): string | null {
  const { two, three } = data.alternatives;
  const singleNet = data.singleBest?.netValue ?? null;
  const sar = (n: number) => formatSAR(Math.round(n));
  if (count === 1) {
    if (!data.singleBest) return null;
    if (!two) return "اخترنا لك بطاقة وحدة: ما لقينا بطاقتين مؤهلتين يمكن الجمع بينهما لهذا الإنفاق.";
    const gain = singleNet == null ? null : two.netValue - singleNet;
    if (gain == null) return null;
    if (gain <= 0) return "اخترنا لك بطاقة وحدة: أي بطاقة إضافية رسومها أعلى من مكافآتها على إنفاقك.";
    return `اخترنا لك بطاقة وحدة: الثانية ما تزيد إلا ${sar(gain)} بالسنة، ما تستاهل رسومها.`;
  }
  if (count === 2) {
    if (!two) return null;
    // One plain sentence (owner, 6 Nov 2026): what the second card adds, and why not a third — never a negative figure.
    const up = singleNet == null ? "" : ` الثانية تزيد توفيرك ${sar(two.netValue - singleNet)} بالسنة،`;
    const thirdGain = three ? three.netValue - two.netValue : null;
    const third = thirdGain == null ? " وما لقينا ثالثة تناسب صرفك." : thirdGain <= 0 ? " والثالثة ما تزيد توفيرك شي." : ` والثالثة ما تزيد إلا ${sar(thirdGain)}، ما تستاهل رسومها.`;
    return `اخترنا لك بطاقتين:${up}${third}`;
  }
  if (!three || !two) return null;
  return `اخترنا لك ثلاث بطاقات: الثالثة تزيد توفيرك ${sar(three.netValue - two.netValue)} بالسنة.`;
}

/** «المطاعم، البقالة» for a plan card's categories; «الباقي» stands for «other». */
export function categoriesText(categories: SpendCategory[]): string {
  if (categories.length === 0) return "";
  return categories.map((c) => (c === "other" ? "الباقي" : SPEND_CATEGORY_LABELS[c])).join("، ");
}

export type WalletViewCard =
  | {
      kind: "cash";
      card: CreditCard;
      roleAr: string;
      /** Rewards before fees, from the plan; null for the engine's single best card, which only reports net value. */
      yearlyRewards: number | null;
      categories: SpendCategory[];
      netValue: number;
      noteAr?: string;
    }
  | {
      kind: "miles";
      card: CreditCard;
      roleAr: string;
      yearlyMiles: number;
      /** `yearlyMiles × MILE_VALUE_SAR`, always shown with the «تقدير ريال+» label. */
      estimateSar: number;
      /** The bank's welcome miles read from its line, with or without the profile reaching the spend condition; null when none. */
      welcome: WelcomeMilesOutlook | null;
      noteAr?: string;
    };

export type WalletView = {
  /** Cards actually shown (may be fewer than asked when a smaller wallet is better). */
  cards: WalletViewCard[];
  /** How many cards the shown wallet has, for the heading. */
  shownCount: WalletCount;
  /** The engine plan behind the cash cards, for the total bar; null for a single card or a miles-only answer. */
  plan: WalletPlan | null;
  /** The engine's single best card's net value (the total bar compares the plan against it). */
  singleNet: number | null;
  /** Why a smaller wallet than asked is shown, in one sentence; null when the asked size is shown. */
  smallerNoteAr: string | null;
  /** «الأفضل لي»: why the engine landed on this count, from its own figures; null for an asked count. */
  chosenNoteAr: string | null;
  /** Cards the Sharia-only filter rules out of the engine's wallet (the engine has no such filter). */
  nonIslamic: CreditCard[];
  /** Nothing to show: the reason, in the visitor's words. */
  emptyAr: string | null;
  hasMiles: boolean;
};

const SINGLE_ROLE = "كل مصاريفك";
const DAILY_ROLE = "مصاريفك اليومية";
const MILES_TRAVEL_ROLE = "السفر والمشتريات الدولية";
const MILES_ALL_ROLE = "الأميال على كل مصاريفك";
const MILES_EXTRA_ROLE = "إضافة للأميال — السفر والدولي";

function cashFromPlan(item: WalletCardPlan): WalletViewCard {
  return { kind: "cash", card: item.card, roleAr: item.roleAr, yearlyRewards: item.yearlyRewards, categories: item.categories, netValue: item.netValue };
}

function cashFromSingle(data: WalletPlanResponse, roleAr = SINGLE_ROLE): WalletViewCard | null {
  const single = data.singleBest;
  if (!single) return null;
  return { kind: "cash", card: single.card, roleAr, yearlyRewards: null, categories: [], netValue: single.netValue };
}

function withNote(item: WalletViewCard, noteAr: string): WalletViewCard {
  return { ...item, noteAr };
}

/** Honest wording for «a smaller wallet is better», from the engine's own gain and threshold. */
function smallerNote(shown: WalletCount, asked: WalletCount, gain: number, minGain: number): string {
  const head = `الأفضل ${COUNT_LABELS[shown]}، مو ${COUNT_LABELS[asked]}:`;
  if (gain <= 0) return `${head} أي بطاقة إضافية رسومها أعلى من مكافآتها.`;
  return `${head} البطاقة الإضافية ما ترفع صافيك إلا ${formatSAR(Math.round(gain))} بالسنة، وهذا أقل من حدّنا (${formatSAR(Math.round(minGain))}) حتى تستاهل رسومها.`;
}

type CashWallet = Pick<WalletView, "cards" | "shownCount" | "plan" | "smallerNoteAr" | "emptyAr">;

/**
 * The cash wallet for a count. The engine answers the asked size, and its numbers say whether the extra
 * card earns its fee: a two-card plan whose gain over the single best card is under `minGainSar`, or a
 * three-card plan whose gain over the two-card plan is under it, hands over to the smaller wallet with a note.
 * The alternatives are read before `recommended` so a response still on screen for a previous count stays consistent.
 */
function cashWallet(data: WalletPlanResponse, count: WalletCount): CashWallet {
  const empty = (fallback: string): CashWallet => ({ cards: [], shownCount: count, plan: null, smallerNoteAr: null, emptyAr: data.reasonsAr[0] ?? fallback });
  const single = cashFromSingle(data);
  if (count === 1) {
    return single
      ? { cards: [single], shownCount: 1, plan: null, smallerNoteAr: null, emptyAr: null }
      : empty("ما لقينا بطاقة معلومة الرسوم والمكافآت تناسب هذا الإنفاق.");
  }
  const two = data.alternatives.two ?? (data.recommended?.size === 2 ? data.recommended : null);
  const three = data.alternatives.three ?? (data.recommended?.size === 3 ? data.recommended : null);
  const plan = count === 2 ? two : three;
  if (!plan) return empty(count === 2 ? "ما لقينا بطاقتين مؤهلتين يمكن الجمع بينهما لهذا الإنفاق." : "ما لقينا ثلاث بطاقات مؤهلة يمكن الجمع بينها لهذا الإنفاق.");
  const minGain = data.minGainSar;
  const singleNet = data.singleBest?.netValue ?? null;
  // Three asked: is the third card worth it against the best two? And are two worth it against one?
  if (count === 3 && two && plan.netValue - two.netValue < minGain) {
    const twoGain = singleNet == null ? null : two.netValue - singleNet;
    if (single && twoGain != null && twoGain < minGain) {
      return { cards: [single], shownCount: 1, plan: null, smallerNoteAr: smallerNote(1, 3, twoGain, minGain), emptyAr: null };
    }
    return { cards: two.cards.map(cashFromPlan), shownCount: 2, plan: two, smallerNoteAr: smallerNote(2, 3, plan.netValue - two.netValue, minGain), emptyAr: null };
  }
  // Two asked: is the second card worth it against the single best?
  if (count === 2 && single && singleNet != null) {
    const gain = plan.netValue - singleNet;
    if (gain < minGain) return { cards: [single], shownCount: 1, plan: null, smallerNoteAr: smallerNote(1, 2, gain, minGain), emptyAr: null };
  }
  return { cards: plan.cards.map(cashFromPlan), shownCount: count, plan, smallerNoteAr: null, emptyAr: null };
}

function milesCard(cards: CreditCard[], profile: SpendingProfile, roleAr: string, categories?: SpendCategory[]): WalletViewCard | null {
  const top = rankMilesCards(cards, profile, categories)[0];
  if (!top || top.miles <= 0) return null;
  return { kind: "miles", card: top.card, roleAr, yearlyMiles: top.miles, estimateSar: milesEstimateSar(top.miles), welcome: welcomeMilesOutlook(top.card, profile, top.miles) };
}

/** Best miles card for travel + international spend; falls back to the whole profile when the visitor spends nothing there. */
function travelMilesCard(cards: CreditCard[], profile: SpendingProfile, roleAr = MILES_TRAVEL_ROLE): WalletViewCard | null {
  return milesCard(cards, profile, roleAr, TRAVEL_CATEGORIES) ?? milesCard(cards, profile, MILES_ALL_ROLE);
}

/** Map the engine's answer to the boxes of «محفظتك» for the chip answers (a count, or «الأفضل لي»). */
export function buildWalletView(
  data: WalletPlanResponse,
  choice: WalletChoice,
  focus: WalletFocus,
  profile: SpendingProfile,
  islamicOnly: boolean,
): WalletView {
  const count = countForChoice(data, choice);
  const chosenNoteAr = choice === "auto" && focus !== "miles" ? chosenNote(data, count) : null;
  const milesPool = islamicOnly ? data.milesCards.filter((c) => c.isIslamic) : data.milesCards;
  const singleNet = data.singleBest?.netValue ?? null;
  const noMiles = milesPool.length === 0
    ? islamicOnly
      ? "ما عندنا بطاقة أميال معلنة كمتوافقة مع الشريعة بمعدل منشور."
      : "ما عندنا بطاقة أميال بمعدل منشور."
    : "ما قدرنا نحسب أميال لهذا الإنفاق من المعدلات المنشورة.";

  let view: WalletView;
  if (focus === "miles" && count === 1) {
    const top = milesCard(milesPool, profile, SINGLE_ROLE);
    view = { cards: top ? [top] : [], shownCount: 1, plan: null, singleNet, smallerNoteAr: null, chosenNoteAr, nonIslamic: [], emptyAr: top ? null : noMiles, hasMiles: !!top };
  } else if (focus === "miles") {
    // Daily spend on the engine's best cash card, travel and international on the best miles card,
    // and (three asked) the other card of the engine's two-card wallet for what it does best there.
    const cards: WalletViewCard[] = [];
    const daily = cashFromSingle(data, DAILY_ROLE);
    if (daily) cards.push(daily);
    const travel = travelMilesCard(milesPool, profile);
    if (travel) cards.push(travel);
    if (count === 3) {
      const two = data.alternatives.two;
      const next = two?.cards.find((c) => c.card.id !== daily?.card.id) ?? null;
      if (next) cards.push(cashFromPlan(next));
    }
    if (cards.length && !travel) cards[0] = withNote(cards[0], noMiles);
    view = {
      cards,
      shownCount: Math.min(3, Math.max(1, cards.length)) as WalletCount,
      plan: null,
      singleNet,
      smallerNoteAr: null,
      chosenNoteAr,
      nonIslamic: [],
      emptyAr: cards.length ? null : data.reasonsAr[0] ?? noMiles,
      hasMiles: !!travel,
    };
  } else {
    const cash = cashWallet(data, count);
    view = { ...cash, singleNet, chosenNoteAr, nonIslamic: [], hasMiles: false };
    if (focus === "both" && cash.cards.length) {
      const extra = travelMilesCard(milesPool, profile, MILES_EXTRA_ROLE);
      if (extra) {
        view.cards = [...view.cards, extra];
        view.hasMiles = true;
      } else {
        view.cards = view.cards.map((c, i) => (i === 0 ? withNote(c, noMiles) : c));
      }
    }
  }
  // The engine has no Sharia filter, so a wallet with a non-Islamic card is reported, never silently trimmed.
  if (islamicOnly) view.nonIslamic = view.cards.filter((c) => c.kind === "cash" && !c.card.isIslamic).map((c) => c.card);
  return view;
}
