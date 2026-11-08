import type { InvestmentPlatform } from "@workspace/api-client-react";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { formatMinInvestment } from "@/lib/format";
import {
  INVESTMENT_TYPE_LABELS,
  LIQUIDITY_LABELS,
  RISK_LEVEL_LABELS,
} from "@/lib/labels";
import { FavoriteButton } from "@/components/shared/favorite-button";
import { trackProductVisit, type PointsSource } from "@/lib/apply-link";
import { PlatformPointsChip } from "./points";
import { ComparisonCells } from "./listing";
import { Details } from "./decision";
import { ProsCons } from "./template";
import {
  BrandMark,
  FactGrid,
  KeyFacts,
  PickLabel,
  StatusChip,
  TrustLine,
  type Fact,
} from "./primitives";

const UNPUBLISHED = (
  <span className="font-medium text-[var(--rp-ink-500)]">غير معلن</span>
);

/** Owner-entered text is shown verbatim; published rates such as 0.155% must never be re-rounded. */
function publishedText(text: string | null | undefined) {
  return text || UNPUBLISHED;
}

export function platformFactsA(p: InvestmentPlatform): Fact[] {
  return [
    { label: "الحد الأدنى", value: formatMinInvestment(p.minInvestment) },
    { label: "الرسوم", value: p.feesAr || UNPUBLISHED },
    {
      label: "السيولة",
      value: p.liquidityAr || LIQUIDITY_LABELS[p.liquidity],
    },
    { label: "مستوى المخاطر", value: RISK_LEVEL_LABELS[p.riskLevel] },
  ];
}

export function platformFactsB(p: InvestmentPlatform): Fact[] {
  return [
    { label: "العائد المعلن", value: publishedText(p.publishedReturnAr) },
    { label: "نسبة التعثر المعلنة", value: p.defaultRateAr || UNPUBLISHED },
    {
      label: "التوافق مع الشريعة",
      value:
        p.isShariaCompliant === null
          ? UNPUBLISHED
          : p.isShariaCompliant
            ? "متوافقة"
            : "غير متوافقة",
    },
  ];
}

