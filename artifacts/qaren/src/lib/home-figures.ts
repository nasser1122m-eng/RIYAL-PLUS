import type { CreditCard, SpendCategory, SpendingProfile } from "@workspace/api-client-react";
import { DEFAULT_SALARY, DEFAULT_SPEND } from "./spending";
import { formatNumber, formatPercent, formatSAR } from "./format";
import { perRiyalText } from "./card-reward";
import { SPEND_CATEGORY_LABELS } from "./labels";
import { COUNT, countAr } from "./names";

/**
 * The home page's live facts (Nov 2026): the «لو تصرف بالشهر» profile, the one-line reason under the
 * answer, and the four «أرقام هذا الأسبوع». Everything is computed from the served cards, never typed in,
 * so the figures move with the data. Every figure states its criterion.
 */

export const HOME_SPEND_CHOICES = [3000, 6000, 10000] as const;
export type HomeSpend = (typeof HOME_SPEND_CHOICES)[number];

/** The engine's reference spending, scaled to a monthly total. Salary stays at the default. */
export function profileForSpend(monthly: number): SpendingProfile {
  const base = Object.values(DEFAULT_SPEND).reduce((a, b) => a + b, 0);
  const k = base > 0 ? monthly / base : 0;
  const scaled = Object.fromEntries(
    (Object.keys(DEFAULT_SPEND) as SpendCategory[]).map((c) => [c, Math.round(DEFAULT_SPEND[c] * k)]),
  ) as Record<SpendCategory, number>;
  return { ...scaled, monthlySalary: DEFAULT_SALARY, monthlySpend: monthly };
}

type EarnEntry = { category: SpendCategory; rate: number };

function categoryRates(card: Pick<CreditCard, "earnRates" | "cashbackRate">): EarnEntry[] {
  const base = card.cashbackRate ?? 0;
  return (Object.entries(card.earnRates ?? {}) as [SpendCategory, unknown][])
    .filter((e): e is [SpendCategory, number] => typeof e[1] === "number" && e[1] > base && e[1] > 0)
    .map(([category, rate]) => ({ category, rate }))
    .sort((a, b) => b.rate - a.rate);
}

/** «ليش؟» in one sentence: the card's two strongest categories, or its flat rate, or its points/miles rate. */
export function answerWhy(card: Pick<CreditCard, "earnRates" | "cashbackRate" | "pointsProgram" | "pointsPerRiyal" | "milesProgram" | "milesPerRiyal">): string | null {
  if (card.cashbackRate != null) {
    const top = categoryRates(card).slice(0, 2);
    if (top.length === 2) {
      return `${formatPercent(top[0].rate)} على ${SPEND_CATEGORY_LABELS[top[0].category]} و${formatPercent(top[1].rate)} على ${SPEND_CATEGORY_LABELS[top[1].category]} — أهم بندين في صرفك.`;
    }
    if (top.length === 1) return `${formatPercent(top[0].rate)} على ${SPEND_CATEGORY_LABELS[top[0].category]}، و${formatPercent(card.cashbackRate)} على الباقي.`;
    if (card.cashbackRate > 0) return `${formatPercent(card.cashbackRate)} كاش باك على كل المشتريات.`;
    return null;
  }
  if (card.milesProgram) {
    const t = perRiyalText(card.milesPerRiyal, "ميل");
    return t ? `${t} في برنامج ${card.milesProgram}.` : null;
  }
  if (card.pointsProgram) {
    const t = perRiyalText(card.pointsPerRiyal, "نقطة");
    return t ? `${t} في برنامج ${card.pointsProgram}.` : null;
  }
  return null;
}

export type HomeFigure = {
  key: "base_cashback" | "category_cashback" | "lounge_fee" | "miles";
  /** The big figure, e.g. «1.5», and its unit, e.g. «%» — split so the band can align the numbers. */
  value: string;
  unit: string;
  /** The criterion, written. */
  criterion: string;
  /** «name — bank · detail». */
  who: string;
  slug: string;
};

