/**
 * «ريال+» — what one point of each bank programme is worth, and the best way to use it.
 *
 * Each programme has two redemption rates, in points per riyal: cash (cashback onto the card or a
 * wallet) and partner vouchers. Rayyan shows the range between them and ranks cards on the lower one,
 * so a card never wins on the hopeful figure. Rates are from bankspoints.com (a public calculator of
 * Saudi bank redemption rates, read 9 Nov 2026), checked against the bank's own page where one states
 * a rate (SAB, BSF). Programmes with neither rate stay null and Rayyan says the bank does not publish one.
 * This table wins over a card's own `pointValueSar`, which is used only for programmes with no rate here.
 */

export interface PointsProgramFacts {
  /** Matches the card's `pointsProgram` text (Arabic or English spelling). */
  match: RegExp;
  nameAr: string;
  /** Points for 1 SAR of cashback / wallet cash; null when the bank offers no cash or no rate is known. */
  cashPointsPerSar: number | null;
  /** Points for 1 SAR of partner vouchers; null when unknown. */
  voucherPointsPerSar: number | null;
  /** Programmes valued another way (a fixed point value, or a hotel/market estimate). */
  fixedValueSar?: number;
  fixedBasisAr?: string;
  /** official = the bank states it; reported = public calculator / customers; estimate = market estimate. */
  valueKind: "official" | "reported" | "estimate" | null;
  sourceUrl: string | null;
  /** One short sentence: the best way to use the points. */
  bestUseAr: string;
}

const CALC = "https://bankspoints.com/";

