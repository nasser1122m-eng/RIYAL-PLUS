/**
 * «خفّض فواتيرك» (first «اشتراكاتي»; Nasser, 20 Nov 2026, 18:12: «specific offers, like … from stc will cost you 50
 * riyal less»). On 21 Nov 2026 he asked for «all types of recurring bills or subscriptions people do, not everything»:
 * the page is laid out by type, and each type carries the companies whose prices we could read.
 *
 * Real companies need real prices, so nothing here is invented: every plan and price below was read from the
 * company's own page on the day the company carries (READ_ON, or its own `readOn`), and each company carries the page
 * it was read from. Prices are in riyals a month as the company shows them. The phone plans are VAT included, as
 * each operator states; a subscription's price is the figure its page shows, and the page says so. They change: the
 * page shows the read date and the link beside every suggestion.
 *
 * To update: open each `source`, correct the figures, and move the read date. Do not add a plan whose price was not
 * read from the company's own page. A bill with no published alternative (electricity, water, rent…) has no company
 * here at all: he types its amount and it only joins his yearly total (BILL_TYPES).
 *
 * Logos (public/brands): each company's own app icon, downloaded from its site with Nasser's permission
 * (20 Nov 2026, 18:15). Mobily's site did not open that day, so it shows its name on a tile. The companies added on
 * 21 Nov have no logo yet (permission asked, not answered): each shows a short name on a tile (`tile`).
 */
export const READ_ON = "2026-11-20";
/** The second reading: the subscription types added on 21 Nov 2026. */
export const READ_ON_2 = "2026-11-21";

export interface Brand {
  id: string;
  nameAr: string;
  /** public/brands/<id>.png, or null: the name on a tile. */
  logo: string | null;
  /** The short name drawn on the tile when there is no logo; the full name when absent. */
  tile?: string;
  source: string;
  /** The day its prices were read; READ_ON when absent. */
  readOn?: string;
}

export interface MobilePlan {
  id: string;
  brand: string;
  name: string;
  /** Riyals a month, VAT included. */
  price: number;
  /** Gigabytes of internet a month; null: unlimited, as the company words it. */
  dataGb: number | null;
  /** Local minutes, in the company's own terms. */
  minutesAr: string;
  /** The plan's own page, when it has one. */
  source?: string;
}

export const MOBILE_BRANDS: Brand[] = [
  { id: "stc", nameAr: "stc", logo: "/brands/stc.png", source: "https://www.stc.com.sa/en/personal/mobile/packages/postpaid.html" },
  { id: "mobily", nameAr: "موبايلي", logo: null, source: "https://www.mobily.com.sa/web/en/personal/mobile/postpaid/postpaid-150" },
  { id: "zain", nameAr: "زين", logo: "/brands/zain.png", source: "https://shop.sa.zain.com/mobile-plans/voice/postpaid-voice-plans" },
  { id: "virgin", nameAr: "فيرجن موبايل", logo: "/brands/virgin.png", source: "https://virginmobile.sa/en/switch-postpaid-plans/" },
  { id: "salam", nameAr: "سلام", logo: "/brands/salam.png", source: "https://salam.sa/dxp/ar/consumer/mobile/postpaid" },
];

