/**
 * «ريال بلس» — what a balance of AlFursan miles buys on Saudia's own flights.
 *
 * AlFursan prices award seats by zone, one way, at two levels: «Reward» (the cheaper one, few seats) and
 * «Reward+» (exactly double, more seats). Figures are the published chart as copied by 10xtravel.com
 * (article last modified 10 Oct 2025) and cardcurator.ai (Saudia-hosted table reviewed 28 Jul 2026, which
 * lists the Reward+ column); the two agree on every economy and business figure below. Saudia's own page
 * could not be read from here, so every answer tells the visitor to confirm in the Saudia app. Taxes and
 * fees on award tickets are paid in cash on top.
 */

export interface AwardZone {
  key: string;
  /** How the zone is named to the visitor. */
  nameAr: string;
  /** Whole words (normalised spelling) that point at this zone. */
  places: string[];
  /** One way, in miles, at the cheaper «Reward» level. «Reward+» is double. */
  economy: number;
  business: number;
}

const w = (s: string) => s.split(" ");

/** Nearest zone first. */
export const ALFURSAN_ZONES: AwardZone[] = [
  { key: "domestic", nameAr: "داخل السعودية", places: w("داخلي داخليه جده ابها المدينه الدمام تبوك جازان الطايف العلا نيوم"), economy: 4_500, business: 15_000 },
  { key: "gulf", nameAr: "الخليج", places: w("الخليج دبي ابوظبي الامارات البحرين الكويت قطر الدوحه مسقط"), economy: 5_000, business: 24_000 },
  { key: "middle-east", nameAr: "مصر والأردن ولبنان", places: w("مصر القاهره شرم الاردن لبنان بيروت العراق"), economy: 6_500, business: 28_000 },
  { key: "turkey", nameAr: "تركيا", places: w("تركيا اسطنبول طرابزون انطاليا"), economy: 11_500, business: 37_000 },
  {
    key: "europe",
    nameAr: "أوروبا",
    places: w("اوروبا لندن بريطانيا باريس فرنسا المانيا ايطاليا روما ميلان اسبانيا مدريد برشلونه سويسرا جنيف النمسا فيينا هولندا امستردام"),
    economy: 12_000,
    business: 44_000,
  },
  { key: "far-east", nameAr: "الشرق الأقصى", places: w("ماليزيا كوالالمبور سنغافوره اندونيسيا جاكرتا بالي تايلند بانكوك الصين الفلبين مانيلا"), economy: 18_000, business: 64_000 },
  { key: "north-america", nameAr: "أمريكا", places: w("امريكا نيويورك واشنطن"), economy: 22_000, business: 65_000 },
];

export const ALFURSAN_SOURCES = [
  { titleAr: "جدول أميال الفرسان كما نشره 10xtravel (آخر تعديل 10 أكتوبر 2025)", url: "https://10xtravel.com/saudia-alfursan-miles-award-charts/" },
  { titleAr: "جدول الفرسان في cardcurator (روجع 28 يوليو 2026)", url: "https://cardcurator.ai/award-charts/saudia-alfursan" },
];

/** The zone a question names, from its words. */
export function alfursanZone(words: Set<string>): AwardZone | null {
  return ALFURSAN_ZONES.find((z) => z.places.some((p) => words.has(p))) ?? null;
}

export interface AwardOption {
  zone: AwardZone;
  /** Economy return trips the balance covers at the «Reward» level. */
  economyReturns: number;
  /** Business one-way seats the balance covers at the «Reward» level. */
  businessOneWays: number;
}

/** What `miles` covers in each zone; zones the balance cannot reach even one way in economy are left out. */
export function alfursanOptions(miles: number): AwardOption[] {
  return ALFURSAN_ZONES.filter((z) => miles >= z.economy).map((zone) => ({
    zone,
    economyReturns: Math.floor(miles / (zone.economy * 2)),
    businessOneWays: Math.floor(miles / zone.business),
  }));
}
