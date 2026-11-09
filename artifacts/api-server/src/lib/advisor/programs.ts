/**
 * «ريّان» — what one point of each bank programme is worth, and the best way to use it.
 *
 * Saudi banks rarely publish a riyal value per point. A value is only set here when a source
 * states it; everything else stays null and Rayyan says the bank does not publish one instead of
 * guessing. A card's own `pointValueSar` (from the bank's page, in the database) always wins over
 * this table. Checked 9 Nov 2026.
 */

export interface PointsProgramFacts {
  /** Matches the card's `pointsProgram` text (Arabic or English spelling). */
  match: RegExp;
  nameAr: string;
  /** SAR one point is worth at the redemption named in `valueBasisAr`; null when no source states it. */
  valueSar: number | null;
  /** How the value is reached, in the visitor's words; null without a value. */
  valueBasisAr: string | null;
  sourceUrl: string | null;
  /** One short sentence: the best way to use the points. */
  bestUseAr: string;
}

export const POINTS_PROGRAMS: PointsProgramFacts[] = [
  {
    match: /mokafaa|مكافأة|مكافاة/i,
    nameAr: "مكافأة (الراجحي)",
    valueSar: 1 / 250,
    valueBasisAr: "250 نقطة = ريال عند تحويلها كاش في urpay أو قسائم الشركاء",
    sourceUrl: "https://invest.albanknote.com/how-much-rajhi-points-worth",
    bestUseAr: "حوّلها كاش في urpay أو قسائم شركاء مكافأة، وراقب عروض تحويلها لأميال الفرسان لأنها أحياناً تعطيك 50% زيادة.",
  },
  {
    match: /المسافر|almosafer/i,
    nameAr: "نقاط المسافر",
    valueSar: 1,
    valueBasisAr: "النقطة = ريال في حجوزات المسافر",
    sourceUrl: null,
    bestUseAr: "استخدمها في حجز طيران أو فندق من المسافر، كل نقطة بريال.",
  },
  {
    match: /icsab/i,
    nameAr: "ICSAB+ (ساب)",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "استبدلها من تطبيق ساب: كاش على البطاقة أو تحويل لأميال الشركاء مثل ناس سمايلز.",
  },
  {
    match: /membership rewards/i,
    nameAr: "Membership Rewards (أمريكان إكسبريس)",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "أعلى قيمة لها غالباً لما تحوّلها لأميال طيران أو فنادق شركاء أمريكان إكسبريس، مو للمشتريات.",
  },
  {
    match: /marriott|bonvoy/i,
    nameAr: "Marriott Bonvoy",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "استخدمها لليالي في فنادق ماريوت، قيمتها هناك أعلى من استبدالها بمنتجات.",
  },
  {
    match: /anb rewards/i,
    nameAr: "anb Rewards (العربي)",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: "https://anb.com.sa/web/anb/anbrewards",
    bestUseAr: "حوّلها كاش على بطاقتك، أو لأميال الفرسان أو قطاف أو ناس سمايلز من تطبيق العربي.",
  },
  {
    match: /almatar/i,
    nameAr: "نقاط المطار",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "استخدمها في حجوزات تطبيق المطار للطيران والفنادق.",
  },
  {
    match: /jana|جنى/i,
    nameAr: "جنى (الفرنسي)",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: "https://bsf.sa/english/online-banking/jana-reward-programs",
    bestUseAr: "احجز فيها سفر مباشرة من جنى، أو حوّلها لبرامج شركاء مثل الفرسان وسكاي واردز، أو كاش على البطاقة.",
  },
  {
    match: /hassad|حصاد/i,
    nameAr: "حصاد (بنك الرياض)",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: "https://www.riyadbank.com/personal-banking/hassad-rewards-program",
    bestUseAr: "استبدلها عند شركاء حصاد في المحل برمز تحقق على جوالك، أو من تطبيق بنك الرياض.",
  },
  {
    match: /مكافآتي|mokafaaty/i,
    nameAr: "مكافآتي (الجزيرة)",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: "https://www.bankaljazira.com/mokafaaty",
    bestUseAr: "حوّلها استرداد نقدي من تطبيق الجزيرة.",
  },
  {
    match: /akthr|أكثر/i,
    nameAr: "أكثر (الإنماء)",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: "https://www.alinma.com/en/retail/cards/welcome-to-akthr",
    bestUseAr: "استبدلها من بوابة أكثر، أو حوّلها لبرنامج ALL من أكور للفنادق. النقاط تنتهي بعد سنة.",
  },
  {
    match: /harrods/i,
    nameAr: "Harrods Rewards",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "استخدمها في مشتريات هارودز.",
  },
  {
    match: /مكافآت البلاد|albilad/i,
    nameAr: "مكافآت البلاد",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: "https://all.accor.com/a/en/loyalty-program/partners/credit-card-rewards/bankalbilad.html",
    bestUseAr: "استبدلها من تطبيق البلاد، أو حوّلها لبرنامج ALL من أكور للفنادق.",
  },
  {
    match: /^لك$|lak/i,
    nameAr: "لك (الأهلي)",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "استبدلها من تطبيق الأهلي عند شركاء برنامج لك.",
  },
  {
    match: /بلس بوينتس|plus points/i,
    nameAr: "بلس بوينتس (الإمارات دبي الوطني)",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "استبدلها من تطبيق بنك الإمارات دبي الوطني.",
  },
  {
    match: /woow|وااو/i,
    nameAr: "وااو (الاستثمار)",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "استبدلها من تطبيق البنك السعودي للاستثمار.",
  },
  {
    match: /ajeeb|عجيب/i,
    nameAr: "عجيب (الخليج الدولي)",
    valueSar: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "استبدلها من تطبيق بنك الخليج الدولي.",
  },
];

export function pointsProgramFor(program: string | null | undefined): PointsProgramFacts | null {
  if (!program) return null;
  const text = program.trim();
  return POINTS_PROGRAMS.find((p) => p.match.test(text)) ?? null;
}

/**
 * Riyal+ estimate of one airline mile when used for travel. Saudia sells AlFursan miles at about
 * 0.11 SAR each; award value varies by route and seat, so 0.04 SAR is a deliberately conservative
 * figure (same as the site's miles calculator) and is always labelled as an estimate.
 */
export const MILE_VALUE_SAR = 0.04;

export const MILE_BEST_USE_AR =
  "أعلى قيمة للأميال في تذاكر الطيران (خصوصاً درجة الأعمال)، مو في المشتريات أو ترقية الدرجة بالمطار.";
