import type { CreditCard } from "@workspace/api-client-react";
import { perRiyalText } from "./card-reward";
import { loungeUnlimited } from "./card-lounge";
import { formatNumber, formatPercent, formatSAR } from "./format";

/**
 * «الأفضل لـX — criterion» labels and «اختيارات ريال+» awards for the cards list (owner-approved wording).
 * Each award states an objective criterion computed from saved records — no ratings, no editorial picks,
 * and points never take part.
 *
 * Honesty rules:
 * - Every criterion's winner is computed against the whole eligible pool. A card
 *   that already carries an award is never replaced by the runner-up: the
 *   criterion is simply not shown, so a "highest" claim is always literally true.
 * - A criterion tied for first place is skipped (no arbitrary winner).
 * - Call it only on an unfiltered list, or "best" would be relative to the filter.
 */

export type AwardKey =
  | "overall" | "dining" | "groceries" | "online" | "fuel" | "travel"
  | "no_fee" | "international" | "lounge" | "miles";

export type CardAward = {
  key: AwardKey;
  /** Full row label, «الأفضل للمطاعم — أعلى كاش باك منشور (5%)». */
  label: string;
  /** Short «الأفضل لـ…» line for compact rows. */
  short: string;
  /** Award name for the ribbon, «أفضل بطاقة للمطاعم». */
  title: string;
  /** One plain sentence: why it won, with the actual figure. */
  reason: string;
  /** The figure it won on, shown highlighted in the box's facts grid (the overall leader: its fixed-profile net value). */
  figure?: { label: string; value: string };
};

/** The fixed rules, in display order. The methodology page renders this list, so it cannot drift. */
export const AWARD_RULES: { key: AwardKey; title: string; rule: string }[] = [
  { key: "overall", title: "أفضل بطاقة إجمالاً", rule: "أعلى صافي قيمة سنوية (المكافآت ناقص الرسوم السنوية ورسوم العملات) لإنفاق نموذجي واحد ثابت. لا تدخل فيه بطاقات الأميال لأننا لا نحوّل الأميال إلى ريالات." },
  { key: "dining", title: "أفضل بطاقة للمطاعم", rule: "أعلى نسبة كاش باك منشورة على فئة المطاعم بين بطاقات الكاش باك." },
  { key: "groceries", title: "أفضل بطاقة للبقالة", rule: "أعلى نسبة كاش باك منشورة على فئة البقالة بين بطاقات الكاش باك." },
  { key: "online", title: "أفضل بطاقة للتسوق الإلكتروني", rule: "أعلى نسبة كاش باك منشورة على التسوق الإلكتروني بين بطاقات الكاش باك." },
  { key: "fuel", title: "أفضل بطاقة للوقود", rule: "أعلى نسبة كاش باك منشورة على فئة الوقود بين بطاقات الكاش باك." },
  { key: "travel", title: "أفضل بطاقة للسفر", rule: "أعلى نسبة كاش باك منشورة على فئة السفر بين بطاقات الكاش باك." },
  { key: "no_fee", title: "أفضل بطاقة بدون رسوم سنوية", rule: "أعلى نسبة كاش باك أساسية بين بطاقات الكاش باك التي رسومها السنوية صفر." },
  { key: "international", title: "أفضل بطاقة للمشتريات الدولية", rule: "أقل رسوم منشورة على المشتريات بالعملات الأجنبية بين كل البطاقات التي تنشر هذه الرسوم." },
  { key: "lounge", title: "أفضل بطاقة لصالات المطارات", rule: "أقل رسوم سنوية بين البطاقات التي ينشر بنكها أن دخول صالات المطارات غير محدود (بطاقة لا ينشر بنكها عدد الزيارات لا تُعدّ غير محدودة)." },
  { key: "miles", title: "أفضل بطاقة للأميال", rule: "أعلى عدد أميال لكل ريال بين بطاقات الأميال. لا تُقارن بالكاش باك ولا تُحوَّل إلى ريالات." },
];
const TITLE = Object.fromEntries(AWARD_RULES.map((r) => [r.key, r.title])) as Record<AwardKey, string>;
export const AWARD_ORDER: AwardKey[] = AWARD_RULES.map((r) => r.key);

const CATEGORY: Record<"dining" | "groceries" | "online" | "fuel" | "travel", { short: string; on: string }> = {
  dining: { short: "الأفضل للمطاعم", on: "المطاعم" },
  groceries: { short: "الأفضل للبقالة", on: "البقالة" },
  online: { short: "الأفضل للتسوق الإلكتروني", on: "التسوق الإلكتروني" },
  fuel: { short: "الأفضل للوقود", on: "الوقود" },
  travel: { short: "الأفضل للسفر", on: "السفر" },
};