export const MOBILE_PLANS: MobilePlan[] = [
  // stc: the plan cards on the postpaid page («prices include 15% VAT»).
  { id: "stc-basic", brand: "stc", name: "مفوتر بيسك+", price: 90, dataGb: 10, minutesAr: "300 دقيقة داخل الشبكة" },
  { id: "stc-2lite", brand: "stc", name: "مفوتر 2 لايت", price: 145, dataGb: 25, minutesAr: "بلا حدود داخل الشبكة، 200 لغيرها" },
  { id: "stc-2extra", brand: "stc", name: "مفوتر 2 إكسترا", price: 160, dataGb: 55, minutesAr: "بلا حدود داخل الشبكة، 345 لغيرها" },
  { id: "stc-3plus", brand: "stc", name: "مفوتر 3+", price: 225, dataGb: 100, minutesAr: "بلا حدود داخل الشبكة، 1,000 لغيرها" },
  { id: "stc-flex", brand: "stc", name: "مفوتر فلكس", price: 370, dataGb: 150, minutesAr: "2,000 دقيقة" },
  { id: "stc-4extra", brand: "stc", name: "مفوتر 4 إكسترا", price: 411, dataGb: null, minutesAr: "بلا حدود" },
  // Mobily: each plan's own page («All prices are VAT inclusive»; a one-time 57.5 setup fee on a new line).
  { id: "mobily-65", brand: "mobily", name: "مفوتر 65", price: 74.75, dataGb: 8, minutesAr: "400 دقيقة", source: "https://mobily.com.sa/web/en/personal/mobile/postpaid/postpaid-65" },
  { id: "mobily-100", brand: "mobily", name: "مفوتر 100", price: 115, dataGb: 30, minutesAr: "1,500 دقيقة", source: "https://mobily.com.sa/web/en/personal/mobile/postpaid/postpaid-100" },
  { id: "mobily-150", brand: "mobily", name: "مفوتر 150", price: 172.5, dataGb: 56, minutesAr: "بلا حدود", source: "https://www.mobily.com.sa/web/en/personal/mobile/postpaid/postpaid-150" },
  { id: "mobily-200", brand: "mobily", name: "مفوتر 200", price: 230, dataGb: 97, minutesAr: "بلا حدود", source: "https://www.mobily.com.sa/web/en/personal/mobile/postpaid/postpaid-200" },
  // Zain: the postpaid plans page (15% VAT included).
  { id: "zain-80", brand: "zain", name: "مفوتر 80", price: 80, dataGb: 10, minutesAr: "400 دقيقة" },
  { id: "zain-120", brand: "zain", name: "مفوتر 120", price: 120, dataGb: 30, minutesAr: "1,000 دقيقة" },
  { id: "zain-180", brand: "zain", name: "مفوتر 180", price: 180, dataGb: 65, minutesAr: "1,300 دقيقة" },
  { id: "zain-250", brand: "zain", name: "مفوتر 250", price: 250, dataGb: 95, minutesAr: "1,500 دقيقة" },
  { id: "zain-420", brand: "zain", name: "مفوتر 420", price: 420, dataGb: null, minutesAr: "بلا حدود" },
  // Virgin Mobile: the Switch plans page («Price (with VAT)»).
  { id: "virgin-120", brand: "virgin", name: "سويتش 120", price: 138, dataGb: 35, minutesAr: "بلا حدود" },
  { id: "virgin-150", brand: "virgin", name: "سويتش 150", price: 172.5, dataGb: 55, minutesAr: "بلا حدود" },
  { id: "virgin-180", brand: "virgin", name: "سويتش 180", price: 207, dataGb: 75, minutesAr: "بلا حدود" },
  { id: "virgin-200", brand: "virgin", name: "سويتش 200", price: 230, dataGb: 90, minutesAr: "بلا حدود" },
  { id: "virgin-250", brand: "virgin", name: "سويتش 250", price: 287.5, dataGb: 120, minutesAr: "بلا حدود" },
  { id: "virgin-365", brand: "virgin", name: "سويتش 365", price: 419.75, dataGb: null, minutesAr: "بلا حدود" },
  // Salam: the postpaid plans page (VAT included; priced per 30 days).
  { id: "salam-74", brand: "salam", name: "سولو 74", price: 85.68, dataGb: 20, minutesAr: "450 دقيقة" },
  { id: "salam-99", brand: "salam", name: "سولو 99", price: 113.85, dataGb: 35, minutesAr: "1,000 دقيقة" },
  { id: "salam-149", brand: "salam", name: "سولو 149", price: 171.35, dataGb: 59, minutesAr: "بلا حدود" },
  { id: "salam-179", brand: "salam", name: "سولو 179", price: 206.43, dataGb: 79, minutesAr: "بلا حدود" },
  { id: "salam-unl", brand: "salam", name: "سولو بلا حدود", price: 412.85, dataGb: null, minutesAr: "بلا حدود" },
];

/** How much internet he needs a month; null: unlimited. */
export const NEEDS: { gb: number | null; label: string }[] = [
  { gb: 10, label: "10 جيجا" },
  { gb: 30, label: "30 جيجا" },
  { gb: 55, label: "55 جيجا" },
  { gb: 95, label: "95 جيجا" },
  { gb: null, label: "بلا حدود" },
];

/** Published plans that cover his need for less than he pays now, the cheapest first; one per company. */
export function cheaperPlans(current: MobilePlan, needGb: number | null, limit = 3): MobilePlan[] {
  const covers = (p: MobilePlan) => (needGb == null ? p.dataGb == null : p.dataGb == null || p.dataGb >= needGb);
  const seen = new Set<string>();
  return MOBILE_PLANS.filter((p) => p.id !== current.id && p.price < current.price && covers(p))
    .sort((a, b) => a.price - b.price)
    .filter((p) => (seen.has(p.brand) ? false : (seen.add(p.brand), true)))
    .slice(0, limit);
}

/** The kinds of subscription people pay for, in the order the page shows them (after the phone line). */
export type SubKind = "video" | "music" | "cloud" | "games" | "delivery" | "apps";
export const SUB_KINDS: { id: SubKind; nameAr: string; titleAr: string }[] = [
  { id: "video", nameAr: "المشاهدة", titleAr: "اشتراكات المشاهدة" },
  { id: "music", nameAr: "الموسيقى", titleAr: "اشتراكات الموسيقى" },
  { id: "cloud", nameAr: "التخزين", titleAr: "التخزين السحابي" },
  { id: "games", nameAr: "الألعاب", titleAr: "اشتراكات الألعاب" },
  { id: "delivery", nameAr: "التوصيل", titleAr: "التوصيل والعضويات" },
  { id: "apps", nameAr: "البرامج", titleAr: "اشتراكات البرامج" },
];