const active = (cards: CreditCard[]) => cards.filter((c) => c.status === "active");

function feeText(card: CreditCard): string {
  if (card.annualFee == null) return "الرسوم غير معلنة";
  return card.annualFee === 0 ? "بدون رسوم سنوية" : `رسوم ${formatSAR(card.annualFee)}`;
}

/** The four facts of the week, each the best of the catalogue by one stated criterion. */
export function weeklyFigures(cards: CreditCard[]): HomeFigure[] {
  const list = active(cards);
  const out: HomeFigure[] = [];

  const base = list
    .filter((c) => c.cashbackRate != null && c.cashbackRate > 0)
    .sort((a, b) => (b.cashbackRate! - a.cashbackRate!) || ((a.annualFee ?? Infinity) - (b.annualFee ?? Infinity)))[0];
  if (base) out.push({ key: "base_cashback", value: formatNumber(base.cashbackRate), unit: "%", criterion: "أعلى كاش باك أساسي على كل المشتريات", who: `${base.nameAr} — ${base.bank.nameAr} · ${feeText(base)}`, slug: base.slug });

  const cat = list
    .map((c) => ({ card: c, top: categoryRates(c)[0] }))
    .filter((x): x is { card: CreditCard; top: EarnEntry } => !!x.top)
    .sort((a, b) => (b.top.rate - a.top.rate) || ((a.card.annualFee ?? Infinity) - (b.card.annualFee ?? Infinity)))[0];
  if (cat) out.push({ key: "category_cashback", value: formatNumber(cat.top.rate), unit: "%", criterion: `أعلى كاش باك على فئة واحدة (${SPEND_CATEGORY_LABELS[cat.top.category]})`, who: `${cat.card.nameAr} — ${cat.card.bank.nameAr} · ${feeText(cat.card)}`, slug: cat.card.slug });

  const lounge = list
    .filter((c) => c.loungeAccess && c.annualFee != null)
    .sort((a, b) => (a.annualFee! - b.annualFee!) || ((b.loungeVisitsPerYear ?? 0) - (a.loungeVisitsPerYear ?? 0)))[0];
  if (lounge) {
    const visits = lounge.loungeVisitsPerYear != null ? `${countAr(lounge.loungeVisitsPerYear, COUNT.visit)} بالسنة` : "العدد غير معلن";
    out.push({ key: "lounge_fee", value: formatNumber(lounge.annualFee), unit: "ريال", criterion: "أقل رسوم سنوية مع دخول صالات المطار", who: `${lounge.nameAr} — ${lounge.bank.nameAr} · ${visits}`, slug: lounge.slug });
  }

  const miles = list
    .filter((c) => c.milesProgram && c.milesPerRiyal != null && c.milesPerRiyal > 0)
    .sort((a, b) => (b.milesPerRiyal! - a.milesPerRiyal!) || ((a.annualFee ?? Infinity) - (b.annualFee ?? Infinity)))[0];
  if (miles) {
    const per = 1 / miles.milesPerRiyal!;
    out.push(per <= 1
      ? { key: "miles", value: formatNumber(Math.round(miles.milesPerRiyal! * 100) / 100), unit: "ميل لكل ريال", criterion: "أعلى أميال لكل ريال", who: `${miles.nameAr} — ${miles.bank.nameAr} · ${feeText(miles)}`, slug: miles.slug }
      : { key: "miles", value: formatNumber(Math.round(per * 4) / 4), unit: "ريال للميل", criterion: "أقل ريالات لكل ميل", who: `${miles.nameAr} — ${miles.bank.nameAr} · ${feeText(miles)}`, slug: miles.slug });
  }
  return out;
}

/** «116 بطاقة من 14 بنك». */
export function catalogueCounts(cards: CreditCard[]): { cards: number; banks: number } {
  const list = active(cards);
  return { cards: list.length, banks: new Set(list.map((c) => c.bankId)).size };
}
