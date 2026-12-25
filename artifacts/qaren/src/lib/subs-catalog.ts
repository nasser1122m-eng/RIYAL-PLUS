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
 * 29 Nov 2026, before the test launch: every company below was opened again from Riyadh and its figures checked
 * against its own page. A company that carries READ_ON_4 was read that day; one that does not could not be read
 * that day (Mobily's site was under maintenance; Justlife's page did not open; Fitness Time and Body Masters show
 * their prices inside a join flow) and keeps the day it was last read, which the page shows beside its prices.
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
/** The reading before the test launch (29 Nov 2026): a company carries it when its page was read again that day. */
export const READ_ON_4 = "2026-11-29";
/** 30 Nov 2026: ChatGPT's plans, as Apple's own store for Saudi Arabia lists them. */
export const READ_ON_5 = "2026-11-30";
/**
 * 23 Dec 2026, the phone plans (the owner: «for the phone bills, a database of all companies and subscriptions,
 * how many gigas and everything, cheaper alternatives and ways to save more»). Each company's own page was opened
 * that day in a real browser. The reading was from outside the Kingdom, and what it could not reach keeps its
 * older date: stc's site refused the browser (its plans keep 29 Nov), and Mobily's did not load, so of Mobily only
 * the two pages that were fetched live that day carry this date.
 */
export const READ_ON_6 = "2026-12-23";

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
  /** A phone company's one-time fee on a new line, riyals with VAT, as its plan pages state it. */
  setupFee?: number;
  /** What its page asks of a new subscriber besides the price, in its own terms (a deposit, say). */
  joinAr?: string;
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
  /** The price the company's page strikes through beside this one: `price` is a discount it shows with no end date. */
  was?: number;
  /** Internet for social apps, as the page words it («بلا حدود», «15 جيجا»); absent when the page names none. */
  socialAr?: string;
  /** Local messages, as the page words them; absent when the page names none. */
  smsAr?: string;
  /** What else the page lists that changes what the plan is worth: roaming, calls abroad, unused internet carried over, a TV app. */
  extraAr?: string;
  /** Paid before use and renewed by him, with no bill: the page sells it so. */
  prepaid?: true;
  /** The page prints this one by the month where its company's other plans are by a count of days. */
  byMonth?: true;
  /** `minutesAr` as a figure, to weigh one plan against another: local minutes to any network a payment; null is unlimited. */
  minutes: number | null;
  /** Minutes inside its own network on top of `minutes`, where the page splits them so: null is unlimited. */
  onNet?: number | null;
  /**
   * The page lists internet or minutes for use abroad, or calls to other countries (named in `extraAr`): «some» is a
   * counted allowance; «unlimited» is internet abroad with no limit, which is what such a plan is bought for.
   */
  abroad?: "some" | "unlimited";
  /** The day this plan's own page was read, when it is not its company's day. */
  readOn?: string;
}

/** The day a plan's figures were read: its own page's day, else its company's. */
export const readOnOfPlan = (p: MobilePlan): string => p.readOn ?? MOBILE_BRANDS.find((b) => b.id === p.brand)?.readOn ?? READ_ON;

export const MOBILE_BRANDS: Brand[] = [
  { id: "stc", nameAr: "stc", logo: "/brands/stc.png", source: "https://www.stc.com.sa/en/personal/mobile/packages/postpaid.html", readOn: READ_ON_4 },
  { id: "mobily", nameAr: "موبايلي", logo: null, source: "https://www.mobily.com.sa/web/en/personal/mobile/postpaid/postpaid-150", setupFee: 57.5 },
  { id: "zain", nameAr: "زين", logo: "/brands/zain.png", source: "https://shop.sa.zain.com/en/mobile-plans/voice/postpaid-voice-plans/postpaid", readOn: READ_ON_6 },
  { id: "virgin", nameAr: "فيرجن موبايل", logo: "/brands/virgin.png", source: "https://virginmobile.sa/en/switch-postpaid-plans/", readOn: READ_ON_6 },
  { id: "salam", nameAr: "سلام", logo: "/brands/salam.png", source: "https://salam.sa/dxp/ar/consumer/mobile/postpaid", readOn: READ_ON_6 },
  // Added 23 Dec 2026. No logo: permission for a company's mark is the owner's to give.
  { id: "lebara", nameAr: "ليبارا", logo: null, source: "https://lebara.sa/ar/number-booking-new/voice-plans?category=postpaid", readOn: READ_ON_6, joinAr: "تأمين يساوي فاتورة شهر، يرجع بعد 3 شهور من التفعيل" },
  { id: "yaqoot", nameAr: "ياقوت", logo: null, source: "https://yaqoot.sa/en", readOn: READ_ON_6 },
];

