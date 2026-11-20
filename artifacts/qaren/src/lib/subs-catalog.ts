/**
 * «اشتراكاتي» (Nasser, 20 Nov 2026, 18:12: «specific offers, like … from stc will cost you 50 riyal less»).
 *
 * Real companies need real prices, so nothing here is invented: every plan and price below was read from the
 * company's own page on READ_ON, and each company carries the page it was read from. Prices are per month, in riyals,
 * VAT included, as the company states them. They change: the page shows the read date and the link beside every
 * suggestion, and says so.
 *
 * To update: open each `source`, correct the figures, and move READ_ON. Do not add a plan whose price was not read
 * from the company's own page.
 *
 * Logos (public/brands): each company's own app icon, downloaded from its site with Nasser's permission
 * (20 Nov 2026, 18:15). Mobily's site did not open that day, so it shows its name on a tile.
 */
export const READ_ON = "2026-11-20";

export interface Brand {
  id: string;
  nameAr: string;
  /** public/brands/<id>.png, or null: the name on a tile. */
  logo: string | null;
  source: string;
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

export interface StreamPlan {
  id: string;
  name: string;
  price: number;
  /** The plan under it that costs less, and what he gives up by moving, in the company's own terms. */
  down?: { to: string; lossAr: string };
}
export interface StreamService extends Brand {
  plans: StreamPlan[];
  /** A yearly price the company publishes for the plan with this id. */
  yearly?: { plan: string; price: number };
  /** An offer the company publishes for new subscribers, in its own terms. */
  offerAr?: string;
}

export const STREAMS: StreamService[] = [
  {
    id: "netflix",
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
    nameAr: "OSN+\u200E",
    logo: "/brands/osn.png",
    source: "https://osnplus.com/en-sa/subscribe",
    plans: [
      { id: "standard", name: "Standard", price: 48.99 },
      { id: "premium", name: "Premium", price: 69.99, down: { to: "standard", lossAr: "شاشتين بدل 4، وبدون 4K" } },
    ],
    offerAr: "Premium بـ19.99 ريال بالشهر لأول 3 شهور، وبعدها 69.99.",
  },
  {
    id: "disney",
    nameAr: "Disney+\u200E",
    logo: "/brands/disney.png",
    source: "https://www.disneyplus.com/en-sa",
    plans: [{ id: "monthly", name: "شهري", price: 49.99 }],
    yearly: { plan: "monthly", price: 449.9 },
  },
];

/** Shahid's own page offers the three together («3 اشتراكات بسعر 2»); it gives no riyal price there, so we give none. */
export const BUNDLE = {
  members: ["shahid", "disney", "osn"],
  textAr: "شاهد وديزني+ و OSN+\u200E في باقة وحدة: 3 اشتراكات بسعر 2، ووفّر لغاية 35%.",
  source: "https://shahid.mbc.net/ar/hub/promo",
};

export interface StreamTip {
  service: string;
  titleAr: string;
  lineAr: string;
  /** Riyals a year; null when the company gives no price to work it out from. */
  yearly: number | null;
  source: string;
}

/** What his streaming choices could cost less, each from the company's own published prices. */
export function streamTips(picked: Record<string, string>): StreamTip[] {
  const tips: StreamTip[] = [];
  for (const s of STREAMS) {
    const planId = picked[s.id];
    if (!planId) continue;
    const now = s.plans.find((p) => p.id === planId);
    if (!now) continue;
    if (s.yearly && s.yearly.plan === planId) {
      const saves = now.price * 12 - s.yearly.price;
      if (saves > 0) tips.push({ service: s.id, titleAr: `ادفع ${s.nameAr} سنوي`, lineAr: `${money(s.yearly.price)} ريال بالسنة بدل ${money(now.price * 12)} على الشهري.`, yearly: saves, source: s.source });
    } else if (now.down) {
      const down = s.plans.find((p) => p.id === now.down!.to);
      if (down) tips.push({ service: s.id, titleAr: `${s.nameAr}: انزل إلى ${down.name}`, lineAr: `${money(down.price)} ريال بالشهر بدل ${money(now.price)}. ${now.down.lossAr}.`, yearly: (now.price - down.price) * 12, source: s.source });
    }
  }
  const inBundle = BUNDLE.members.filter((id) => picked[id]);
  if (inBundle.length >= 2) tips.push({ service: "shahid", titleAr: "باقة الثلاثة من شاهد", lineAr: `${BUNDLE.textAr} السعر في صفحة شاهد.`, yearly: null, source: BUNDLE.source });
  return tips;
}

/** Riyals with halalas only when there are any: 115, 113.85. */
export const money = (n: number): string => (Math.abs(n - Math.round(n)) < 0.005 ? Math.round(n).toLocaleString("en-US") : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export const brandOf = (id: string): Brand | undefined => MOBILE_BRANDS.find((b) => b.id === id) ?? STREAMS.find((s) => s.id === id);
