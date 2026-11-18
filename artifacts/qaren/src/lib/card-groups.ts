import type { CreditCard } from "@workspace/api-client-react";
import { perRiyalText, rewardSummary } from "./card-reward";
import { formatSAR } from "./format";

/**
 * «كل البطاقات — مرتبة»: the five catalogue groups of the cards page. Each group states the criterion
 * it is sorted by, in words, next to its heading, and a card sits in every group it qualifies for.
 * Everything here reads saved record fields only; nothing is estimated.
 */
export type CardGroupKey = "cashback" | "points" | "miles" | "no_fee" | "basic";

export type CardGroup = {
  key: CardGroupKey;
  title: string;
  /** «مرتبة بـ…»: the sort criterion, shown next to the count. */
  criterion: string;
  test: (card: CreditCard) => boolean;
  compare: (a: CreditCard, b: CreditCard) => number;
  /** The one green figure on a mini card. */
  pill: (card: CreditCard) => string;
};

const NA = "غير معلن";

/** Descending with unknown (null) values last. */
function descNullsLast(a: number | null | undefined, b: number | null | undefined): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return b - a;
}

/** Ascending with unknown (null) values last. */
function ascNullsLast(a: number | null | undefined, b: number | null | undefined): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return a - b;
}

/** «1,935 ريال/سنة» from the catalogue's fixed-profile net value. */
function perYear(value: number): string {
  return `${formatSAR(Math.round(value))} بالسنة`;
}

export function feeText(card: Pick<CreditCard, "annualFee">): string {
  if (card.annualFee == null) return NA;
  if (card.annualFee === 0) return "بدون رسوم";
  return formatSAR(card.annualFee);
}

const isCashback = (c: CreditCard) => c.cashbackRate != null && !c.milesProgram;
const isPoints = (c: CreditCard) => !!c.pointsProgram && !c.milesProgram && c.cashbackRate == null;
const isMiles = (c: CreditCard) => !!c.milesProgram;
const isNoFee = (c: CreditCard) => c.annualFee === 0;
const isBasic = (c: CreditCard) => c.cashbackRate == null && !c.pointsProgram && !c.milesProgram;

export const CARD_GROUPS: CardGroup[] = [
  {
    key: "cashback",
    title: "كاش باك",
    criterion: "مرتبة بكم ترجع لك على صرف نموذجي",
    test: isCashback,
    compare: (a, b) => descNullsLast(a.catalogNetValue, b.catalogNetValue),
    pill: (c) => (c.catalogNetValue != null ? perYear(c.catalogNetValue) : rewardSummary(c).value ?? "كاش باك"),
  },
  {
    key: "points",
    title: "نقاط",
    criterion: "مرتبة بقيمة النقاط إذا نشرها البنك، ثم بالرسوم",
    test: isPoints,
    compare: (a, b) => {
      // A published point value gives a riyal figure; those come first, the rest by annual fee.
      const av = a.catalogNetValue != null;
      const bv = b.catalogNetValue != null;
      if (av && bv) return descNullsLast(a.catalogNetValue, b.catalogNetValue);
      if (av !== bv) return av ? -1 : 1;
      return ascNullsLast(a.annualFee, b.annualFee);
    },
    pill: (c) => (c.catalogNetValue != null ? `≈ ${perYear(c.catalogNetValue)}` : rewardSummary(c).value ?? c.pointsProgram ?? "نقاط"),
  },
  {
    key: "miles",
    title: "أميال",
    criterion: "مرتبة بالأميال لكل ريال — ما نحوّلها لريال إلا بتقدير معلن",
    test: isMiles,
    compare: (a, b) => descNullsLast(a.milesPerRiyal, b.milesPerRiyal),
    pill: (c) => perRiyalText(c.milesPerRiyal, "ميل") ?? c.milesProgram ?? "أميال",
  },
  {
    key: "no_fee",
    title: "بدون رسوم سنوية",
    criterion: "مرتبة بالكاش باك الأساسي",
    test: isNoFee,
    compare: (a, b) => descNullsLast(a.cashbackRate, b.cashbackRate) || descNullsLast(a.catalogNetValue, b.catalogNetValue),
    pill: (c) => {
      const r = rewardSummary(c);
      if (!r.value) return "بدون رسوم";
      return r.kind === "cashback" ? `كاش باك ${r.value}` : r.value;
    },
  },
  {
    key: "basic",
    title: "أساسية بدون مكافآت",
    criterion: "مرتبة بالرسوم السنوية",
    test: isBasic,
    compare: (a, b) => ascNullsLast(a.annualFee, b.annualFee),
    pill: feeText,
  },
];

export const CARD_GROUP_KEYS = CARD_GROUPS.map((g) => g.key);

export function isCardGroupKey(value: string | null | undefined): value is CardGroupKey {
  return !!value && (CARD_GROUP_KEYS as string[]).includes(value);
}

export function cardGroup(key: CardGroupKey): CardGroup {
  return CARD_GROUPS.find((g) => g.key === key)!;
}

/** The group's members in its own order. Sorting is stable, so ties keep the catalogue («الأفضل») order. */
export function groupMembers(cards: CreditCard[], group: CardGroup): CreditCard[] {
  return cards.filter(group.test).sort(group.compare);
}

/** Every group with its members, in display order. */
export function groupCards(cards: CreditCard[]): { group: CardGroup; cards: CreditCard[] }[] {
  return CARD_GROUPS.map((group) => ({ group, cards: groupMembers(cards, group) }));
}