export interface ServicePlan {
  id: string;
  name: string;
  /** Riyals a month, as the company shows it. */
  price: number;
  /** The company gives this figure as where its price starts («starts at»), so the page says «من». */
  from?: boolean;
  /** What the company charges for a year of this plan paid at once, when it publishes one. */
  yearly?: number;
  /** The plan under it that costs less, and what he gives up by moving, in the company's own terms. */
  down?: { to: string; lossAr: string };
  /** A cheaper plan of the same company that still carries this one's product, in the company's own terms. */
  swap?: { to: string; noteAr: string };
}
export interface Service extends Brand {
  kind: SubKind;
  plans: ServicePlan[];
  /** The plan picked when he taps the company; the first one when absent. */
  start?: string;
  /** An offer the company publishes, in its own terms. `until` is its last day when the page gives one. */
  offer?: { ar: string; until?: string; forNew?: boolean };
}

export const SERVICES: Service[] = [
  // ---- المشاهدة ----
  {
    id: "netflix",
    kind: "video",
    nameAr: "Netflix",
    logo: "/brands/netflix.png",
    source: "https://help.netflix.com/en/node/24926/sa",
    plans: [
      { id: "basic", name: "Basic", price: 35 },
      { id: "standard", name: "Standard", price: 49, down: { to: "basic", lossAr: "تنزل الجودة إلى HD، وشاشة وحدة بدل شاشتين" } },
      { id: "premium", name: "Premium", price: 71, down: { to: "standard", lossAr: "تنزل الجودة من 4K إلى Full HD، وشاشتين بدل 4" } },
    ],
  },
  {
    id: "shahid",
    kind: "video",
    nameAr: "شاهد",
    logo: "/brands/shahid.png",
    source: "https://shahid.mbc.net/ar/hub/promo",
    plans: [
      { id: "vip", name: "VIP", price: 44.99 },
      { id: "bigtime", name: "VIP | BigTime", price: 54.99, down: { to: "vip", lossAr: "بدون مواسم الرياض وجدة" } },
      { id: "sports", name: "VIP | رياضة", price: 69.99, down: { to: "vip", lossAr: "بدون الرياضة" } },
      { id: "all", name: "الشامل", price: 89.99, down: { to: "bigtime", lossAr: "بدون الرياضة" } },
    ],
  },
  {
    id: "osn",
    kind: "video",
    nameAr: "OSN+‎",
    logo: "/brands/osn.png",
    source: "https://osnplus.com/en-sa/subscribe",
    plans: [
      { id: "standard", name: "Standard", price: 48.99 },
      { id: "premium", name: "Premium", price: 69.99, down: { to: "standard", lossAr: "شاشتين بدل 4، وبدون 4K" } },
    ],
    offer: { ar: "Premium بـ19.99 ريال بالشهر لأول 3 شهور، وبعدها 69.99.", forNew: true },
  },
  {
    id: "disney",
    kind: "video",
    nameAr: "Disney+‎",
    logo: "/brands/disney.png",
    source: "https://www.disneyplus.com/en-sa",
    plans: [{ id: "monthly", name: "شهري", price: 49.99, yearly: 449.9 }],
  },
  // YouTube's Saudi page: four plans. «Premium Lite» is ad-free on most videos, music and Shorts excepted.
  {
    id: "youtube",
    kind: "video",
    nameAr: "YouTube Premium",
    tile: "يوتيوب",
    logo: null,
    source: "https://www.youtube.com/premium",
    readOn: READ_ON_2,
    start: "individual",
    plans: [
      { id: "lite", name: "Lite", price: 16.99 },
      { id: "student", name: "طلاب", price: 18.99 },
      { id: "individual", name: "فردي", price: 29.99, down: { to: "lite", lossAr: "الموسيقى وفيديوهات Shorts تبقى بإعلانات" } },
      { id: "family", name: "عائلي", price: 57.99 },
    ],
  },
  // Thmanyah, the Saudi league's broadcaster: «وفّر شهرين» on the yearly price. A free tier with adverts exists.
  {
    id: "thmanyah",
    kind: "video",
    nameAr: "ثمانية",
    logo: null,
    source: "https://app.thmanyah.com/subscribe",
    readOn: READ_ON_2,
    plans: [
      { id: "basic", name: "الأساسية", price: 35, yearly: 350 },
      { id: "premium", name: "المميزة", price: 70, yearly: 700, down: { to: "basic", lossAr: "جودة 1080p بدل 4K، وجهاز واحد بدل جهازين" } },
    ],
  },
  // Crunchyroll's Saudi page («تشمل الضريبة على القيمة المضافة»).
  {
    id: "crunchyroll",
    kind: "video",
    nameAr: "Crunchyroll",
    tile: "كرانشي رول",
    logo: null,
    source: "https://www.crunchyroll.com/ar/premium",
    readOn: READ_ON_2,
    plans: [
      { id: "fan", name: "Fan", price: 19.99, yearly: 178.99 },
      { id: "mega", name: "Mega Fan", price: 23.99, yearly: 209.99, down: { to: "fan", lossAr: "جهاز واحد بدل 4، وبدون مكتبة الألعاب" } },
    ],
  },
  // ---- الموسيقى ----
  // Spotify's Saudi page: the yearly price is one year paid ahead, with no automatic renewal.
  {
    id: "spotify",
    kind: "music",
    nameAr: "Spotify",
    logo: null,
    source: "https://www.spotify.com/sa-ar/premium/",
    readOn: READ_ON_2,
    start: "standard",
    plans: [
      { id: "student", name: "طلاب", price: 12.99 },
      { id: "standard", name: "Standard", price: 23.99, yearly: 239 },
      { id: "platinum", name: "Platinum · 3 حسابات", price: 59.99 },
    ],
  },
  {
    id: "apple-music",
    kind: "music",
    nameAr: "Apple Music",
    logo: null,
    source: "https://www.apple.com/sa/apple-music/",
    readOn: READ_ON_2,
    start: "individual",
    plans: [
      { id: "student", name: "طلاب", price: 12.99 },
      { id: "individual", name: "فردي", price: 23.99 },
      { id: "family", name: "عائلي", price: 39.99 },
    ],
  },
  // Anghami Plus: its yearly price (239.99) saves nothing on twelve months, so none is given here.
  {
    id: "anghami",
    kind: "music",
    nameAr: "أنغامي بلس",
    tile: "أنغامي",
    logo: null,
    source: "https://www.anghami.com/plus",
    readOn: READ_ON_2,
    plans: [
      { id: "individual", name: "فردي", price: 19.99 },
      { id: "family", name: "عائلي · 6 حسابات", price: 29.99 },
    ],
  },
  // ---- التخزين ----
  // Apple's Saudi price list («taxes included»).
  {
    id: "icloud",
    kind: "cloud",
    nameAr: "iCloud+‎",
    tile: "iCloud",
    logo: null,
    source: "https://support.apple.com/en-sa/108047",
    readOn: READ_ON_2,
    plans: [
      { id: "50gb", name: "50 جيجا", price: 3.99 },
      { id: "200gb", name: "200 جيجا", price: 12.99 },
      { id: "2tb", name: "2 تيرا", price: 44.99 },
      { id: "6tb", name: "6 تيرا", price: 129.99 },
      { id: "12tb", name: "12 تيرا", price: 269.99 },
    ],
  },
  {
    id: "google-one",
    kind: "cloud",
    nameAr: "Google One",
    logo: null,
    source: "https://one.google.com/about/plans",
    readOn: READ_ON_2,
    plans: [
      { id: "basic", name: "100 جيجا", price: 6.99, yearly: 69.99 },
      { id: "ai400", name: "AI Plus · 400 جيجا", price: 18.99, yearly: 189.99 },
      { id: "ai2tb", name: "AI Plus · 2 تيرا", price: 34.99, yearly: 349.99 },
    ],
  },
  // ---- الألعاب ----
  // PlayStation's Saudi page: one month, three months and twelve months for each tier.
  {
    id: "ps-plus",
    kind: "games",
    nameAr: "PlayStation Plus",
    tile: "PS Plus",
    logo: null,
    source: "https://www.playstation.com/ar-sa/ps-plus/",
    readOn: READ_ON_2,
    plans: [
      { id: "essential", name: "أساسي", price: 33.99, yearly: 243.99 },
      { id: "extra", name: "إضافي", price: 49.99, yearly: 399.99 },
      { id: "deluxe", name: "فاخر", price: 59.99, yearly: 469.99 },
    ],
    offer: { ar: "اشتراك 12 شهر بخصم: أساسي 195.19، إضافي 299.99، فاخر 314.89 ريال، بدل 243.99 و399.99 و469.99.", until: "2026-11-30" },
  },
  // Xbox's Saudi store pages, one per tier (the link is Ultimate's).
  {
    id: "xbox",
    kind: "games",
    nameAr: "Xbox Game Pass",
    tile: "Xbox",
    logo: null,
    source: "https://www.xbox.com/ar-SA/games/store/xbox-game-pass-ultimate/CFQ7TTC0KHS0",
    readOn: READ_ON_2,
    plans: [
      { id: "essential", name: "Essential", price: 29.99 },
      { id: "premium", name: "Premium", price: 39.99 },
      { id: "pc", name: "PC Game Pass", price: 41.99 },
      { id: "ultimate", name: "Ultimate", price: 60.99 },
    ],
  },
  // ---- التوصيل والعضويات ----
  {
    id: "amazon-prime",
    kind: "delivery",
    nameAr: "Amazon Prime",
    tile: "Prime",
    logo: null,
    source: "https://www.amazon.sa/-/en/prime",
    readOn: READ_ON_2,
    plans: [{ id: "monthly", name: "شهري", price: 16, yearly: 140 }],
    offer: { ar: "أول 3 أشهر بـ8 ريال بالشهر، وبعدها 16.", forNew: true },
  },
  // noon's help page gives one figure: «starts at 29 SAR per month».
  {
    id: "noon-one",
    kind: "delivery",
    nameAr: "noon One",
    logo: null,
    source: "https://help.noon.com/portal/en/kb/articles/how-much-does-noon-one-cost",
    readOn: READ_ON_2,
    plans: [{ id: "monthly", name: "شهري", price: 29, from: true }],
  },
  // ---- البرامج ----
  {
    id: "microsoft-365",
    kind: "apps",
    nameAr: "Microsoft 365",
    tile: "MS 365",
    logo: null,
    source: "https://www.microsoft.com/en-sa/microsoft-365/buy/compare-all-microsoft-365-products",
    readOn: READ_ON_2,
    plans: [
      { id: "personal", name: "Personal", price: 42.99, yearly: 429.99 },
      { id: "family", name: "Family", price: 55.99, yearly: 559.99 },
      { id: "premium", name: "Premium", price: 85.99, yearly: 859.99 },
    ],
  },
  // Adobe's Saudi plans page («بالضريبة. سنوي، يُدفع شهريًا»): the price is a year's commitment paid by the month.
  // Its Photography plan lists Photoshop, Lightroom and 1TB for less than Photoshop alone.
  {
    id: "adobe",
    kind: "apps",
    nameAr: "Adobe",
    logo: null,
    source: "https://www.adobe.com/sa_ar/creativecloud/plans.html",
    readOn: READ_ON_2,
    start: "photoshop",
    plans: [
      { id: "express", name: "Express", price: 43.07 },
      { id: "lightroom", name: "Lightroom", price: 51.68 },
      { id: "photography", name: "Photography", price: 86.17 },
      { id: "acrobat", name: "Acrobat Pro", price: 86.17 },
      { id: "photoshop", name: "Photoshop", price: 99.11, swap: { to: "photography", noteAr: "فيها Photoshop وLightroom و1TB تخزين، حسب صفحة Adobe" } },
      { id: "cc-standard", name: "كل التطبيقات · Standard", price: 228.85 },
      { id: "cc-pro", name: "كل التطبيقات · Pro", price: 293.25 },
    ],
    offer: { ar: "«كل التطبيقات · Pro» بـ125.66 ريال بالشهر للسنة الأولى، بدل 293.25.", until: "2026-11-27" },
  },
  {
    id: "canva",
    kind: "apps",
    nameAr: "Canva",
    logo: null,
    source: "https://www.canva.com/ar/pricing/?countryCode=sa",
    readOn: READ_ON_2,
    plans: [
      { id: "pro", name: "Pro", price: 50 },
      { id: "business", name: "الأعمال · للشخص", price: 70 },
    ],
    offer: { ar: "خصم 50% على أول 3 أشهر من Pro أو الأعمال عند الاشتراك الشهري.", until: "2026-12-04" },
  },
];

