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
    noteAr: "تختار كل شهر فئة بـ10% وفئتين بـ3% وفئتين بـ2% (من: مطاعم، بقالة، سفر، علاج، تعليم) بسقف 250 ر.س للفئة، و0.5% على الباقي. حسبناها على أعلى صرفك: الأعلى 10% والاثنتين بعدها 3%.",
  },
  "enbd-mazeed-platinum": {
    readOn: "2026-12-10",
    source: "https://www.emiratesnbd.com.sa/en/cards/credit-cards/mazeed-platinum-credit-card",
    minSpend: 1000,
    caps: { dining: 200, groceries: 200, travel: 200 },
    zero: ["fuel", "bills"],
    noteAr: "يشترط صرف 1,000 ر.س بالشهر على البطاقة. الـ10% للدفع داخل المطعم (التوصيل 0.5%). سقف 200 ر.س بالشهر لكل فئة، وبدون كاش باك على البنزين والفواتير.",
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
};

export const termsOf = (slug) => CARD_TERMS[slug] ?? null;