export const MOBILE_PLANS: MobilePlan[] = [
  // stc: the plan cards on the postpaid page («prices include 15% VAT»). Read 29 Nov 2026; on 23 Dec its site
  // refused a browser outside the Kingdom («Access Denied»), so these could not be read again.
  { id: "stc-basic", brand: "stc", name: "مفوتر بيسك+", price: 90, dataGb: 10, minutesAr: "300 دقيقة داخل الشبكة", minutes: 0, onNet: 300 },
  { id: "stc-2lite", brand: "stc", name: "مفوتر 2 لايت", price: 145, dataGb: 25, minutesAr: "بلا حدود داخل الشبكة، 200 لغيرها", minutes: 200, onNet: null },
  { id: "stc-2extra", brand: "stc", name: "مفوتر 2 إكسترا", price: 160, dataGb: 55, minutesAr: "بلا حدود داخل الشبكة، 345 لغيرها", minutes: 345, onNet: null },
  { id: "stc-3plus", brand: "stc", name: "مفوتر 3+", price: 225, dataGb: 100, minutesAr: "بلا حدود داخل الشبكة، 1,000 لغيرها", minutes: 1000, onNet: null },
  { id: "stc-flex", brand: "stc", name: "مفوتر فلكس", price: 370, dataGb: 150, minutesAr: "2,000 دقيقة", minutes: 2000 },
  { id: "stc-4extra", brand: "stc", name: "مفوتر 4 إكسترا", price: 411, dataGb: null, minutesAr: "بلا حدود", minutes: null },
  // Mobily: each plan's own page («All prices are VAT inclusive»; a one-time 57.5 setup fee on a new line).
  // 65, 100 and 150 keep the day they were read (20 Nov): on 23 Dec their pages came only as stored copies of an
  // unknown day, with the same figures. 200 and 400 were fetched live that day. Postpaid 300 and the three
  // XStream plans came as stored copies too and are not here until their pages are read live.
  { id: "mobily-65", brand: "mobily", name: "مفوتر 65", price: 74.75, dataGb: 8, minutesAr: "400 دقيقة", minutes: 400, socialAr: "8 جيجا", smsAr: "65 رسالة", source: "https://mobily.com.sa/web/en/personal/mobile/postpaid/postpaid-65" },
  { id: "mobily-100", brand: "mobily", name: "مفوتر 100", price: 115, dataGb: 30, minutesAr: "1,500 دقيقة", minutes: 1500, socialAr: "30 جيجا", smsAr: "100 رسالة", source: "https://mobily.com.sa/web/en/personal/mobile/postpaid/postpaid-100" },
  { id: "mobily-150", brand: "mobily", name: "مفوتر 150", price: 172.5, dataGb: 56, minutesAr: "بلا حدود", minutes: null, socialAr: "بلا حدود", smsAr: "150 رسالة", source: "https://www.mobily.com.sa/web/en/personal/mobile/postpaid/postpaid-150" },
  { id: "mobily-200", brand: "mobily", name: "مفوتر 200", price: 230, dataGb: 97, minutesAr: "بلا حدود", minutes: null, socialAr: "بلا حدود", smsAr: "200 رسالة", extraAr: "الإنترنت غير المستخدم يترحّل شهر", source: "https://www.mobily.com.sa/web/en/personal/mobile/postpaid/postpaid-200", readOn: READ_ON_6 },
  { id: "mobily-400", brand: "mobily", name: "مفوتر 400", price: 460, dataGb: null, minutesAr: "بلا حدود", minutes: null, abroad: "some", socialAr: "بلا حدود", smsAr: "400 رسالة", extraAr: "100 دقيقة دولية، و5 جيجا تجوال في الخليج و5 خارجه", source: "https://mobily.com.sa/web/en/personal/mobile/postpaid/postpaid-400", readOn: READ_ON_6 },
  // Zain: the postpaid plans page («15% VAT Included»), read in a browser 23 Dec 2026. The discount it showed on
  // 29 Nov («Postpaid 180» at 170, «Postpaid 250» at 225) is gone: each is at its own price again.
  { id: "zain-80", brand: "zain", name: "مفوتر 80", price: 80, dataGb: 10, minutesAr: "400 دقيقة", minutes: 400, socialAr: "15 جيجا" },
  { id: "zain-120", brand: "zain", name: "مفوتر 120", price: 120, dataGb: 30, minutesAr: "1,000 دقيقة", minutes: 1000, socialAr: "45 جيجا" },
  { id: "zain-180", brand: "zain", name: "مفوتر 180", price: 180, dataGb: 65, minutesAr: "1,300 دقيقة", minutes: 1300, socialAr: "بلا حدود" },
  { id: "zain-250", brand: "zain", name: "مفوتر 250", price: 250, dataGb: 95, minutesAr: "1,500 دقيقة", minutes: 1500, abroad: "some", socialAr: "بلا حدود", extraAr: "2 جيجا تجوال في الخليج" },
  { id: "zain-420", brand: "zain", name: "مفوتر 420", price: 420, dataGb: null, minutesAr: "بلا حدود", minutes: null, abroad: "some", extraAr: "8 جيجا و100 دقيقة تجوال" },
  { id: "zain-650", brand: "zain", name: "مفوتر 650", price: 650, dataGb: null, minutesAr: "بلا حدود", minutes: null, abroad: "unlimited", extraAr: "إنترنت تجوال بلا حدود، 150 دقيقة تجوال صادرة، 130 دقيقة دولية" },
  { id: "zain-black", brand: "zain", name: "بلاك", price: 1000, dataGb: null, minutesAr: "بلا حدود", minutes: null, abroad: "unlimited", extraAr: "إنترنت تجوال بلا حدود، 200 دقيقة تجوال صادرة، 200 دقيقة دولية" },
  // Virgin Mobile: the Switch plans page («Price (with VAT)»), read in a browser 23 Dec 2026: unchanged.
  { id: "virgin-120", brand: "virgin", name: "سويتش 120", price: 138, dataGb: 35, minutesAr: "بلا حدود", minutes: null, socialAr: "بلا حدود" },
  { id: "virgin-150", brand: "virgin", name: "سويتش 150", price: 172.5, dataGb: 55, minutesAr: "بلا حدود", minutes: null, socialAr: "بلا حدود" },
  { id: "virgin-180", brand: "virgin", name: "سويتش 180", price: 207, dataGb: 75, minutesAr: "بلا حدود", minutes: null, socialAr: "بلا حدود" },
  { id: "virgin-200", brand: "virgin", name: "سويتش 200", price: 230, dataGb: 90, minutesAr: "بلا حدود", minutes: null, socialAr: "بلا حدود" },
  { id: "virgin-250", brand: "virgin", name: "سويتش 250", price: 287.5, dataGb: 120, minutesAr: "بلا حدود", minutes: null, socialAr: "بلا حدود" },
  { id: "virgin-300", brand: "virgin", name: "سويتش 300", price: 345, dataGb: 150, minutesAr: "بلا حدود", minutes: null, socialAr: "بلا حدود" },
  { id: "virgin-365", brand: "virgin", name: "سويتش 365", price: 419.75, dataGb: null, minutesAr: "بلا حدود", minutes: null, socialAr: "بلا حدود" },
  // Salam: the postpaid plans page (VAT included; priced per 30 days), read in a browser 23 Dec 2026. Solo 179 is
  // 205.85 (it was 206.43 on 29 Nov), and the page now carries a plan for freelancers.
  { id: "salam-74", brand: "salam", name: "سولو 74", price: 85.68, dataGb: 20, minutesAr: "450 دقيقة", minutes: 450, socialAr: "20 جيجا", smsAr: "450 رسالة", extraAr: "يترحّل لغاية 20 جيجا غير مستخدمة" },
  { id: "salam-99", brand: "salam", name: "سولو 99", price: 113.85, dataGb: 35, minutesAr: "1,000 دقيقة", minutes: 1000, socialAr: "بلا حدود", smsAr: "450 رسالة", extraAr: "يترحّل لغاية 20 جيجا غير مستخدمة" },
  { id: "salam-149", brand: "salam", name: "سولو 149", price: 171.35, dataGb: 59, minutesAr: "بلا حدود", minutes: null, socialAr: "بلا حدود", smsAr: "بلا حدود", extraAr: "يترحّل لغاية 25 جيجا غير مستخدمة" },
  { id: "salam-179", brand: "salam", name: "سولو 179", price: 205.85, dataGb: 79, minutesAr: "بلا حدود", minutes: null, socialAr: "بلا حدود", smsAr: "بلا حدود", extraAr: "يترحّل لغاية 40 جيجا غير مستخدمة" },
  { id: "salam-199", brand: "salam", name: "سولو 199", price: 228.85, dataGb: 80, minutesAr: "1,800 دقيقة", minutes: 1800, abroad: "some", socialAr: "بلا حدود", smsAr: "بلا حدود", extraAr: "100 مكالمة دولية، ويترحّل لغاية 40 جيجا غير مستخدمة" },
  // The page prints this one «شهريا» where the others say «30 يوم» (seen on both readings of 23 Dec): it is counted as printed.
  { id: "salam-unl", brand: "salam", name: "سولو بلا حدود", price: 412.85, dataGb: null, minutesAr: "بلا حدود", minutes: null, smsAr: "بلا حدود", extraAr: "شريحة بيانات إضافية", byMonth: true },
  { id: "salam-freelancer", brand: "salam", name: "باقة الفريلانسر", price: 470, dataGb: null, minutesAr: "بلا حدود", minutes: null, smsAr: "بلا حدود", extraAr: "شريحة بيانات إضافية وجهاز ماي فاي" },
  // Lebara: the postpaid tab of its voice plans page, read in a browser 23 Dec 2026. The page prints each price
  // before VAT and with it («₠ 92 (+15% قيمة الضريبة)»); the figure here is the one with VAT. It asks a deposit of
  // one month's fee, returned three months after activation, and says «لا عقود الزاميه».
  { id: "lebara-60", brand: "lebara", name: "إيزي 60", price: 69, dataGb: 6, minutesAr: "400 دقيقة", minutes: 400, socialAr: "6 جيجا" },
  { id: "lebara-80", brand: "lebara", name: "إيزي 80", price: 92, dataGb: 25, minutesAr: "500 دقيقة", minutes: 500, socialAr: "25 جيجا" },
  { id: "lebara-100", brand: "lebara", name: "إيزي 100", price: 115, dataGb: 35, minutesAr: "1,000 دقيقة", minutes: 1000, socialAr: "بلا حدود", smsAr: "450 رسالة" },
  { id: "lebara-130", brand: "lebara", name: "إيزي 130", price: 149.5, dataGb: 55, minutesAr: "1,000 دقيقة", minutes: 1000, socialAr: "بلا حدود" },
  { id: "lebara-flex-150", brand: "lebara", name: "إيزي فليكس 150", price: 172.5, dataGb: 60, minutesAr: "1,000 دقيقة", minutes: 1000, abroad: "some", socialAr: "بلا حدود", extraAr: "الدقائق تشمل مكالمات دولية لدول محددة" },
  { id: "lebara-200", brand: "lebara", name: "إيزي 200", price: 230, dataGb: 93, minutesAr: "بلا حدود", minutes: null, socialAr: "بلا حدود" },
  { id: "lebara-290", brand: "lebara", name: "إيزي 290", price: 333.5, dataGb: 150, minutesAr: "بلا حدود", minutes: null, socialAr: "بلا حدود" },
  // Yaqoot (Zain's digital brand): the local voice packages on its store page («VAT included», «4 Weeks
  // Validity»), read in a browser 23 Dec 2026. Paid before use and renewed every four weeks: thirteen payments
  // a year, which is how a year of it is counted below. Named by the page's own names where it prints them.
  { id: "yaqoot-mini", brand: "yaqoot", name: "ميني X", price: 67, dataGb: 7, minutesAr: "400 دقيقة", minutes: 400, socialAr: "7 جيجا", prepaid: true },
  { id: "yaqoot-x", brand: "yaqoot", name: "X", price: 90, dataGb: 30, minutesAr: "300 دقيقة ورسالة", minutes: 300, socialAr: "بلا حدود لسبعة تطبيقات", prepaid: true },
  { id: "yaqoot-2x", brand: "yaqoot", name: "2X", price: 125, dataGb: 50, minutesAr: "500 دقيقة ورسالة", minutes: 500, socialAr: "بلا حدود لسبعة تطبيقات", prepaid: true },
  { id: "yaqoot-3x", brand: "yaqoot", name: "3X", price: 175, dataGb: 75, minutesAr: "750 دقيقة ورسالة", minutes: 750, socialAr: "بلا حدود لسبعة تطبيقات", prepaid: true },
  { id: "yaqoot-100", brand: "yaqoot", name: "100 جيجا", price: 220.57, dataGb: 100, minutesAr: "1,000 دقيقة ورسالة", minutes: 1000, socialAr: "بلا حدود لسبعة تطبيقات", prepaid: true },
  { id: "yaqoot-unl", brand: "yaqoot", name: "بلا حدود", price: 385, dataGb: null, minutesAr: "بلا حدود", minutes: null, prepaid: true },
];

/**
 * Companies whose page prices a plan by a count of days, not by the month (see their plans above): a year of it is
 * 365 days of that. Salam sells by thirty days; Yaqoot by four weeks, which is thirteen payments a year.
 */
const DAYS_A_PAYMENT: Record<string, number> = { salam: 30, yaqoot: 28 };
/** The days one payment of a plan covers; 0 when it is paid by the calendar month. */
export const daysOfPlan = (p: MobilePlan): number => (p.byMonth ? 0 : (DAYS_A_PAYMENT[p.brand] ?? 0));
/** What a plan costs in a year. */
export const yearOfPlan = (p: MobilePlan): number => p.price * (daysOfPlan(p) ? 365 / daysOfPlan(p) : 12);
/** The same by the calendar month, so a plan priced by days is set against one priced by the month on one footing. */
export const monthOfPlan = (p: MobilePlan): number => yearOfPlan(p) / 12;
/** How often a plan is paid, in the terms a commitment is kept in: every four weeks, or by the month. */
export const everyOfPlan = (p: MobilePlan): "four" | "month" => (daysOfPlan(p) === 28 ? "four" : "month");
/** How a plan's printed price is said beside another's: by the month, or by the days the company sells it by. */
export const perOfPlan = (p: MobilePlan): string => (daysOfPlan(p) === 28 ? "كل 4 أسابيع" : daysOfPlan(p) === 30 ? "كل 30 يوم" : "بالشهر");

/**
 * What moving to a plan asks besides its price, in a sentence for the page; empty when its company's page names
 * nothing. A setup fee is paid once and is not in the yearly saving, so the page says it beside the saving.
 */
export function joinNoteOf(p: MobilePlan): string {
  const brand = MOBILE_BRANDS.find((b) => b.id === p.brand);
  return [p.prepaid ? "مسبقة الدفع: تدفعها مقدّم وتجدّدها أنت، بدون فاتورة" : "", brand?.setupFee ? `رسوم تأسيس ${brand.setupFee} ر.س مرة وحدة للخط الجديد` : "", brand?.joinAr ?? ""].filter(Boolean).join("، ");
}

/** A plan's allowances in one line, as its page words them. */
export function planLineOf(p: MobilePlan): string {
  return [p.dataGb == null ? "إنترنت بلا حدود" : `${p.dataGb} جيجا`, p.minutesAr, p.socialAr ? `سوشال ${p.socialAr}` : "", p.extraAr ?? ""].filter(Boolean).join("، ");
}