export const servicesOf = (kind: SubKind): Service[] => SERVICES.filter((s) => s.kind === kind);

/** An offer still worth showing: one with no end date, or whose last day has not passed. */
export const offerLive = (s: Service, today: string): boolean => !!s.offer && (!s.offer.until || s.offer.until >= today);

/** Shahid's own page offers the three together («3 اشتراكات بسعر 2»); it gives no riyal price there, so we give none. */
export const BUNDLE = {
  members: ["shahid", "disney", "osn"],
  textAr: "شاهد وديزني+ و OSN+‎ في باقة وحدة: 3 اشتراكات بسعر 2، ووفّر لغاية 35%.",
  source: "https://shahid.mbc.net/ar/hub/promo",
};

/** YouTube's page sells Premium as «YouTube وYouTube Music بدون إعلانات»: these plans carry the music app, Lite does not. */
const YOUTUBE_WITH_MUSIC = ["student", "individual", "family"];

export interface ServiceTip {
  service: string;
  titleAr: string;
  lineAr: string;
  /** Riyals a year; null when the company gives no price to work it out from. */
  yearly: number | null;
  source: string;
}

/**
 * What his subscriptions could cost less, each from the company's own published prices. One suggestion a company:
 * the yearly price first (he loses nothing), then a cheaper plan that still carries his product, then the plan under
 * his. A music app he pays for beside a YouTube Premium that already includes one is the suggestion for that app.
 */
