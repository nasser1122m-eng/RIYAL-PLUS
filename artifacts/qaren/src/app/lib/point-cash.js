// ريال+: what one point pays in cash, a programme, as its bank's own page says it.
//
// 1 Jan 2027, the owner: «now lets do 1,4», to «نقرأ من صفحات البنوك قيمة النقطة بالريال، عشان بطاقات النقاط تدخل
// الاقتراح. واللي بنكه ما ينشر القيمة يبقى برّا», then «abn» to the table of what was read.
//
// A points card is weighed in riyals, beside the cashback cards, only when two things are read from its bank:
//   1. what a point pays in cash (cashback, cash in the bank's own wallet). The lowest such value is the one
//      counted (the rule already on file: a point is counted at its lowest published value). What a point is worth
//      against travel or vouchers is not a cash value, and is not held here.
//   2. that every riyal he spends earns the same points whatever the shop. Where the bank gives fewer points, or
//      none, at some kinds of shop, one rate for the whole card would say its figure higher than it is.
//
// `zero` are the kinds of spending counted as earning nothing; `zeroAr` says why, on the page. `block` is the
// number of points the bank cashes at a time, where it cashes them in blocks only.
// `match` is tried on the programme's name as the list writes it («akthr (أكثر)», «أكثر», «akthr»), and `nameAr` is
// the programme's name as the page says it. Each page read is in the project note
// «points-values-and-card-conditions-2027-01-01».
export const POINT_CASH = [
  {
    bank: "enbd",
    nameAr: "بلس بوينتس",
    match: /plus points|بلس بوينتس/i,
    sar: 0.01,
    howAr: "استرجاع نقدي",
    // The Arabic and the English page say the same: 100 riyals for every 10,000 points, one point a riyal. The
    // cards' pages and the bank's questions page: points are redeemed 10,000 at a time. Both sets of terms: the
    // bank may expire points not redeemed within 36 months.
    noteAr: "الاسترجاع كل 10,000 نقطة بـ100 ر.س، والنقاط اللي ما تسترجعها خلال 36 شهر يحق للبنك يلغيها.",
    // Points are cashed 10,000 at a time, and in multiples of it (the cards' pages in both languages, and the
    // bank's questions page). The engine does not suggest the card to someone whose year of points on it does
    // not fill one block (lib/cards-engine.js, BLOCK_MONTHS).
    block: 10000,
    // The bank's terms for its credit cards (article 14.9) and the Platinum and Platinum Plus terms of December
    // 2026 (13.10), both read again on the evening of 1 Jan: no rewards on gas stations, government payments,
    // public service bills, SADAD and wallet top-ups. The Platinum terms add education, donations and insurance;
    // the Infinite card's own terms were not read. The cards' pages name SADAD, cash and wallets only: the terms
    // are the longer list, and the one counted.
    zero: ["fuel", "bills"],
    zeroAr: "حسب شروط البنك ما فيه نقاط على البنزين والفواتير والمدفوعات الحكومية وشحن المحافظ. وشروط بعض بطاقاته تستثني التعليم والتأمين والتبرعات بعد، فتأكد من شروط بطاقتك.",
    source: "https://www.emiratesnbd.com.sa/ar/Campaigns/credit-card-offers",
    terms: "https://cdn.emiratesnbd.com/enbd/files/pdf/platinum_platinum_plus_credit_card_tc_en.pdf",
    readOn: "2027-01-01",
  },
  {
    bank: "alinma",
    nameAr: "أكثر",
    match: /akthr|أكثر/i,
    sar: 0.0017,
    howAr: "نقد في محفظة الإنماء باي",
    // The bank's calculator: 10,000 points are 17 riyals as cash in AlinmaPay (34 as vouchers and at most shops).
    noteAr: null,
    // The programme's terms leave out wallet top-ups, transfers, cash, donations, government payments and fees,
    // and cap a month's points from purchases at home at the card's credit limit. They were read in extracts
    // only, and say nothing of fuel either way: it is counted as earning nothing until they are read whole.
    // The cards' own pages (the evening of 1 Jan): «no points on cash withdrawals, fees, bill payments made
    // through the bank, e-wallet top-ups and refunded purchases».
    zero: ["fuel", "bills"],
    zeroAr: "ما حسبنا نقاط على البنزين والفواتير: صفحة البنك تستثني سداد الفواتير عن طريقه وشحن المحافظ، والبنزين ما تأكدنا منه.",
    source: "https://www.alinma.com/retail/akthr-merchants",
    terms: null,
    readOn: "2027-01-01",
  },
];

/**
 * Read on the same day and not counted, each with why. Nothing reads this list but the tests and the next person
 * who opens these pages.
 */
export const POINT_CASH_HELD = [
  // A cash value is published, but a riyal does not earn the same points everywhere.
  { bank: "sab", nameAr: "ICSAB+", sar: 0.07, why: "by the shop: up to 90% fewer points at supermarkets, restaurants, clothing, utilities and more; none on fuel", source: "https://www.sab.com/en/icsab-plus/about", readOn: "2027-01-01" },
  { bank: "alrajhi", nameAr: "مكافأة", sar: 0.002, why: "by the shop: 2 or 1 points at supermarkets and restaurants whatever the card's rate, none on fuel or at convenience stores; 0.002 is a card top-up or SADAD, the bank's calculator worked twice", source: "https://www.alrajhibank.com.sa/en/personal/programs/mokafaa", readOn: "2027-01-01" },
  // A value is published, but not a cash one, or not on a page that stands today.
  { bank: "amex", nameAr: "Membership Rewards", sar: 0.015, why: "against air tickets only; the terms of paying with points name no rate", source: "https://www.americanexpress.com.sa/membership-rewards-0", readOn: "2027-01-01" },
  { bank: "bsf", nameAr: "جنى", sar: 0.01, why: "on a campaign page of June to August 2024; the programme's own page names cashback and no rate", source: "https://bsf.sa/english/campaigns/new-bank-customers", readOn: "2027-01-01" },
  // No cash value on a page that opens without a sign-in: Aljazira, Albilad, SNB «لك», anb, SIB, meem (its terms
  // say a point has no cash value). Riyad Bank's «حصاد» has a calculator on a page that did not open.
];

/** What a point of this bank's programme pays in cash, or null when it is not counted in cash. */
export function pointCashOf(bankSlug, program) {
  if (!bankSlug || !program) return null;
  return POINT_CASH.find((one) => one.bank === bankSlug && one.match.test(String(program))) ?? null;
}
