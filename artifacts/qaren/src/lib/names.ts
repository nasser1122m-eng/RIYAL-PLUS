/**
 * One name per feature (Copywriter's naming dictionary, claude/riyal-plus-copy-pass-1-2026-11-18.md §1; approved by
 * Nasser on 18 Nov 2026). Menus, the footer, breadcrumbs and page titles take their names from here, so a feature is
 * never called two things. Not here yet: «محفظة ريال+» and «نجوم ريال+», which wait for the Compliance Reviewer.
 */
export const NAMES = {
  /** The core tool, and its button. */
  wallet: "صمّم محفظتك",
  walletButton: "رتّب بطاقاتي",
  /** The user's own page. */
  myWallet: "بطاقاتي",
  /** Cards the user holds. */
  held: "معك",
  /** The wallet we suggest, and its label. */
  suggested: "المحفظة اللي نقترحها",
  suggestedLabel: "نقترح",
  /** The assistant. */
  ask: "اسأل ريال+",
  /** The store guide, and its headline. */
  stores: "المتاجر",
  storesHeadline: "وين بتتسوّق؟",
  /** Bank offers, all of them; and the ones on the user's cards. */
  offers: "العروض",
  offersOnCards: "عروض بطاقاتك",
  cards: "البطاقات",
  compare: "قارن البطاقات",
  banks: "البنوك",
  learn: "تعلّم",
  /** The method page. */
  method: "كيف نحسب؟",
  /** The date on every number. */
  updated: "آخر تحديث",
} as const;

/**
 * A count in Saudi Arabic that is still correct (the dictionary's counting rule): «بطاقة وحدة», «بطاقتين», 3–10 take
 * the plural («6 بطاقات»), 11 and up the singular («25 بطاقة»). `forms` is [one, two, plural, singular for 11+].
 */
export function countAr(n: number, forms: readonly [one: string, two: string, plural: string, many: string]): string {
  const [one, two, plural, many] = forms;
  const abs = Math.abs(Math.round(n));
  if (abs === 1) return `${one} ${one.endsWith("ة") ? "وحدة" : "واحد"}`;
  if (abs === 2) return two;
  const shown = abs.toLocaleString("en-US");
  return `${shown} ${abs >= 3 && abs <= 10 ? plural : many}`;
}

/** The forms the site counts most. */
export const COUNT = {
  card: ["بطاقة", "بطاقتين", "بطاقات", "بطاقة"],
  offer: ["عرض", "عرضين", "عروض", "عرض"],
  visit: ["زيارة", "زيارتين", "زيارات", "زيارة"],
  perk: ["ميزة", "ميزتين", "مزايا", "ميزة"],
  bank: ["بنك", "بنكين", "بنوك", "بنك"],
  store: ["متجر", "متجرين", "متاجر", "متجر"],
  /** A bank or another issuer (urpay, tikmo): «11 جهة». */
  source: ["جهة", "جهتين", "جهات", "جهة"],
} as const satisfies Record<string, readonly [string, string, string, string]>;
