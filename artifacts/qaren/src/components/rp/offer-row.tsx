import type { ReactNode } from "react";
import type { Offer, OfferBadge } from "@workspace/api-client-react";
import { Link } from "wouter";
import { formatPercent, formatRelativeExpiry, formatSAR } from "@/lib/format";
import { Details } from "./decision";
import { OFFER_BADGE_LABELS, OFFER_CATEGORY_LABELS } from "@/lib/labels";
import { FavoriteButton } from "@/components/shared/favorite-button";
import { BrandMark, StatusChip, TrustLine, type ChipTone } from "./primitives";
import { ComparisonCells } from "./listing";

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

/** The three figures every offer row leads with. */
export function offerKeyFacts(offer: Offer) {
  // Server-computed days left (Riyadh calendar); the helper owns the Arabic number agreement.
  // No published end date means the offer is open-ended (owner wording: «مفتوح»).
  const exp = offer.expiresAt == null ? "مفتوح" : formatRelativeExpiry(offer.daysLeft) || "غير معلن";
  return [
    { label: "الخصم", value: offer.discountPercent != null ? formatPercent(offer.discountPercent) : offer.cashbackPercent != null ? formatPercent(offer.cashbackPercent) : offer.discountValueAr || "غير معلن" },
    { label: "الحد الأقصى", value: offer.maxDiscount != null ? formatSAR(offer.maxDiscount) : "غير معلن" },
    { label: "ينتهي", value: exp },
  ];
}

