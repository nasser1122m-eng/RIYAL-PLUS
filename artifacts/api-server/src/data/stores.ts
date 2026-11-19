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
  // «متاجر عامة» (Innovation Scout's brief C1, 19 Nov 2026): «كل شي» read as the same chip as «الكل».
  { key: "everything", labelAr: "متاجر عامة" },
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
  /**
   * The store's logo, a file we host ourselves under public/assets/brands (its source is in sources.json there), or
   * null until we have one; the page then shows the store's first letter. Never a link to another site's picture.
   */
  logo: string | null;
}

export const STORES: Store[] = [
  { slug: "noon", nameAr: "نون", nameEn: "noon", kindAr: "كل شي", category: "online", group: "everything", url: "https://www.noon.com/", affiliateUrl: null, commissionPct: null, offerNames: [], logo: "noon.png" },
  { slug: "amazon", nameAr: "أمازون", nameEn: "Amazon.sa", kindAr: "كل شي", category: "online", group: "everything", url: "https://www.amazon.sa/", affiliateUrl: null, commissionPct: null, offerNames: [], logo: "amazon.png" },
  { slug: "booking", nameAr: "بوكينج", nameEn: "Booking.com", kindAr: "فنادق", category: "travel", group: "travel", url: "https://www.booking.com/", affiliateUrl: null, commissionPct: null, offerNames: ["Booking.com"], logo: "booking.png" },
  { slug: "almosafer", nameAr: "المسافر", nameEn: "Almosafer", kindAr: "طيران وفنادق", category: "travel", group: "travel", url: "https://www.almosafer.com/", affiliateUrl: null, commissionPct: null, offerNames: [], logo: "almosafer.svg" },
  { slug: "agoda", nameAr: "أجودا", nameEn: "Agoda", kindAr: "فنادق", category: "travel", group: "travel", url: "https://www.agoda.com/", affiliateUrl: null, commissionPct: null, offerNames: [], logo: "agoda.png" },
  { slug: "halalbooking", nameAr: "حلال بوكينج", nameEn: "HalalBooking", kindAr: "فنادق ومنتجعات", category: "travel", group: "travel", url: "https://halalbooking.com/", affiliateUrl: null, commissionPct: null, offerNames: ["Halalbooking"], logo: "halalbooking.png" },
  { slug: "namshi", nameAr: "نمشي", nameEn: "Namshi", kindAr: "أزياء", category: "online", group: "fashion", url: "https://www.namshi.com/", affiliateUrl: null, commissionPct: null, offerNames: [], logo: "namshi.png" },
  { slug: "shein", nameAr: "شي إن", nameEn: "SHEIN", kindAr: "أزياء", category: "online", group: "fashion", url: "https://www.shein.com/", affiliateUrl: null, commissionPct: null, offerNames: [], logo: "shein.png" },
  { slug: "trendyol", nameAr: "ترينديول", nameEn: "Trendyol", kindAr: "أزياء", category: "online", group: "fashion", url: "https://www.trendyol.com/", affiliateUrl: null, commissionPct: null, offerNames: [], logo: "trendyol.png" },
  { slug: "farfetch", nameAr: "فارفيتش", nameEn: "Farfetch", kindAr: "ماركات فاخرة", category: "online", group: "fashion", url: "https://www.farfetch.com/", affiliateUrl: null, commissionPct: null, offerNames: ["Farfetch", "FARFETCH"], logo: "farfetch.png" },
  { slug: "ounass", nameAr: "أُناس", nameEn: "Ounass", kindAr: "ماركات فاخرة", category: "online", group: "fashion", url: "https://www.ounass.sa/", affiliateUrl: null, commissionPct: null, offerNames: [], logo: "ounass.png" },
  { slug: "vogacloset", nameAr: "فوغا كلوسيت", nameEn: "Vogacloset", kindAr: "أزياء", category: "online", group: "fashion", url: "https://www.vogacloset.com/", affiliateUrl: null, commissionPct: null, offerNames: ["فوغا كلوسيت"], logo: "vogacloset.png" },
  { slug: "goldenscent", nameAr: "قولدن سنت", nameEn: "Golden Scent", kindAr: "عطور وجمال", category: "online", group: "beauty", url: "https://www.goldenscent.com/", affiliateUrl: null, commissionPct: null, offerNames: ["Golden scent", "قولدن سنت"], logo: "goldenscent.png" },
  { slug: "niceone", nameAr: "نايس ون", nameEn: "Nice One", kindAr: "عطور وجمال", category: "online", group: "beauty", url: "https://niceonesa.com/", affiliateUrl: null, commissionPct: null, offerNames: [], logo: "niceone.png" },
  { slug: "sephora", nameAr: "سيفورا", nameEn: "Sephora", kindAr: "عطور وجمال", category: "online", group: "beauty", url: "https://www.sephora.me/sa-ar", affiliateUrl: null, commissionPct: null, offerNames: [], logo: "sephora.png" },
  { slug: "jarir", nameAr: "جرير", nameEn: "Jarir", kindAr: "إلكترونيات وكتب", category: "online", group: "tech", url: "https://www.jarir.com/", affiliateUrl: null, commissionPct: null, offerNames: [], logo: "jarir.svg" },
  { slug: "extra", nameAr: "إكسترا", nameEn: "eXtra", kindAr: "إلكترونيات", category: "online", group: "tech", url: "https://www.extra.com/", affiliateUrl: null, commissionPct: null, offerNames: [], logo: "extra.png" },
  { slug: "ikea", nameAr: "ايكيا", nameEn: "IKEA", kindAr: "أثاث", category: "online", group: "home", url: "https://www.ikea.com/sa/", affiliateUrl: null, commissionPct: null, offerNames: [], logo: "ikea.svg" },
  { slug: "hungerstation", nameAr: "هنقرستيشن", nameEn: "HungerStation", kindAr: "توصيل طلبات", category: "online", group: "delivery", url: "https://hungerstation.com/", affiliateUrl: null, commissionPct: null, offerNames: ["هنقرستيشن"], logo: "hungerstation.png" },
  { slug: "careem", nameAr: "كريم", nameEn: "Careem", kindAr: "مشاوير وتوصيل", category: "online", group: "delivery", url: "https://www.careem.com/", affiliateUrl: null, commissionPct: null, offerNames: ["كريم"], logo: "careem.png" },
];

export const storeBySlug = (slug: string): Store | undefined => STORES.find((s) => s.slug === slug);
