// ريال+: who a bank says can take a card, as the bank's own pages publish it.
//
// 1 Jan 2027, the owner: «now lets do 1,4», to «نقرأ شرط الراتب المنشور لكل بطاقة نقترح منها», then «abn» to the
// table of what was read. The page says what the bank does publish (an age, an account, a job) and what the
// card's page leaves unsaid. Nothing here is a promise that the bank will say yes.
//
// The first reading, the same afternoon, was of each card's own page, and was written up as «no bank publishes a
// minimum salary». That was more than the reading showed. Read again the same evening, with the banks' list,
// apply and terms pages: Emirates NBD names an income for its Infinite cards (two figures, on different pages),
// and its English page for Mazeed names a salary its Arabic page does not. So the line beside a card now speaks
// of the card's page, not of the bank: «صفحة البطاقة ما تذكره».
//
// `salary`:
//   "unpublished"  the card's page names no minimum salary, and none was found on the bank's other pages
//   "none"         the page says an account or a wallet is all the card asks for (prepaid cards)
//   "conflict"     the bank's own pages name two figures: both are said, each with the page it is on
//   "unconfirmed"  a figure stands on one page of the bank and not on its twin in the other language: it is not
//                  printed, and the line says it was not confirmed
// `shortAr` is the one line beside the card, null when the page publishes no condition at all; `fullAr` is said
// with the card's other details. `source` is the page it was read from and `readOn` the day. A card that is not
// here has not been read: the page then says nothing about who can take it.
//
// Held back: Emirates NBD's English page for Mazeed carries, in a folded box no button opens, «minimum age 21,
// salary 6,000 for Saudi nationals and 8,000 for expats». The Arabic page has a fees table in the same box and
// names no salary, and neither does the bank's list of cards or its form. The owner was shown this and said to
// build without the figure.
const READ = "2027-01-01";

