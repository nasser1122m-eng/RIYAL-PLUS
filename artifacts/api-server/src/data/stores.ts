/**
 * «المتاجر»: online stores where Riyal+ tells the visitor which card to pay with (owner's decision, 17 Nov 2026).
 *
 * Hand-picked: stores Saudis buy from online. `offerNames` are the shop names exactly as the banks write them in
 * data/official-offers.ts, so a bank's offer for the store is found without guessing (compared after trimming and
 * lowercasing; «كريم» matches only «كريم», never «فندق المنى كريم»).
 *
 * `url` is the store's own home page. When an affiliate network (ArabClicks or another) gives Riyal+ a link for a
 * store, that link goes in `affiliateUrl` and the commission in `commissionPct`; the page then says plainly that Riyal+
 * earns from the purchase, and «نقاط ريال+» on it are half of that commission (lib/shop-points.ts).
 */
import type { SpendCategory } from "../lib/scoring";

export type StoreGroup = "everything" | "fashion" | "tech" | "beauty" | "travel" | "delivery" | "home";

/** Shelf names, in the order the chips show. */
export const STORE_GROUPS: { key: StoreGroup; labelAr: string }[] = [
  { key: "fashion", labelAr: "أزياء" },
  { key: "tech", labelAr: "إلكترونيات" },
  { key: "beauty", labelAr: "عطور وجمال" },
  { key: "travel", labelAr: "سفر وفنادق" },
  { key: "delivery", labelAr: "توصيل ومشاوير" },
  { key: "home", labelAr: "البيت" },
  { key: "everything", labelAr: "كل شي" },
];

export interface Store {
  slug: string;
  nameAr: string;
  nameEn: string;
  /** What the store sells, short: «أزياء وجمال». */
  kindAr: string;
  /** The spending kind a card's rewards are counted under for this store. */
  category: Extract<SpendCategory, "online" | "travel">;
  /** The shelf the store sits on in «تسوّق» and on the home page. */
  group: StoreGroup;
  url: string;
  /**
   * The store link the affiliate network gives Riyal+, with `{click_id}` where the network's sub-ID goes, e.g.
   * `https://ad.arabclicks.com/…&aff_sub={click_id}`. Null until the network approves Riyal+ for this store.
   */
  affiliateUrl: string | null;
  /** The commission the network pays Riyal+ on a purchase, in percent. Null until quoted in writing. */
  commissionPct: number | null;
  offerNames: string[];
}

