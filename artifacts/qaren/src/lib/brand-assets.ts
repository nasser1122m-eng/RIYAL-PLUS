/**
 * Locally bundled artwork for investment platforms and offer merchants.
 *
 * Keeping the lookup here (rather than in the API records) means logos still
 * work when the API contains a null logoUrl and when the app is deployed
 * below a non-root BASE_URL. Unknown names intentionally return undefined:
 * BrandMark will then show its explicit unavailable-artwork state instead of
 * inventing initials or a replacement mark.
 */

type BrandAsset = {
  asset: string;
  aliases: readonly string[];
};

const BRAND_ASSETS: readonly BrandAsset[] = [
  {
    asset: "derayah.png",
    aliases: ["derayah", "Derayah Financial", "دراية", "دراية المالية"],
  },
  {
    asset: "sahm.png",
    aliases: ["sahm", "Sahm Capital", "SahmCapital", "سهم", "سهم كابيتال"],
  },
  {
    asset: "lendo.svg",
    aliases: ["lendo", "Lendo", "لندو"],
  },
  {
    asset: "raqamyah.png",
    aliases: ["raqamyah", "Raqamyah", "رقمية"],
  },
  {
    asset: "manafa.png",
    aliases: ["manafa", "Manafa", "منافع"],
  },
  {
    asset: "aseel.png",
    aliases: ["aseel", "Aseel", "أصيل"],
  },
  {
    asset: "abyan.svg",
    aliases: ["abyan", "Abyan Capital", "أبيان", "أبيان كابيتال"],
  },
  {
    asset: "alrajhi-capital.png",
    aliases: [
      "al rajhi capital",
      "Al Rajhi Capital",
      "Al Rajhi Capital Funds",
      "alrajhi-capital-funds",
      "الراجحي كابيتال",
      "الراجحي المالية",
      "صناديق الراجحي المالية",
    ],
  },
  {
    asset: "namshi.png",
    aliases: ["namshi", "Namshi", "نمشي"],
  },
  {
    asset: "almosafer.svg",
    aliases: ["almosafer", "Almosafer", "المسافر"],
  },
  {
    asset: "booking.png",
    aliases: ["booking", "Booking", "Booking.com", "بوكينج", "Booking دوت كوم"],
  },
  {
    asset: "amazon.png",
    aliases: [
      "amazon",
      "Amazon",
      "Amazon.sa",
      "Amazon Saudi",
      "أمازون",
      "أمازون السعودية",
    ],
  },
  {
    asset: "noon.png",
    aliases: ["noon", "Noon", "نون"],
  },
  {
    asset: "hungerstation.png",
    aliases: ["hungerstation", "HungerStation", "هنقرستيشن"],
  },
  {
    asset: "jahez.png",
    aliases: ["jahez", "Jahez", "جاهز"],
  },
  {
    asset: "jarir.svg",
    aliases: ["jarir", "Jarir", "Jarir Bookstore", "مكتبة جرير", "جرير"],
  },
  {
    asset: "extra.png",
    aliases: ["extra", "Extra", "eXtra", "إكسترا", "اكسترا"],
  },
  {
    asset: "saudia.png",
    aliases: [
      "saudia",
      "Saudia",
      "Saudi Arabian Airlines",
      "الخطوط السعودية",
      "الخطوط الجوية العربية السعودية",
    ],
  },
  {
    asset: "flynas.png",
    aliases: ["flynas", "Flynas", "طيران ناس"],
  },
  {
    asset: "careem.png",
    aliases: ["careem", "Careem", "كريم"],
  },
  {
    asset: "starbucks.svg",
    aliases: ["starbucks", "Starbucks", "ستاربكس"],
  },
  {
    asset: "niceone.png",
    aliases: ["niceone", "NiceOne", "Nice One", "نايس ون"],
  },
  {
    asset: "vox.png",
    aliases: ["vox", "VOX", "Vox Cinemas", "VOX Cinemas", "فوكس سينما"],
  },
  {
    asset: "yelo.svg",
    aliases: ["yelo", "Yelo", "Yelo Rent a Car", "يلو", "يلو لتأجير السيارات"],
  },
] as const;

/**
 * Normalize human-entered Arabic/English names without transliterating them.
 * The compact form lets API data such as "Booking.com" and "booking" share
 * the same lookup while aliases remain explicit and auditable above.
 */
function normalizeBrandName(name: string): string {
  return name
    .normalize("NFKC")
    .toLocaleLowerCase("ar-SA")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[‐‑‒–—―]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

const BRAND_BY_ALIAS = new Map<string, string>();
for (const brand of BRAND_ASSETS) {
  for (const alias of brand.aliases) {
    const normalized = normalizeBrandName(alias);
    BRAND_BY_ALIAS.set(normalized, brand.asset);
    BRAND_BY_ALIAS.set(normalized.replace(/[^\p{L}\p{N}]+/gu, ""), brand.asset);
  }
}

function assetUrl(asset: string): string {
  const base = import.meta.env.BASE_URL || "/";
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  return `${normalizedBase}assets/brands/${asset}`;
}

/**
 * Return the locally bundled official artwork for a platform or merchant.
 */
export function getBrandLogo(name: string): string | undefined {
  const normalized = normalizeBrandName(name);
  const asset =
    BRAND_BY_ALIAS.get(normalized) ??
    BRAND_BY_ALIAS.get(normalized.replace(/[^\p{L}\p{N}]+/gu, ""));
  return asset ? assetUrl(asset) : undefined;
}