/**
 * Ways to pay less for a phone line besides a cheaper plan (23 Dec 2026, the owner: «and way to save more
 * money»). Each is a fact from a page named beside it, read on the day it carries; none is a promise of a figure.
 */
export const MOBILE_TIPS: { titleAr: string; bodyAr: string; sources: { url: string; labelAr: string }[]; readOn: string }[] = [
  {
    titleAr: "اعرف استهلاكك قبل ما تختار",
    bodyAr: "افتح تطبيق شركتك وشوف كم جيجا استهلكت في آخر ثلاث فواتير، واختر الباقة اللي تغطيها بس. متوسط استهلاك الفرد في المملكة 53 جيجا بالشهر.",
    sources: [{ url: "https://www.cst.gov.sa/en/media-center/news/N2026071901", labelAr: "هيئة الاتصالات: تقرير إنترنت السعودية 2025" }],
    readOn: "2026-11-30",
  },
  {
    titleAr: "الدفع كل 4 أسابيع يعني 13 دفعة بالسنة",
    bodyAr: "باقة تتجدد كل 4 أسابيع أو كل 30 يوم تندفع أكثر من 12 مرة بالسنة. نحسب لك كل باقة على السنة كاملة، عشان المقارنة تكون عادلة.",
    sources: [
      { url: "https://yaqoot.sa/en", labelAr: "ياقوت" },
      { url: "https://salam.sa/dxp/ar/consumer/mobile/postpaid", labelAr: "سلام" },
    ],
    readOn: READ_ON_6,
  },
  {
    titleAr: "احسب اللي ينضاف مرة وحدة",
    bodyAr: "موبايلي تاخذ 57.5 ريال رسوم تأسيس على الخط الجديد. ليبارا تطلب تأمين يساوي فاتورة شهر ويرجع بعد 3 شهور، وتقول إنها بدون عقود إلزامية.",
    sources: [
      { url: "https://www.mobily.com.sa/web/en/personal/mobile/postpaid/postpaid-200", labelAr: "موبايلي" },
      { url: "https://lebara.sa/ar/number-booking-new/voice-plans?category=postpaid", labelAr: "ليبارا" },
    ],
    readOn: READ_ON_6,
  },
  {
    titleAr: "الإنترنت اللي ما استخدمته ممكن يترحّل",
    bodyAr: "باقات سلام ترحّل من 20 إلى 40 جيجا غير مستخدمة، وموبايلي 200 ترحّلها شهر. لو استهلاكك يتغيّر من شهر لشهر، باقة أصغر مع ترحيل تكفيك.",
    sources: [
      { url: "https://salam.sa/dxp/ar/consumer/mobile/postpaid", labelAr: "سلام" },
      { url: "https://www.mobily.com.sa/web/en/personal/mobile/postpaid/postpaid-200", labelAr: "موبايلي" },
    ],
    readOn: READ_ON_6,
  },
  {
    titleAr: "رقمك يبقى معك لو غيّرت الشركة",
    bodyAr: "تطلب نقل الرقم من الشركة الجديدة، واللي عليك من فواتير تسدده بعد النقل. والتبديل تسويه أنت: احنا نقترح بس.",
    sources: [{ url: "https://www.cst.gov.sa/en/regulations-and-licenses/regulations/Document-1609", labelAr: "هيئة الاتصالات: تنظيمات نقل الأرقام" }],
    readOn: "2026-11-29",
  },
];

/** How much internet he needs a month; null: unlimited. */
export const NEEDS: { gb: number | null; label: string }[] = [
  { gb: 10, label: "10 جيجا" },
  { gb: 30, label: "30 جيجا" },
  { gb: 55, label: "55 جيجا" },
  { gb: 95, label: "95 جيجا" },
  { gb: null, label: "بلا حدود" },
];

/**
 * What a person in the Kingdom uses of mobile internet a month, as the regulator publishes it: «the average mobile
 * data consumption per person reached 53 GB per month» (CST's news of 19 Jul 2026 on its Saudi Internet Report 2025;
 * the page read 30 Nov 2026). The report before it, for 2024, gave 48.
 *
 * It is what a phone line's saving is worked out on while he has not said what his own line needs (30 Nov 2026, the
 * owner: the figure after his statement is to carry «القدرة على التوفير بالالتزامات»), the way a price comparison
 * starts from a typical use when it does not know the customer's. It is never his own figure: the page says which
 * internet the saving was worked out on, beside the saving, and one tap changes it.
 */
export const TYPICAL_USE = {
  gb: 53,
  labelAr: "هيئة الاتصالات والفضاء والتقنية: تقرير إنترنت السعودية 2025",
  url: "https://www.cst.gov.sa/en/media-center/news/N2026071901",
  readOn: "2026-11-30",
};
/** The need he can pick that covers it. */
export const TYPICAL_NEED: number = NEEDS.find((n) => n.gb != null && n.gb >= TYPICAL_USE.gb)!.gb as number;

/**
 * Published plans that cover his need for less than he pays now, the cheapest first; one per company.
 *
 * 1 Dec 2026: «less» and «cheapest» are by what a plan costs over a year (`monthOfPlan`), as «التزاماتي» already
 * weighs a line it works out (lib/negotiate.ts, 30 Nov). By the printed price a plan sold by thirty days stood above a
 * plan sold by the month that costs less over the year: the home page's example named one company and «التزاماتي»
 * another, for the same bill.
 */
export function cheaperPlans(current: MobilePlan, needGb: number | null, limit = 3): MobilePlan[] {
  const covers = (p: MobilePlan) => (needGb == null ? p.dataGb == null : p.dataGb == null || p.dataGb >= needGb);
  const seen = new Set<string>();
  return MOBILE_PLANS.filter((p) => p.id !== current.id && monthOfPlan(p) < monthOfPlan(current) && covers(p))
    .sort((a, b) => monthOfPlan(a) - monthOfPlan(b))
    .filter((p) => (seen.has(p.brand) ? false : (seen.add(p.brand), true)))
    .slice(0, limit);
}

/**
 * How near a published plan is to the one he pays for (23 Dec 2026, the owner: «make sure the engine is working and
 * it actually show them cheaper for almost the same, or even close but big price difference»).
 *
 * Until that day a plan was offered only with his gigabytes or more, whatever its minutes and whatever his plan had
 * besides: 38 of the 45 plans a visitor can pick were answered «ما لقينا أرخص» (one gigabyte under his was enough to
 * hide a plan), and a plan bought for its roaming was offered one without, with no word of it. Now each plan is
 * weighed on what the companies' pages state, and the page says which of three it is, and what differs:
 *
 *  - «same»: his internet or more, minutes that cover his, and nothing his page lists that this one does not.
 *  - «near»: within a tenth of his internet and of his minutes; or the same, less an extra his plan lists
 *    (unused internet carried over, a second SIM) or unlimited social apps.
 *  - «close»: within a quarter of his internet and of his minutes; or limited minutes (500 or more) where his are
 *    unlimited; or 150 GB or more where his internet is unlimited; or without the unlimited internet abroad his
 *    plan is bought for. Offered only when the price is far apart.
 *
 * The tenth, the quarter, the 500 and the 150 are ours: a rule for what we call near, never a figure about him or
 * a company.
 */
export type PlanTier = "same" | "near" | "close" | "less";
export interface PlanMatch {
  plan: MobilePlan;
  tier: PlanTier;
  /** What differs from his plan, each as a phrase for the page; empty for «same» with nothing to say. */
  differsAr: string[];
  /** What a year of this plan keeps him against a year of his. */
  yearly: number;
}
const TIER_RANK: Record<PlanTier, number> = { same: 0, near: 1, close: 2, less: 3 };
/** The counted internet from which a plan may stand close to an unlimited one. */
const UNLIMITED_NEAR_GB = 150;
const worse = (a: PlanTier, b: PlanTier): PlanTier => (TIER_RANK[a] >= TIER_RANK[b] ? a : b);
const unlimitedSocial = (p: MobilePlan): boolean => p.dataGb == null || (p.socialAr ?? "").startsWith("بلا حدود");

/**
 * Whether a plan stands for his, and how nearly; null when it is too far to offer. `needGb` is the internet he said
 * he needs, when he said it: the plan is then weighed on that and not on what his plan holds.
 */
export function planMatch(his: MobilePlan, alt: MobilePlan, needGb?: number | null): { tier: PlanTier; differsAr: string[] } | null {
  let tier: PlanTier = "same";
  const differsAr: string[] = [];
  // Internet.
  const wants = needGb === undefined ? his.dataGb : needGb;
  if (alt.dataGb != null) {
    if (wants == null) {
      // His is unlimited: only the largest counted plans stand near it, and never as the same.
      if (alt.dataGb < UNLIMITED_NEAR_GB) return null;
      tier = worse(tier, "close");
      differsAr.push(`الإنترنت ${alt.dataGb} جيجا بدل بلا حدود`);
    } else {
      const share = alt.dataGb / wants;
      if (share < 0.75) return null;
      if (share < 1) {
        tier = worse(tier, share >= 0.9 ? "near" : "close");
        differsAr.push(`الإنترنت ${alt.dataGb} جيجا بدل ${wants}`);
      }
    }
  }
  // Minutes. An allowance inside his own network cannot be weighed against minutes to any network unless it is a figure.
  if (alt.minutes != null) {
    const hisAll = his.minutes == null || his.onNet === null ? null : his.minutes + (his.onNet ?? 0);
    if (hisAll == null) {
      if (alt.minutes < 500) return null;
      tier = worse(tier, "close");
      differsAr.push(`الدقائق ${alt.minutesAr} بدل ${his.minutesAr}`);
    } else if (alt.minutes < hisAll) {
      const share = alt.minutes / hisAll;
      if (share < 0.75) return null;
      tier = worse(tier, share >= 0.9 ? "near" : "close");
      differsAr.push(`الدقائق ${alt.minutesAr} بدل ${his.minutesAr}`);
    }
  }
  // What his page lists besides.
  if (unlimitedSocial(his) && !unlimitedSocial(alt)) {
    tier = worse(tier, "near");
    differsAr.push(alt.socialAr ? `السوشال ${alt.socialAr} بدل بلا حدود` : "صفحتها ما تذكر سوشال بلا حدود");
  }
  if (his.extraAr && his.extraAr !== alt.extraAr) {
    tier = worse(tier, his.abroad === "unlimited" && alt.abroad !== "unlimited" ? "close" : "near");
    differsAr.push(alt.extraAr ? `باقتك فيها ${his.extraAr}، وهذي فيها ${alt.extraAr}` : `باقتك فيها ${his.extraAr}`);
  }
  return { tier, differsAr };
}

