// ريال+: the conditions a bank ties to a card's cashback, read from the bank's own page on the day written.
// The catalogue holds one rate a kind; these are what the rate depends on. A card not listed here is counted
// on its published rates alone, and the page says so.
//
//   minSpend  what must be spent on the card in a month before any cashback is paid
//   tiers     for `tierKeys`, the rate by what is spent on the card in a month (under the first tier: nothing)
//   caps      the most a kind pays back in a month, in riyals
//   zero      kinds the bank pays nothing for (they do not count towards minSpend or the tiers either)
//   tiers[].cap / .total   the cap a kind and the cap on the whole card that go with that tier
//   choose    the card lets him pick kinds for higher rates: `rates` go to the `keys` put on the card, in the order
//             that pays most (1 Jan 2027; until then by how much he spends on each in all)
//   groups    a cap several kinds share: `keys` pay `cap` riyals a month between them at most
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
    // 1 Jan 2027, the check of every sum, from the reading of the bank's page of 23 Dec 2026: «Other Local Spend
    // 0.5%, 200 monthly», «Other International Spend 2%, 200 monthly», and the page's own question on SADAD («no
    // cashback on SADAD»). The two caps were not counted: on more than 40,000 a month of other local spending, or
    // 10,000 of international, the card was said to pay more than its bank pays.
    caps: { dining: 200, groceries: 200, international: 200 },
    groups: [{ keys: ["fuel", "online", "shopping", "travel", "subscriptions", "other"], cap: 200 }],
    zero: ["bills"],
    noteAr: "5% على المطاعم والسوبرماركت و10% على تطبيقات توصيل الطعام، بسقف 200 ر.س بالشهر لكل فئة و500 للبطاقة. الباقي 0.5% محلياً و2% دولياً، كل واحد بسقف 200 ر.س بالشهر، وسداد الفواتير بدون كاش باك. حسبنا التوصيل ضمن الأونلاين بـ0.5%، فعائدك ممكن يكون أعلى.",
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
    noteAr: "تختار كل شهر فئة بـ10% وفئتين بـ3% وفئتين بـ2% (من: مطاعم، بقالة، سفر، علاج، تعليم) بسقف 250 ر.س للفئة، و0.5% على الباقي. حسبناها على أفضل اختيار لصرفك: الـ10% للفئة اللي ترجّع لك فيها أكثر، والـ3% للفئتين بعدها. الرسوم السنوية بالصفحة 287.5 ر.س شاملة الضريبة، والبنك يعفي منها إذا صرفت 20,000 ر.س على البطاقة في 12 شهر، وما حسبنا الإعفاء.",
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
    // 1 Jan 2027, the check of every sum: the «other local 0.5% to 200» of the comment above was not counted.
    groups: [{ keys: ["fuel", "online", "shopping", "travel", "subscriptions", "other"], cap: 200 }],
    noteAr: "10% على المطاعم وتطبيقات توصيل الطعام و5% على السوبرماركت، بسقف 200 ر.س بالشهر لكل فئة و500 للبطاقة. الباقي 0.5% محلياً بسقف 200 ر.س بالشهر، و2% دولياً. حسبنا التوصيل ضمن الأونلاين بـ0.5%، فعائدك ممكن يكون أعلى.",
  },
  "mobilypay-signature-card": {
    // The programme page: from 15 June 2026 groceries, restaurants, clothing and some other kinds of shop pay 0.8%
    // locally (fast food 0.7%), and utilities, government, fuel, charity and wallets are excluded. The offer page
    // (1.5% local, 2% international) prints an end date of 30 November 2026 on the copy read; the fee page prints
    // 280 + 15% VAT «until October 31, 2026». Both dates have passed, so the note says to confirm.
    readOn: "2026-12-23",
    source: "https://mobilypay.sa/en/cashback.html",
    // 1 Jan 2027, the check of every sum, the programme page read again (a stored copy): the Signature pays 0.80% for
    // «taxi, transport, grocery, clothing, restaurants, gifts, beauty, car rental, discount stores, insurance,
    // education, and cosmetics» and 0.70% for quick service restaurants. «أخرى» was counted at the 1.5% of the
    // unlisted shops though most of what it holds is on that list, and restaurants at 0.8% though fast food is 0.7%:
    // each kind is now counted at the lowest rate the page gives its shops.
    rates: { groceries: 0.8, dining: 0.7, shopping: 0.8, other: 0.8 },
    zero: ["fuel", "bills"],
    fee: 322,
    noteAr: "1.5% محلياً و2% دولياً، لكن البقالة والملابس وأغلب «أخرى» (تاكسي، تعليم، تأمين، تجميل) 0.8% والمطاعم 0.7% إلى 0.8%، والوقود والفواتير والجهات الحكومية بدون كاش باك. صفحة العرض مكتوب فيها إنه ساري حتى 30 نوفمبر 2026، فتأكد من موبايلي باي إنه مستمر. الرسوم 280 ر.س + الضريبة.",
  },
  "mobilypay-platinum-card": {
    readOn: "2026-12-23",
    source: "https://mobilypay.sa/en/cashback.html",
    // 1 Jan 2027, the same reading: the Platinum pays 0.75% for grocery, restaurants and cosmetics, 0.55% for taxi,
    // transport, clothing, gifts and car rental, 0.50% for quick service restaurants, 0.25% for insurance, education
    // and care & beauty, 0.15% for variety and discount stores. Restaurants are counted at the fast-food rate and
    // «أخرى» at 0.25%, the lowest the page gives the services it holds.
    rates: { groceries: 0.75, dining: 0.5, shopping: 0.55, other: 0.25 },
    zero: ["fuel", "bills"],
    noteAr: "1% محلياً و1.5% دولياً، لكن البقالة 0.75% والمطاعم 0.5% إلى 0.75% والملابس 0.55% وأغلب «أخرى» (تعليم، تأمين، تجميل) 0.25%، والوقود والفواتير والاتصالات والجهات الحكومية بدون كاش باك. صفحة العرض مكتوب فيها إنه ساري حتى 30 نوفمبر 2026، فتأكد من موبايلي باي إنه مستمر.",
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
  // purchase over 100 riyals, with no cap; the newer one (the catalogue's source) prints a table by kind with a
  // monthly cap a kind. On 23 Dec the table could not be read whole here and the flat 1.25% was kept.
  //
  // 31 Dec 2026: the reading of the banks' pages of 23 Dec (data/cards-research/bank-cards-2026-12-29) holds that
  // page's text, and the table is in it whole: «محطات البنزين %11 100 · المطاعم المحلية وتطبيقات التوصيل %5 200 ·
  // السوبرماركت %5 200 · الصيدليات %5 200 · العمليات الدولية (باستثناء اليورو) %2 لا محدود · أخرى %0.7 لا محدود ·
  // اجمالي قيمة الاسترداد النقدي لامحدود». The catalogue's rates now follow it (0.7% where it held 1.25%), and
  // the caps a kind are here. Pharmacies are not a kind of ours: they are counted with «أخرى» at 0.7%.
  "snb-cashback-premium": {
    readOn: "2026-12-23",
    source: "https://www.alahli.com/ar/pages/personal-banking/credit-cards/alahli-cashback-premium-credit-card",
    caps: { fuel: 100, dining: 200, groceries: 200 },
    noTotal: true,
    noteAr:
      "11% على محطات البنزين بسقف 100 ر.س بالشهر، و5% على المطاعم المحلية والسوبرماركت بسقف 200 ر.س لكل فئة، و2% على العمليات الدولية (غير اليورو)، و0.7% على الباقي بدون سقف. تطبيقات التوصيل والصيدليات عليها 5% عند البنك، وحسبناها مع الباقي بـ0.7%، فعائدك ممكن يكون أعلى. صفحة أقدم للبنك تكتب نسب ثانية (1.25% محلياً)، فتأكد من البنك قبل ما تقدّم. الرسوم 200 ر.س + الضريبة بالسنة.",
  },
  // The cards below were read from the page texts saved with the reading of 23 Dec 2026 (the owner, 31 Dec 2026:
  // «check them and update the current data base of cards, engine make sure its runnig very good»).
  //
  // SNB Cashback: the rate is set by the month's purchases on the card. «من 0-499: 0% · من 500-4999: 0.5% ·
  // (5000-9999): 1% · أكثر من 10,000: 2% · الحد الأقصى لقيمة الاسترداد النقدي 200، عند استخدام البطاقة بمبلغ
  // 10,000 شهريا» (10,000 at 2% is the 200, so the rate is on the whole month, not on the part above a step).
  // The catalogue held 0.5% flat. Eligible: every purchase and e-payment except SADAD, transfers, withdrawals and
  // e-wallets. The 20% extra on the cashback of some kinds is left out.
  "snb-cashback": {
    readOn: "2026-12-23",
    source: "https://www.alahli.com/ar/pages/personal-banking/credit-cards/alahli-cashback-credit-card",
    tierKeys: ["groceries", "dining", "fuel", "online", "shopping", "travel", "international", "subscriptions", "other"],
    tiers: [
      { min: 500, rate: 0.5 },
      { min: 5000, rate: 1 },
      { min: 10000, rate: 2 },
    ],
    zero: ["bills"],
    noteAr:
      "النسبة حسب مجموع مشترياتك بالشهر على البطاقة: أقل من 500 ر.س بدون كاش باك، من 500 إلى 4,999 ر.س 0.5%، من 5,000 إلى 9,999 ر.س 1%، ومن 10,000 ر.س 2%، بسقف 200 ر.س بالشهر. سداد الفواتير والتحويلات والمحافظ الإلكترونية ما عليها كاش باك.",
  },
  // The same table on the UEFA card's page.
  "snb-uefa": {
    readOn: "2026-12-23",
    source: "https://www.alahli.com/ar/pages/personal-banking/credit-cards/uefa-champions-league-cashback-cc",
    tierKeys: ["groceries", "dining", "fuel", "online", "shopping", "travel", "international", "subscriptions", "other"],
    tiers: [
      { min: 500, rate: 0.5 },
      { min: 5000, rate: 1 },
      { min: 10000, rate: 2 },
    ],
    zero: ["bills"],
    noteAr:
      "النسبة حسب مجموع مشترياتك بالشهر على البطاقة: أقل من 500 ر.س بدون كاش باك، من 500 إلى 4,999 ر.س 0.5%، من 5,000 إلى 9,999 ر.س 1%، ومن 10,000 ر.س 2%، بسقف 200 ر.س بالشهر. سداد الفواتير ما عليه كاش باك.",
  },
  // Riyad Bank's Al-Hilal cards: «Minimum cap per transaction to be eligible for cashback is S..R 100». We know
  // what he spends on a kind in a month, not the size of each purchase, so the rates are counted on all of it and
  // the card says that purchases under 100 earn nothing. The rates are the catalogue's, and match the page.
  "riyad-alhilal-platinum-cashback": {
    readOn: "2026-12-23",
    source: "https://www.riyadbank.com/al-hilal-mastercard-platinum-credit-card",
    noteAr:
      "0.8% على المشتريات المحلية و1% على الأونلاين والدولية (و5% على منصات الألعاب الإلكترونية). الكاش باك على العملية اللي قيمتها 100 ر.س أو أكثر فقط. حسبناها على صرفك كله، فعائدك أقل لو أغلب مشترياتك تحت 100 ر.س. الرسوم 100 ر.س + الضريبة بالسنة.",
  },
  "riyad-alhilal-world-elite-cashback": {
    readOn: "2026-12-23",
    source: "https://www.riyadbank.com/al-hilal-mastercard-world-elite-credit-card",
    noteAr:
      "1.25% على المشتريات المحلية و1.5% على الأونلاين و1.75% على الدولية (و10% على منصات الألعاب الإلكترونية). الكاش باك على العملية اللي قيمتها 100 ر.س أو أكثر فقط. حسبناها على صرفك كله، فعائدك أقل لو أغلب مشترياتك تحت 100 ر.س. الرسوم 1,000 ر.س + الضريبة بالسنة.",
  },
  // For existing holders only (the page has no apply button): he can say he holds it, it is not suggested.
  "riyad-alhilal-world-cashback": {
    readOn: "2026-12-23",
    source: "https://www.riyadbank.com/al-hilal-mastercard-world-credit-card",
    noteAr:
      "1% على المشتريات المحلية و1.25% على الأونلاين و1.5% على الدولية (و7.5% على منصات الألعاب الإلكترونية). الكاش باك على العملية اللي قيمتها 100 ر.س أو أكثر فقط. حسبناها على صرفك كله، فعائدك أقل لو أغلب مشترياتك تحت 100 ر.س. البطاقة للحاملين الحاليين فقط. الرسوم 350 ر.س + الضريبة بالسنة.",
  },
  // Al Rajhi Digital Cashback (prepaid): «% 0.6 Cashback On Domestic Spend, % 1 Cashback On International Spend»,
  // «Unlimited Cashback with NO CAP», and the page's own question «Can I earn cashback on SADAD? No.»
  "alrajhi-digital-cashback-prepaid": {
    readOn: "2026-12-23",
    source: "https://www.alrajhibank.com.sa/en/Personal/Cards/Prepaid-Cards/Digital-Cashback-Card",
    zero: ["bills"],
    noteAr: "0.6% على المشتريات المحلية و1% على الدولية بدون سقف. سداد الفواتير ما عليه كاش باك. البطاقة الأولى بدون رسوم إصدار ولا رسوم سنوية، والبطاقة مسبقة الدفع: تشحنها من حسابك.",
  },
  // 1 Jan 2027, the owner: «CHECK ALL ALGORTHEMS ... PICTURE PERFECT». The bank's page, read today: «Earn 1% Cashback
  // on your domestic and EEA purchases», «2% unlimited Cashback on your international purchases», and «Domestic
  // Point of sales transactions in the following merchant categories will earn 75% less cashback»: the list names
  // grocery stores and supermarkets, eating places and restaurants, quick service restaurants, ready-to-wear and
  // family clothing, variety stores, gift shops, cosmetics, education, taxis, transport, insurance, laundry and
  // more; «Utility bills / SADAD payments» are not eligible. The catalogue's 1% on groceries, restaurants, shopping
  // and «أخرى» said four times what the page pays in a shop: they are counted at 0.25%.
  "sab-noon-visa": {
    readOn: "2027-01-01",
    source: "https://www.sab.com/en/personal/compare-credit-cards/sab-noon-visa-credit-card/",
    rates: { groceries: 0.25, dining: 0.25, shopping: 0.25, other: 0.25 },
    zero: ["bills"],
    noteAr: "1% على المشتريات المحلية و2% على الدولية (و10% على منصات نون كرصيد نون). لكن الشراء من المحل في فئات يسمّيها البنك، منها السوبرماركت والمطاعم والملابس والتعليم، يرجّع أقل بـ75%، فحسبناها 0.25%. الفواتير وسداد بدون كاش باك.",
  },
  // 1 Jan 2027, the same check: cards whose page publishes one cashback on every purchase, which the catalogue holds
  // as a headline figure and no rate a kind. Held, they were counted as paying nothing, so «تقدر تزيد» was said
  // higher than it is for their holders. They are counted now at the page's figure (reading of 23 Dec 2026); the
  // pages captured print no cap and no list of exclusions, and the note says so. None of them is suggested on this
  // reading alone (lib/cards-engine.js, poolOf weighs the catalogue's own rates).
  "stcbank-classic-debit": {
    readOn: "2026-12-23",
    source: "https://stcbank.com.sa/en/web/guest/cards",
    rates: { groceries: 0.5, dining: 0.5, fuel: 0.5, online: 0.5, shopping: 0.5, travel: 0.5, international: 0.5, subscriptions: 0.5, other: 0.5 },
    noteAr: "0.5% كاش باك على كل المشتريات حسب صفحة مقارنة البطاقات. الصفحة ما تذكر سقف ولا الفئات المستثناة، فتأكد من البنك.",
  },
  "stcbank-platinum-debit": {
    readOn: "2026-12-23",
    source: "https://stcbank.com.sa/en/web/guest/cards",
    rates: { groceries: 0.7, dining: 0.7, fuel: 0.7, online: 0.7, shopping: 0.7, travel: 0.7, international: 0.7, subscriptions: 0.7, other: 0.7 },
    noteAr: "0.7% كاش باك على كل المشتريات حسب صفحة مقارنة البطاقات. الصفحة ما تذكر سقف ولا الفئات المستثناة، فتأكد من البنك.",
  },
  "stcbank-signature-debit": {
    readOn: "2026-12-23",
    source: "https://stcbank.com.sa/en/web/guest/cards",
    rates: { groceries: 1, dining: 1, fuel: 1, online: 1, shopping: 1, travel: 1, international: 1, subscriptions: 1, other: 1 },
    noteAr: "1% كاش باك على كل المشتريات حسب صفحة مقارنة البطاقات. الصفحة ما تذكر سقف ولا الفئات المستثناة، فتأكد من البنك.",
  },
  "alinmapay-signature-prepaid": {
    readOn: "2026-12-23",
    source: "https://www.alinmapay.com.sa/Individual",
    rates: { groceries: 1.4, dining: 1.4, fuel: 1.4, online: 1.4, shopping: 1.4, travel: 1.4, international: 1.4, subscriptions: 1.4, other: 1.4 },
    noteAr: "1.4% كاش باك على كل المشتريات حسب صفحة الإنماء باي. الصفحة ما تذكر سقف ولا الفئات المستثناة، فتأكد منهم.",
  },
  "alinmapay-platinum-prepaid": {
    readOn: "2026-12-23",
    source: "https://www.alinmapay.com.sa/Individual",
    rates: { groceries: 0.7, dining: 0.7, fuel: 0.7, online: 0.7, shopping: 0.7, travel: 0.7, international: 0.7, subscriptions: 0.7, other: 0.7 },
    noteAr: "0.7% كاش باك على كل المشتريات حسب صفحة الإنماء باي. الصفحة ما تذكر سقف ولا الفئات المستثناة، فتأكد منهم.",
  },
  "urpay-signature-card": {
    readOn: "2026-12-23",
    source: "https://urpay.com.sa/en/cards-terms-conditions",
    rates: { groceries: 0.75, dining: 0.75, fuel: 0.75, online: 0.75, shopping: 0.75, travel: 0.75, international: 2, subscriptions: 0.75, other: 0.75 },
    noteAr: "0.75% كاش باك على المشتريات المحلية و2% على الدولية حسب شروط بطاقات urpay. الشروط ما تذكر سقف، فتأكد منهم.",
  },
};

export const termsOf = (slug) => CARD_TERMS[slug] ?? null;