export const POINTS_PROGRAMS: PointsProgramFacts[] = [
  {
    match: /mokafaa(?!ty)|مكافأة|مكافاة|الراجحي/i,
    nameAr: "مكافأة (الراجحي)",
    cashPointsPerSar: 500,
    voucherPointsPerSar: 250,
    valueKind: "reported",
    sourceUrl: CALC,
    bestUseAr: "لا تحوّلها كاش: قسائم الشركاء (إكسترا، نون، جرير…) تعطيك تقريباً ضعف قيمتها. بعض الشركاء صاروا 265 نقطة للريال، ورسالة التحقق توريك القيمة قبل تأكد.",
  },
  {
    match: /المسافر|almosafer/i,
    nameAr: "نقاط المسافر",
    cashPointsPerSar: null,
    voucherPointsPerSar: null,
    fixedValueSar: 1,
    fixedBasisAr: "النقطة = ريال في حجوزات المسافر",
    valueKind: "official",
    sourceUrl: null,
    bestUseAr: "استخدمها في حجز طيران أو فندق من المسافر، كل نقطة بريال.",
  },
  {
    match: /icsab/i,
    nameAr: "ICSAB+ (ساب)",
    cashPointsPerSar: 12.5,
    voucherPointsPerSar: 10,
    valueKind: "official",
    sourceUrl: "https://sab.com/en/personal/icsab-plus/icsab-cash/",
    bestUseAr: "القسائم من تطبيق ساب أعلى قيمة من الكاش (10 نقاط للريال بدل 12.5).",
  },
  {
    match: /membership rewards/i,
    nameAr: "Membership Rewards (أمريكان إكسبريس)",
    cashPointsPerSar: null,
    voucherPointsPerSar: null,
    valueKind: null,
    sourceUrl: null,
    bestUseAr: "أعلى قيمة لها غالباً لما تحوّلها لأميال طيران أو فنادق شركاء أمريكان إكسبريس، مو للمشتريات.",
  },
  {
    match: /marriott|bonvoy/i,
    nameAr: "Marriott Bonvoy",
    cashPointsPerSar: null,
    voucherPointsPerSar: null,
    fixedValueSar: 0.028,
    fixedBasisAr: "تقدير السوق لليالي الفنادق، ماريوت ما تعطيها قيمة نقدية ثابتة",
    valueKind: "estimate",
    sourceUrl: "https://kredit.ae/loyalty/valuations",
    bestUseAr: "استخدمها لليالي في فنادق ماريوت، قيمتها هناك أعلى من استبدالها بمنتجات.",
  },
  {
    match: /anb rewards/i,
    nameAr: "anb Rewards (العربي)",
    cashPointsPerSar: 143,
    voucherPointsPerSar: 100,
    valueKind: "reported",
    sourceUrl: CALC,
    bestUseAr: "القسائم أعلى قيمة من الكاش. وتقدر تحوّلها لأميال الفرسان (8 نقاط للميل) أو ناس سمايلز أو قطاف من تطبيق العربي.",
  },
  {
    match: /almatar/i,
    nameAr: "نقاط المطار",
    cashPointsPerSar: null,
    voucherPointsPerSar: null,
    valueKind: null,
    sourceUrl: null,
    bestUseAr: "استخدمها في حجوزات تطبيق المطار للطيران والفنادق.",
  },
  {
    match: /jana|جنى/i,
    nameAr: "جنى (الفرنسي)",
    cashPointsPerSar: 100,
    voucherPointsPerSar: 108,
    valueKind: "official",
    sourceUrl: "https://x.com/BSF_help/status/1553599164839186432",
    bestUseAr: "حوّلها كاش على البطاقة: 100 نقطة = ريال، وهذا أعلى من القسائم (108 نقاط للريال).",
  },
  {
    match: /hassad|حصاد/i,
    nameAr: "حصاد (بنك الرياض)",
    cashPointsPerSar: null,
    voucherPointsPerSar: 100,
    valueKind: "reported",
    sourceUrl: CALC,
    bestUseAr: "حصاد ما فيه كاش: استبدلها قسائم (التميمي، أمازون، إكسترا) كل 100 نقطة بريال.",
  },
  {
    match: /مكافآتي|mokafaaty/i,
    nameAr: "مكافآتي (الجزيرة)",
    cashPointsPerSar: 100,
    voucherPointsPerSar: null,
    valueKind: "reported",
    sourceUrl: CALC,
    bestUseAr: "حوّلها استرداد نقدي من تطبيق الجزيرة، كل 100 نقطة بريال.",
  },
  {
    match: /akthr|أكثر/i,
    nameAr: "أكثر (الإنماء)",
    cashPointsPerSar: 588,
    voucherPointsPerSar: 294,
    valueKind: "reported",
    sourceUrl: CALC,
    bestUseAr: "لا تحوّلها لمحفظة: القسائم من بوابة أكثر ضعف قيمة الكاش. وانتبه، النقاط تنتهي بعد سنة.",
  },
  {
    match: /harrods/i,
    nameAr: "Harrods Rewards",
    cashPointsPerSar: null,
    voucherPointsPerSar: null,
    valueKind: null,
    sourceUrl: null,
    bestUseAr: "استخدمها في مشتريات هارودز.",
  },
  {
    match: /مكافآت البلاد|albilad/i,
    nameAr: "مكافآت البلاد",
    cashPointsPerSar: 380,
    voucherPointsPerSar: 303,
    valueKind: "reported",
    sourceUrl: CALC,
    bestUseAr: "القسائم أعلى من الكاش بشوي (303 نقطة للريال بدل 380). أقل استبدال 30,000 نقطة.",
  },
  {
    match: /^لك$|lak/i,
    nameAr: "لك (الأهلي)",
    cashPointsPerSar: 125,
    voucherPointsPerSar: 100,
    valueKind: "reported",
    sourceUrl: CALC,
    bestUseAr: "القسائم والحجوزات أعلى من الكاش (100 نقطة للريال بدل 125). وتتحوّل لأميال الفرسان 7 نقاط للميل.",
  },
  {
    match: /بلس بوينتس|plus points/i,
    nameAr: "بلس بوينتس (الإمارات دبي الوطني)",
    cashPointsPerSar: 100,
    voucherPointsPerSar: null,
    valueKind: "reported",
    sourceUrl: CALC,
    bestUseAr: "حوّلها كاش على بطاقتك من تطبيق بنك الإمارات دبي الوطني، كل 100 نقطة بريال.",
  },
  {
    match: /woow|وااو/i,
    nameAr: "وااو (الاستثمار)",
    cashPointsPerSar: 500,
    voucherPointsPerSar: 250,
    valueKind: "reported",
    sourceUrl: CALC,
    bestUseAr: "القسائم من كتالوج وااو ضعف قيمة الكاش، استبدلها قسائم.",
  },
  {
    match: /ajeeb|عجيب/i,
    nameAr: "عجيب (ميم)",
    cashPointsPerSar: null,
    voucherPointsPerSar: 105,
    valueKind: "reported",
    sourceUrl: CALC,
    bestUseAr: "استبدلها قسائم من برنامج عجيب، كل 105 نقاط بريال تقريباً.",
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
    cashPointsPerSar: 200,
    voucherPointsPerSar: 200,
    valueKind: "reported",
    sourceUrl: CALC,
    bestUseAr: "استخدمها في الطيران: 112 نقطة للريال، تقريباً ضعف الكاش والقسائم (200 نقطة للريال).",
  },
  {
    match: /ترافل باس|travel pass/i,
    nameAr: "ترافل باس (البلاد)",
    cashPointsPerSar: null,
    voucherPointsPerSar: null,
    fixedValueSar: 0.0029,
    fixedBasisAr: "تقدير ريال+: 30,000 نقطة = 1,000 نقطة ALL من أكور، والـ1,000 نقطة ALL تخصم 20 يورو من الفندق",
    valueKind: "estimate",
    sourceUrl: "https://all.accor.com/a/en/loyalty-program/partners/credit-card-rewards/bankalbilad.html",
    bestUseAr: "حوّلها لنقاط ALL واستخدمها في فنادق أكور.",
  },
];

