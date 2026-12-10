// ريال+: the conditions a bank ties to a card's cashback, read from the bank's own page on the day written.
// The catalogue holds one rate a kind; these are what the rate depends on. A card not listed here is counted
// on its published rates alone, and the page says so.
//
//   minSpend  what must be spent on the card in a month before any cashback is paid
//   tiers     for `tierKeys`, the rate by what is spent on the card in a month (under the first tier: nothing)
//   caps      the most a kind pays back in a month, in riyals
//   zero      kinds the bank pays nothing for
export const CARD_TERMS = {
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
};

export const termsOf = (slug) => CARD_TERMS[slug] ?? null;
