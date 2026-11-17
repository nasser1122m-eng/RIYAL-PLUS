/**
 * «المتاجر»: online stores where Riyal+ tells the visitor which card to pay with (owner's decision, 17 Nov 2026).
 *
 * Hand-picked: stores Saudis buy from online. `offerNames` are the shop names exactly as the banks write them in
 * data/official-offers.ts, so a bank's offer for the store is found without guessing (compared after trimming and
 * lowercasing; «كريم» matches only «كريم», never «فندق المنى كريم»).
 *
 * `url` is the store's own home page. When an affiliate network (ArabClicks or another) gives Riyal+ a link for a
 * store, that link goes in `affiliateUrl`, and the page says plainly that Riyal+ may earn from the purchase.
 */
import type { SpendCategory } from "../lib/scoring";

export interface Store {
  slug: string;
  nameAr: string;
  nameEn: string;
  /** What the store sells, short: «أزياء وجمال». */
  kindAr: string;
  /** The spending kind a card's rewards are counted under for this store. */
  category: Extract<SpendCategory, "online" | "travel">;
  url: string;
  affiliateUrl: string | null;
  offerNames: string[];
}

export const STORES: Store[] = [
  { slug: "noon", nameAr: "نون", nameEn: "noon", kindAr: "كل شي", category: "online", url: "https://www.noon.com/", affiliateUrl: null, offerNames: [] },
  { slug: "amazon", nameAr: "أمازون", nameEn: "Amazon.sa", kindAr: "كل شي", category: "online", url: "https://www.amazon.sa/", affiliateUrl: null, offerNames: [] },
  { slug: "booking", nameAr: "بوكينج", nameEn: "Booking.com", kindAr: "فنادق", category: "travel", url: "https://www.booking.com/", affiliateUrl: null, offerNames: ["Booking.com"] },
  { slug: "almosafer", nameAr: "المسافر", nameEn: "Almosafer", kindAr: "طيران وفنادق", category: "travel", url: "https://www.almosafer.com/", affiliateUrl: null, offerNames: [] },
  { slug: "agoda", nameAr: "أجودا", nameEn: "Agoda", kindAr: "فنادق", category: "travel", url: "https://www.agoda.com/", affiliateUrl: null, offerNames: [] },
  { slug: "halalbooking", nameAr: "حلال بوكينج", nameEn: "HalalBooking", kindAr: "فنادق ومنتجعات", category: "travel", url: "https://halalbooking.com/", affiliateUrl: null, offerNames: ["Halalbooking"] },
  { slug: "namshi", nameAr: "نمشي", nameEn: "Namshi", kindAr: "أزياء", category: "online", url: "https://www.namshi.com/", affiliateUrl: null, offerNames: [] },
  { slug: "shein", nameAr: "شي إن", nameEn: "SHEIN", kindAr: "أزياء", category: "online", url: "https://www.shein.com/", affiliateUrl: null, offerNames: [] },
  { slug: "trendyol", nameAr: "ترينديول", nameEn: "Trendyol", kindAr: "أزياء", category: "online", url: "https://www.trendyol.com/", affiliateUrl: null, offerNames: [] },
  { slug: "farfetch", nameAr: "فارفيتش", nameEn: "Farfetch", kindAr: "ماركات فاخرة", category: "online", url: "https://www.farfetch.com/", affiliateUrl: null, offerNames: ["Farfetch", "FARFETCH"] },
  { slug: "ounass", nameAr: "أُناس", nameEn: "Ounass", kindAr: "ماركات فاخرة", category: "online", url: "https://www.ounass.sa/", affiliateUrl: null, offerNames: [] },
  { slug: "vogacloset", nameAr: "فوغا كلوسيت", nameEn: "Vogacloset", kindAr: "أزياء", category: "online", url: "https://www.vogacloset.com/", affiliateUrl: null, offerNames: ["فوغا كلوسيت"] },
  { slug: "goldenscent", nameAr: "قولدن سنت", nameEn: "Golden Scent", kindAr: "عطور وجمال", category: "online", url: "https://www.goldenscent.com/", affiliateUrl: null, offerNames: ["Golden scent", "قولدن سنت"] },
  { slug: "niceone", nameAr: "نايس ون", nameEn: "Nice One", kindAr: "عطور وجمال", category: "online", url: "https://niceonesa.com/", affiliateUrl: null, offerNames: [] },
  { slug: "sephora", nameAr: "سيفورا", nameEn: "Sephora", kindAr: "عطور وجمال", category: "online", url: "https://www.sephora.sa/", affiliateUrl: null, offerNames: [] },
  { slug: "jarir", nameAr: "جرير", nameEn: "Jarir", kindAr: "إلكترونيات وكتب", category: "online", url: "https://www.jarir.com/", affiliateUrl: null, offerNames: [] },
  { slug: "extra", nameAr: "إكسترا", nameEn: "eXtra", kindAr: "إلكترونيات", category: "online", url: "https://www.extra.com/", affiliateUrl: null, offerNames: [] },
  { slug: "ikea", nameAr: "ايكيا", nameEn: "IKEA", kindAr: "أثاث", category: "online", url: "https://www.ikea.com/sa/", affiliateUrl: null, offerNames: [] },
  { slug: "hungerstation", nameAr: "هنقرستيشن", nameEn: "HungerStation", kindAr: "توصيل طلبات", category: "online", url: "https://hungerstation.com/", affiliateUrl: null, offerNames: ["هنقرستيشن"] },
  { slug: "careem", nameAr: "كريم", nameEn: "Careem", kindAr: "مشاوير وتوصيل", category: "online", url: "https://www.careem.com/", affiliateUrl: null, offerNames: ["كريم"] },
];

export const storeBySlug = (slug: string): Store | undefined => STORES.find((s) => s.slug === slug);
