import type { InvestmentPlatform } from "./api-types";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { Link } from "./runtime";
import { formatMinInvestment } from "./format";
import {
  INVESTMENT_TYPE_LABELS,
  LIQUIDITY_LABELS,
  RISK_LEVEL_LABELS,
} from "./labels";
import { FavoriteButton } from "./favorite-button";
import {
  BrandMark,
  FactGrid,
  PickLabel,
  RatingStars,
  StatusChip,
  TrustLine,
  type Fact,
} from "./primitives";

const UNPUBLISHED = (
  <span className="font-medium text-[var(--rp-ink-500)]">غير معلن</span>
);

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
    { label: "العائد المعلن", value: p.publishedReturnAr || UNPUBLISHED },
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
}: {
  platform: InvestmentPlatform;
  variant?: "full" | "compact";
  pickReason?: string;
  onCompareToggle?: (id: number, checked: boolean) => void;
  isCompared?: boolean;
}) {
  const href = `/investments/${platform.slug}`;
  return (
    <article
      data-testid={`platform-row-${platform.id}`}
      className="border border-[var(--rp-line)] bg-white p-4 hover:border-[var(--rp-line-strong)] md:p-6"
    >
      {pickReason && (
        <div className="mb-4">
          <PickLabel reason={pickReason} />
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-[64px_minmax(0,1fr)_190px]">
        <Link href={href} aria-label={platform.nameAr}>
          <BrandMark name={platform.nameAr} color={platform.brandColor} />
        </Link>

        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Link
                href={href}
                data-testid={`link-platform-${platform.id}`}
                className="text-[20px] font-bold leading-snug text-[var(--rp-ink-900)] hover:text-[var(--rp-green-700)]"
              >
                {platform.nameAr}
              </Link>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {platform.types.map((t) => (
                  <StatusChip key={t}>{INVESTMENT_TYPE_LABELS[t]}</StatusChip>
                ))}
              </div>
            </div>
            <FavoriteButton
              entityType="platform"
              entityId={platform.id}
              className="shrink-0"
            />
          </div>
          <div className="mt-2">
            <RatingStars rating={platform.rating} />
          </div>
          <p className="mt-2 flex items-center gap-1 text-sm text-[var(--rp-ink-700)]">
            {platform.isLicensed && (
              <ShieldCheck
                className="h-4 w-4 text-[var(--rp-green-700)]"
                aria-hidden
              />
            )}
            {platform.licenseAr}
          </p>
          {onCompareToggle && (
            <label
              className={`mt-3 inline-flex h-10 cursor-pointer select-none items-center gap-2 border px-3 text-sm font-semibold ${isCompared ? "border-[var(--rp-green-700)] bg-[var(--rp-green-50)] text-[var(--rp-green-700)]" : "border-[var(--rp-line-strong)] text-[var(--rp-ink-900)] hover:bg-[var(--rp-surface-2)]"}`}
            >
              <input
                type="checkbox"
                data-testid={`button-compare-platform-${platform.id}`}
                className="h-4 w-4 accent-[var(--rp-green-600)]"
                checked={!!isCompared}
                onChange={(e) => onCompareToggle(platform.id, e.target.checked)}
              />
              {isCompared ? "مضافة للمقارنة" : "أضف للمقارنة"}
            </label>
          )}
        </div>

        <div className="w-full text-center">
          <a
            data-testid={`link-visit-platform-${platform.id}`}
            href={platform.website || undefined}
            target="_blank"
            rel="noreferrer"
            aria-disabled={!platform.website}
            className={`btn-primary flex w-full items-center justify-center gap-1 ${!platform.website ? "pointer-events-none opacity-50" : ""}`}
          >
            زيارة المنصة <ExternalLink className="h-4 w-4" aria-hidden />
          </a>
          <Link href={href} className="mt-2 block text-[13px]">
            التفاصيل والمقارنة
          </Link>
        </div>
      </div>

      <div className="mt-5">
        <FactGrid facts={platformFactsA(platform)} />
      </div>
      {variant === "full" && (
        <FactGrid columns={3} facts={platformFactsB(platform)} />
      )}

      <div className="mt-4">
        <TrustLine
          lastVerifiedAt={platform.lastVerifiedAt}
          updatedAt={platform.updatedAt}
          source={platform.source}
          status={platform.verificationStatus}
        />
      </div>
    </article>
  );
}
