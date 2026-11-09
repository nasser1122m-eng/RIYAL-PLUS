/**
 * «ريّان» — what one point of each bank programme is worth, and the best way to use it.
 *
 * Saudi banks rarely publish a riyal value per point. A value is only set here when a source
 * states it, and `valueKind` says what kind of source: the bank itself, customers' reported
 * redemptions, or a market estimate. Everything else stays null and Rayyan says the bank does not
 * publish one instead of guessing. This table wins over a card's own `pointValueSar`; the card value
 * is used only for programmes with no value here. Checked 9 Nov 2026.
 */

export interface PointsProgramFacts {
  /** Matches the card's `pointsProgram` text (Arabic or English spelling). */
  match: RegExp;
  nameAr: string;
  /** SAR one point is worth at the redemption named in `valueBasisAr`; null when no source states it. */
  valueSar: number | null;
  /** official = the bank states it; reported = customers' redemptions; estimate = market estimate. */
  valueKind: "official" | "reported" | "estimate" | null;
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
    valueSar: 1 / 350,
    valueKind: "reported",
    valueBasisAr: "حوالي 350 نقطة = ريال لما تسدد بها البطاقة، و500 نقطة = ريال لو شحنت urpay (من تجارب عملاء، الراجحي ما ينشرها رسمياً)",
    sourceUrl: "https://x.com/Jaw_02/status/1810042127495164391",
    bestUseAr: "حوّلها كاش في urpay أو قسائم شركاء مكافأة، وراقب عروض تحويلها لأميال الفرسان لأنها أحياناً تعطيك 50% زيادة.",
  },
  {
    match: /المسافر|almosafer/i,
    nameAr: "نقاط المسافر",
    valueSar: 1,
    valueKind: "official",
    valueBasisAr: "النقطة = ريال في حجوزات المسافر",
    sourceUrl: null,
    bestUseAr: "استخدمها في حجز طيران أو فندق من المسافر، كل نقطة بريال.",
  },
  {
    match: /icsab/i,
    nameAr: "ICSAB+ (ساب)",
    valueSar: 0.08,
    valueKind: "official",
    valueBasisAr: "1,250 نقطة = 100 ريال كاش على البطاقة (معلن من ساب)",
    sourceUrl: "https://sab.com/en/personal/icsab-plus/icsab-cash/",
    bestUseAr: "استبدلها من تطبيق ساب: كاش على البطاقة أو تحويل لأميال الشركاء مثل ناس سمايلز.",
  },
  {
    match: /membership rewards/i,
    nameAr: "Membership Rewards (أمريكان إكسبريس)",
    valueSar: null,
    valueKind: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "أعلى قيمة لها غالباً لما تحوّلها لأميال طيران أو فنادق شركاء أمريكان إكسبريس، مو للمشتريات.",
  },
  {
    match: /marriott|bonvoy/i,
    nameAr: "Marriott Bonvoy",
    valueSar: 0.028,
    valueKind: "estimate",
    valueBasisAr: "تقدير السوق لليالي الفنادق، ماريوت ما تعطيها قيمة نقدية ثابتة",
    sourceUrl: "https://kredit.ae/loyalty/valuations",
    bestUseAr: "استخدمها لليالي في فنادق ماريوت، قيمتها هناك أعلى من استبدالها بمنتجات.",
  },
  {
    match: /anb rewards/i,
    nameAr: "anb Rewards (العربي)",
    valueSar: 0.007,
    valueKind: "reported",
    valueBasisAr: "60,000 نقطة = 420 ريال كاش، أو 600 ريال قسائم، أو 7,500 ميل فرسان (من تجارب عملاء، العربي يعرضها في تطبيقه)",
    sourceUrl: "https://x.com/Diary24H/status/1974900491621482920",
    bestUseAr: "حوّلها كاش على بطاقتك، أو لأميال الفرسان أو قطاف أو ناس سمايلز من تطبيق العربي.",
  },
  {
    match: /almatar/i,
    nameAr: "نقاط المطار",
    valueSar: null,
    valueKind: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "استخدمها في حجوزات تطبيق المطار للطيران والفنادق.",
  },
  {
    match: /jana|جنى/i,
    nameAr: "جنى (الفرنسي)",
    valueSar: 0.01,
    valueKind: "official",
    valueBasisAr: "25,000 نقطة = 250 ريال كاش على البطاقة (رد خدمة عملاء الفرنسي)، و12 نقطة = ميل سكاي واردز",
    sourceUrl: "https://x.com/BSF_help/status/1553599164839186432",
    bestUseAr: "احجز فيها سفر مباشرة من جنى، أو حوّلها لبرامج شركاء مثل الفرسان وسكاي واردز، أو كاش على البطاقة.",
  },
  {
    match: /hassad|حصاد/i,
    nameAr: "حصاد (بنك الرياض)",
    valueSar: 0.01,
    valueKind: "reported",
    valueBasisAr: "10,000 نقطة = 100 ريال قسائم (التميمي، أمازون، إكسترا). ما فيه تحويل كاش",
    sourceUrl: "https://x.com/mg_cvv/status/1912176633055752687",
    bestUseAr: "استبدلها عند شركاء حصاد في المحل برمز تحقق على جوالك، أو من تطبيق بنك الرياض.",
  },
  {
    match: /مكافآتي|mokafaaty/i,
    nameAr: "مكافآتي (الجزيرة)",
    valueSar: 0.01,
    valueKind: "estimate",
    valueBasisAr: "تقدير ريال+: الجزيرة يعلن استرداد نقدي حتى 2% وأعلى كسب نقطتين للريال، يعني النقطة حوالي هللة",
    sourceUrl: "https://www.bankaljazira.com/mokafaaty",
    bestUseAr: "حوّلها استرداد نقدي من تطبيق الجزيرة.",
  },
  {
    match: /akthr|أكثر/i,
    nameAr: "أكثر (الإنماء)",
    valueSar: 1 / 588,
    valueKind: "reported",
    valueBasisAr: "حوالي 588 نقطة = ريال لما تحوّلها لمحفظة الإنماء (من تجارب عملاء)، و22,000 نقطة = 1,000 نقطة ALL للفنادق",
    sourceUrl: "https://kwakeb.com/diary24h/",
    bestUseAr: "استبدلها من بوابة أكثر، أو حوّلها لبرنامج ALL من أكور للفنادق. النقاط تنتهي بعد سنة.",
  },
  {
    match: /harrods/i,
    nameAr: "Harrods Rewards",
    valueSar: null,
    valueKind: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "استخدمها في مشتريات هارودز.",
  },
  {
    match: /مكافآت البلاد|albilad/i,
    nameAr: "مكافآت البلاد",
    valueSar: 1 / 303,
    valueKind: "reported",
    valueBasisAr: "حوالي 303 نقطة = ريال كاش أو قسيمة، أقل شي 30,000 نقطة (من تجارب عملاء)",
    sourceUrl: "https://kwakeb.com/diary24h/",
    bestUseAr: "استبدلها من تطبيق البلاد، أو حوّلها لبرنامج ALL من أكور للفنادق.",
  },
  {
    match: /^لك$|lak/i,
    nameAr: "لك (الأهلي)",
    valueSar: 0.008,
    valueKind: "reported",
    valueBasisAr: "10,000 نقطة = 80 ريال كاش، أو 100 نقطة = ريال في الطيران والفنادق والقسائم، و7,000 نقطة = 1,000 ميل فرسان",
    sourceUrl: "https://invest.albanknote.com/redeem-al-ahli-bank-points",
    bestUseAr: "استبدلها من تطبيق الأهلي عند شركاء برنامج لك.",
  },
  {
    match: /بلس بوينتس|plus points/i,
    nameAr: "بلس بوينتس (الإمارات دبي الوطني)",
    valueSar: null,
    valueKind: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "استبدلها من تطبيق بنك الإمارات دبي الوطني.",
  },
  {
    match: /woow|وااو/i,
    nameAr: "وااو (الاستثمار)",
    valueSar: null,
    valueKind: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "استبدلها من تطبيق البنك السعودي للاستثمار.",
  },
  {
    match: /ajeeb|عجيب/i,
    nameAr: "عجيب (الخليج الدولي)",
    valueSar: null,
    valueKind: null,
    valueBasisAr: null,
    sourceUrl: null,
    bestUseAr: "استبدلها من تطبيق بنك الخليج الدولي.",
  },
];

