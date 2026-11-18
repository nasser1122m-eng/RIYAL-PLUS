import type { LoyaltyReward, LoyaltyRewardCategory } from "@workspace/api-client-react";

/* ------------------------------------------------------------------ */
/* «سوق النقاط» — exchange offers the site publishes.                   */
/* ------------------------------------------------------------------ */

export const OFFER_CATEGORIES: { key: LoyaltyRewardCategory; labelAr: string }[] = [
  { key: "shopping", labelAr: "تسوق" },
  { key: "dining", labelAr: "مطاعم ومقاهٍ" },
  { key: "travel", labelAr: "سفر" },
  { key: "telecom", labelAr: "اتصالات" },
  { key: "fuel", labelAr: "بنزين" },
  { key: "other", labelAr: "أخرى" },
];
export const categoryLabel = (c: LoyaltyRewardCategory): string => OFFER_CATEGORIES.find((x) => x.key === c)?.labelAr ?? "أخرى";

export type OfferSort = "cost" | "value" | "ending";
export const OFFER_SORTS: { key: OfferSort; labelAr: string }[] = [
  { key: "cost", labelAr: "الأقل نقاطاً" },
  { key: "value", labelAr: "أعلى قيمة لكل 100 نقطة" },
  { key: "ending", labelAr: "ينتهي قريباً" },
];

/** Riyals each 100 points buy through this offer, from the owner's published face value; null when unpublished. */
export function sarPer100(offer: Pick<LoyaltyReward, "faceValueSar" | "pointsCost">): number | null {
  if (offer.faceValueSar == null || offer.pointsCost <= 0) return null;
  return Math.round((offer.faceValueSar / offer.pointsCost) * 100 * 100) / 100;
}

/** Points saved against the usual cost of a time-limited deal (0 when it is not a deal). */
export const dealSaving = (offer: Pick<LoyaltyReward, "regularPointsCost" | "pointsCost">): number =>
  offer.regularPointsCost != null && offer.regularPointsCost > offer.pointsCost ? offer.regularPointsCost - offer.pointsCost : 0;

/** Whole days left before a deal ends (0 on its last day), or null for an open-ended offer. */
export function daysLeft(endsAt: string | null | undefined, now = new Date()): number | null {
  if (!endsAt) return null;
  const ms = new Date(endsAt).getTime() - now.getTime();
  return ms <= 0 ? 0 : Math.floor(ms / 86_400_000);
}

/** Offers still on the market (an ended deal is gone even if the list is stale), filtered and ordered. */
export function marketOffers(offers: LoyaltyReward[], { category, sort, now = new Date() }: { category: LoyaltyRewardCategory | null; sort: OfferSort; now?: Date }): LoyaltyReward[] {
  const live = offers.filter((o) => (!o.endsAt || new Date(o.endsAt) > now) && (!category || o.category === category));
  const byCost = (a: LoyaltyReward, b: LoyaltyReward) => a.pointsCost - b.pointsCost || a.id - b.id;
  if (sort === "value") {
    // Offers without a published riyal value go last; they are not guessed.
    return [...live].sort((a, b) => (sarPer100(b) ?? -1) - (sarPer100(a) ?? -1) || byCost(a, b));
  }
  if (sort === "ending") {
    const end = (o: LoyaltyReward) => (o.endsAt ? new Date(o.endsAt).getTime() : Number.POSITIVE_INFINITY);
    return [...live].sort((a, b) => end(a) - end(b) || byCost(a, b));
  }
  return [...live].sort(byCost);
}

/* ------------------------------------------------------------------ */
/* Transfers to other loyalty programs — a demo: nothing is sent.       */
/* ------------------------------------------------------------------ */

export interface TransferProgram {
  id: string;
  nameAr: string;
  /** Latin name as the program writes it, shown in an LTR isolate. */
  nameEn: string;
  operatorAr: string;
  /** Unit the program credits («ميل» or «نقطة»). */
  unitAr: string;
  /** One letter for the plain initial disc (no program logos). */
  markAr: string;
  /** Demo rate: our points needed for one unit of the program. Not an agreed rate. */
  pointsPerUnit: number;
  minPoints: number;
  /** Transfers go in blocks of this many points. */
  step: number;
  memberLabelAr: string;
  memberHintAr: string;
  memberPattern: RegExp;
}

/**
 * Example programs and demo rates. Riyal Plus has no agreement with any of them; the page says so and no
 * transfer leaves the site. Membership numbers stay in the browser and are never sent or saved.
 */
