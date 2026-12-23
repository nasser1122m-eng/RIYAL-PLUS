// ريال+: the conditions a bank ties to a card's cashback, read from the bank's own page on the day written.
// The catalogue holds one rate a kind; these are what the rate depends on. A card not listed here is counted
// on its published rates alone, and the page says so.
//
//   minSpend  what must be spent on the card in a month before any cashback is paid
//   tiers     for `tierKeys`, the rate by what is spent on the card in a month (under the first tier: nothing)
//   caps      the most a kind pays back in a month, in riyals
//   zero      kinds the bank pays nothing for
//   tiers[].cap / .total   the cap a kind and the cap on the whole card that go with that tier
//   choose    the card lets him pick kinds for higher rates: `rates` go to `keys` by how much he spends on each
//   noTotal   the catalogue's monthly cap on the whole card does not apply (the bank caps a kind instead)
//   rates     the rate of a kind as the bank's page gives it today, where the catalogue's one rate is not it
//   fee       the yearly fee as the bank's page gives it today (with VAT), where the catalogue's is before VAT
//   miles     miles a riyal as the bank's page gives them today, where the catalogue's figure was wrong
//   welcomeAr the welcome bonus as the bank's page gives it today, where the catalogue's wording was out of date
export const CARD_TERMS = {
  "riyad-visa-signature-cashback-islamic": {
    readOn: "2026-12-10",
    source: "https://www.riyadbank.com/personal-banking/credit-cards/cashback-visa-signature",
    tierKeys: ["dining", "groceries", "fuel"],
    tiers: [
      { min: 2500, rate: 5, cap: 100, total: 500 },
      { min: 7500, rate: 7, cap: 150, total: 750 },
      { min: 15000, rate: 10, cap: 200, total: 1000 },
    ],
    noteAr: "الكاش باك على المطاعم والبقالة والوقود (والترفيه والصيدليات) فقط، ويبدأ من صرف 2,500 ر.س بالشهر على البطاقة: 5% بسقف 100 ر.س لكل فئة و500 للبطاقة، ويرتفع مع الصرف.",
  },
  "alrajhi-platinum-cashback-plus": {
    readOn: "2026-12-10",
    source: "https://www.alrajhibank.com.sa/en/Personal/Cards/Cashback-Cards/Platinum-Cashback-Plus-Card",
    caps: { dining: 200, groceries: 200 },
    noteAr: "5% على المطاعم والسوبرماركت و10% على تطبيقات توصيل الطعام، بسقف 200 ر.س بالشهر لكل فئة و500 للبطاقة. حسبنا التوصيل ضمن الأونلاين بـ0.5%، فعائدك ممكن يكون أعلى.",
  },
  "bsf-lifestyle-cashback": {
    readOn: "2026-12-10",
    source: "https://bsf.sa/english/personal/cards/credit/lifestyle-credit-card/lifestyle",
    choose: { keys: ["dining", "groceries", "travel"], rates: [10, 3, 3] },
    caps: { dining: 250, groceries: 250, travel: 250 },
    noTotal: true,
    // 23 Dec 2026, re-read (a stored copy, undated): the page prints the yearly fee as 287.5 with VAT, where the
    // catalogue holds 250, and says the fee is waived on 20,000 of retail spending in twelve months. The waiver is
    // told, not counted.
    fee: 287.5,
    noteAr: "تختار كل شهر فئة بـ10% وفئتين بـ3% وفئتين بـ2% (من: مطاعم، بقالة، سفر، علاج، تعليم) بسقف 250 ر.س للفئة، و0.5% على الباقي. حسبناها على أعلى صرفك: الأعلى 10% والاثنتين بعدها 3%. الرسوم السنوية بالصفحة 287.5 ر.س شاملة الضريبة، والبنك يعفي منها إذا صرفت 20,000 ر.س على البطاقة في 12 شهر، وما حسبنا الإعفاء.",
  },
  "enbd-mazeed-platinum": {
    readOn: "2026-12-10",
    source: "https://www.emiratesnbd.com.sa/en/cards/credit-cards/mazeed-platinum-credit-card",
    minSpend: 1000,
    caps: { dining: 200, groceries: 200, travel: 200 },
    zero: ["fuel", "bills"],
    // 23 Dec 2026, re-read: the fees section prints 200 «subject to 15% VAT», so what he pays is 230.
    fee: 230,
    noteAr: "يشترط صرف 1,000 ر.س بالشهر على البطاقة. الـ10% للدفع داخل المطعم (التوصيل 0.5%). سقف 200 ر.س بالشهر لكل فئة، وبدون كاش باك على البنزين والفواتير. الرسوم السنوية بالصفحة 200 ر.س وعليها ضريبة 15%، يعني 230.",
  },
  "sab-cashback-visa": {
    readOn: "2026-12-10",
    source: "https://www.sab.com/en/personal/compare-credit-cards/cashback-visa-credit-card/",
    tierKeys: ["dining", "groceries", "fuel"],
    tiers: [
      { min: 2000, rate: 3 },
      { min: 10000, rate: 5 },
      { min: 15000, rate: 10 },
    ],
    caps: { dining: 200, groceries: 100, fuel: 100 },
    noteAr: "نسبة المطاعم والبقالة والبنزين تبدأ من صرف 2,000 ر.س بالشهر على البطاقة (تحتها 0%). سقف 200 مطاعم و100 بقالة و100 بنزين بالشهر.",
  },
  "alinma-alfursan-infinite": {
    readOn: "2026-12-10",
    source: "https://alinma.com/en/Retail/Cards/AlFursan-Credit-Card/AlFursanInfiniteCard",
    zero: ["fuel", "bills"],
    noteAr: "ميل لكل 2.5 ر.س محلياً وميل لكل ريال دولياً. أميال المشتريات المحلية بالشهر لحد حدّك الائتماني، والوقود والفواتير الحكومية تعطي أميال قليلة جداً فما حسبناها.",
  },
  "riyad-alfursan-visa-infinite": {
    readOn: "2026-12-10",
    source: "https://www.riyadbank.com/personal-banking/credit-cards/alfursan/al-fursan-visa-infinite-credit-card",
    miles: { local: 1 / 3, international: 1 / 1.5 },
    welcomeAr: "20,000 ميل عند تفعيل البطاقة، و25,000 ميل إضافي عند إنفاق 20,000 ريال خلال 30 يوماً من التفعيل",
    noteAr: "ميل لكل 3 ر.س محلياً وميل لكل 1.5 ر.س دولياً. بعض الفئات تعطي ميل لكل 12.5 ر.س، فأميالك الفعلية ممكن تكون أقل.",
  },
  "amex-alfursan": {
    readOn: "2026-12-10",
    source: "https://www.americanexpress.com.sa/content/alfursan-card",
    noteAr: "1.5 ميل لكل 3.75 ر.س على المشتريات بالريال والدولار، و2.5 ميل بالعملات الأخرى. الرسوم السنوية بالصفحة 1,078 ر.س شاملة الضريبة.",
  },
  // 23 Dec 2026, the review of the engines: these four are the cards the engine suggested most among the ones whose
  // terms had not been read, and each was counted for more than its bank pays.
  "saib-platinum-cashback": {
    // Read from a stored copy of the page (its own example is dated 16 March 2023); the tiers match the catalogue's
    // reading of 4 Nov 2026. Under 3,000 a month the page pays 1.5% outside the Gulf, the EU and the UK and nothing
    // else: here nothing is counted under 3,000. It was counted at a flat 3% with no minimum and no cap.
    readOn: "2026-12-23",
    source: "https://www.saib.com.sa/en/platinum-cashback-credit-card",
    minSpend: 3000,
    tierKeys: ["dining", "groceries", "fuel"],
    tiers: [
      { min: 3000, rate: 3, total: 1000 },
      { min: 10000, rate: 5, total: 1000 },
      { min: 15000, rate: 10, total: 1000 },
    ],
    caps: { dining: 200, groceries: 100, fuel: 100 },
    noteAr: "الكاش باك يبدأ من صرف 3,000 ر.س بالشهر على البطاقة. المطاعم والسوبرماركت والوقود 3%، ومن 10,000 ر.س 5%، ومن 15,000 ر.س 10%، بسقف 200 ر.س للمطاعم و100 للسوبرماركت و100 للوقود بالشهر و1,000 للبطاقة. الباقي 0.5%.",
  },
  "alrajhi-signature-cashback-plus": {
    // The product page: dining 10% and supermarkets 5%, each to 200 a month, other local 0.5% to 200, international
    // 2%, 500 a month in all. A copy of the bank's terms file found by search prints supermarkets 6% and international
    // 1.5%: the two disagree, and the product page is the one counted. The caps a kind were not counted before.
    readOn: "2026-12-23",
    source: "https://www.alrajhibank.com.sa/en/Personal/Cards/Cashback-Cards/Signature-Cashback-Plus-Card",
    caps: { dining: 200, groceries: 200 },
    noteAr: "10% على المطاعم وتطبيقات توصيل الطعام و5% على السوبرماركت، بسقف 200 ر.س بالشهر لكل فئة و500 للبطاقة. الباقي 0.5% محلياً و2% دولياً. حسبنا التوصيل ضمن الأونلاين بـ0.5%، فعائدك ممكن يكون أعلى.",
  },
  "mobilypay-signature-card": {
    // The programme page: from 15 June 2026 groceries, restaurants, clothing and some other kinds of shop pay 0.8%
    // locally (fast food 0.7%), and utilities, government, fuel, charity and wallets are excluded. The offer page
    // (1.5% local, 2% international) prints an end date of 30 November 2026 on the copy read; the fee page prints
    // 280 + 15% VAT «until October 31, 2026». Both dates have passed, so the note says to confirm.
    readOn: "2026-12-23",
    source: "https://mobilypay.sa/en/cashback.html",
    rates: { groceries: 0.8, dining: 0.8, shopping: 0.8 },
    zero: ["fuel", "bills"],
    fee: 322,
    noteAr: "1.5% محلياً و2% دولياً، لكن البقالة والمطاعم والملابس 0.8%، والوقود والفواتير والجهات الحكومية بدون كاش باك. صفحة العرض مكتوب فيها إنه ساري حتى 30 نوفمبر 2026، فتأكد من موبايلي باي إنه مستمر. الرسوم 280 ر.س + الضريبة.",
  },
  "mobilypay-platinum-card": {
    readOn: "2026-12-23",
    source: "https://mobilypay.sa/en/cashback.html",
    rates: { groceries: 0.75, dining: 0.75, shopping: 0.55 },
    zero: ["fuel", "bills"],
    noteAr: "1% محلياً و1.5% دولياً، لكن البقالة والمطاعم 0.75% والملابس 0.55%، والوقود والفواتير والاتصالات والجهات الحكومية بدون كاش باك. صفحة العرض مكتوب فيها إنه ساري حتى 30 نوفمبر 2026، فتأكد من موبايلي باي إنه مستمر.",
  },
  // STC Bank's credit card terms (a stored copy, undated): local 1.5% / 1.25% / 1%, and no cashback on fuel,
  // utilities, government, telecom, education, insurance, transport, SADAD or wallet top-ups. The yearly fee is
  // printed before VAT. The terms print 500 for the Platinum and the product page 250 with the first year free:
  // the two disagree, so the Platinum's fee is left as the catalogue has it.
  "stcbank-visa-infinite": {
    readOn: "2026-12-23",
    source: "https://stcbank.com.sa/documents/d/guest/credit-cards-terms-conditions_en_v2-0",
    zero: ["fuel", "bills"],
    fee: 1150,
    noteAr: "1.5% على المشتريات المحلية و2% دولياً. بدون كاش باك على الوقود والفواتير والاتصالات والجهات الحكومية والتعليم والتأمين وسداد. الرسوم 1,000 ر.س + الضريبة بالسنة.",
  },
  "stcbank-visa-signature": {
    readOn: "2026-12-23",
    source: "https://stcbank.com.sa/documents/d/guest/credit-cards-terms-conditions_en_v2-0",
    zero: ["fuel", "bills"],
    fee: 862.5,
    noteAr: "1.25% على المشتريات المحلية و1.5% دولياً. بدون كاش باك على الوقود والفواتير والاتصالات والجهات الحكومية والتعليم والتأمين وسداد. الرسوم 750 ر.س + الضريبة بالسنة.",
  },
  "stcbank-visa-platinum": {
    readOn: "2026-12-23",
    source: "https://stcbank.com.sa/documents/d/guest/credit-cards-terms-conditions_en_v2-0",
    zero: ["fuel", "bills"],
    noteAr: "1% على المشتريات المحلية و0.5% دولياً. بدون كاش باك على الوقود والفواتير والاتصالات والجهات الحكومية والتعليم والتأمين وسداد.",
  },
  // SNB: two of the bank's own pages disagree. The older one prints 1.25% local and 1.75% international on a
  // purchase over 100 riyals, with no cap; the newer one (the catalogue's source) prints «حتى 11%» by kind with a
  // monthly cap a kind (fuel stations 11% to 100), and could not be read whole today. The catalogue's rate is
  // left as it is and the card says so.
  "snb-cashback-premium": {
    readOn: "2026-12-23",
    source: "https://www.alahli.com/ar/pages/personal-banking/credit-cards/alahli-cashback-premium-credit-card",
    noteAr: "حسبناها 1.25% محلياً و1.75% دولياً للعملية فوق 100 ر.س. صفحة البنك الجديدة تعرض نسب أعلى لبعض الفئات (حتى 11%) بسقف شهري لكل فئة، وما قدرنا نقرأها كاملة، فتأكد من البنك قبل ما تقدّم.",
  },
};

export const termsOf = (slug) => CARD_TERMS[slug] ?? null;