/** A plan of the same worth at another company is offered when it keeps him this much a year: ten riyals a month. */
export const LIKE_MIN_YEARLY = 120;
/**
 * «A big price difference», for a plan that is only close: this much a year at the least, and a fifth of what he
 * pays, or fifty riyals a month whatever he pays.
 */
export const CLOSE_MIN_YEARLY = 300;
export const CLOSE_MIN_SHARE = 0.2;
export const CLOSE_ALWAYS_YEARLY = 600;
export const bigSaving = (hisYear: number): number => Math.max(CLOSE_MIN_YEARLY, Math.min(hisYear * CLOSE_MIN_SHARE, CLOSE_ALWAYS_YEARLY));

/**
 * The published plans that stand for his and cost less over a year, one per company: the nearest first, then his
 * own company's, then (when his plan lists use abroad) the ones that list it too, then the biggest saving. His own
 * company's plan is offered for any saving of a riyal a month; another company's from LIKE_MIN_YEARLY; a plan that
 * is only «close» from bigSaving(). When there are more than `limit`, the last place goes to the biggest saving
 * left, so that a far cheaper plan that is only close is not hidden behind three nearer ones.
 * `paidYear` is what he really pays a year when it is not the published price (24 Dec 2026: stc 3+ paid at 260 was
 * weighed at its published 225, so every plan at 230 was dropped and his saving read 0).
 */
export function cheaperMatches(his: MobilePlan, needGb?: number | null, limit = 3, paidYear?: number): PlanMatch[] {
  const year = paidYear ?? yearOfPlan(his);
  const all: PlanMatch[] = [];
  for (const plan of MOBILE_PLANS) {
    if (plan.id === his.id) continue;
    const yearly = Math.round((year - yearOfPlan(plan)) * 100) / 100;
    const match = planMatch(his, plan, needGb);
    if (!match) continue;
    const floor = match.tier === "close" ? bigSaving(year) : plan.brand === his.brand ? 12 : LIKE_MIN_YEARLY;
    if (yearly < floor) continue;
    all.push({ plan, ...match, yearly });
  }
  // 25 Dec 2026, the owner, of a tester on stc's 100 GB plan at 225 a month who was answered with nothing: «هي حاطة
  // اس تي سي ٢٢٥ … بلا جنون». Every cheaper plan holds under three quarters of her internet, so none stood for hers.
  // When nothing stands for his plan as it is, and he has not said what his line uses, the plans are weighed once
  // more on what a line uses on average (TYPICAL_NEED, the regulator's figure): a plan that covers that is offered
  // as «less», only for a big price difference, and the page says how much less internet it holds and what the
  // offer rests on. It is never called his plan or near it.
  const hisGb = his.dataGb ?? Infinity;
  if (all.length === 0 && needGb === undefined && hisGb > TYPICAL_NEED) {
    const floor = bigSaving(year);
    for (const plan of MOBILE_PLANS) {
      if (plan.id === his.id || plan.dataGb == null || plan.dataGb < TYPICAL_NEED || plan.dataGb >= hisGb) continue;
      const yearly = Math.round((year - yearOfPlan(plan)) * 100) / 100;
      if (yearly < floor) continue;
      const match = planMatch(his, plan, TYPICAL_NEED);
      if (!match) continue;
      all.push({
        plan,
        tier: "less",
        differsAr: [`الإنترنت ${plan.dataGb} جيجا بدل ${his.dataGb == null ? "بلا حدود" : his.dataGb}`, ...match.differsAr, `محسوبة على ${TYPICAL_NEED} جيجا بالشهر، متوسط الاستخدام حسب هيئة الاتصالات`],
        yearly,
      });
    }
  }
  return onePerCompany(all, his.brand, limit, (m) => (his.abroad && m.plan.abroad ? 1 : 0));
}

/**
 * Of the plans that passed their floors: the nearest first, then his own company's, then the ones `kin` puts
 * forward, then the one that differs in fewer things, then the biggest saving; one per company. When there are more
 * than `limit`, the last place goes to the biggest saving left.
 */
function onePerCompany<M extends { plan: { brand: string }; tier: PlanTier; differsAr: string[]; yearly: number }>(all: M[], hisBrand: string, limit: number, kin: (m: M) => number): M[] {
  const order = (a: M, b: M) =>
    TIER_RANK[a.tier] - TIER_RANK[b.tier] ||
    Number(b.plan.brand === hisBrand) - Number(a.plan.brand === hisBrand) ||
    kin(b) - kin(a) ||
    a.differsAr.length - b.differsAr.length ||
    b.yearly - a.yearly;
  const seen = new Set<string>();
  const each = all.sort(order).filter((m) => (seen.has(m.plan.brand) ? false : (seen.add(m.plan.brand), true)));
  if (each.length <= limit) return each;
  const head = each.slice(0, limit - 1);
  const last = each.slice(limit - 1).sort((a, b) => b.yearly - a.yearly)[0]!;
  return [...head, last];
}

/** How the page names each of the three. */
export const TIER_AR: Record<PlanTier, string> = { same: "نفس باقتك أو أكثر", near: "تقريباً نفس باقتك", close: "قريبة من باقتك، بفرق سعر كبير", less: "أصغر من باقتك، بفرق سعر كبير" };

/**
 * Home internet over fibre (29 Nov 2026, the owner: «الأشياء المهمة اللي تقدر تنقص أسعارها مثل النادي والإنترنت»).
 *
 * The postpaid plans on stc's and Mobily's own pages, read that day; riyals a month as each page shows them. Mobily
 * states «All prices include 15% VAT»; stc's page shows the figure with no word on VAT, and its figures are Mobily's to
 * the halala. What the reading found, and what the page builds on: the regular prices are the same from one company to
 * the other (300 Mbps is 287.5 at both, 500 Mbps is 402.5 at both). So what brings this bill down is a lower speed, or
 * the price a company gives a new subscriber for his first months; another company's regular price does not.
 *
 * `tie` is the months he is tied for, where the plan's page states them (Mobily: «12 billing cycles», and 97.75 riyals
 * for each cycle left if he leaves early). `forNew` is the page's own condition («for new customers only», and an
 * existing customer cannot move to it). `intro` is the price the page gives a new subscriber for his first months, and
 * the day the page says the offer ends.
 *
 * Not here: Zain (its fibre pages show a price with no word on VAT, and a deposit that does not match the price), the
 * prepaid plans (stc's twelve months come with two more free: a saving the page's sums cannot yet word), 1 Gbps (its
 * regular price was not on a page read that day), and the 5G home plans.
 */
export interface NetPlan {
  id: string;
  brand: "stc" | "mobily" | "go" | "zain";
  name: string;
  /** Fibre into the home, or 5G through the air: a 5G speed rests on the signal at his address. */
  tech: "fibre" | "5g";
  /** Download speed, megabits a second, «up to» as the company words it. */
  mbps: number;
  /** Riyals a month, the regular price; for a plan paid ahead, its total spread over its months. */
  price: number;
  tie?: number;
  forNew?: boolean;
  intro?: { price: number; months: number; until: string };
  /** Paid ahead in one sum for a count of months, as its page sells it. */
  upfront?: { months: number; total: number };
  /** What its page says, or leaves unsaid, that he should know before moving. */
  noteAr?: string;
  /** What the plan gives beyond a line of its speed (fibre to each room, an entertainment subscription): he loses it by moving to a plan without. */
  perkAr?: string;
  source: string;
  /** The day this plan's page was read, when it is not NET_READ_ON. */
  readOn?: string;
}
const STC_FIBRE = "https://www.stc.com.sa/ar/personal/homepackages/baity-fiber-packages.html";
const MOBILY_FIBRE = "https://www.mobily.com.sa/web/en/personal/home/fiber-postpaid/fiber-postpaid";
const GO_FIBRE = "https://www.go.com.sa/en/ftth-postpaid-product";
const ZAIN_5G = "https://shop.sa.zain.com/home-plans/5g/postpaid-5g-home-plans";
export const NET_READ_ON = "2026-11-29";
/** The companies whose home internet prices are here, as the page names them. */
export const NET_BRANDS: Record<NetPlan["brand"], string> = { stc: "stc", mobily: "موبايلي", go: "GO", zain: "زين" };
/**
 * 23 Dec 2026 (the owner: «تجيب قاعدة بيانات لانترنت البيت»). His computer's browser was not connected that evening,
 * so the pages were fetched, not opened: a fetch answers with the live page or with a stored copy and says which.
 *
 *  - stc: its site refused the fetch, as it refused the browser that afternoon. Its two plans keep 29 Nov.
 *  - Mobily: the list of its fibre plans, a stored copy of the same day («Prices are VAT inclusive»). The offers of
 *    29 Nov have ended and are gone from here. A search engine's copy of the same page showed the 500 plan at
 *    285.78 under «End of Year Offer»; the copy that was fetched shows 402.5, which is what stands here.
 *  - GO: each plan's own page («15% VAT included», «Contract Commitment 12 Months», free setup and modem; its FAQ:
 *    115 riyals for each month left if he leaves early). The 100 plan came as a copy stored on 6 Dec and the 300
 *    offer as one stored on 22 Dec; 200 and 500 were live. The 300 price is an offer whose page names no end.
 *  - Zain 5G: its list page, live («15% VAT Included» on each plan). Its fibre plans are not here: their page
 *    prints a price with no word on VAT, as on 29 Nov. Its «Black» plan is not here either: its page gives no speed.
 *  - A plan that is paid ahead for the year (GO's) is never «the same» as one billed by the month, and a plan
 *    without what his gives besides the line (`perkAr`) is only «close».
 *  - Not read: Salam (its page is drawn by script, and a fetch sees none of it), stc's 5G, Mobily's 5G.
 */