export const TRANSFER_PROGRAMS: TransferProgram[] = [
  {
    id: "alfursan", markAr: "ف", nameAr: "الفرسان", nameEn: "AlFursan", operatorAr: "الخطوط الجوية العربية السعودية", unitAr: "ميل",
    pointsPerUnit: 10, minPoints: 1000, step: 500,
    memberLabelAr: "رقم عضوية الفرسان", memberHintAr: "الأرقام المكتوبة على بطاقة الفرسان أو في تطبيق السعودية.", memberPattern: /^\d{6,12}$/,
  },
  {
    id: "qitaf", markAr: "ق", nameAr: "قطاف", nameEn: "Qitaf", operatorAr: "stc", unitAr: "نقطة",
    pointsPerUnit: 2, minPoints: 500, step: 100,
    memberLabelAr: "رقم الجوال المسجّل في قطاف", memberHintAr: "رقم سعودي يبدأ بـ 05 من 10 أرقام.", memberPattern: /^05\d{8}$/,
  },
  {
    id: "skywards", markAr: "س", nameAr: "سكاي واردز", nameEn: "Emirates Skywards", operatorAr: "طيران الإمارات", unitAr: "ميل",
    pointsPerUnit: 12, minPoints: 1200, step: 600,
    memberLabelAr: "رقم عضوية سكاي واردز", memberHintAr: "الرقم على بطاقة العضوية، أرقام فقط.", memberPattern: /^\d{8,12}$/,
  },
  {
    id: "etihad", markAr: "ت", nameAr: "الاتحاد جيست", nameEn: "Etihad Guest", operatorAr: "طيران الاتحاد", unitAr: "ميل",
    pointsPerUnit: 12, minPoints: 1200, step: 600,
    memberLabelAr: "رقم عضوية الاتحاد جيست", memberHintAr: "الرقم على بطاقة العضوية، أرقام فقط.", memberPattern: /^\d{8,12}$/,
  },
  {
    id: "bonvoy", markAr: "م", nameAr: "ماريوت بونفوي", nameEn: "Marriott Bonvoy", operatorAr: "فنادق ماريوت", unitAr: "نقطة",
    pointsPerUnit: 4, minPoints: 1000, step: 500,
    memberLabelAr: "رقم عضوية بونفوي", memberHintAr: "الرقم في تطبيق ماريوت أو على بطاقة العضوية.", memberPattern: /^\d{9,12}$/,
  },
  {
    id: "hilton", markAr: "ه", nameAr: "هيلتون أونرز", nameEn: "Hilton Honors", operatorAr: "فنادق هيلتون", unitAr: "نقطة",
    pointsPerUnit: 2, minPoints: 1000, step: 500,
    memberLabelAr: "رقم عضوية هيلتون أونرز", memberHintAr: "الرقم في تطبيق هيلتون أو على بطاقة العضوية.", memberPattern: /^\d{9,12}$/,
  },
];

const ONE_UNIT: Record<string, string> = { "ميل": "ميل واحد", "نقطة": "نقطة واحدة" };

/** «ميل واحد لكل 10 نقاط» — words, not «=», so the line reads the same in any bidi context. */
export function rateText(program: Pick<TransferProgram, "pointsPerUnit" | "unitAr">): string {
  const n = program.pointsPerUnit;
  const pts = n === 1 ? "نقطة" : n === 2 ? "نقطتين" : `${n.toLocaleString("en-US")} ${n % 100 >= 3 && n % 100 <= 10 ? "نقاط" : "نقطة"}`;
  return `${ONE_UNIT[program.unitAr] ?? `1 ${program.unitAr}`} لكل ${pts}`;
}

export const programById = (id: string): TransferProgram | undefined => TRANSFER_PROGRAMS.find((p) => p.id === id);

export interface TransferQuote {
  units: number;
  /** First problem with the amount, in plain Arabic; null when the amount can go. */
  errorAr: string | null;
}

/** What `points` would become in the program, and whether the amount is allowed (min, block size, balance). */
export function transferQuote(program: TransferProgram, points: number, balance: number | null): TransferQuote {
  const units = Number.isFinite(points) && points > 0 ? Math.floor(points / program.pointsPerUnit) : 0;
  const f = (n: number) => n.toLocaleString("en-US");
  let errorAr: string | null = null;
  if (!Number.isInteger(points) || points <= 0) errorAr = "اكتب عدد النقاط بالأرقام.";
  else if (points < program.minPoints) errorAr = `أقل تحويل إلى ${program.nameAr} هو ${f(program.minPoints)} نقطة.`;
  else if (points % program.step !== 0) errorAr = `التحويل إلى ${program.nameAr} بمضاعفات ${f(program.step)} نقطة.`;
  else if (balance != null && points > balance) errorAr = `رصيدك ${f(balance)} نقطة فقط.`;
  return { units, errorAr };
}

/** Membership number check: digits only after removing spaces and dashes. */
export function memberNumberError(program: TransferProgram, raw: string): string | null {
  const v = raw.replace(/[\s-]/g, "");
  if (!v) return `اكتب ${program.memberLabelAr}.`;
  if (!program.memberPattern.test(v)) return `${program.memberLabelAr} غير صحيح. ${program.memberHintAr}`;
  return null;
}

/** Masks all but the last four characters (the confirmation never shows the full number). */
export const maskMember = (raw: string): string => {
  const v = raw.replace(/[\s-]/g, "");
  return v.length <= 4 ? v : `${"•".repeat(Math.min(6, v.length - 4))}${v.slice(-4)}`;
};