export function OfferRow({
  offer,
  variant = "full",
  pickLabel,
  layout = "stack",
}: {
  offer: Offer;
  /** Opt-in comparison-table layout for listing pages. */
  layout?: "stack" | "table";
  variant?: "full" | "compact";
  /** Optional editorial label rendered above the row (e.g. «أفضل عرض حالياً»). */
  pickLabel?: ReactNode;
}) {
  const badge = primaryBadge(offer);
  const href = `/offers/${offer.id}`;
  const table = layout === "table" && variant === "full";

  if (variant === "compact") {
    return (
      <article
        data-testid={`offer-row-${offer.id}`}
        className="rp-offer-row rp-card flex h-full flex-col border border-[var(--rp-line)] bg-white p-5"
      >
        {pickLabel && <div className="mb-3">{pickLabel}</div>}
        {/* Brand first, then the discount as the one big line, then who qualifies. */}
        <div className="flex items-center gap-3">
          <Link href={`/companies/${offer.company.slug}`} aria-label={offer.company.nameAr} className="shrink-0">
            <BrandMark name={offer.company.nameAr} color={offer.company.brandColor} src={offer.company.logoUrl} size={44} />
          </Link>
          <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[var(--rp-ink-700)]">{offer.company.nameAr}</span>
          {badge && <StatusChip tone={BADGE_TONE[badge]}>{OFFER_BADGE_LABELS[badge]}</StatusChip>}
        </div>
        <Link
          href={href}
          data-testid={`link-offer-${offer.id}`}
          className="rp-row-title mt-4 block text-[var(--rp-ink-900)] no-underline hover:text-[var(--rp-green-700)]"
        >
          {offer.discountValueAr ? (
            <>
              <span className="rp-row-benefit">{offer.discountValueAr}</span>
              <span className="mt-1 block text-[17px] font-bold leading-snug">في {offer.company.nameAr}</span>
            </>
          ) : (
            <span className="block text-[20px] font-bold leading-snug">{offer.titleAr}</span>
          )}
        </Link>
        <p className="mt-2 line-clamp-1 text-[14px] leading-6 text-[var(--rp-ink-500)]">{offer.eligibilityAr}</p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <p className="rp-row-fee">{offerMeta(offer) || "بدون حد أقصى أو تاريخ انتهاء معلن"}</p>
          <Link href={href} className="shrink-0 text-[14px] font-bold text-[var(--rp-green-800)] no-underline">
            التفاصيل ←
          </Link>
        </div>
      </article>
    );
  }

  return (
    <article
      data-testid={`offer-row-${offer.id}`}
      className="rp-offer-row rp-card @container border border-[var(--rp-line)] bg-white p-4 md:p-6"
      data-layout={layout}
    >
      {pickLabel && <div className="mb-3">{pickLabel}</div>}
      {table ? (
        <ComparisonCells
          media={
            <Link href={`/companies/${offer.company.slug}`} aria-label={offer.company.nameAr} className="block">
              <BrandMark name={offer.company.nameAr} color={offer.company.brandColor} src={offer.company.logoUrl} size={96} />
            </Link>
          }
          title={
            <Link href={href} data-testid={`link-offer-${offer.id}`} className="rp-ct-title">
              {offerTitle(offer)}
            </Link>
          }
          sub={<span className="inline-flex flex-wrap items-center gap-2">{offer.company.nameAr}{badge && <StatusChip tone={BADGE_TONE[badge]}>{OFFER_BADGE_LABELS[badge]}</StatusChip>}</span>}
          cells={[
            { label: "الفئة", value: OFFER_CATEGORY_LABELS[offer.category] },
            { ...offerKeyFacts(offer)[0], sub: offer.maxDiscount != null ? `حتى ${formatSAR(offer.maxDiscount)}` : undefined },
            offerKeyFacts(offer)[2],
            { label: "الشروط", value: <span className="line-clamp-2">{offer.eligibilityAr || "غير معلن"}</span>, sub: offer.minSpend != null ? `الحد الأدنى ${formatSAR(offer.minSpend)}` : undefined },
          ]}
          actions={
            <>
              <Link href={href} data-testid={`link-offer-details-${offer.id}`} className="btn-primary flex w-full items-center justify-center no-underline">
                تفاصيل العرض
              </Link>
              <div className="rp-ct-toggles">
                <FavoriteButton entityType="offer" entityId={offer.id} className="h-9 w-9 rounded-full" />
              </div>
            </>
          }
        />
      ) : (
      <div className="grid items-center gap-5 @md:grid-cols-[72px_minmax(0,1fr)] @md:gap-6 @3xl:grid-cols-[72px_minmax(0,1fr)_200px] @3xl:gap-8">
        <Link
          href={`/companies/${offer.company.slug}`}
          aria-label={offer.company.nameAr}
          className="block"
        >
          <BrandMark
            name={offer.company.nameAr}
            color={offer.company.brandColor}
            src={offer.company.logoUrl}
            size={72}
          />
        </Link>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={href}
              data-testid={`link-offer-${offer.id}`}
              className="rp-row-title text-[22px] font-bold leading-snug text-[var(--rp-ink-900)] no-underline hover:text-[var(--rp-green-700)]"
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
          <div className="rp-row-lead">
            <p className="rp-row-benefit">{offer.discountValueAr || "عرض خاص"}</p>
            <p className="rp-row-fee">{offerMeta(offer) || "بدون حد أقصى أو تاريخ انتهاء معلن"}</p>
          </div>
        </div>

        <div className="w-full @md:col-span-2 @3xl:col-span-1">
          <Link
            href={href}
            data-testid={`link-offer-details-${offer.id}`}
            className="btn-primary flex w-full items-center justify-center no-underline"
          >
            تفاصيل العرض
          </Link>
        </div>
      </div>
      )}

      <div className="rp-row-secondary mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--rp-line)] pt-3 text-[14px] text-[var(--rp-ink-500)]">
        {!table && <FavoriteButton entityType="offer" entityId={offer.id} className="h-9 w-9 rounded-full" />}
        {!table && <span>{OFFER_CATEGORY_LABELS[offer.category]}</span>}
        <Link href={`${href}#eligible-cards`} className="font-semibold">
          البطاقات المؤهلة
          {offer.eligibleCards.length > 0 ? ` (${offer.eligibleCards.length})` : ""}
        </Link>
        {offer.promoCode && (
          <span className="text-[var(--rp-ink-700)]">
            كود الخصم:{" "}
            <code
              dir="ltr"
              className="rounded-[8px] border border-dashed border-[var(--rp-line-strong)] bg-[var(--rp-surface-2)] px-2 py-0.5 font-semibold tracking-wide"
            >
              {offer.promoCode}
            </code>
          </span>
        )}
        <div className="ms-auto">
          <TrustLine
            updatedAt={offer.updatedAt}
            source={offer.source}
            sourceUrl={offer.sourceUrl}
          />
        </div>
      </div>
      <Details summary="التفاصيل"><p>{offer.termsAr || "الشروط غير معلنة؛ تحقق لدى الجهة المصدرة."}</p><p>{offer.eligibilityAr}</p></Details>
    </article>
  );
}