export function PlatformRow({
  platform,
  variant = "full",
  pickReason,
  onCompareToggle,
  isCompared,
  layout = "stack",
  source = "platforms_list",
}: {
  platform: InvestmentPlatform;
  /** Where «زيارة المنصة» was clicked, recorded with the points code. */
  source?: PointsSource;
  /** Opt-in comparison-table layout for listing pages. */
  layout?: "stack" | "table";
  variant?: "full" | "compact";
  pickReason?: string;
  onCompareToggle?: (id: number, checked: boolean) => void;
  isCompared?: boolean;
}) {
  const href = `/investments/${platform.slug}`;
  const [minimum, fees, liquidity, risk] = platformFactsA(platform);
  const table = layout === "table" && variant === "full";
  const compareControl = onCompareToggle ? (
    <label
      className={`inline-flex h-9 cursor-pointer select-none items-center gap-2 rounded-full border px-3 text-[14px] font-semibold ${isCompared ? "border-[var(--rp-green-700)] bg-[var(--rp-green-50)] text-[var(--rp-green-700)]" : "border-[var(--rp-line-strong)] text-[var(--rp-ink-900)] hover:bg-[var(--rp-surface-2)]"}`}
    >
      <input
        type="checkbox"
        data-testid={`button-compare-platform-${platform.id}`}
        className="h-4 w-4 accent-[var(--rp-green-600)]"
        checked={!!isCompared}
        onChange={(e) => onCompareToggle(platform.id, e.target.checked)}
      />
      {isCompared ? "مضافة للمقارنة" : "قارن"}
    </label>
  ) : null;
  const visit = platform.website ? (
    <a
      data-testid={`link-visit-platform-${platform.id}`}
      href={platform.website || undefined}
      target="_blank"
      rel="noreferrer"
      onClick={() => trackProductVisit("platform", platform, source)}
      className={`${table ? "rp-ct-link" : "btn-primary"} flex w-full items-center justify-center gap-1 no-underline`}
    >
      زيارة المنصة <ExternalLink className="h-4 w-4" aria-hidden />
    </a>
  ) : (
    <p
      data-testid={`text-visit-platform-blocked-${platform.id}`}
      className="rounded-full border border-[var(--rp-line)] bg-[var(--rp-surface-2)] px-4 py-3 text-center text-[13px] font-semibold text-[var(--rp-ink-500)]"
    >
      رابط المنصة غير متاح
    </p>
  );
  return (
    <article
      data-testid={`platform-row-${platform.id}`}
      className="rp-platform-row rp-card @container border border-[var(--rp-line)] bg-white p-4 md:p-6"
      data-layout={layout}
    >
      {pickReason && (
        <div className="mb-4">
          <PickLabel reason={pickReason} />
        </div>
      )}
      {table ? (
        <ComparisonCells
          media={
            <Link href={href} aria-label={platform.nameAr} className="block">
              <BrandMark name={platform.nameAr} color={platform.brandColor} src={platform.logoUrl} size={96} />
            </Link>
          }
          title={
            <Link href={href} data-testid={`link-platform-${platform.id}`} className="rp-ct-title">
              {platform.nameAr}
            </Link>
          }
          sub={
            <span className="inline-flex items-center gap-1">
              {platform.isLicensed && <ShieldCheck className="h-4 w-4 text-[var(--rp-green-700)]" aria-hidden />}
              {platform.licenseAr}
              {platform.rating > 0 ? null : (
                <span data-testid={`text-platform-rating-blocked-${platform.id}`} className="sr-only">التقييم غير متاح</span>
              )}
            </span>
          }
          cells={[
            { label: "النوع", value: platform.types.slice(0, 2).map((t) => INVESTMENT_TYPE_LABELS[t]).join("، ") || UNPUBLISHED },
            { label: fees.label, value: fees.value, sub: `${minimum.label}: ${formatMinInvestment(platform.minInvestment)}` },
            { label: "العائد المعلن", value: publishedText(platform.publishedReturnAr) },
            { label: risk.label, value: risk.value, sub: `${liquidity.label}: ${platform.liquidityAr || LIQUIDITY_LABELS[platform.liquidity]}` },
          ]}
          actions={
            <>
              <PlatformPointsChip platformId={platform.id} className="rp-ct-points" />
              {visit}
              <Link href={href} data-testid={`link-platform-details-${platform.id}`} className="btn-primary flex w-full items-center justify-center no-underline">
                التفاصيل والمقارنة
              </Link>
              <div className="rp-ct-toggles">
                {compareControl}
                <FavoriteButton entityType="platform" entityId={platform.id} className="h-9 w-9 rounded-full" />
              </div>
            </>
          }
        />
      ) : (
      <div className="grid items-center gap-5 @md:grid-cols-[72px_minmax(0,1fr)] @md:gap-6 @3xl:grid-cols-[72px_minmax(0,1fr)_200px] @3xl:gap-8">
        <Link href={href} aria-label={platform.nameAr} className="block">
          <BrandMark name={platform.nameAr} color={platform.brandColor} src={platform.logoUrl} size={72} />
        </Link>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={href}
              data-testid={`link-platform-${platform.id}`}
              className="rp-row-title text-[22px] font-bold leading-snug text-[var(--rp-ink-900)] no-underline hover:text-[var(--rp-green-700)]"
            >
              {platform.nameAr}
            </Link>
            {platform.types.slice(0, 2).map((t) => (
              <StatusChip key={t}>{INVESTMENT_TYPE_LABELS[t]}</StatusChip>
            ))}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-[var(--rp-ink-500)]">
            <span className="inline-flex items-center gap-1">
              {platform.isLicensed && (
                <ShieldCheck className="h-4 w-4 text-[var(--rp-green-700)]" aria-hidden />
              )}
              {platform.licenseAr}
            </span>
            {platform.rating <= 0 && (
              <span
                data-testid={`text-platform-rating-blocked-${platform.id}`}
                className="sr-only"
              >
                التقييم غير متاح
              </span>
            )}
          </div>
          <div className="mt-4">
            <KeyFacts facts={[minimum, fees, liquidity]} />
          </div>
        </div>

        <div className="w-full @md:col-span-2 @3xl:col-span-1">
          <div className="mb-2 flex justify-center"><PlatformPointsChip platformId={platform.id} /></div>
          {visit}
          <Link href={href} className="mt-2 block text-center text-[14px] font-semibold">
            التفاصيل والمقارنة
          </Link>
        </div>
      </div>
      )}

      {/* Quiet secondary line: compare, favourite, risk and remaining types. */}
      <div className="rp-row-secondary mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--rp-line)] pt-3 text-[14px] text-[var(--rp-ink-500)]">
        {!table && compareControl}
        {!table && <FavoriteButton entityType="platform" entityId={platform.id} className="h-9 w-9 rounded-full" />}
        <span>
          {risk.label}: <b className="font-semibold text-[var(--rp-ink-700)]">{risk.value}</b>
        </span>
        {platform.types.length > 2 && (
          <span>{platform.types.slice(2).map((t) => INVESTMENT_TYPE_LABELS[t]).join("، ")}</span>
        )}
        <div className="ms-auto">
          <TrustLine
            updatedAt={platform.updatedAt}
            source={platform.source}
            sourceUrl={platform.sourceUrl}
          />
        </div>
      </div>

      {variant === "full" && (
        <Details summary={<span data-testid={`button-platform-details-${platform.id}`}>العائد والتعثر والتوافق مع الشريعة</span>}>
          <div className="pt-4">
            <FactGrid columns={3} facts={platformFactsB(platform)} />
          </div>
        </Details>
      )}
      {variant === "full" && <Details summary="المزايا والعيوب"><ProsCons pros={platform.prosAr} cons={platform.consAr} /></Details>}
    </article>
  );
}