/**
 * Cards whose points differ from the programme named on them: Bank AlJazira's Ajwaa cards are listed
 * under «مكافآتي» but redeem at Ajwaa rates, and Albilad's Travel Pass cards earn Travel Pass points.
 * Matched on the card's name.
 */
const CARD_OVERRIDES: PointsProgramFacts[] = [
  {
    match: /أجواء|ajwaa/i,
    nameAr: "أجواء (الجزيرة)",
    valueSar: 1 / 200,
    valueKind: "reported",
    valueBasisAr: "200 نقطة = ريال كاش أو قسائم، و112 نقطة = ريال في الطيران",
    sourceUrl: "https://bankspoints.com/",
    bestUseAr: "استخدمها في الطيران: قيمتها هناك تقريباً ضعف الكاش (112 نقطة للريال بدل 200).",
  },
  {
    match: /ترافل باس|travel pass/i,
    nameAr: "ترافل باس (البلاد)",
    valueSar: 0.0029,
    valueKind: "estimate",
    valueBasisAr: "تقدير ريال+: 30,000 نقطة = 1,000 نقطة ALL من أكور، والـ1,000 نقطة ALL تخصم 20 يورو من الفندق",
    sourceUrl: "https://all.accor.com/a/en/loyalty-program/partners/credit-card-rewards/bankalbilad.html",
    bestUseAr: "حوّلها لنقاط ALL واستخدمها في فنادق أكور.",
  },
];