const fmtPts = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

export interface PointsValue {
  /** The lower of the two rates — what cards are ranked on. */
  lowSar: number;
  /** The higher rate; equal to lowSar when only one is known. */
  highSar: number;
  /** Which redemption each end is, for the visitor. */
  lowLabelAr: string;
  highLabelAr: string;
  basisAr: string;
}

/** The value range of one point, or null when nothing is known. */
export function pointsValue(f: PointsProgramFacts | null): PointsValue | null {
  if (!f) return null;
  if (f.fixedValueSar != null) {
    return { lowSar: f.fixedValueSar, highSar: f.fixedValueSar, lowLabelAr: "", highLabelAr: "", basisAr: f.fixedBasisAr ?? "" };
  }
  const opts: { sar: number; label: string; line: string }[] = [];
  if (f.cashPointsPerSar) opts.push({ sar: 1 / f.cashPointsPerSar, label: "كاش", line: `كاش: ${fmtPts(f.cashPointsPerSar)} نقطة = ريال` });
  if (f.voucherPointsPerSar) opts.push({ sar: 1 / f.voucherPointsPerSar, label: "قسائم", line: `قسائم الشركاء: ${fmtPts(f.voucherPointsPerSar)} نقطة = ريال` });
  if (opts.length === 0) return null;
  opts.sort((a, b) => a.sar - b.sar);
  const low = opts[0];
  const high = opts[opts.length - 1];
  const noCash = f.cashPointsPerSar == null && f.voucherPointsPerSar != null ? "، والبنك ما يعطي كاش" : "";
  return {
    lowSar: low.sar,
    highSar: high.sar,
    lowLabelAr: low.label,
    highLabelAr: high.label,
    basisAr: opts.map((o) => o.line).join("، ") + noCash,
  };
}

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