export const OVERALL_PICK = "الأفضل إجمالاً — أعلى صافي قيمة لإنفاق نموذجي";

/** A card the riyal ranking can actually rank first (miles cards are never valued in riyals). */
export function isRiyalRanked(card: Pick<CreditCard, "milesProgram" | "earnRates">): boolean {
  return !card.milesProgram && !!card.earnRates;
}

/**
 * True when the first card of a «الأفضل» ranking leads on its own: it is valued in riyals and its unrounded
 * reference net value is strictly above the next card's. A tie (or an unknown value) means no leader claim,
 * the same rule every other award follows.
 */
export function leadsAlone(ranked: Pick<CreditCard, "milesProgram" | "earnRates" | "catalogNetValue">[] | undefined): boolean {
  const [top, next] = ranked ?? [];
  if (!top || !isRiyalRanked(top)) return false;
  const value = top.catalogNetValue;
  if (value == null || !Number.isFinite(value)) return false;
  return next?.catalogNetValue == null || next.catalogNetValue < value;
}

/**
 * The overall label for the first card of an unfiltered «الأفضل» ranking, or
 * undefined when that card cannot honestly carry a net-riyal claim or is tied for first.
 */
export function overallPick(ranked: CreditCard[] | undefined): [number, string] | undefined {
  return ranked?.[0] && leadsAlone(ranked) ? [ranked[0].id, OVERALL_PICK] : undefined;
}

/** Label of the overall award's deciding figure; the visitor's own «قيمتها لك» is a separate fact. */
export const OVERALL_FIGURE_LABEL = "صافي القيمة لإنفاق نموذجي";

/**
 * The overall award for the first card of the unfiltered «الأفضل» ranking (caller checks it is riyal-ranked).
 * `netValue` is the server's fixed-profile `catalogNetValue` that decided the award; when given, the box shows
 * it (whole riyals) as the winning figure.
 */
export function overallAward(label = OVERALL_PICK, netValue?: number | null): CardAward {
  const known = netValue != null && Number.isFinite(netValue);
  const figure = known ? `${formatSAR(Math.round(netValue))} سنوياً` : undefined;
  return {
    key: "overall",
    label,
    short: "الأفضل إجمالاً",
    title: TITLE.overall,
    reason: figure
      ? `تتصدر لأن صافي قيمتها بعد الرسوم هو الأعلى لإنفاق نموذجي ثابت: ${figure}، لا لأن نسبتها المعلنة أكبر.`
      : "تتصدر لأن صافي قيمتها بعد الرسوم هو الأعلى لإنفاق نموذجي، لا لأن نسبتها المعلنة أكبر.",
    figure: figure ? { label: OVERALL_FIGURE_LABEL, value: figure } : undefined,
  };
}

/**
 * Every award, keyed by card id, in display order. `reserved` is the overall leader (already chosen by the
 * server ranking); its own criterion wins are dropped, never handed to the runner-up.
 */