export const CARD_CONDITIONS = {
  "enbd-mazeed-platinum": {
    salary: "unconfirmed",
    shortAr: "يطلبون شهادة راتب وكشف حساب 6 أشهر",
    fullAr: "المستندات اللي يطلبها البنك: الهوية، شهادة راتب، خطاب تعريف بالراتب، وكشف حساب آخر 6 أشهر. الحد الأدنى للراتب: صفحة البنك الإنجليزية تذكر رقم والعربية ما تذكره، فما كتبناه. اسأل البنك قبل ما تقدّم.",
    source: "https://www.emiratesnbd.com.sa/ar/cards/credit-cards/mazeed-platinum-credit-card",
    readOn: READ,
  },
  // The bank's own pages do not agree on the income its Infinite cards ask for. The card's own page («Last
  // modification: 28 September 2026») and the bank's cards page (2 June 2026): 20,000 riyals a month. Its list of
  // credit cards, its disclosure page, its prices page (2 November 2025) and its offers page, in Arabic and in
  // English: 30,000. First written here as 30,000 from the offers page alone; the card's own page was read the
  // same evening. For its other cards: «the tier and the limit go by the bank's policy and the customer's credit
  // report».
  "enbd-infinite": {
    salary: "conflict",
    shortAr: "دخل شهري 20,000 ريال حسب صفحة البطاقة، و30,000 حسب صفحات ثانية للبنك",
    fullAr: "صفحة البطاقة عند البنك تقول إن أقل دخل شهري لها 20,000 ريال (آخر تعديل عليها 28 سبتمبر 2026)، وقائمة بطاقاته وصفحة عروضه تقول 30,000. اسأل البنك أي رقم يطبّقه قبل ما تقدّم. وحدّ البطاقة حسب سياسة البنك وتقريرك الائتماني.",
    source: "https://www.emiratesnbd.com.sa/en/cards/credit-cards/infinite-credit-card",
    also: "https://www.emiratesnbd.com.sa/en/cards/credit-cards",
    readOn: READ,
  },
  "enbd-platinum": {
    salary: "unpublished",
    shortAr: "حسب سياسة البنك وتقريرك الائتماني",
    fullAr: "البنك يقول إن فئة البطاقة وحدّها حسب سياسته الداخلية وتقريرك الائتماني.",
    source: "https://www.emiratesnbd.com.sa/ar/Campaigns/credit-card-offers",
    readOn: READ,
  },
  "enbd-platinum-plus": {
    salary: "unpublished",
    shortAr: "حسب سياسة البنك وتقريرك الائتماني",
    fullAr: "البنك يقول إن فئة البطاقة وحدّها حسب سياسته الداخلية وتقريرك الائتماني.",
    source: "https://www.emiratesnbd.com.sa/ar/Campaigns/credit-card-offers",
    readOn: READ,
  },
  // Each card's own page at the bank, read in the owner's browser on the evening of 1 Jan: the card is asked for
  // in the bank's app along one of two paths, «بناءً على متوسط الرصيد» or «بناءً على معلومات الراتب», and «requests
  // are subject to credit approval». No figure for either. The two travel cards' pages say the same.
  "alinma-platinum-credit": {
    salary: "unpublished",
    shortAr: "الموافقة من تطبيق الإنماء، على متوسط رصيدك أو راتبك",
    fullAr: "تطلبها من تطبيق الإنماء، والموافقة على متوسط رصيدك أو على بيانات راتبك، مع الموافقة الائتمانية عند البنك.",
    source: "https://alinma.com/Retail/Cards/alinma-Credit-Card/Platinum",
    readOn: READ,
  },
  "alinma-signature-credit": {
    salary: "unpublished",
    shortAr: "الموافقة من تطبيق الإنماء، على متوسط رصيدك أو راتبك",
    fullAr: "تطلبها من تطبيق الإنماء، والموافقة على متوسط رصيدك أو على بيانات راتبك، مع الموافقة الائتمانية عند البنك.",
    source: "https://alinma.com/Retail/Cards/alinma-Credit-Card/Signature",
    readOn: READ,
  },
  "alinma-infinite-credit": {
    salary: "unpublished",
    shortAr: "الموافقة من تطبيق الإنماء، على متوسط رصيدك أو راتبك",
    fullAr: "تطلبها من تطبيق الإنماء، والموافقة على متوسط رصيدك أو على بيانات راتبك، مع الموافقة الائتمانية عند البنك.",
    source: "https://alinma.com/Retail/Cards/alinma-Credit-Card/Infinite",
    readOn: READ,
  },
  "alinma-travel-akthr-infinite": {
    salary: "unpublished",
    shortAr: "الموافقة من تطبيق الإنماء، على متوسط رصيدك أو راتبك",
    fullAr: "تطلبها من تطبيق الإنماء، والموافقة على متوسط رصيدك أو على بيانات راتبك، مع الموافقة الائتمانية عند البنك.",
    source: "https://alinma.com/en/Retail/Cards/Travel-akthr-Credit-Cards/Travel-akthr-Infinite-Credit-Card",
    readOn: READ,
  },
  "alinma-travel-akthr-signature": {
    salary: "unpublished",
    shortAr: "الموافقة من تطبيق الإنماء، على متوسط رصيدك أو راتبك",
    fullAr: "تطلبها من تطبيق الإنماء، والموافقة على متوسط رصيدك أو على بيانات راتبك، مع الموافقة الائتمانية عند البنك.",
    source: "https://alinma.com/en/Retail/Cards/Travel-akthr-Credit-Cards/Travel-akthr-Signature-Credit-Card",
    readOn: READ,
  },
  // A prepaid card: it is issued from the bank's app or its site and tied to his account there.
  "alinma-traveler-card": {
    salary: "none",
    shortAr: "يكفي حساب في الإنماء",
    fullAr: "تصدرها من تطبيق الإنماء أو موقعه وتربطها بحسابك في الإنماء، وتشحنها منه.",
    source: "https://alinma.com/en/retail/cards/traveler-card",
    readOn: READ,
  },
  // The page as read on 29 Dec (the list's own reading) and as a search extract on 1 Jan: «18 or older», and
  // «compliant with the bank's and SIMAH's policies». «Salaried or self-employed» was first written here too: it
  // is on the bank's page for another card, not on this one.
  "riyad-visa-signature-cashback-islamic": {
    salary: "unpublished",
    shortAr: "العمر 18 أو أكثر",
    fullAr: "العمر 18 أو أكثر، وموافقة سياسات البنك وسمة. الموظف يجيب شهادة راتب فيها تاريخ بداية عمله.",
    source: "https://www.riyadbank.com/personal-banking/credit-cards/cashback-visa-signature",
    readOn: READ,
  },
  "riyad-alhilal-platinum-cashback": {
    salary: "unpublished",
    shortAr: "العمر 18 أو أكثر",
    fullAr: "العمر 18 أو أكثر. الصفحة ما تذكر شرط غيره.",
    source: "https://www.riyadbank.com/al-hilal-mastercard-platinum-credit-card",
    readOn: READ,
  },
  // The bank's site did not open on 1 Jan: this is the page as it was read on 29 Dec, and a search extract of the
  // page on 1 Jan says the same.
  "riyad-alhilal-world-elite-cashback": {
    salary: "unpublished",
    shortAr: "العمر 18 أو أكثر",
    fullAr: "العمر 18 أو أكثر. الصفحة ما تذكر شرط غيره.",
    source: "https://www.riyadbank.com/al-hilal-mastercard-world-elite-credit-card",
    readOn: "2026-12-29",
  },
  "alrajhi-signature-cashback-plus": {
    salary: "unpublished",
    shortAr: "حساب جاري في الراجحي",
    fullAr: "حساب جاري في الراجحي، بتحويل راتب أو بدونه، أو بمتوسط رصيد آخر 6 أشهر.",
    source: "https://www.alrajhibank.com.sa/Personal/Cards/Cashback-Cards/Signature-Cashback-Plus-Card",
    readOn: READ,
  },
  "alrajhi-platinum-cashback-plus": {
    salary: "unpublished",
    shortAr: "حساب جاري في الراجحي",
    fullAr: "حساب جاري في الراجحي، بتحويل راتب أو بدونه، أو بمتوسط رصيد آخر 6 أشهر.",
    source: "https://www.alrajhibank.com.sa/en/Personal/Cards/Cashback-Cards/Platinum-Cashback-Plus-Card",
    readOn: READ,
  },
  "alrajhi-gamers-card": {
    salary: "none",
    shortAr: "يكفي حساب جاري في الراجحي",
    // The page's own question on salary transfer («no, all you need is a current account») names another card of
    // the bank, so only what its list of documents asks for is said.
    fullAr: "المطلوب حسب صفحتها: حساب جاري في الراجحي وهوية سارية.",
    source: "https://www.alrajhibank.com.sa/en/Personal/Cards/Prepaid-Cards/gamers-card",
    readOn: READ,
  },
  "alrajhi-digital-cashback-prepaid": {
    salary: "none",
    shortAr: "يكفي حساب جاري في الراجحي",
    fullAr: "أي عميل عنده حساب جاري في الراجحي يقدر يطلبها.",
    source: "https://www.alrajhibank.com.sa/en/Personal/Cards/Prepaid-Cards/Digital-Cashback-Card",
    readOn: READ,
  },
  // The card's own page names no condition; these are the bank's conditions for someone new to it.
  "sab-cashback-visa": {
    salary: "unpublished",
    shortAr: "للعميل الجديد: مسجّل في التأمينات و3 أشهر في وظيفته",
    fullAr: "للعميل الجديد على البنك: مسجّل في التأمينات، مكمّل 3 أشهر على الأقل في وظيفته، جواله مسجّل باسمه، وعنده تطبيق نفاذ. وما يحتاج حساب عندهم.",
    source: "https://www.sab.com/en/personal/compare-credit-cards/apply-for-credit-card-without-an-account/",
    readOn: READ,
  },
  "sab-noon-visa": {
    salary: "unpublished",
    shortAr: "للعميل الجديد: مسجّل في التأمينات و3 أشهر في وظيفته",
    fullAr: "للعميل الجديد على البنك: مسجّل في التأمينات، مكمّل 3 أشهر على الأقل في وظيفته، جواله مسجّل باسمه، وعنده تطبيق نفاذ. وما يحتاج حساب عندهم.",
    source: "https://www.sab.com/en/personal/compare-credit-cards/apply-for-credit-card-without-an-account/",
    readOn: READ,
  },
  "mobilypay-signature-card": {
    salary: "none",
    shortAr: "تكفي محفظة موبايلي باي",
    fullAr: "تصدر من داخل محفظة موبايلي باي. المحفظة تنفتح من عمر 18 سنة هجرية، ومن 15 بموافقة ولي الأمر.",
    source: "https://mobilypay.sa/en/terms-conditions.html",
    readOn: READ,
  },
  "mobilypay-platinum-card": {
    salary: "none",
    shortAr: "تكفي محفظة موبايلي باي",
    fullAr: "تصدر من داخل محفظة موبايلي باي. المحفظة تنفتح من عمر 18 سنة هجرية، ومن 15 بموافقة ولي الأمر.",
    source: "https://mobilypay.sa/en/terms-conditions.html",
    readOn: READ,
  },
  "saib-platinum-cashback": {
    salary: "unpublished",
    shortAr: "العمر 18 إلى 65، موظف أو صاحب عمل أو متقاعد",
    fullAr: "العمر 18 إلى 65. موظف عند جهة يعتمدها البنك، أو صاحب عمل، أو متقاعد، أو بمتوسط رصيد يقبله البنك. يطلبون كشف حساب آخر 3 أشهر.",
    source: "https://sib.com.sa/en/personal/cards/credit-cards/platinum-cashback",
    readOn: READ,
  },
  "snb-cashback-premium": {
    salary: "unpublished",
    shortAr: "البنك يقول إنها متاحة لجميع العملاء",
    fullAr: "البنك يقول إنها متاحة لجميع العملاء. الصفحة ما تذكر شرط غيره.",
    source: "https://www.alahli.com/en/pages/personal-banking/credit-cards/alahli-cashback-premium-credit-card",
    readOn: READ,
  },
  "snb-uefa": {
    salary: "unpublished",
    shortAr: "البنك يقول إنها متاحة لجميع شرائح العملاء",
    fullAr: "البنك يقول إنها متاحة لجميع شرائح العملاء. الصفحة ما تذكر شرط غيره.",
    source: "https://www.alahli.com/en/pages/personal-banking/credit-cards/uefa-champions-league-cashback-cc",
    readOn: READ,
  },
  "snb-cashback": {
    salary: "unpublished",
    shortAr: null,
    fullAr: "صفحة البطاقة ما تذكر شروط قبولها.",
    source: "https://www.alahli.com/en/pages/personal-banking/credit-cards/alahli-cashback-credit-card",
    readOn: READ,
  },
  "stcbank-visa-platinum": {
    salary: "unpublished",
    shortAr: null,
    fullAr: "صفحة البطاقة وصفحة الدعم عند البنك ما تذكر شروط قبولها.",
    source: "https://stcbank.com.sa/en/web/guest/platinum-credit-card",
    readOn: READ,
  },
  "stcbank-visa-signature": {
    salary: "unpublished",
    shortAr: null,
    fullAr: "صفحة البطاقة وصفحة الدعم عند البنك ما تذكر شروط قبولها.",
    source: "https://stcbank.com.sa/en/web/guest/signature-card",
    readOn: READ,
  },
  "stcbank-visa-infinite": {
    salary: "unpublished",
    shortAr: null,
    fullAr: "صفحة البطاقة وصفحة الدعم عند البنك ما تذكر شروط قبولها.",
    source: "https://stcbank.com.sa/en/web/guest/infinite-credit-card",
    readOn: READ,
  },
  "anb-cashback-digital-card": {
    salary: "unpublished",
    shortAr: "تصدر فوراً من تطبيق البنك",
    fullAr: "تصدر فوراً من تطبيق البنك. الصفحة ما تذكر شروط قبول غيره.",
    source: "https://anb.com.sa/en/web/anb/cashback-digital-card",
    readOn: READ,
  },
  // The bank's apply page for its credit cards, read in the owner's browser on the evening of 1 Jan: a current
  // account with the bank, age 18 to 60 for clients who are not «priority», a salary certificate and payslip, and
  // three months of statements where the salary is not paid to the bank. No salary figure there or on the card's
  // page. An older page of the bank (lifestyle-apply, which answers with an error today) listed 3,500 for Saudis,
  // 5,000 for expats and 10,000 for the self-employed: not a page that stands, so not printed.
  "bsf-lifestyle-cashback": {
    salary: "unpublished",
    shortAr: "حساب جاري في الفرنسي، والعمر من 18 إلى 60",
    fullAr: "صفحة التقديم عند البنك تطلب: حساب جاري في الفرنسي، العمر من 18 إلى 60 (لغير عملاء الأولوية)، شهادة راتب وقسيمة راتب، وكشف حساب آخر 3 أشهر إذا راتبك مو محوّل عليهم.",
    source: "https://bsf.sa/english/personal/cards/apply-now",
    readOn: READ,
  },
};

/** What the bank's page says about who can take this card, or null when we have not read it. */
export const conditionsOf = (slug) => CARD_CONDITIONS[slug] ?? null;

/**
 * The one line beside a card: what the bank asks for, then what it does not say. Null when the card's page has
 * not been read.
 */
export function acceptLine(slug) {
  const one = conditionsOf(slug);
  if (!one) return null;
  if (!one.shortAr) return "صفحة البطاقة ما تذكر شروط القبول ولا الراتب المطلوب.";
  // Figures the bank does publish are in `shortAr` itself. What is said of the salary is said of the card's page.
  if (one.salary === "unpublished") return `${one.shortAr}. الراتب المطلوب: صفحة البطاقة ما تذكره.`;
  if (one.salary === "unconfirmed") return `${one.shortAr}. الراتب المطلوب: ما تأكدنا منه، فاسأل البنك.`;
  return `${one.shortAr}.`;
}
