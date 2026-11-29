import type { ReactNode } from "react";
import { ChevronLeft, ExternalLink, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import type {
  CreditCard,
  InvestmentPlatform,
  Offer,
} from "@workspace/api-client-react";
import { formatSAR } from "@/lib/format";
import { OFFER_BADGE_LABELS, OFFER_CATEGORY_LABELS } from "@/lib/labels";
import { FavoriteButton } from "@/components/shared/favorite-button";
import { trackProductVisit } from "@/lib/apply-link";
import { CardPointsChip, PlatformPointsChip } from "./points";
import {
  BrandMark,
  CardRender,
  PickLabel,
  StatusChip,
  TrustLine,
  type ChipTone,
  type Fact,
} from "./primitives";
import { rewardHeadline } from "./product-row";
import { offerKeyFacts, offerTitle, primaryBadge } from "./offer-row";
import { platformFactsA } from "./platform-row";
import { liveWelcome } from "@/lib/welcome-bonus";

/**
 * Phone-only home tiles (< 768px). The home page renders these instead of the
 * full rows so a pick, an offer or a platform fits one swipe-able card: image
 * or logo beside the name, three short figures, one action. Listing pages keep
 * the shared rows; nothing here is used outside the home page.
 */

const BADGE_TONE: Record<NonNullable<ReturnType<typeof primaryBadge>>, ChipTone> = {
  ending_soon: "amber",
  new: "green",
  exclusive: "green",
  top_discount: "green",
  popular: "neutral",
};

/**
 * Three figures. Values are never clipped — a truncated fee or condition would
 * mislead — so short values sit in columns and long ones (platform fees,
 * liquidity terms) stack as label/value rows.
 */
function TileFacts({ facts, layout = "columns" }: { facts: Fact[]; layout?: "columns" | "rows" }) {
  if (layout === "rows") {
    return (
      <dl className="rp-tile-facts mt-3 divide-y divide-[var(--rp-line)] border-t border-[var(--rp-line)]">
        {facts.map((f) => (
          <div key={f.label} className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 py-2">
            <dt className="text-[13px] font-semibold leading-5 text-[var(--rp-ink-500)]">{f.label}</dt>
            <dd className="text-[14px] font-bold leading-5 tabular-nums text-[var(--rp-ink-900)]">
              {f.value}
              {f.sub && <span className="block text-[13px] text-[var(--rp-ink-500)]">{f.sub}</span>}
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <dl className="rp-tile-facts mt-3 grid grid-cols-[1.15fr_1fr_1fr] gap-x-3 border-t border-[var(--rp-line)] pt-3">
      {facts.map((f) => (
        <div key={f.label} className="min-w-0">
          <dt className="text-[13px] font-semibold leading-5 text-[var(--rp-ink-500)]">{f.label}</dt>
          <dd className="mt-0.5 text-[14px] font-bold leading-5 tabular-nums text-[var(--rp-ink-900)]">
            {f.value}
          </dd>
          {f.sub && <dd className="text-[13px] leading-5 text-[var(--rp-ink-500)]">{f.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

function Tile({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <article
      data-testid={testId}
      className="rp-home-tile rp-card flex h-full flex-col border border-[var(--rp-line)] bg-white p-4"
    >
      {children}
    </article>
  );
}

/** Weekly pick: real card art beside the name, fee / reward / salary floor, «التفاصيل». */
export function PickTile({ card, reason }: { card: CreditCard; reason?: string }) {
  const reward = rewardHeadline(card);
  const detailHref = `/cards/${card.slug}`;
  return (
    <Tile testId={`card-row-${card.id}`}>
      {reason && (
        <div className="mb-3">
          <PickLabel reason={reason} />
        </div>
      )}
      <div className="flex items-center gap-3">
        <Link href={detailHref} aria-label={card.nameAr} className="block w-[124px] shrink-0">
          <CardRender
            color={card.cardArtColor}
            bankName={card.bank.nameAr} bank={card.bank}
            cardName={card.nameAr}
            imageUrl={card.imageUrl}
            network={card.network}
            tier={card.tier}
            className="rp-card-art"
          />
        </Link>
        <div className="min-w-0">
          <Link
            href={detailHref}
            data-testid={`link-card-${card.id}`}
            className="line-clamp-2 text-[16px] font-bold leading-6 text-[var(--rp-ink-900)] no-underline"
          >
            {card.nameAr}
          </Link>
          <p className="mt-0.5 text-[13px] font-semibold text-[var(--rp-ink-500)]">{card.bank.nameAr}</p>
          <CardPointsChip cardId={card.id} className="mt-1.5" />
        </div>
      </div>
      <TileFacts
        facts={[
          {
            label: "الرسوم السنوية",
            value:
              card.annualFee == null ? "غير محددة" : card.annualFee === 0 ? "بدون رسوم" : formatSAR(card.annualFee),
            sub: card.firstYearFree ? "السنة الأولى مجاناً" : undefined,
          },
          { label: "المكافآت", value: reward.value, sub: reward.sub },
          {
            label: "أدنى راتب",
            value: card.minSalary == null ? "غير محدد" : formatSAR(card.minSalary),
          },
        ]}
      />
      {liveWelcome(card.welcomeBonusAr) && (
        <p className="mt-2 text-[13px] font-semibold leading-5 text-[var(--rp-green-700)]">
          مكافأة ترحيبية: {liveWelcome(card.welcomeBonusAr)}
        </p>
      )}
      <div className="mt-auto flex items-center gap-2 pt-3">
        <Link
          href={detailHref}
          data-testid={`link-card-details-${card.id}`}
          className="btn-primary btn-sm flex flex-1 items-center justify-center no-underline"
        >
          التفاصيل
        </Link>
        <FavoriteButton entityType="card" entityId={card.id} className="h-11 w-11 rounded-full" />
      </div>
    </Tile>
  );
}

/** Offer: company mark beside the title, discount / cap / expiry, «التفاصيل». */
export function OfferTile({ offer }: { offer: Offer }) {
  const badge = primaryBadge(offer);
  const href = `/offers/${offer.id}`;
  return (
    <Tile testId={`offer-row-${offer.id}`}>
      <div className="flex items-start gap-3">
        <Link href={`/companies/${offer.company.slug}`} aria-label={offer.company.nameAr} className="shrink-0">
          <BrandMark name={offer.company.nameAr} color={offer.company.brandColor} size={48} />
        </Link>
        <div className="min-w-0 flex-1">
          <Link
            href={href}
            data-testid={`link-offer-${offer.id}`}
            className="line-clamp-2 text-[16px] font-bold leading-6 text-[var(--rp-ink-900)] no-underline"
          >
            {offerTitle(offer)}
          </Link>
          <p className="mt-0.5 line-clamp-1 text-[13px] font-semibold text-[var(--rp-ink-500)]">
            {offer.company.nameAr} · {OFFER_CATEGORY_LABELS[offer.category]}
          </p>
        </div>
        {badge && <StatusChip tone={BADGE_TONE[badge]}>{OFFER_BADGE_LABELS[badge]}</StatusChip>}
      </div>
      <TileFacts facts={offerKeyFacts(offer)} />
      <div className="mt-2">
        <TrustLine updatedAt={offer.updatedAt} />
      </div>
      <div className="mt-auto pt-3">
        <Link
          href={href}
          data-testid={`link-offer-details-${offer.id}`}
          className="btn-outline btn-sm flex items-center justify-center gap-1 no-underline"
        >
          التفاصيل <ChevronLeft className="h-4 w-4" aria-hidden />
        </Link>
      </div>
    </Tile>
  );
}

/** Investment platform: logo beside the name and licence, minimum / fees / liquidity, «زيارة المنصة». */
export function PlatformTile({
  platform,
  pickReason,
}: {
  platform: InvestmentPlatform;
  pickReason?: string;
}) {
  const href = `/investments/${platform.slug}`;
  const [minimum, fees, liquidity] = platformFactsA(platform);
  return (
    <Tile testId={`platform-row-${platform.id}`}>
      {pickReason && (
        <div className="mb-3">
          <PickLabel reason={pickReason} />
        </div>
      )}
      <div className="flex items-center gap-3">
        <Link href={href} aria-label={platform.nameAr} className="shrink-0">
          <BrandMark name={platform.nameAr} color={platform.brandColor} size={48} />
        </Link>
        <div className="min-w-0">
          <Link
            href={href}
            data-testid={`link-platform-${platform.id}`}
            className="line-clamp-1 text-[16px] font-bold leading-6 text-[var(--rp-ink-900)] no-underline"
          >
            {platform.nameAr}
          </Link>
          <p className="mt-0.5 inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--rp-ink-500)]">
            {platform.isLicensed && (
              <ShieldCheck className="h-4 w-4 text-[var(--rp-green-700)]" aria-hidden />
            )}
            <span className="line-clamp-2">{platform.licenseAr}</span>
          </p>
          <PlatformPointsChip platformId={platform.id} className="mt-1.5" />
        </div>
      </div>
      <TileFacts facts={[minimum, fees, liquidity]} layout="rows" />
      <div className="mt-auto flex items-center gap-2 pt-3">
        {platform.website ? (
          <a
            data-testid={`link-visit-platform-${platform.id}`}
            href={platform.website}
            target="_blank"
            rel="noreferrer"
            onClick={() => trackProductVisit("platform", platform, "home")}
            className="btn-primary btn-sm flex flex-1 items-center justify-center gap-1 no-underline"
          >
            زيارة المنصة <ExternalLink className="h-4 w-4" aria-hidden />
          </a>
        ) : (
          <p
            data-testid={`text-visit-platform-blocked-${platform.id}`}
            className="flex-1 rounded-full border border-[var(--rp-line)] bg-[var(--rp-surface-2)] px-4 py-3 text-center text-[13px] font-semibold text-[var(--rp-ink-500)]"
          >
            رابط المنصة غير متاح
          </p>
        )}
        <Link href={href} className="btn-outline btn-sm inline-flex items-center justify-center no-underline">
          التفاصيل
        </Link>
      </div>
    </Tile>
  );
}