export const STORES: Store[] = [
  { slug: "noon", nameAr: "نون", nameEn: "noon", kindAr: "كل شي", category: "online", group: "everything", url: "https://www.noon.com/", affiliateUrl: null, commissionPct: null, offerNames: [] },
  { slug: "amazon", nameAr: "أمازون", nameEn: "Amazon.sa", kindAr: "كل شي", category: "online", group: "everything", url: "https://www.amazon.sa/", affiliateUrl: null, commissionPct: null, offerNames: [] },
  { slug: "booking", nameAr: "بوكينج", nameEn: "Booking.com", kindAr: "فنادق", category: "travel", group: "travel", url: "https://www.booking.com/", affiliateUrl: null, commissionPct: null, offerNames: ["Booking.com"] },
  { slug: "almosafer", nameAr: "المسافر", nameEn: "Almosafer", kindAr: "طيران وفنادق", category: "travel", group: "travel", url: "https://www.almosafer.com/", affiliateUrl: null, commissionPct: null, offerNames: [] },
  { slug: "agoda", nameAr: "أجودا", nameEn: "Agoda", kindAr: "فنادق", category: "travel", group: "travel", url: "https://www.agoda.com/", affiliateUrl: null, commissionPct: null, offerNames: [] },
  { slug: "halalbooking", nameAr: "حلال بوكينج", nameEn: "HalalBooking", kindAr: "فنادق ومنتجعات", category: "travel", group: "travel", url: "https://halalbooking.com/", affiliateUrl: null, commissionPct: null, offerNames: ["Halalbooking"] },
  { slug: "namshi", nameAr: "نمشي", nameEn: "Namshi", kindAr: "أزياء", category: "online", group: "fashion", url: "https://www.namshi.com/", affiliateUrl: null, commissionPct: null, offerNames: [] },
  { slug: "shein", nameAr: "شي إن", nameEn: "SHEIN", kindAr: "أزياء", category: "online", group: "fashion", url: "https://www.shein.com/", affiliateUrl: null, commissionPct: null, offerNames: [] },
  { slug: "trendyol", nameAr: "ترينديول", nameEn: "Trendyol", kindAr: "أزياء", category: "online", group: "fashion", url: "https://www.trendyol.com/", affiliateUrl: null, commissionPct: null, offerNames: [] },
  { slug: "farfetch", nameAr: "فارفيتش", nameEn: "Farfetch", kindAr: "ماركات فاخرة", category: "online", group: "fashion", url: "https://www.farfetch.com/", affiliateUrl: null, commissionPct: null, offerNames: ["Farfetch", "FARFETCH"] },
  { slug: "ounass", nameAr: "أُناس", nameEn: "Ounass", kindAr: "ماركات فاخرة", category: "online", group: "fashion", url: "https://www.ounass.sa/", affiliateUrl: null, commissionPct: null, offerNames: [] },
  { slug: "vogacloset", nameAr: "فوغا كلوسيت", nameEn: "Vogacloset", kindAr: "أزياء", category: "online", group: "fashion", url: "https://www.vogacloset.com/", affiliateUrl: null, commissionPct: null, offerNames: ["فوغا كلوسيت"] },
  { slug: "goldenscent", nameAr: "قولدن سنت", nameEn: "Golden Scent", kindAr: "عطور وجمال", category: "online", group: "beauty", url: "https://www.goldenscent.com/", affiliateUrl: null, commissionPct: null, offerNames: ["Golden scent", "قولدن سنت"] },
  { slug: "niceone", nameAr: "نايس ون", nameEn: "Nice One", kindAr: "عطور وجمال", category: "online", group: "beauty", url: "https://niceonesa.com/", affiliateUrl: null, commissionPct: null, offerNames: [] },
  { slug: "sephora", nameAr: "سيفورا", nameEn: "Sephora", kindAr: "عطور وجمال", category: "online", group: "beauty", url: "https://www.sephora.sa/", affiliateUrl: null, commissionPct: null, offerNames: [] },
  { slug: "jarir", nameAr: "جرير", nameEn: "Jarir", kindAr: "إلكترونيات وكتب", category: "online", group: "tech", url: "https://www.jarir.com/", affiliateUrl: null, commissionPct: null, offerNames: [] },
  { slug: "extra", nameAr: "إكسترا", nameEn: "eXtra", kindAr: "إلكترونيات", category: "online", group: "tech", url: "https://www.extra.com/", affiliateUrl: null, commissionPct: null, offerNames: [] },
  { slug: "ikea", nameAr: "ايكيا", nameEn: "IKEA", kindAr: "أثاث", category: "online", group: "home", url: "https://www.ikea.com/sa/", affiliateUrl: null, commissionPct: null, offerNames: [] },
  { slug: "hungerstation", nameAr: "هنقرستيشن", nameEn: "HungerStation", kindAr: "توصيل طلبات", category: "online", group: "delivery", url: "https://hungerstation.com/", affiliateUrl: null, commissionPct: null, offerNames: ["هنقرستيشن"] },
  { slug: "careem", nameAr: "كريم", nameEn: "Careem", kindAr: "مشاوير وتوصيل", category: "online", group: "delivery", url: "https://www.careem.com/", affiliateUrl: null, commissionPct: null, offerNames: ["كريم"] },
];

export const storeBySlug = (slug: string): Store | undefined => STORES.find((s) => s.slug === slug);