export function serviceTips(picked: Record<string, string>): ServiceTip[] {
  const tips: ServiceTip[] = [];
  const youtube = SERVICES.find((s) => s.id === "youtube");
  const withMusic = !!youtube && YOUTUBE_WITH_MUSIC.includes(picked.youtube ?? "");
  for (const s of SERVICES) {
    const now = s.plans.find((p) => p.id === picked[s.id]);
    if (!now) continue;
    if (withMusic && youtube && s.kind === "music") {
      tips.push({ service: s.id, titleAr: `${s.nameAr}: يغنيك عنه YouTube Music`, lineAr: `اشتراكك في YouTube Premium يشمل YouTube Music. لو يكفيك، تستغني عن ${s.nameAr} وتوفّر ${money(now.price)} ريال بالشهر.`, yearly: now.price * 12, source: youtube.source });
      continue;
    }
    const savesYearly = now.yearly != null ? now.price * 12 - now.yearly : 0;
    const swap = now.swap ? s.plans.find((p) => p.id === now.swap!.to) : undefined;
    const down = now.down ? s.plans.find((p) => p.id === now.down!.to) : undefined;
    if (now.yearly != null && savesYearly >= 1) tips.push({ service: s.id, titleAr: `ادفع ${s.nameAr} سنوي`, lineAr: `${money(now.yearly)} ريال بالسنة بدل ${money(now.price * 12)} على الشهري.`, yearly: savesYearly, source: s.source });
    else if (swap && swap.price < now.price) tips.push({ service: s.id, titleAr: `${s.nameAr}: بدّل إلى ${swap.name}`, lineAr: `${money(swap.price)} ريال بالشهر بدل ${money(now.price)}. ${now.swap!.noteAr}.`, yearly: (now.price - swap.price) * 12, source: s.source });
    else if (down) tips.push({ service: s.id, titleAr: `${s.nameAr}: انزل إلى ${down.name}`, lineAr: `${money(down.price)} ريال بالشهر بدل ${money(now.price)}. ${now.down!.lossAr}.`, yearly: (now.price - down.price) * 12, source: s.source });
  }
  const inBundle = BUNDLE.members.filter((id) => picked[id]);
  if (inBundle.length >= 2) tips.push({ service: "shahid", titleAr: "باقة الثلاثة من شاهد", lineAr: `${BUNDLE.textAr} السعر في صفحة شاهد.`, yearly: null, source: BUNDLE.source });
  return tips;
}

