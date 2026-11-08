import type { ReactNode } from "react";
import type { Offer, OfferBadge } from "./api-types";
import { Link } from "./runtime";
import { formatRelativeExpiry, formatSAR } from "./format";
import { OFFER_BADGE_LABELS, OFFER_CATEGORY_LABELS } from "./labels";
import { FavoriteButton } from "./favorite-button";
import { BrandMark, StatusChip, TrustLine, type ChipTone } from "./primitives";

const BADGE_TONE: Record<OfferBadge, ChipTone> = {
  ending_soon: "amber",
  new: "green",
  exclusive: "green",
  top_discount: "green",
  popular: "neutral",
};

/** Pick the single most useful badge: expiring beats everything, then new, then popularity. */
export function primaryBadge(offer: Offer): OfferBadge | null {
  if (offer.daysLeft !== null && offer.daysLeft >= 0 && offer.daysLeft <= 7)
    return "ending_soon";
  const order: OfferBadge[] = [
    "ending_soon",
    "new",
    "exclusive",
    "top_discount",
    "popular",
  ];
  return order.find((b) => offer.badges.includes(b)) ?? null;
}

export function offerTitle(offer: Offer): string {
  return offer.discountValueAr
    ? `${offer.discountValueAr} في ${offer.company.nameAr}`
    : offer.titleAr;
}

export function offerMeta(offer: Offer): string {
  const parts: string[] = [];
  if (offer.maxDiscount) parts.push(`حتى ${formatSAR(offer.maxDiscount)}`);
  if (offer.minSpend)
    parts.push(`حد أدنى للإنفاق ${formatSAR(offer.minSpend)}`);
  const exp = formatRelativeExpiry(offer.daysLeft);
  if (exp) parts.push(exp);
  return parts.join(" · ");
}

export function OfferRow({
  offer,
  variant = "full",
  pickLabel,
}: {
  offer: Offer;
  variant?: "full" | "compact";
  /** Optional editorial label rendered above the row (e.g. «أفضل عرض حالياً»). */
  pickLabel?: ReactNode;
}) {
  const badge = primaryBadge(offer);
  const href = `/offers/${offer.id}`;

  return (
    <article
      data-testid={`offer-row-${offer.id}`}
      className={`border border-[var(--rp-line)] bg-white hover:border-[var(--rp-line-strong)] ${variant === "full" ? "p-4 md:p-6" : "p-4"}`}
    >
      {pickLabel && <div className="mb-3">{pickLabel}</div>}
      <div
        className={`grid gap-4 ${variant === "full" ? "md:grid-cols-[64px_minmax(0,1fr)_170px]" : "grid-cols-[56px_minmax(0,1fr)]"}`}
      >
        <Link
          href={`/companies/${offer.company.slug}`}
          aria-label={offer.company.nameAr}
        >
          <BrandMark
            name={offer.company.nameAr}
            color={offer.company.brandColor}
            size={variant === "full" ? 64 : 56}
          />
        </Link>

        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={href}
                  data-testid={`link-offer-${offer.id}`}
                  className={`font-bold leading-snug text-[var(--rp-ink-900)] hover:text-[var(--rp-green-700)] ${variant === "full" ? "text-[20px]" : "text-[17px]"}`}
                >
                  {offerTitle(offer)}
                </Link>
                {badge && (
                  <StatusChip tone={BADGE_TONE[badge]}>
                    {OFFER_BADGE_LABELS[badge]}
                  </StatusChip>
                )}
              </div>
              <p className="mt-0.5 text-[15px] text-[var(--rp-ink-700)]">
                {offer.eligibilityAr}
              </p>
            </div>
            {variant === "full" && (
              <FavoriteButton
                entityType="offer"
                entityId={offer.id}
                className="shrink-0"
              />
            )}
          </div>
          <p className="mt-1 text-[13px] text-[var(--rp-ink-500)]">
            {offerMeta(offer)}
            {variant === "full" && (
              <>
                {" · "}
                {OFFER_CATEGORY_LABELS[offer.category]}
              </>
            )}
          </p>
          {variant === "full" && offer.promoCode && (
            <p className="mt-2 text-[13px] text-[var(--rp-ink-700)]">
              كود الخصم:{" "}
              <code
                dir="ltr"
                className="rounded-[4px] border border-dashed border-[var(--rp-line-strong)] bg-[var(--rp-surface-2)] px-2 py-0.5 font-semibold tracking-wide"
              >
                {offer.promoCode}
              </code>
            </p>
          )}
        </div>

        {variant === "full" && (
          <div className="w-full">
            <Link
              href={href}
              data-testid={`link-offer-details-${offer.id}`}
              className="btn-outline flex w-full items-center justify-center no-underline"
            >
              تفاصيل العرض
            </Link>
            <Link
              href={`${href}#eligible-cards`}
              className="mt-2 block text-center text-[13px]"
            >
              البطاقات المؤهلة
              {offer.eligibleCards.length > 0
                ? ` (${offer.eligibleCards.length})`
                : ""}
            </Link>
          </div>
        )}
      </div>

      <div className={variant === "full" ? "mt-4" : "mt-3"}>
        <TrustLine
          lastVerifiedAt={offer.lastVerifiedAt}
          updatedAt={offer.updatedAt}
          source={variant === "full" ? offer.source : undefined}
          status={offer.verificationStatus}
        />
      </div>
    </article>
  );
}