export function pointsProgramFor(program: string | null | undefined, cardName?: string | null): PointsProgramFacts | null {
  if (cardName) {
    const override = CARD_OVERRIDES.find((p) => p.match.test(cardName));
    if (override) return override;
  }
  if (!program) return null;
  const text = program.trim();
  return POINTS_PROGRAMS.find((p) => p.match.test(text)) ?? null;
}

/**
 * What one airline mile is worth when it is spent on tickets — a range, not one number.
 * Worked from Saudia AlFursan's award chart (one-way, chart effective 28 Jul 2026, cardcurator.ai /
 * 10xtravel.com) against typical cash fares (kayak.com, Nov 2026):
 *   - domestic economy: 9,000 miles for a ticket of about SAR 350–450   → about 0.04 SAR a mile
 *   - Europe economy:  24,000 miles for about SAR 1,500–2,500           → about 0.06–0.10
 *   - Europe business: 88,000 miles for a Saudia fare of about SAR 10,000 → about 0.11
 * Taxes and fees on award tickets are paid in cash on top. The low end ranks the cards (so a card
 * never wins on the hopeful figure); both ends are shown. Other airlines' miles use the same range.
 */
export const MILE_VALUE_SAR = 0.04;
export const MILE_VALUE_HIGH_SAR = 0.1;

export const MILE_VALUE_BASIS_AR =
  "حسبناها من جدول الفرسان: رحلة داخلية سياحي بـ9,000 ميل وسعرها حوالي 400 ريال (4 هللات للميل)، ودرجة أعمال لأوروبا بـ88,000 ميل وسعرها حوالي 10,000 ريال (10 هللات للميل تقريباً). الضرائب والرسوم تندفع كاش فوقها.";

export const MILE_BEST_USE_AR =
  "أعلى قيمة للأميال في تذاكر درجة الأعمال للرحلات الطويلة، وأقلها في الرحلات الداخلية القصيرة أو المشتريات. احجز بدري لأن المقاعد بالأميال محدودة.";