export const NET_PLANS: NetPlan[] = [
  { id: "stc-fibre-basic", brand: "stc", name: "بيتي فايبر بيسك", tech: "fibre", mbps: 300, price: 287.5, source: STC_FIBRE },
  { id: "stc-fibre-stream", brand: "stc", name: "بيتي فايبر ستريم", tech: "fibre", mbps: 500, price: 402.5, source: STC_FIBRE },
  { id: "mobily-fibre-200", brand: "mobily", name: "فايبر مفوتر 200", tech: "fibre", mbps: 200, price: 230, tie: 12, forNew: true, source: MOBILY_FIBRE, readOn: READ_ON_6 },
  { id: "mobily-fibre-300", brand: "mobily", name: "فايبر مفوتر 300", tech: "fibre", mbps: 300, price: 287.5, tie: 12, source: MOBILY_FIBRE, readOn: READ_ON_6 },
  { id: "mobily-fibre-400", brand: "mobily", name: "فايبر مفوتر 400", tech: "fibre", mbps: 400, price: 345, tie: 12, source: MOBILY_FIBRE, readOn: READ_ON_6 },
  { id: "mobily-fibre-500", brand: "mobily", name: "فايبر مفوتر 500", tech: "fibre", mbps: 500, price: 402.5, tie: 12, source: MOBILY_FIBRE, readOn: READ_ON_6 },
  { id: "mobily-fibre-gamers", brand: "mobily", name: "فايبر قيمرز", tech: "fibre", mbps: 500, price: 402.5, source: MOBILY_FIBRE, readOn: READ_ON_6 },
  { id: "mobily-fibre-1000", brand: "mobily", name: "فايبر مفوتر 1 جيجا", tech: "fibre", mbps: 1000, price: 920, source: MOBILY_FIBRE, readOn: READ_ON_6 },
  { id: "mobily-fttr-400", brand: "mobily", name: "FTTR 400", tech: "fibre", mbps: 400, price: 402.5, perkAr: "ألياف لكل غرفة", source: MOBILY_FIBRE, readOn: READ_ON_6 },
  { id: "mobily-fttr-500", brand: "mobily", name: "FTTR 500", tech: "fibre", mbps: 500, price: 460, perkAr: "ألياف لكل غرفة", source: MOBILY_FIBRE, readOn: READ_ON_6 },
  { id: "mobily-fttr-1000", brand: "mobily", name: "FTTR 1 جيجا", tech: "fibre", mbps: 1000, price: 920, perkAr: "ألياف لكل غرفة", source: MOBILY_FIBRE, readOn: READ_ON_6 },
  { id: "go-fibre-100", brand: "go", name: "فايبر مفوتر 100", tech: "fibre", mbps: 100, price: 189, tie: 12, source: `${GO_FIBRE}/FTTH_POST_100_D_N`, readOn: "2026-12-06" },
  { id: "go-fibre-200", brand: "go", name: "فايبر مفوتر 200", tech: "fibre", mbps: 200, price: 239, tie: 12, source: `${GO_FIBRE}/FTTH_POST_200_D_N`, readOn: READ_ON_6 },
  { id: "go-fibre-300", brand: "go", name: "فايبر مفوتر 300", tech: "fibre", mbps: 300, price: 239, tie: 12, noteAr: "سعر عرض، وصفحته ما تذكر متى ينتهي", source: `${GO_FIBRE}/FTTH_300_OFFER2026Q4`, readOn: "2026-12-22" },
  { id: "go-fibre-500", brand: "go", name: "فايبر مفوتر 500", tech: "fibre", mbps: 500, price: 389, tie: 12, source: `${GO_FIBRE}/FTTH_POST_500_API_D`, readOn: READ_ON_6 },
  { id: "go-fibre-300-year", brand: "go", name: "فايبر مسبق الدفع 300", tech: "fibre", mbps: 300, price: 219.08, upfront: { months: 12, total: 2628.9 }, source: "https://www.go.com.sa/en/ftth-prepaid-plans", readOn: READ_ON_6 },
  { id: "zain-5g-basic", brand: "zain", name: "5G+ Home Basic", tech: "5g", mbps: 100, price: 239, source: ZAIN_5G, readOn: READ_ON_6 },
  { id: "zain-5g-home", brand: "zain", name: "5G+ Home", tech: "5g", mbps: 200, price: 299, perkAr: "اشتراك ترفيه مجاني و YouTube Premium", source: ZAIN_5G, readOn: READ_ON_6 },
  { id: "zain-5g-gaming", brand: "zain", name: "5G+ Home Gaming", tech: "5g", mbps: 300, price: 299, perkAr: "اشتراك ترفيه مجاني", source: ZAIN_5G, readOn: READ_ON_6 },
  { id: "zain-5g-prime", brand: "zain", name: "5G+ Home Prime", tech: "5g", mbps: 300, price: 329, perkAr: "اشتراكين ترفيه مجاناً و YouTube Premium", source: ZAIN_5G, readOn: READ_ON_6 },
];
/** The day a home internet plan's page was read. */
export const readOnOfNet = (p: NetPlan): string => p.readOn ?? NET_READ_ON;
/** The speeds he may say are enough for him: the ones a price was read for. */
export const NET_SPEEDS: number[] = [100, 200, 300, 400, 500, 1000];

/**
 * The fibre plans the talk with his own company is built on (lib/negotiate.ts, talkOf): stc's and Mobily's as their
 * pages stood on 29 Nov 2026, with the new subscriber's prices those pages gave until 11 Dec. The talk is not on the
 * site since it was cut to two sections (23 Dec 2026), so it keeps the reading it was written and tested on; when
 * it returns it moves to NET_PLANS. The page's own suggestions never read this list: they are netMatches, below.
 */
const MOBILY_FIBRE_PLAN = "https://mobily.com.sa/web/en/personal/home/fiber-postpaid";
const NET_TALK_PLANS: NetPlan[] = [
  { id: "stc-fibre-basic", brand: "stc", name: "بيتي فايبر بيسك", tech: "fibre", mbps: 300, price: 287.5, source: STC_FIBRE },
  { id: "stc-fibre-stream", brand: "stc", name: "بيتي فايبر ستريم", tech: "fibre", mbps: 500, price: 402.5, source: STC_FIBRE },
  { id: "mobily-fibre-200", brand: "mobily", name: "فايبر مفوتر 200", tech: "fibre", mbps: 200, price: 230, tie: 12, forNew: true, source: `${MOBILY_FIBRE_PLAN}/fiber-postpaid-200` },
  { id: "mobily-fibre-300", brand: "mobily", name: "فايبر مفوتر 300", tech: "fibre", mbps: 300, price: 287.5, tie: 12, intro: { price: 172.5, months: 3, until: "2026-12-11" }, source: "https://www.mobily.com.sa/web/en/personal/home/fiber-postpaid/fiber-postpaid-300" },
  { id: "mobily-fibre-400", brand: "mobily", name: "فايبر مفوتر 400", tech: "fibre", mbps: 400, price: 345, tie: 12, intro: { price: 207, months: 3, until: "2026-12-11" }, source: `${MOBILY_FIBRE_PLAN}/fiber-postpaid-400` },
  { id: "mobily-fibre-500", brand: "mobily", name: "فايبر مفوتر 500", tech: "fibre", mbps: 500, price: 402.5, tie: 12, intro: { price: 241.5, months: 3, until: "2026-12-11" }, source: `${MOBILY_FIBRE_PLAN}/fiber-postpaid-500` },
];
/** Published fibre plans that give at least a speed for less than he pays a month, the cheapest first; one per company. */
export function netPlansFor(needMbps: number, under: number, notNewAt: string | null = null, limit = 2): NetPlan[] {
  const seen = new Set<string>();
  return NET_TALK_PLANS.filter((p) => p.mbps >= needMbps && p.price < under - 0.5 && !(p.forNew && p.brand === notNewAt))
    .sort((a, b) => a.price - b.price || b.mbps - a.mbps)
    .filter((p) => (seen.has(p.brand) ? false : (seen.add(p.brand), true)))
    .slice(0, limit);
}
/** The price a company gave a new subscriber for his first months at a speed, while its page's offer still ran. */
export function netIntroFor(needMbps: number, today: string): NetPlan | null {
  return NET_TALK_PLANS.filter((p) => p.intro && p.intro.until >= today && p.mbps >= needMbps).sort((a, b) => a.mbps - b.mbps)[0] ?? null;
}

/**
 * A cheaper home internet plan weighed against his own, in the three levels a phone plan is weighed in (planMatch):
 * «same» is his speed or more over the same kind of line; «near» is within a tenth of his speed, or fibre in place
 * of his 5G (it needs fibre at his address); «close» is a lower speed, down to half his, offered only for a big
 * difference in price. A 5G plan is never offered in place of fibre: the air is not a wire.
 */
