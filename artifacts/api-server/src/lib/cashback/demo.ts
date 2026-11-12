import type { Shop, ShopType } from "./types";

/**
 * Example shops, shown only while no real partner is active, and always marked `demo` so the page labels them
 * «أمثلة تجريبية». The names are invented; none is a real business or a real offer. Bills against them are
 * practice bills: they move the levels so the system can be tried, and are never owed to anyone.
 */
const D = (n: number, nameAr: string, type: ShopType, city: string, district: string, base: number, max: number, cap: number | null): Shop => ({
  id: -n, nameAr, type, city, district, vatNumber: null, basePercent: base, maxPercent: max, maxCashback: cap, addressAr: null, mapUrl: null,
  status: "active", shopKey: null, tableCode: `DEMO${String(n).padStart(2, "0")}`, contactName: null, phone: null, invoiceClock: "unknown",
  createdAt: new Date("2026-11-01T00:00:00Z"), demo: true,
});

export const DEMO_SHOPS: Shop[] = [
  D(1, "مطعم سفرة الدار", "dining", "الرياض", "الملقا", 6, 12, 40), D(2, "مشويات الركن الذهبي", "dining", "الرياض", "الياسمين", 5, 10, 30),
  D(3, "برجر ستيشن ٩٩", "dining", "الرياض", "حطين", 7, 14, 25), D(4, "مطبخ بيت نجد", "dining", "الرياض", "العليا", 5, 9, 50),
  D(5, "محمصة سَمْرة", "cafes", "الرياض", "الملقا", 8, 15, 15), D(6, "كافيه نقطة لقاء", "cafes", "الرياض", "النرجس", 5, 10, 12),
  D(7, "قهوة الصباح الأول", "cafes", "الرياض", "النرجس", 6, 12, 10), D(8, "كوفي ركن الورد", "cafes", "الرياض", "السليمانية", 5, 9, 15),
  D(9, "أسواق الحي الطازج", "groceries", "الرياض", "الياسمين", 2, 4, 40), D(10, "تموينات البركة المركزية", "groceries", "الرياض", "العقيق", 2, 3, 30),
  D(11, "سوبرماركت سلة البيت", "groceries", "الرياض", "الروضة", 3, 5, 35), D(12, "محطة وقود الطريق", "fuel", "الرياض", "النرجس", 1, 2, 10),
  D(13, "محطة الواحة للوقود", "fuel", "الرياض", "قرطبة", 1.5, 2.5, 12), D(14, "صيدلية العافية أولاً", "pharmacy", "الرياض", "حطين", 3, 6, 25),
  D(15, "صيدلية دار الشفاء", "pharmacy", "الرياض", "الملز", 3, 5, 20), D(16, "أزياء لمسة", "fashion", "الرياض", "العليا", 5, 10, 80),
  D(17, "عبايات ريم", "fashion", "الرياض", "الروضة", 6, 12, 100), D(18, "عالم الجوال والتقنية", "electronics", "الرياض", "السليمانية", 2, 3, 150),
  D(19, "صالون أناقة الرجل", "beauty", "الرياض", "النرجس", 8, 15, 20), D(20, "مركز جمالكِ", "beauty", "الرياض", "الملقا", 5, 10, 60),
  D(21, "مغسلة اللمعة للسيارات", "car_services", "الرياض", "العارض", 10, 20, 15), D(22, "مركز إطارات السلامة", "car_services", "الرياض", "اليرموك", 3, 5, 100),
  D(23, "ملاهي مرح الصغار", "entertainment", "الرياض", "قرطبة", 5, 10, 30),
  D(24, "مطعم بحر العروس", "dining", "جدة", "الشاطئ", 5, 10, 40), D(25, "كافيه كورنيش", "cafes", "جدة", "الروضة", 6, 12, 15),
  D(26, "أسواق السلامة الطازجة", "groceries", "جدة", "السلامة", 2, 4, 35), D(27, "صيدلية البحر الأحمر", "pharmacy", "جدة", "الزهراء", 3, 6, 25),
  D(28, "أزياء الحمراء", "fashion", "جدة", "الحمراء", 5, 10, 80), D(29, "مغسلة أبحر للسيارات", "car_services", "جدة", "أبحر الشمالية", 9, 18, 15),
  D(30, "مطعم ساحل الشرقية", "dining", "الخبر", "الحزام الذهبي", 5, 9, 40), D(31, "محمصة الراكة", "cafes", "الخبر", "الراكة", 7, 14, 12),
  D(32, "أسواق الشاطئ", "groceries", "الدمام", "الشاطئ", 2, 4, 30), D(33, "مطعم ضيافة العزيزية", "dining", "مكة المكرمة", "العزيزية", 4, 8, 35),
  D(34, "كافيه قباء", "cafes", "المدينة المنورة", "قباء", 6, 12, 12),
];

export const DEMO_WANTED = [
  { shopName: "مخبز الفرن البلدي", type: "dining", city: "الرياض", district: "النرجس", votes: 46, demo: true },
  { shopName: "كافيه زاوية الحي", type: "cafes", city: "الرياض", district: "الياسمين", votes: 38, demo: true },
  { shopName: "تموينات أبو فهد", type: "groceries", city: "الرياض", district: "العارض", votes: 27, demo: true },
  { shopName: "مغسلة سيارات الربيع", type: "car_services", city: "الرياض", district: "الربيع", votes: 19, demo: true },
  { shopName: "صيدلية حي الندى", type: "pharmacy", city: "الرياض", district: "الندى", votes: 12, demo: true },
];
