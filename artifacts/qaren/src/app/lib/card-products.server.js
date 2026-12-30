/**
 * The card catalog is a curated list of real Saudi card products.
 * The advisor works on percentages, so points and miles are converted to an
 * effective cashback percentage before a product enters the mix.
 */

const BANK_COLORS = {
  alrajhi: "#1F6F5C",
  snb: "#2E5AAC",
  riyad: "#8C2F39",
  sab: "#1B4F72",
  bsf: "#6B4E9B",
  alinma: "#0F6E6E",
  alinmapay: "#14707A",
  albilad: "#2C3E50",
  anb: "#9A6B12",
  aljazira: "#3B5B8C",
  enbd: "#7A1F2B",
  saib: "#4A5D23",
  amex: "#2B2B2B",
  stcbank: "#B03A2E",
  mobilypay: "#1D6FA5",
};

// App category → column in the catalog. (Adapted for ريال+: each kind is read from the rate the bank publishes
// for it; a subscription is paid online, and a bill earns what "everything else" earns.)
export const RATE_MAP = {
  groceries: "earn_groceries",
  dining: "earn_dining",
  fuel: "earn_fuel",
  online: "earn_online",
  shopping: "earn_shopping",
  travel: "earn_travel",
  international: "earn_international",
  subscriptions: "earn_online",
  bills: "earn_other",
  other: "earn_other",
};

const MILE_VALUE = 0.02; // SAR per mile, a conservative airline-mile value
const UNKNOWN_POINT_VALUE = 0.003; // SAR per point when the catalog has no valuation

/**
 * Points and miles cards publish one conversion per card, while their category
 * numbers are quoted in points — not percentages — so a single valued rate is
 * used for the whole card instead of overstating any category.
 */
function programRate(product) {
  if (product.miles_program) {
    const miles = Number(product.miles_per_riyal || 0);
    return miles > 0 ? Math.round(miles * MILE_VALUE * 100 * 100) / 100 : null;
  }
  if (product.points_program) {
    const points = Number(product.points_per_riyal || 0);
    if (points <= 0) return null;
    const value = Number(product.point_value_sar || 0) || UNKNOWN_POINT_VALUE;
    return Math.round(points * value * 100 * 100) / 100;
  }
  return null;
}

export const VAT = 0.15;

/**
 * What a card costs a year, as he pays it.
 *
 * 31 Dec 2026, the owner, with the new reading of the banks' pages: «Treat null as "not published", not zero».
 * A fee the bank's page does not publish is unknown (`known: false`), and is never counted or worded as free.
 * A fee the page prints before VAT has the 15% added; one printed with VAT, or with no word on VAT, is taken as
 * printed.
 */
export function feeOf(product) {
  if (product.annual_fee == null || product.annual_fee === "") return { fee: 0, known: false, vat: null };
  const printed = Number(product.annual_fee) || 0;
  const vat = product.annual_fee_vat || "unstated";
  return { fee: vat === "excluded" ? Math.round(printed * (1 + VAT) * 100) / 100 : printed, known: true, vat };
}

/** Maps a stored catalog product onto the shape the advisor expects. */
export function toAdvisorCard(product) {
  const yearly = feeOf(product);
  const card = {
    id: product.id,
    slug: product.slug,
    miles_program: product.miles_program || null,
    points_program: product.points_program || null,
    name: product.name_ar || product.name_en || product.slug,
    issuer: product.bank_ar || product.bank_en || "",
    network: product.network || null,
    annual_fee: yearly.fee,
    // false: the bank's page publishes no yearly fee for this card. Its fee is then 0 in every sum only so the sums
    // stay numbers; the card is not suggested, and no page calls it free.
    fee_known: yearly.known,
    // "included" | "excluded" (the 15% is already added in `annual_fee`) | "unstated" | null when there is no fee
    fee_vat: yearly.vat,
    // A card for companies: he can say he holds it, it is never suggested to him.
    audience: product.audience || null,
    color: BANK_COLORS[product.bank_slug] || "#F36B4F",
    perks: product.summary_ar || "",
    is_active: product.status !== "discontinued",
    bank_slug: product.bank_slug,
    card_type: product.card_type,
    rating: product.rating,
    lounge_access: Boolean(product.lounge_access),
    cashback_rate: product.cashback_rate,
    categories: product.categories ?? [],
    apply_url: product.apply_url,
    image_url: product.image_url || null,
    // Adapted for ريال+: a cashback card pays riyals we can count. A points or miles card pays in a unit whose
    // riyal value the bank's page does not say, so the cards page puts no riyal figure on it.
    // (A points card whose bank publishes what a point is worth is counted in riyals too.)
    riyal_known: !product.miles_program && (!product.points_program || Number(product.point_value_sar || 0) > 0),
    // What the card pays in: the kind of return he chooses between on the cards page.
    reward_kind: product.miles_program ? "miles" : product.points_program ? "points" : "cashback",
  };
  const flat = programRate(product);
  for (const [key, field] of Object.entries(RATE_MAP)) {
    card[`reward_${key}`] = flat ?? Number(product[field] || 0);
  }
  return card;
}

/** Reads the whole catalog (one page covers it) and maps it for the advisor. */
export async function loadCardCatalog(base44) {
  const page = await base44.entities.CardProduct.list({ sort: "-net_value", limit: 400 });
  const items = Array.isArray(page) ? page : page?.items ?? [];
  return items.map(toAdvisorCard);
}