/**
 * «فواتير البيت» (Nasser, 22 Nov 2026: «what we can't decrease their payment in, we remove it… if yes show them how or
 * solutions»). Only the bills with a real way to pay less stay, and each carries its ways, every one read from the
 * official body's own page on READ_ON_3 and linked beside it. No company and no price is invented here; where the
 * page gives a figure, the figure is quoted with its date.
 *
 * Left out on purpose: home internet (it returns as a comparison once the operators' prices are read), the gym
 * (no way we could stand behind), insurance (comparing it needs a licence; the section is closed on Nasser's word),
 * and loans (the same).
 */
export const READ_ON_3 = "2026-11-22";

export interface BillFix {
  id: string;
  titleAr: string;
  lineAr: string;
  source: { nameAr: string; url: string };
  /** A page of the official body where he acts on it. */
  link?: { labelAr: string; url: string };
  /** A ready message he copies and sends himself: we prepare it, he sends it. */
  copyAr?: string;
}
export interface BillType {
  id: string;
  nameAr: string;
  /** How people here usually count it: by the month, or by the year. */
  per: "month" | "year";
  fixes: BillFix[];
}

const SE = "https://www.se.com.sa/ar-SA/Ourservices/ColumnC/Bills-and-Consumption/ConsumptionTariffs";
const NWC = "https://www.nwc.com.sa/AR/HousingSector/Pages";
const EJAR_RULES = { nameAr: "أحكام إيجار، أكتوبر 2025 (أرقام)", url: "https://www.argaam.com/ar/article/articledetail/id/1853843" };