export interface NetMatch {
  plan: NetPlan;
  tier: PlanTier;
  differsAr: string[];
  yearly: number;
}
export function netMatches(his: NetPlan, wantMbps?: number, limit = 3): NetMatch[] {
  const year = his.price * 12;
  const wants = wantMbps ?? his.mbps;
  const all: NetMatch[] = [];
  for (const plan of NET_PLANS) {
    if (plan.id === his.id || (plan.forNew && plan.brand === his.brand)) continue;
    if (his.tech === "fibre" && plan.tech === "5g") continue;
    const share = plan.mbps / wants;
    if (share < 0.5) continue;
    let tier: PlanTier = share >= 1 ? "same" : share >= 0.9 ? "near" : "close";
    const differsAr: string[] = [];
    if (share < 1) differsAr.push(`السرعة ${plan.mbps} ميجا بدل ${wants}، لو تكفي بيتك`);
    if (his.tech === "5g" && plan.tech === "fibre") {
      tier = worse(tier, "near");
      differsAr.push("ألياف بدل 5G، وتحتاج تغطية ألياف في عنوانك");
    }
    if (plan.upfront && !his.upfront) {
      tier = worse(tier, "near");
      differsAr.push(`تندفع مقدّم ${money(plan.upfront.total)} ر.س عن ${plan.upfront.months} شهر، مو بالشهر`);
    }
    if (his.perkAr && his.perkAr !== plan.perkAr) {
      tier = worse(tier, "close");
      differsAr.push(`باقتك معها ${his.perkAr}`);
    }
    const yearly = Math.round((his.price - plan.price) * 12 * 100) / 100;
    if (yearly < (tier === "close" ? bigSaving(year) : plan.brand === his.brand ? 12 : LIKE_MIN_YEARLY)) continue;
    all.push({ plan, tier, differsAr, yearly });
  }
  return onePerCompany(all, his.brand, limit, () => 0);
}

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
  /**
   * Its prices are a store's own (the App Store's list for Saudi Arabia), and what the company itself asks on its
   * own site was not read. So nothing is said of his price being the least: paid elsewhere it may cost another amount.
   */
  storePrice?: boolean;
}

export const SERVICES: Service[] = [
  // ---- المشاهدة ----
  {
    id: "netflix",
    kind: "video",
    nameAr: "Netflix",
    logo: "/brands/netflix.png",
    source: "https://help.netflix.com/en/node/24926/sa",
    readOn: READ_ON_4,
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
    readOn: READ_ON_4,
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
    readOn: READ_ON_4,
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
    readOn: READ_ON_4,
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
    readOn: READ_ON_4,
    start: "individual",
    plans: [
      { id: "lite", name: "Lite", price: 16.99 },
      { id: "student", name: "طلاب", price: 18.99 },
      { id: "individual", name: "فردي", price: 29.99, down: { to: "lite", lossAr: "الموسيقى وفيديوهات Shorts تبقى بإعلانات" } },
      { id: "family", name: "عائلي", price: 57.99 },
    ],
  },
  // Thmanyah, the Saudi league's broadcaster: «وفّر شهرين» on the yearly price. A free tier with adverts exists.
  // 29 Nov 2026: the monthly prices were read again and are the same; the yearly ones did not show on the page that
  // day, so the company keeps the day they were read.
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
    readOn: READ_ON_4,
    plans: [
      { id: "fan", name: "Fan", price: 19.99, yearly: 178.99 },
      { id: "mega", name: "Mega Fan", price: 23.99, yearly: 209.99, down: { to: "fan", lossAr: "جهاز واحد بدل 4، وبدون مكتبة الألعاب" } },
    ],
    offer: { ar: "Fan بـ9.99 ريال بالشهر لمدة 6 أشهر بدل 19.99، وMega Fan بـ11.99 بدل 23.99.", forNew: true },
  },
  // ---- الموسيقى ----
  // Spotify's Saudi page: the yearly price is one year paid ahead, with no automatic renewal.
  {
    id: "spotify",
    kind: "music",
    nameAr: "Spotify",
    logo: null,
    source: "https://www.spotify.com/sa-ar/premium/",
    readOn: READ_ON_4,
    start: "standard",
    plans: [
      { id: "student", name: "طلاب", price: 12.99 },
      { id: "standard", name: "Standard", price: 23.99, yearly: 239 },
      { id: "platinum", name: "Platinum · 3 حسابات", price: 59.99 },
    ],
    offer: { ar: "Standard بدون مقابل أول 3 شهور، وبعدها 23.99 ريال بالشهر، لمن ما جرّب Premium قبل.", forNew: true },
  },
  {
    id: "apple-music",
    kind: "music",
    nameAr: "Apple Music",
    logo: null,
    source: "https://www.apple.com/sa/apple-music/",
    readOn: READ_ON_4,
    start: "individual",
    plans: [
      { id: "student", name: "طلاب", price: 12.99 },
      { id: "individual", name: "فردي", price: 23.99 },
      { id: "family", name: "عائلي", price: 39.99 },
    ],
  },
  // Anghami Plus: its yearly price (239.99) saves nothing on twelve months, so none is given as the plan's own. On
  // 29 Nov 2026 the page strikes it through for 199.99, with no end date: that is its offer, below.
  {
    id: "anghami",
    kind: "music",
    nameAr: "أنغامي بلس",
    tile: "أنغامي",
    logo: null,
    source: "https://www.anghami.com/plus",
    readOn: READ_ON_4,
    plans: [
      { id: "individual", name: "فردي", price: 19.99 },
      { id: "family", name: "عائلي · 6 حسابات", price: 29.99 },
    ],
    offer: { ar: "الخطة السنوية للفردي بـ199.99 ريال بدل 239.99، و6 شهور بـ99.99 بدل 119.99." },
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
    readOn: READ_ON_4,
    plans: [
      { id: "50gb", name: "50 جيجا", price: 3.99 },
      { id: "200gb", name: "200 جيجا", price: 12.99 },
      { id: "2tb", name: "2 تيرا", price: 44.99 },
      { id: "6tb", name: "6 تيرا", price: 129.99 },
      { id: "12tb", name: "12 تيرا", price: 269.99 },
    ],
  },
  // 29 Nov 2026: the page lists three plans. «AI Plus · 400 جيجا» (18.99), read on 21 Nov, is no longer on it.
  {
    id: "google-one",
    kind: "cloud",
    nameAr: "Google One",
    logo: null,
    source: "https://one.google.com/about/plans",
    readOn: READ_ON_4,
    plans: [
      { id: "basic", name: "100 جيجا", price: 6.99, yearly: 69.99 },
      { id: "ai2tb", name: "AI Plus · 2 تيرا", price: 34.99, yearly: 349.99 },
      { id: "ai5tb", name: "AI Pro · 5 تيرا", price: 85.99, yearly: 859.99 },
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
    readOn: READ_ON_4,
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
    readOn: READ_ON_4,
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
    readOn: READ_ON_4,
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
    readOn: READ_ON_4,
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
    readOn: READ_ON_4,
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
    readOn: READ_ON_4,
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
    offer: { ar: "«كل التطبيقات · Pro» بـ125.66 ريال بالشهر للسنة الأولى، بدل 293.25.", until: "2026-12-06" },
  },
  {
    id: "canva",
    kind: "apps",
    nameAr: "Canva",
    logo: null,
    source: "https://www.canva.com/ar/pricing/?countryCode=sa",
    readOn: READ_ON_4,
    plans: [
      { id: "pro", name: "Pro", price: 50 },
      { id: "business", name: "الأعمال · للشخص", price: 70 },
    ],
    offer: { ar: "خصم 50% على أول 3 أشهر من Pro أو الأعمال عند الاشتراك الشهري.", until: "2026-12-04" },
  },
  {
    // 30 Nov 2026 (the owner: «ضيف اشتراك شات جي بي تي»). The prices are the App Store's own for Saudi Arabia: what
    // each plan costs a month when it is paid through Apple, as its page lists them under «In-App Purchases»
    // (Go 35.00, Plus 89.99). OpenAI's own page prices by the country it is opened from, and could not be read from
    // here, so what the same plans cost on the web is not said. The page lists dearer plans too (Pro 100 at 429.99,
    // Pro 200 at 899.99, Pro 500 at 2,149.99), and a second «ChatGPT Plus» at 899.99 that it does not explain: none
    // of those is kept.
    id: "chatgpt",
    kind: "apps",
    nameAr: "ChatGPT",
    logo: null,
    source: "https://apps.apple.com/sa/app/chatgpt/id6448311069",
    readOn: READ_ON_5,
    plans: [
      { id: "go", name: "Go", price: 35 },
      { id: "plus", name: "Plus", price: 89.99 },
    ],
    start: "plus",
    storePrice: true,
  },
];

export const servicesOf = (kind: SubKind): Service[] => SERVICES.filter((s) => s.kind === kind);
/** A company whose prices here are a store's own, not its own site's (Service.storePrice). */
export const storePriced = (serviceId: string): boolean => SERVICES.some((s) => s.id === serviceId && s.storePrice === true);

/**
 * An offer still worth showing: one whose last day has not passed; one the company gives no last day for only while
 * its reading is fresh (OFFER_FRESH_DAYS, as for the gyms' offers), so an offer nobody read again does not linger.
 */
