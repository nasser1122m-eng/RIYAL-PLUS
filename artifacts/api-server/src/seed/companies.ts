import { companiesTable } from "@workspace/db";

import { DEMO_SOURCE } from "./helpers";

type InsertCompany = typeof companiesTable.$inferInsert;

const base = { source: DEMO_SOURCE, logoUrl: null };

export const companies: InsertCompany[] = [
  { slug: "namshi", nameAr: "نمشي", nameEn: "Namshi", category: "fashion", brandColor: "#111111", website: "https://www.namshi.com", descriptionAr: "متجر أزياء إلكتروني رائد في الخليج يضم آلاف العلامات التجارية.", ...base },
  { slug: "almosafer", nameAr: "المسافر", nameEn: "Almosafer", category: "travel", brandColor: "#0F4C81", website: "https://www.almosafer.com", descriptionAr: "منصة سعودية لحجز الطيران والفنادق والباقات السياحية.", ...base },
  { slug: "booking", nameAr: "Booking.com", nameEn: "Booking.com", category: "hotels", brandColor: "#003580", website: "https://www.booking.com", descriptionAr: "أكبر منصة عالمية لحجز الفنادق والشقق الفندقية.", ...base },
  { slug: "amazon", nameAr: "أمازون السعودية", nameEn: "Amazon.sa", category: "shopping", brandColor: "#FF9900", website: "https://www.amazon.sa", descriptionAr: "متجر أمازون في السعودية بملايين المنتجات وتوصيل سريع.", ...base },
  { slug: "noon", nameAr: "نون", nameEn: "noon", category: "shopping", brandColor: "#F5C400", website: "https://www.noon.com", descriptionAr: "منصة تسوق إلكتروني محلية تغطي الإلكترونيات والأزياء والبقالة.", ...base },
  { slug: "hungerstation", nameAr: "هنقرستيشن", nameEn: "HungerStation", category: "delivery", brandColor: "#F9C300", website: "https://hungerstation.com", descriptionAr: "تطبيق توصيل الطعام والبقالة الأوسع انتشاراً في المملكة.", ...base },
  { slug: "jahez", nameAr: "جاهز", nameEn: "Jahez", category: "delivery", brandColor: "#D62828", website: "https://www.jahez.net", descriptionAr: "تطبيق سعودي لتوصيل الطعام من آلاف المطاعم.", ...base },
  { slug: "jarir", nameAr: "مكتبة جرير", nameEn: "Jarir Bookstore", category: "electronics", brandColor: "#C8102E", website: "https://www.jarir.com", descriptionAr: "أكبر متاجر الإلكترونيات والكتب واللوازم المكتبية في المملكة.", ...base },
  { slug: "extra", nameAr: "إكسترا", nameEn: "eXtra", category: "electronics", brandColor: "#0057B8", website: "https://www.extra.com", descriptionAr: "سلسلة متاجر إلكترونيات وأجهزة منزلية بخدمات تقسيط وتركيب.", ...base },
  { slug: "saudia", nameAr: "الخطوط السعودية", nameEn: "Saudia", category: "flights", brandColor: "#006341", website: "https://www.saudia.com", descriptionAr: "الناقل الوطني للمملكة العربية السعودية.", ...base },
  { slug: "flynas", nameAr: "طيران ناس", nameEn: "flynas", category: "flights", brandColor: "#5B2C6F", website: "https://www.flynas.com", descriptionAr: "الناقل الاقتصادي السعودي بشبكة وجهات محلية ودولية.", ...base },
  { slug: "careem", nameAr: "كريم", nameEn: "Careem", category: "cars", brandColor: "#3FB44B", website: "https://www.careem.com", descriptionAr: "تطبيق تنقل وتوصيل متعدد الخدمات.", ...base },
  { slug: "starbucks", nameAr: "ستاربكس", nameEn: "Starbucks", category: "dining", brandColor: "#00704A", website: "https://www.starbucks.sa", descriptionAr: "سلسلة مقاهي عالمية بأكثر من 500 فرع في المملكة.", ...base },
  { slug: "niceone", nameAr: "نايس ون", nameEn: "NiceOne", category: "health_beauty", brandColor: "#E91E63", website: "https://niceonesa.com", descriptionAr: "متجر سعودي للعناية والتجميل والعطور.", ...base },
  { slug: "vox", nameAr: "فوكس سينما", nameEn: "VOX Cinemas", category: "entertainment", brandColor: "#1A1A1A", website: "https://ksa.voxcinemas.com", descriptionAr: "أكبر سلسلة سينما في المملكة.", ...base },
  { slug: "yelo", nameAr: "يلو لتأجير السيارات", nameEn: "Yelo", category: "cars", brandColor: "#FFD400", website: "https://www.iyelo.com", descriptionAr: "شركة سعودية لتأجير السيارات بأكثر من 150 فرعاً.", ...base },
];