export const BILL_TYPES: BillType[] = [
  {
    id: "power",
    nameAr: "الكهرباء",
    per: "month",
    fixes: [
      {
        id: "ac",
        titleAr: "اضبط المكيف على 25",
        lineAr: "التكييف ياخذ أكثر من 60% من كهرباء البيت. اضبط منظّم الحرارة على 25، ونظّف الفلتر كل أسبوعين.",
        source: { nameAr: "السعودية للطاقة: ترشيد الاستهلاك", url: "https://www.se.com.sa/ar-SA/Electricity-Information/Consumption-Rationalization/Residential-Sector/" },
      },
      {
        id: "breaker",
        titleAr: "اعرف سعة قاطعك",
        lineAr: "من 1 يناير 2027 فيه مقابل ثابت كل شهر على سعة القاطع: 70 ريال لأقل من 100 أمبير، ولغاية 100 ريال لـ300 أمبير وأكثر. السعة مكتوبة في فاتورتك وفي التطبيق، وتقدر تطلب تعديلها.",
        source: { nameAr: "السعودية للطاقة: أسئلة التعريفة المعدلة", url: `${SE}/CT2/FAQs/` },
      },
      {
        id: "idle-meter",
        titleAr: "عندك عداد ما تستخدمه؟",
        lineAr: "المقابل الثابت ينحسب على كل عداد كل شهر، حتى لو ما فيه استهلاك أو العداد مفصول.",
        source: { nameAr: "السعودية للطاقة: أسئلة التعريفة المعدلة", url: `${SE}/CT2/FAQs/` },
      },
    ],
  },
  {
    id: "water",
    nameAr: "الماء",
    per: "month",
    fixes: [
      {
        id: "leak-test",
        titleAr: "افحص التسرب بساعة",
        lineAr: "شركة المياه: 93% من حالات ارتفاع الاستهلاك سببها تسرب داخل البيت. عبّ الخزان الأرضي، سكّر المحبس اللي بعد العداد، طفّ الدينمو، وقِس مستوى الماء. بعد ساعة قِس مرة ثانية: لو نزل، فيه تسرب.",
        source: { nameAr: "شركة المياه الوطنية: مبادرة رشّد", url: `${NWC}/RashedInitiative.aspx` },
        link: { labelAr: "خطوات الفحص كاملة", url: `${NWC}/Detecting-water-leaks-inside-your-home.aspx` },
      },
      {
        id: "float",
        titleAr: "العوامة والسيفون",
        lineAr: "خلل عوامة الخزان وتسرب السيفون من أكبر أسباب ارتفاع الفاتورة، وإصلاحهما بسيط.",
        source: { nameAr: "شركة المياه الوطنية: مبادرة رشّد", url: `${NWC}/RashedInitiative.aspx` },
      },
      {
        id: "pros",
        titleAr: "شركة كشف مؤهلة",
        lineAr: "إصلاح التسربات مع أدوات الترشيد يخفّض الاستهلاك لغاية 46%. وقائمة شركات كشف التسربات المؤهلة عند المركز الوطني لكفاءة وترشيد المياه.",
        source: { nameAr: "شركة المياه الوطنية: مبادرة رشّد", url: `${NWC}/RashedInitiative.aspx` },
        link: { labelAr: "الشركات المؤهلة", url: "https://www.mewa.gov.sa/ar/Ministry/Agencies/TheWaterAgency/Topics/Pages/waterInspction2.aspx" },
      },
    ],
  },
  {
    id: "help",
    nameAr: "العمالة المنزلية",
    per: "month",
    fixes: [
      {
        id: "offices",
        titleAr: "قارن المكاتب في مساند",
        lineAr: "مساند يعرض مكاتب وشركات الاستقدام المرخّصة حسب مدينة الوصول، وتصنيف كل مكتب (ذهبي أو فضي). اطلب السعر من أكثر من مكتب قبل ما تتعاقد.",
        source: { nameAr: "مساند", url: "https://musaned.gov.sa/ar/marketplace" },
        link: { labelAr: "مكاتب الاستقدام في مساند", url: "https://musaned.gov.sa/ar/marketplace" },
        copyAr: "السلام عليكم، أبغى استقدام عاملة منزلية. وش أقل سعر عندكم شامل الضريبة، وكم مدة الوصول والضمان؟ عندي عروض من مكاتب ثانية في مساند.",
      },
      {
        id: "cap",
        titleAr: "لا تدفع فوق السقف",
        lineAr: "الوزارة تحدد حداً أعلى لتكلفة الاستقدام لكل جنسية. آخر إعلان (يناير 2024): الفلبين 14,700 · سريلانكا 13,800 · بنغلاديش 11,750 · كينيا 9,000 · أوغندا 8,300 · إثيوبيا 5,900 ريال. تأكد من السقف الحالي في مساند.",
        source: { nameAr: "إعلان وزارة الموارد البشرية، يناير 2024 (Gulf News)", url: "https://gulfnews.com/amp/story/world%2Fgulf%2Fsaudi%2Fsaudi-arabia-cuts-domestic-worker-hiring-fee-from-philippines-sri-lanka-bangladesh-uganda-kenya-and-ethiopia-1.100458587" },
      },
      {
        id: "hourly",
        titleAr: "بالساعة أو بالشهر",
        lineAr: "لو ما تحتاج عاملة مقيمة طول السنة، فيه خدمة رسمية لتأجير خدمات العمالة المنزلية بالساعة أو بالشهر عبر مساند.",
        source: { nameAr: "وزارة الموارد البشرية", url: "https://www.hrsd.gov.sa/ministry-services/services/تأجير-خدمات-العمالة-المنزلية" },
      },
    ],
  },
  {
    id: "rent",
    nameAr: "الإيجار",
    per: "year",
    fixes: [
      {
        id: "riyadh",
        titleAr: "في الرياض: الإيجار ما يزيد",
        lineAr: "الزيادة السنوية موقوفة 5 سنوات داخل النطاق العمراني للرياض، للعقود القائمة والجديدة. والوحدة اللي كانت مؤجرة ما يتجاوز إيجارها آخر عقد مسجّل في إيجار.",
        source: EJAR_RULES,
      },
      {
        id: "renewal",
        titleAr: "أي تعديل يحتاج موافقتك",
        lineAr: "العقد يتجدد تلقائياً إذا ما أشعر أحد الطرفين الثاني قبل نهايته بـ60 يوماً. وطلب تعديل القيمة يقدّمه المؤجر قبل النهاية بـ90 يوماً، وتقدر تقبله أو ترفضه.",
        source: EJAR_RULES,
      },
      {
        id: "index",
        titleAr: "اعرف سعر مدينتك قبل ما تفاوض",
        lineAr: "منصة المؤشرات العقارية الرسمية تعرض مؤشرات أسعار الإيجار في مدينتك، من بيانات شبكة إيجار.",
        source: { nameAr: "الهيئة العامة للعقار: المؤشرات العقارية", url: "https://rei.rega.gov.sa/ar" },
        link: { labelAr: "منصة المؤشرات العقارية", url: "https://rei.rega.gov.sa/ar" },
        copyAr: "السلام عليكم، عقد الإيجار قرّب ينتهي وأبغى أجدّد. حسب مؤشرات الإيجار المنشورة، أطلب تثبيت القيمة الحالية أو مراجعتها. وش رأيكم؟",
      },
    ],
  },
];
/** The most a typed amount may be, so a slip of the finger cannot make a nonsense total. */
export const BILL_MAX = 999_999;