/**
 * Per-category cashback caps the card database does not hold yet, matched on the card's name.
 * Mazeed Platinum (Emirates NBD): 10% dining, 5% groceries/medical/education, 2% flights and hotels,
 * each category group capped at SAR 200 a month (yallacompare.com card page, read 10 Nov 2026).
 */
export const CARD_CATEGORY_CAPS: { match: RegExp; caps: Partial<Record<"dining" | "groceries" | "fuel" | "online" | "shopping" | "travel" | "international" | "other", number>>; sourceUrl: string }[] = [
  {
    match: /مزيد/,
    caps: { dining: 200, groceries: 200, travel: 200 },
    sourceUrl: "https://yallacompare.com/ksa/ar/بطاقات-الائتمان/بنك-الإمارات-دبي-الوطني-بطاقة-مزيد-البلاتينية-الائتمانية/",
  },
  // Al Rajhi Cashback Plus (the bank's own pages, read 29 Nov 2026): «Maximum Monthly Cashback» 200 a category
  // (dining, supermarkets, food delivery, other local spend), 500 in all (the database's own cap). Signature: 10% on
  // dining and 5% on supermarkets; Platinum: 5% on both, and its 2% abroad is capped at 200 too. The 200 on «other
  // local spend» at 0.5% is one cap over several of our kinds, reached at 40,000 a month, and is not counted here.
  {
    match: /كاش باك بلس سي[جغ]ني?تشر/,
    caps: { dining: 200, groceries: 200 },
    sourceUrl: "https://alrajhibank.com.sa/en/Personal/Cards/Cashback-Cards/Signature-Cashback-Plus-Card",
  },
  {
    match: /كاش باك بلس بلاتيني?وم/,
    caps: { dining: 200, groceries: 200, international: 200 },
    sourceUrl: "https://alrajhibank.com.sa/en/Personal/Cards/Cashback-Cards/Platinum-Cashback-Plus",
  },
];

/**
 * Spend tiers the card database does not hold yet (29 Nov 2026), matched on the card's full name. Each is the table
 * on the bank's own page, and the day it was read; lib/scoring/index.ts (SpendTier) says how a row is applied.
 * The database's one rate a category stays what a single purchase is priced at.
 *
 * What our eight kinds of spending do not have (education, pharmacies, entertainment) is left out: nothing is
 * counted for it, as before.
 *
 *  - SAB Cashback Visa: «Overall Spends» of the billing month. 0–1,999: nothing on dining, supermarkets and fuel
 *    (1% on other domestic purchases and 2% abroad at every row); 2,000–9,999: 3%; 10,000–14,999: 5%; 15,000+: 10%.
 *    Caps a month: dining 200, supermarkets 100, fuel 100; the rest uncapped.
 *  - Riyad Bank Cashback Visa Signature: «Overall monthly spend». 2,500–7,499: 5% on the eligible categories, 100 a
 *    category, 500 in all; 7,500–14,999: 7%, 150, 750; 15,000 and over: 10%, 200, 1,000. No row under 2,500.
 *  - SAIB Platinum Cashback: «Total Monthly Spend». 0–2,999: nothing at home (1.5% in other countries, with no
 *    minimum); 3,000–9,999: 3% on dining, fuel and groceries, 0.5% on the rest; 10,000–15,000: 5%; over 15,000: 10%.
 *    Caps a month: dining 200, fuel 100, groceries 100; 1,000 in all. The page's own FAQ words the floor as «SAR
 *    3,000 on the specified categories», against its table's «Total Monthly Spend»: the table is followed, and the
 *    10% row starts above 15,000 (the page puts 15,000 in two rows).
 *  - SNB Cashback and SNB UEFA Champions League: by «مجموع عمليات الشراء الشهرية». 0–499: nothing; 500–4,999: 0.5%;
 *    5,000–9,999: 1%; 10,000 and over: 2%, on every purchase; 200 a month at most (the database's own cap; the
 *    page: «الحد الأقصى 200 عند استخدام البطاقة بمبلغ 10,000 شهرياً», so 10,000 itself is in the 2% row).
 */
