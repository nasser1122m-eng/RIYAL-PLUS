import type { CreditCard } from "@workspace/api-client-react";
import { trackEvent } from "./analytics";

/** Where on the site an outbound click to a bank started. */
export type ApplySource = "cards_list" | "card_page" | "compare" | "current_card" | "home" | "banks_directory" | "offers_list" | "my_wallet";

/**
 * Which link was clicked: «قدّم الآن» (apply), «تحقق لدى البنك» (verify), a card's «المصدر الرسمي»
 * (source), or a bank's «الموقع الرسمي» in the bank directory (website).
 */
export type ApplyLinkKind = "apply" | "verify" | "source" | "website";

/** Where the click lands: the card's own page at the bank, the bank homepage, or the card's cited source page. */
export type ApplyDestination = "apply_page" | "bank_site" | "source_page";

type ApplyCard = Pick<CreditCard, "id" | "slug" | "applyUrl" | "bank"> & { nameAr?: string };

export interface ApplyTarget {
  href: string;
  /** The card's own application/product page, or the bank's homepage fallback. */
  destination: Extract<ApplyDestination, "apply_page" | "bank_site">;
  /** Honest «على موقع …» label: the bank's name only when the link is on the bank's own site. */
  siteLabel: string;
}

function httpUrl(value: string | null | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

const bareHost = (url: URL) => url.hostname.toLowerCase().replace(/^www\./, "");

/** True when `host` is the bank's own domain or one of its subdomains (e.g. apply.bank.com.sa). */
function onBankSite(host: string, bankHost: string): boolean {
  return host === bankHost || host.endsWith(`.${bankHost}`);
}

/**
 * Resolve where «قدّم الآن» goes for a card: its owner-entered application page when it is a valid
 * http(s) link, otherwise the bank's website. Returns null when neither exists.
 */
export function cardApplyTarget(card: ApplyCard): ApplyTarget | null {
  const bankName = card.bank.shortNameAr || card.bank.nameAr;
  const bankUrl = httpUrl(card.bank.website);
  const applyUrl = httpUrl(card.applyUrl);
  if (applyUrl) {
    const host = bareHost(applyUrl);
    const siteLabel = bankUrl && onBankSite(host, bareHost(bankUrl)) ? bankName : host;
    return { href: applyUrl.href, destination: "apply_page", siteLabel };
  }
  if (bankUrl) return { href: bankUrl.href, destination: "bank_site", siteLabel: bankName };
  return null;
}

const OUTBOUND_EVENT = "bank_outbound_click";

/* ------------------------------------------------------------------ */
/* «نجوم ريال+»: an outbound click to apply may issue a claim code.    */
/* ------------------------------------------------------------------ */

export type PointsProductType = "card" | "loan" | "insurance" | "platform";

/** Page an outbound click started on, recorded with the claim code (lowercase words and underscores). */
export type PointsSource =
  | ApplySource
  | "loans_list" | "loan_page" | "loans_compare"
  | "insurance_list" | "insurance_page" | "insurance_compare"
  | "platforms_list" | "platform_page" | "platforms_compare"
  | "search" | "travel" | "where_to_pay" | "best_card" | "wallet" | "company_page" | "bank_page" | "favorites";

export interface PointsOutboundClick {
  productType: PointsProductType;
  productId: number;
  productNameAr: string;
  source: PointsSource;
}

type OutboundListener = (click: PointsOutboundClick) => void;
let pointsListener: OutboundListener | null = null;

/** The points host (mounted once in the app) listens here; the link itself always opens normally. */
export function setPointsOutboundListener(listener: OutboundListener | null): void {
  pointsListener = listener;
}

export function notifyPointsOutbound(click: PointsOutboundClick): void {
  try {
    pointsListener?.(click);
  } catch {
    // Points must never get in the way of the outbound link.
  }
}

/** «زيارة …» on a loan, insurance plan or investment platform: analytics plus a claim code. */
export function trackProductVisit(productType: Exclude<PointsProductType, "card">, product: { id: number; slug: string; nameAr: string }, source: PointsSource): void {
  trackEvent("product_outbound_click", { type: productType, product: product.slug, source });
  notifyPointsOutbound({ productType, productId: product.id, productNameAr: product.nameAr, source });
}

/** Record one outbound click from a card to its bank. Card and bank slugs only — no user data. */
export function trackCardApplyClick(
  card: ApplyCard,
  source: ApplySource,
  link: ApplyLinkKind = "apply",
  destination: ApplyDestination = cardApplyTarget(card)?.destination ?? "bank_site",
): void {
  trackEvent(OUTBOUND_EVENT, { bank: card.bank.slug, card: card.slug, source, link, destination });
  // The funnel's last step (15 Nov 2026): «قدّم الآن», with the card and the page it was pressed on.
  if (link === "apply") trackEvent("apply_click", { card: card.id, slug: card.slug, page: source });
  if (link === "apply") notifyPointsOutbound({ productType: "card", productId: card.id, productNameAr: card.nameAr ?? "", source });
}

/** Record an outbound click to a bank that is not tied to one card (e.g. the bank directory). */
export function trackBankLinkClick(
  bank: { slug: string },
  source: ApplySource,
  link: ApplyLinkKind = "website",
  destination: ApplyDestination = "bank_site",
): void {
  trackEvent(OUTBOUND_EVENT, { bank: bank.slug, card: "none", source, link, destination });
}