export function computeCardAwards(cards: CreditCard[], reserved?: [number, CardAward]): Map<number, CardAward> {
  const awards = new Map<number, CardAward>(reserved ? [reserved] : []);
  const give = (id: number | undefined, award: CardAward) => {
    if (id != null && !awards.has(id)) awards.set(id, award);
  };
  const uniqueBest = (
    pool: CreditCard[],
    score: (c: CreditCard) => number | null | undefined,
    dir: "max" | "min",
  ): CreditCard | undefined => {
    const scored = pool
      .map((c) => [c, score(c)] as const)
      .filter((x): x is readonly [CreditCard, number] => x[1] != null);
    if (!scored.length) return undefined;
    const values = scored.map((x) => x[1]);
    const best = dir === "max" ? Math.max(...values) : Math.min(...values);
    const winners = scored.filter((x) => x[1] === best);
    return winners.length === 1 ? winners[0][0] : undefined;
  };
  const rate = (c: CreditCard, cat: string) =>
    (c.earnRates as unknown as Record<string, number> | null | undefined)?.[cat] ?? null;
  const cashback = cards.filter((c) => c.cashbackRate !== null);
  for (const cat of Object.keys(CATEGORY) as (keyof typeof CATEGORY)[]) {
    const w = uniqueBest(cashback, (c) => rate(c, cat), "max");
    if (!w) continue;
    const pct = formatPercent(rate(w, cat)!);
    give(w.id, {
      key: cat,
      label: `${CATEGORY[cat].short} — أعلى كاش باك منشور (${pct})`,
      short: CATEGORY[cat].short,
      title: TITLE[cat],
      reason: `أعلى نسبة كاش باك منشورة على ${CATEGORY[cat].on} بين كل بطاقات الكاش باك عندنا: ${pct}.`,
      figure: { label: `كاش باك ${CATEGORY[cat].on}`, value: pct },
    });
  }
  const free = uniqueBest(cashback.filter((c) => c.annualFee === 0), (c) => c.cashbackRate, "max");
  if (free) {
    const pct = formatPercent(free.cashbackRate!);
    give(free.id, {
      key: "no_fee",
      label: "الأفضل بدون رسوم سنوية — أعلى كاش باك أساسي",
      short: "الأفضل بدون رسوم سنوية",
      title: TITLE.no_fee,
      reason: `أعلى كاش باك أساسي (${pct}) بين البطاقات التي لا رسوم سنوية لها.`,
      figure: { label: "الكاش باك الأساسي", value: pct },
    });
  }
  const fx = uniqueBest(cards, (c) => c.foreignTxFee, "min");
  if (fx) {
    const fee = fx.foreignTxFee === 0 ? "بدون رسوم" : formatPercent(fx.foreignTxFee!);
    give(fx.id, {
      key: "international",
      label: `الأفضل للمشتريات الدولية — أقل رسوم منشورة (${fee})`,
      short: "الأفضل للمشتريات الدولية",
      title: TITLE.international,
      reason: fx.foreignTxFee === 0
        ? "لا رسوم على المشتريات بالعملات الأجنبية، وهي أقل رسوم منشورة بين كل البطاقات."
        : `أقل رسوم منشورة على المشتريات بالعملات الأجنبية بين كل البطاقات: ${fee}.`,
      figure: { label: "رسوم المشتريات الدولية", value: fee },
    });
  }
  const lounge = uniqueBest(
    cards.filter((c) => loungeUnlimited(c)),
    (c) => c.annualFee,
    "min",
  );
  if (lounge) {
    const fee = lounge.annualFee === 0 ? "بدون رسوم" : formatSAR(lounge.annualFee!);
    give(lounge.id, {
      key: "lounge",
      label: "الأفضل لصالات المطارات — دخول غير محدود بأقل رسوم",
      short: "الأفضل لصالات المطارات",
      title: TITLE.lounge,
      reason: `دخول غير محدود لصالات المطارات بأقل رسوم سنوية بين البطاقات التي تقدمه: ${fee}.`,
      figure: { label: "صالات المطارات", value: "غير محدود" },
    });
  }
  const miles = uniqueBest(cards.filter((c) => c.milesProgram), (c) => c.milesPerRiyal, "max");
  if (miles) {
    const per = perRiyalText(miles.milesPerRiyal, "ميل") ?? `${formatNumber(miles.milesPerRiyal!)} ميل / ريال`;
    give(miles.id, {
      key: "miles",
      label: `الأفضل للأميال — أعلى أميال لكل ريال (${miles.milesProgram})`,
      short: "الأفضل للأميال",
      title: TITLE.miles,
      reason: `أعلى أميال لكل ريال بين بطاقات الأميال: ${per} في ${miles.milesProgram}. قيمة الميل تعتمد على الوجهة، لذلك لا نحوّلها إلى ريالات.`,
      figure: { label: "الأميال", value: per },
    });
  }
  return awards;
}

/**
 * «اختيارات ريال+» for the whole published catalogue in the server's «الأفضل» order — never a page of it, so a
 * card past the list's page size can still win and no claim is made against a partial pool.
 * `leaderValued` lets the page veto the overall award when the top card can't be valued in riyals.
 */
export function catalogueAwards(catalogue: CreditCard[] | undefined, leaderValued = true): Map<number, CardAward> {
  if (!catalogue?.length) return new Map();
  const lead = leaderValued && leadsAlone(catalogue);
  return computeCardAwards(catalogue, lead ? [catalogue[0].id, overallAward(OVERALL_PICK, catalogue[0].catalogNetValue)] : undefined);
}

/** Row labels only (kept for callers that just need the text). */
export function computeCardPicks(cards: CreditCard[], reserved?: [number, string]): Map<number, string> {
  const awards = computeCardAwards(cards, reserved ? [reserved[0], overallAward(reserved[1])] : undefined);
  return new Map([...awards].map(([id, a]) => [id, a.label]));
}

/** Awards in the fixed display order (overall first), for the «اختيارات ريال+» section. */
export function orderedAwards(awards: Map<number, CardAward>): [number, CardAward][] {
  return [...awards].sort((a, b) => AWARD_ORDER.indexOf(a[1].key) - AWARD_ORDER.indexOf(b[1].key));
}