type TierCat = "dining" | "groceries" | "fuel" | "online" | "shopping" | "travel" | "international" | "other";
type TierRow = { from: number; rates: Partial<Record<TierCat, number>>; caps?: Partial<Record<TierCat, number>>; totalCap?: number };
const three = (v: number) => ({ dining: v, groceries: v, fuel: v });
const every = (v: number) => ({ dining: v, groceries: v, fuel: v, online: v, shopping: v, travel: v, international: v, other: v });
const SAB_CAPS = { dining: 200, groceries: 100, fuel: 100 };
const SAIB_CAPS = { dining: 200, groceries: 100, fuel: 100 };
const SNB_ROWS: TierRow[] = [
  { from: 0, rates: every(0) },
  { from: 500, rates: every(0.5) },
  { from: 5000, rates: every(1) },
  { from: 10000, rates: every(2) },
];
export const CARD_SPEND_TIERS: { name: string; tiers: TierRow[]; sourceUrl: string; readOn: string }[] = [
  {
    name: "بطاقة الأول الائتمانية للاسترداد النقدي",
    sourceUrl: "https://www.sab.com/en/personal/compare-credit-cards/cashback-visa-credit-card",
    readOn: "2026-11-29",
    tiers: [
      { from: 0, rates: three(0) },
      { from: 2000, rates: three(3), caps: SAB_CAPS },
      { from: 10000, rates: three(5), caps: SAB_CAPS },
      { from: 15000, rates: three(10), caps: SAB_CAPS },
    ],
  },
  {
    name: "فيزا سيقنتشر كاش باك الإسلامية",
    sourceUrl: "https://www.riyadbank.com/en/personal-banking/credit-cards/cashback-visa-signature",
    readOn: "2026-11-29",
    tiers: [
      { from: 0, rates: three(0) },
      { from: 2500, rates: three(5), caps: three(100), totalCap: 500 },
      { from: 7500, rates: three(7), caps: three(150), totalCap: 750 },
      { from: 15000, rates: three(10), caps: three(200), totalCap: 1000 },
    ],
  },
  {
    name: "بطاقة الاسترداد النقدي البلاتينية الائتمانية",
    sourceUrl: "https://www.saib.com.sa/en/platinum-cashback-credit-card",
    readOn: "2026-11-29",
    tiers: [
      { from: 0, rates: { dining: 0, groceries: 0, fuel: 0, online: 0, shopping: 0, travel: 0, other: 0 } },
      { from: 3000, rates: three(3), caps: SAIB_CAPS, totalCap: 1000 },
      { from: 10000, rates: three(5), caps: SAIB_CAPS, totalCap: 1000 },
      { from: 15001, rates: three(10), caps: SAIB_CAPS, totalCap: 1000 },
    ],
  },
  { name: "بطاقة الأهلي الائتمانية للاسترداد النقدي", sourceUrl: "https://www.alahli.com/ar/pages/personal-banking/credit-cards/alahli-cashback-credit-card", readOn: "2026-11-29", tiers: SNB_ROWS },
  { name: "بطاقة UEFA Champions League الائتمانية", sourceUrl: "https://www.alahli.com/ar/pages/personal-banking/credit-cards/uefa-champions-league-cashback-cc", readOn: "2026-11-29", tiers: SNB_ROWS },
];

const plainName = (s: string): string => s.replace(/\s+/g, " ").trim();
export function spendTiersFor(cardName: string | null | undefined) {
  if (!cardName) return null;
  const name = plainName(cardName);
  return CARD_SPEND_TIERS.find((c) => c.name === name)?.tiers ?? null;
}

export function categoryCapsFor(cardName: string | null | undefined) {
  if (!cardName) return null;
  return CARD_CATEGORY_CAPS.find((c) => c.match.test(cardName))?.caps ?? null;
}