export const offerLive = (s: Service, today: string): boolean => !!s.offer && (s.offer.until ? s.offer.until >= today : offerFresh(s.readOn ?? READ_ON, today));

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
      tips.push({ service: s.id, titleAr: `${s.nameAr}: يغنيك عنه YouTube Music`, lineAr: `اشتراكك في YouTube Premium يشمل YouTube Music. لو يكفيك، تستغني عن ${s.nameAr}.`, yearly: now.price * 12, source: youtube.source });
      continue;
    }
    const savesYearly = now.yearly != null ? now.price * 12 - now.yearly : 0;
    const swap = now.swap ? s.plans.find((p) => p.id === now.swap!.to) : undefined;
    const down = now.down ? s.plans.find((p) => p.id === now.down!.to) : undefined;
    if (now.yearly != null && savesYearly >= 1) tips.push({ service: s.id, titleAr: `ادفع ${s.nameAr} سنوي`, lineAr: `${money(now.yearly)} ر.س بالسنة بدل ${money(now.price * 12)} ر.س على الشهري.`, yearly: savesYearly, source: s.source });
    else if (swap && swap.price < now.price) tips.push({ service: s.id, titleAr: `${s.nameAr}: بدّل إلى ${swap.name}`, lineAr: `${money(swap.price)} ر.س بالشهر بدل ${money(now.price)} ر.س. ${now.swap!.noteAr}.`, yearly: (now.price - swap.price) * 12, source: s.source });
    else if (down) tips.push({ service: s.id, titleAr: `${s.nameAr}: انزل إلى ${down.name}`, lineAr: `${money(down.price)} ر.س بالشهر بدل ${money(now.price)} ر.س. ${now.down!.lossAr}.`, yearly: (now.price - down.price) * 12, source: s.source });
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
 * The same day at 11:58 he narrowed it: «only show alternative cheaper options, like for [domestic help] or gym, yes
 * put the gym». So a bill that has other sellers with a published price (the gym, cleaning help) opens on those
 * sellers and nothing else (ALTS, below); a bill with one seller only (electricity, water) or none to compare (rent)
 * keeps its ways from the official pages.
 *
 * Left out on purpose: home internet (it returns as a comparison once the operators' prices are read), insurance
 * (comparing it needs a licence; the section is closed on Nasser's word), and loans (the same).
 */
export const READ_ON_3 = "2026-11-22";

/** A bill whose other sellers publish their prices. */
export type AltBill = "gym" | "help";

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
  /** Other sellers with published prices: the bill opens on them (ALTS), and carries no ways of its own. */
  alts?: AltBill;
  /**
   * Followed, and nothing more (the owner, 29 Nov 2026: «شل الأشياء اللي ما تتنقص مثل فاتورة الكهرب والموية والإيجار»):
   * «التزاماتي» keeps its amount and its date and offers nothing for it, the way it does for insurance and instalments.
   * Its `fixes` stay as they were read from the official pages; that page no longer shows them.
   */
  followOnly?: boolean;
}

const SE = "https://www.se.com.sa/ar-SA/Ourservices/ColumnC/Bills-and-Consumption/ConsumptionTariffs";
const NWC = "https://www.nwc.com.sa/AR/HousingSector/Pages";
const EJAR_RULES = { nameAr: "أحكام إيجار، أكتوبر 2025 (أرقام)", url: "https://www.argaam.com/ar/article/articledetail/id/1853843" };

export const BILL_TYPES: BillType[] = [
  // The two with other sellers come first: they are what he asked the page to show.
  { id: "help", nameAr: "العمالة المنزلية", per: "month", fixes: [], alts: "help" },
  { id: "gym", nameAr: "النادي", per: "month", fixes: [], alts: "gym" },
  {
    id: "power",
    nameAr: "الكهرباء",
    per: "month",
    followOnly: true,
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
    followOnly: true,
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
    id: "rent",
    nameAr: "الإيجار",
    per: "year",
    followOnly: true,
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
        // 29 Nov 2026: it carried a message to negotiate the rent with. The owner: a rent is not negotiated; the message is gone.
        id: "index",
        titleAr: "مؤشر الإيجار في مدينتك",
        lineAr: "منصة المؤشرات العقارية الرسمية تعرض مؤشرات أسعار الإيجار في مدينتك، من بيانات شبكة إيجار.",
        source: { nameAr: "الهيئة العامة للعقار: المؤشرات العقارية", url: "https://rei.rega.gov.sa/ar" },
        link: { labelAr: "منصة المؤشرات العقارية", url: "https://rei.rega.gov.sa/ar" },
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

/**
 * «بدائل أرخص»: the other sellers of a bill, each with the prices on its own page (read in Riyadh on READ_ON_3).
 *
 * Gyms: a chain's price differs from branch to branch, so each plan names the branch it was read at, and the page
 * says the prices are Riyadh's. Fitness Time and Body Masters show their prices inside their join pages, after a
 * city and a branch are picked; Fitness Time's are «الاجمالي مع الضريبة» with no joining fee. PureGym words its
 * prices «from» and adds a joining fee it does not state.
 *
 * Domestic help: the companies that hire out a live-in worker by the month (Raha, Maharah, Abdal) publish no price
 * on an open page: it sits behind a phone-number sign-in or a sales call, and Musaned's office pages show ratings
 * only. So none of them is here. What is published is cleaning by the visit, and the page offers that, named for
 * what it is: visits, not a live-in worker.
 *
 * An offer price is what the page charged on the read date under an offer of its own with no end date shown. It
 * counts as today's price only for OFFER_FRESH_DAYS after the reading; after that the plan falls back to its
 * regular price by itself, so a seasonal offer never lingers here.
 */
export interface AltPlan {
  id: string;
  nameAr: string;
  /** What it gives, in a few words; how it is paid is worded by the page from `per`. */
  lineAr?: string;
  price: number;
  /** What the price buys: a month, a year paid at once, or one visit. */
  per: "month" | "year" | "visit";
  /** The company words the price «from». */
  from?: boolean;
  offer?: { price: number; ar: string };
}
export interface Alt extends Brand {
  bill: AltBill;
  /** The words that find its branches on Google Maps (mapsSearch). */
  mapsQuery?: string;
  /** The branches the prices were read at, when they differ by branch. */
  whereAr?: string;
  plans: AltPlan[];
}

export const ALTS: Alt[] = [
  {
    id: "fitness-time",
    nameAr: "وقت اللياقة",
    logo: null,
    bill: "gym",
    mapsQuery: "وقت اللياقة Fitness Time",
    readOn: READ_ON_3,
    source: "https://join.fitnesstime.com.sa/ar-sa",
    whereAr: "قرطبة اكسبرس، الخليج برو، حطين فتنس",
    plans: [
      { id: "ft-express-12", nameAr: "قرطبة اكسبرس · سنة", price: 1899, per: "year", offer: { price: 1234.34, ar: "عرض فت فرايدي" } },
      { id: "ft-express-1", nameAr: "قرطبة اكسبرس · شهر", lineAr: "شهر واحد، بدون التزام", price: 319, per: "month" },
      { id: "ft-pro-12", nameAr: "الخليج برو · سنة", price: 4639, per: "year", offer: { price: 2551.45, ar: "عرض فت فرايدي" } },
      { id: "ft-pro-1", nameAr: "الخليج برو · شهر", lineAr: "شهر واحد، بدون التزام", price: 689, per: "month" },
      { id: "ft-fitness-12", nameAr: "حطين فتنس · سنة", price: 6029, per: "year", offer: { price: 3315.96, ar: "عرض فت فرايدي" } },
      { id: "ft-fitness-1", nameAr: "حطين فتنس · شهر", lineAr: "شهر واحد، بدون التزام", price: 919, per: "month" },
    ],
  },
  {
    id: "gymnation",
    nameAr: "GymNation",
    tile: "Gym Nation",
    logo: null,
    bill: "gym",
    mapsQuery: "GymNation",
    readOn: READ_ON_4,
    source: "https://gymnation.com/en-sa/gymsnearme/qurtubah-mens/",
    whereAr: "فرع قرطبة، رجال وسيدات",
    plans: [
      { id: "gn-core", nameAr: "Core", lineAr: "نادٍ واحد، دفع شهري", price: 229, per: "month" },
      { id: "gn-plus", nameAr: "Plus", lineAr: "كل الفروع، دفع شهري", price: 250, per: "month" },
      { id: "gn-signature", nameAr: "Signature", lineAr: "كل الفروع وكل الحصص", price: 399, per: "month" },
    ],
  },
  {
    id: "puregym",
    nameAr: "PureGym",
    tile: "Pure Gym",
    logo: null,
    bill: "gym",
    mapsQuery: "PureGym",
    // 23 Dec 2026: its membership page fetched again: the monthly «from» prices stand, and it prints the fixed
    // twelve months «From 1,824» (Core) and «From 2,299» (Plus), each «+ joining fee» with no amount.
    readOn: READ_ON_6,
    source: "https://ksa.puregymarabia.com/en-gb/membership-options",
    plans: [
      { id: "pg-core", nameAr: "Core", lineAr: "بدون التزام، ومعه رسوم انضمام", price: 242, per: "month", from: true },
      { id: "pg-plus", nameAr: "Plus", lineAr: "كل الفروع، ومعه رسوم انضمام", price: 305, per: "month", from: true },
      { id: "pg-core-12", nameAr: "Core · سنة", lineAr: "نادٍ واحد، ومعه رسوم انضمام", price: 1824, per: "year", from: true },
      { id: "pg-plus-12", nameAr: "Plus · سنة", lineAr: "كل الفروع، ومعه رسوم انضمام", price: 2299, per: "year", from: true },
    ],
  },
  {
    id: "body-masters",
    nameAr: "بودي ماسترز",
    logo: null,
    bill: "gym",
    mapsQuery: "بودي ماسترز Body Masters",
    readOn: READ_ON_3,
    source: "https://www.bodymasters.com.sa/ar/membership-application",
    whereAr: "نادي الصحافة",
    plans: [{ id: "bm-premium-12", nameAr: "بريميوم · سنة", price: 6380, per: "year", offer: { price: 2871, ar: "عرض «هنا تبدأ قوتك»" } }],
  },
  {
    id: "justlife",
    nameAr: "Justlife",
    tile: "Just life",
    logo: null,
    bill: "help",
    readOn: READ_ON_3,
    source: "https://www.justlife.com/en-SA/home-cleaning/checkout/details?step=1",
    plans: [{ id: "jl-4h", nameAr: "تنظيف 4 ساعات", lineAr: "بدون مواد التنظيف", price: 140, per: "visit" }],
  },
  {
    id: "yammak",
    nameAr: "Yammak",
    logo: null,
    bill: "help",
    // 23 Dec 2026: its Riyadh page, fetched (a copy stored the same day): two hours with one cleaner 99, four hours
    // 147 (159 on 29 Nov). The Riyadh page prints the prices bare; the same operator's Arabic pages for Buraydah and
    // Tabuk print the same list worded «شامل الضريبة» (the 99 being 74 for the cleaning and 25 for the equipment),
    // so the prices are counted as including VAT. It no longer says whether materials come with the visit, so the
    // line no longer says it.
    readOn: READ_ON_6,
    source: "https://www.yammak.com/riyadh",
    plans: [
      { id: "ym-2h", nameAr: "تنظيف ساعتين", lineAr: "عاملة واحدة", price: 99, per: "visit" },
      { id: "ym-4h", nameAr: "تنظيف 4 ساعات", lineAr: "عاملة واحدة", price: 147, per: "visit" },
    ],
  },
];
export const altsOf = (bill: AltBill): Alt[] => ALTS.filter((a) => a.bill === bill);

/**
 * A Google Maps search for a place by its name (23 Dec 2026, the owner: «النوادي و تربطها بقوقل ماب للمستخدم و يشوف
 * وش اقرب واحد»). Maps itself centres the search on where he is and lists the nearest branches first; nothing of
 * his place passes through us, and no key is needed. The address is Google's own documented form for a search.
 */
export const mapsSearch = (query: string): string => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
/**
 * What the ministry lets an office ask, at most, to recruit a domestic worker from each country (23 Dec 2026, the
 * owner: «باقي العاملة المنزلية»). Each is from an official page: the ministry's own news, and the Saudi Press
 * Agency's item of the same day that prints the six figures the ministry's Arabic page names without printing
 * (fetched, it printed five; Ethiopia's came from the same item as a search copy holds it and from the ministry's
 * English news page).
 * `vat` is what the page says of that figure; null where it says nothing. These are one-time costs, not a monthly
 * price, so they are shown as they are and never weighed against what he pays a month.
 */
export interface RecruitCap { countryAr: string; cap: number; vat: "excluded" | "included" | null; announced: string; source: string }
const CAPS_SPA = "https://www.spa.gov.sa/N2029353";
const CAPS_HRSD = "https://www.hrsd.gov.sa/media-center/news/150120241";
export const RECRUIT_CAPS: RecruitCap[] = [
  { countryAr: "الفلبين", cap: 14700, vat: null, announced: "2024-01-15", source: CAPS_SPA },
  { countryAr: "سريلانكا", cap: 13800, vat: null, announced: "2024-01-15", source: CAPS_SPA },
  { countryAr: "بنغلاديش", cap: 11750, vat: null, announced: "2024-01-15", source: CAPS_SPA },
  { countryAr: "تايلاند", cap: 10000, vat: "excluded", announced: "2024-01-15", source: CAPS_HRSD },
  { countryAr: "كينيا", cap: 9000, vat: null, announced: "2024-01-15", source: CAPS_SPA },
  { countryAr: "أوغندا", cap: 8300, vat: null, announced: "2024-01-15", source: CAPS_SPA },
  { countryAr: "سيراليون", cap: 7500, vat: "excluded", announced: "2024-01-15", source: CAPS_HRSD },
  { countryAr: "بوروندي", cap: 7500, vat: "excluded", announced: "2024-01-15", source: CAPS_HRSD },
  { countryAr: "إثيوبيا", cap: 5900, vat: null, announced: "2024-01-15", source: CAPS_SPA },
  { countryAr: "تنزانيا", cap: 5700, vat: "included", announced: "2024-10-20", source: "https://www.hrsd.gov.sa/media-center/news/171020241" },
];

/**
 * Ways to pay less for help at home, beside cleaning by the visit that the suggestions carry. Each is from the
 * page of the body or the company that states it. What is not here, because no open page states it: what a company
 * asks a month for a live-in worker (Raha, Maharah and the others show it after a sign-in by phone number).
 */
export const HELP_TIPS: { titleAr: string; bodyAr: string; sources: { url: string; labelAr: string }[]; readOn: string }[] = [
  {
    titleAr: "موادك من عندك أرخص",
    bodyAr: "Justlife تحسب مواد التنظيف 10 ريال زيادة لكل ساعة ولكل عاملة، وأقل زيارة عندها 4 ساعات. لو موادك عندك، وفّرت 40 ريال في الزيارة.",
    sources: [{ url: "https://justlife.com/en-SA/faq", labelAr: "Justlife: الأسئلة الشائعة" }],
    readOn: READ_ON_6,
  },
  {
    titleAr: "لا تلغي الزيارة في آخر لحظة",
    bodyAr: "عند Justlife الإلغاء قبل الموعد بست ساعات أو أكثر بدون رسوم. من ساعتين إلى ست ساعات ينحسب عليك نصف الزيارة، وأقل من ساعتين تنحسب كاملة.",
    sources: [{ url: "https://justlife.com/en-SA/faq", labelAr: "Justlife: الأسئلة الشائعة" }],
    readOn: READ_ON_6,
  },
  {
    titleAr: "للاستقدام حد أعلى رسمي لكل دولة",
    bodyAr: `وزارة الموارد البشرية تلزم مكاتب الاستقدام بحد أعلى للتكلفة وتتابعه عبر «مساند». حسب إعلاناتها: ${RECRUIT_CAPS.map((row) => `${row.countryAr} ${row.cap.toLocaleString("en-US")}`).join("، ")} ريال. هذي تكلفة مرة وحدة، غير الراتب. اسأل المكتب هل سعره شامل الضريبة، وتأكد من الحد الحالي في «مساند» قبل ما تدفع.`,
    sources: [
      { url: CAPS_HRSD, labelAr: "وزارة الموارد البشرية، 15 يناير 2024" },
      { url: CAPS_SPA, labelAr: "وكالة الأنباء السعودية، 15 يناير 2024" },
      { url: "https://www.hrsd.gov.sa/media-center/news/171020241", labelAr: "وزارة الموارد البشرية: تنزانيا، أكتوبر 2024" },
    ],
    readOn: READ_ON_6,
  },
];

/** Every gym near him, whatever its name. */
export const GYMS_NEARBY = mapsSearch("نادي رياضي");

/**
 * Ways to pay less for what he watches and listens to (23 Dec 2026, the owner: «المشاهده… و الموسيقى نفسها»), beside
 * the yearly price, the plan under his and the bundle that the suggestions already carry. Each is from the page of
 * the company that sells it. Left out on purpose: the stores that sell a shared account or a place in one for a few
 * riyals. They are not the service's sellers, the service's own terms close such accounts, and the buyer has no one
 * to ask his money back from.
 */
export const STREAM_TIPS: { kinds: ("video" | "music")[]; titleAr: string; bodyAr: string; sources: { url: string; labelAr: string }[]; readOn: string }[] = [
  {
    kinds: ["video", "music"],
    titleAr: "إنترنت بيتك ممكن يعطيك الاشتراك",
    bodyAr: "باقة زين «فايبر هوم» معها اشتراك مجاني تختاره من شاهد VIP و OSN+ و StarzPlay و أنغامي و Disney+ و Amazon Prime، ومعه YouTube Premium، لمدة 18 شهر من الاشتراك. لو إنترنت بيتك من زين، لا تدفع الاشتراك مرتين.",
    sources: [{ url: "https://shop.sa.zain.com/product/fiber-home", labelAr: "زين: فايبر هوم" }],
    readOn: READ_ON_6,
  },
  {
    kinds: ["video"],
    titleAr: "ثلاث خدمات في باقة وحدة",
    bodyAr: BUNDLE.textAr,
    sources: [{ url: BUNDLE.source, labelAr: "شاهد" }],
    readOn: READ_ON_4,
  },
  {
    kinds: ["music"],
    titleAr: "العائلي أرخص لو أنتم أكثر من واحد",
    bodyAr: "أنغامي بلس العائلي 29.99 ر.س لستة حسابات، والفردي 19.99. اثنين من نفس البيت يدفعون أقل على العائلي.",
    sources: [{ url: "https://www.anghami.com/plus", labelAr: "أنغامي" }],
    readOn: READ_ON_4,
  },
];

/** How long after its reading an offer price is still shown as today's. */
export const OFFER_FRESH_DAYS = 14;
export const offerFresh = (readOn: string, today: string): boolean => {
  const since = daysUntil(today, readOn);
  return since >= 0 && since <= OFFER_FRESH_DAYS;
};

/** How many visits a week he may pick for cleaning help. */
export const VISITS = [1, 2, 3] as const;

export interface AltRow {
  alt: Alt;
  plan: AltPlan;
  /** The price that counts today: the offer's while its reading is fresh, the regular one after. */
  price: number;
  onOffer: boolean;
  /** What it comes to in a year. */
  yearly: number;
  /** What he would keep in a year against what he typed; null when he typed nothing. */
  saves: number | null;
}

/**
 * The other sellers of a bill, cheapest in a year first. Once he types what he pays a month, only the ones that
 * cost less stay, each with what he would keep. A visit is counted `visitsPerWeek` times a week, 52 weeks.
 */
export function altRows(bill: AltBill, hisMonthly: number, today: string, visitsPerWeek = 2): AltRow[] {
  const his = hisMonthly > 0 ? hisMonthly * 12 : null;
  return altsOf(bill)
    .flatMap((alt) =>
      alt.plans.map((plan): AltRow => {
        const onOffer = !!plan.offer && offerFresh(alt.readOn ?? READ_ON_3, today);
        const price = onOffer ? plan.offer!.price : plan.price;
        const yearly = plan.per === "month" ? price * 12 : plan.per === "year" ? price : price * visitsPerWeek * 52;
        return { alt, plan, price, onOffer, yearly, saves: his == null ? null : his - yearly };
      }),
    )
    .filter((r) => r.saves == null || r.saves >= 1)
    .sort((a, b) => a.yearly - b.yearly);
}

/**
 * A bank offer at a gym, by the shop's own name. Only the two kinds of offer a gym is filed under, so a «نادي» that
 * is a riding club or a kids' club («fun») is not taken for one.
 */
export const isGymOffer = (o: { merchantAr: string; category: string }): boolean =>
  (o.category === "health" || o.category === "life") && /جيم|gym|فتنس|fitness|لياقة|f45|كروس ?فت|crossfit|^نادي\s/i.test(o.merchantAr.trim());

/** Riyals with halalas only when there are any: 115, 113.85. */
export const money = (n: number): string => (Math.abs(n - Math.round(n)) < 0.005 ? Math.round(n).toLocaleString("en-US") : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

/**
 * A saving as the pages print it: whole riyals, and never rounded up (it is said as «لغاية»). One rule for the sheet of
 * his statement, for «التزاماتي» and for the total on «بطاقاتي» (30 Nov 2026): a bill with halalas in it read a riyal
 * apart between the sheet, which cut it, and «التزاماتي», which rounded it. To the halala first, so a sum that is a
 * whole number does not lose a riyal to the way a computer keeps fractions.
 */
export const wholeRiyals = (n: number): number => Math.floor(Math.round(n * 100) / 100);

export const brandOf = (id: string): Brand | undefined => MOBILE_BRANDS.find((b) => b.id === id) ?? SERVICES.find((s) => s.id === id) ?? ALTS.find((a) => a.id === id);