/** What the typed bills come to in a year. */
export const billsYearly = (bills: Record<string, number>): number =>
  BILL_TYPES.reduce((t, b) => {
    const v = bills[b.id];
    return t + (typeof v === "number" && v > 0 ? (b.per === "year" ? v : v * 12) : 0);
  }, 0);

/**
 * The home electricity tariff, from the company's own pages (read 22 Nov 2026): what applies «حتى 2026/12/31» and the
 * amended one «تطبق في 2027/1/1». Halalas a kilowatt-hour before VAT; the fixed monthly charge is by breaker size and
 * takes the place of today's «خدمة العداد».
 */
export const POWER = {
  source: `${SE}/CT2/CT2/`,
  calculator: `${SE}/CT2/tariffDetails/`,
  from: "2027-01-01",
  tierKwh: 6000,
  vat: 0.15,
  now: { low: 0.18, high: 0.3 },
  next: { low: 0.21, high: 0.33 },
  breakers: [
    { id: "lt100", labelAr: "أقل من 100 أمبير", sar: 70 },
    { id: "lt200", labelAr: "100 إلى 199", sar: 80 },
    { id: "lt300", labelAr: "200 إلى 299", sar: 90 },
    { id: "ge300", labelAr: "300 وأكثر", sar: 100 },
  ],
};

/**
 * His monthly bill once the amended tariff applies, from the bill he pays now (VAT included in both). His bill is
 * read as all consumption, so the units are a little over-counted: today's bill also holds «خدمة العداد», which the
 * fixed charge replaces. The page says so, and sends him to the company's calculator for the exact figure.
 */
export function powerAfter(billNow: number, breakerId: string): { kwh: number; next: number; rise: number } {
  const fixed = (POWER.breakers.find((b) => b.id === breakerId) ?? POWER.breakers[0]).sar;
  const net = billNow / (1 + POWER.vat);
  const lowCap = POWER.tierKwh * POWER.now.low;
  const kwh = net <= lowCap ? net / POWER.now.low : POWER.tierKwh + (net - lowCap) / POWER.now.high;
  const energy = Math.min(kwh, POWER.tierKwh) * POWER.next.low + Math.max(0, kwh - POWER.tierKwh) * POWER.next.high;
  const next = (energy + fixed) * (1 + POWER.vat);
  return { kwh, next, rise: next - billNow };
}

const dayMs = 86_400_000;
const utc = (iso: string): number => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const isoOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The next day a monthly bill falls due, on or after today. The day is 1 to 28, so every month has it. */
export function nextDue(day: number, today: string): string {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  const thisMonth = Date.UTC(y, m, day);
  return isoOf(thisMonth >= utc(today) ? thisMonth : Date.UTC(y, m + 1, day));
}
/** Whole days from today to a date (negative once it has passed). */
export const daysUntil = (iso: string, today: string): number => Math.round((utc(iso) - utc(today)) / dayMs);

/** How long before a lease ends a rent change must be asked for (the notice is 60 days): the reminder's day. */
export const RENT_NOTICE_DAYS = 90;

/**
 * A calendar file for his own phone, since there is no account to send a reminder from. A monthly bill repeats on
 * its day with an alert three days ahead; a lease gets one day, RENT_NOTICE_DAYS before it ends.
 */
export function billIcs(bill: BillType, due: string, today: string): string | null {
  const stamp = `${today.replace(/-/g, "")}T000000Z`;
  const wrap = (lines: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Riyal+//Bills//AR", "CALSCALE:GREGORIAN", "BEGIN:VEVENT", `UID:rp-bill-${bill.id}@riyal-plus`, `DTSTAMP:${stamp}`, ...lines, "END:VEVENT", "END:VCALENDAR"].join("\r\n") + "\r\n";
  if (bill.per === "month") {
    const day = Number(due);
    if (!Number.isInteger(day) || day < 1 || day > 28) return null;
    return wrap([`DTSTART;VALUE=DATE:${nextDue(day, today).replace(/-/g, "")}`, `RRULE:FREQ=MONTHLY;BYMONTHDAY=${day}`, `SUMMARY:فاتورة ${bill.nameAr} (ريال+)`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:فاتورة ${bill.nameAr} بعد 3 أيام`, "TRIGGER:-P3D", "END:VALARM"]);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return null;
  const on = isoOf(utc(due) - RENT_NOTICE_DAYS * dayMs);
  return wrap([`DTSTART;VALUE=DATE:${on.replace(/-/g, "")}`, `SUMMARY:باقي ${RENT_NOTICE_DAYS} يوم على نهاية عقد ${bill.nameAr} (ريال+)`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:باقي ${RENT_NOTICE_DAYS} يوم على نهاية عقد ${bill.nameAr}`, "TRIGGER:PT9H", "END:VALARM"]);
}

/** Riyals with halalas only when there are any: 115, 113.85. */
export const money = (n: number): string => (Math.abs(n - Math.round(n)) < 0.005 ? Math.round(n).toLocaleString("en-US") : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export const brandOf = (id: string): Brand | undefined => MOBILE_BRANDS.find((b) => b.id === id) ?? SERVICES.find((s) => s.id === id);
