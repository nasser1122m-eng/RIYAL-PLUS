import { useMemo } from "react";
import {
  getComparePlatformsQueryKey,
  useComparePlatforms,
  type InvestmentPlatform,
} from "@workspace/api-client-react";
import { Link, useLocation, useSearch } from "wouter";
import { ExternalLink, X } from "lucide-react";
import {
  BooleanCell,
  BrandMark,
  CompareTable,
  EmptyState,
  NoticeBox,
  TrustLine,
  type CompareRow,
} from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { formatDate, formatMinInvestment } from "@/lib/format";
import "@/components/rp/compare.css";
import { CompareVerdict } from "@/components/rp/decision";
import {
  INVESTMENT_TYPE_LABELS,
  LIQUIDITY_LABELS,
  REGULATOR_LABELS,
  RISK_LEVEL_LABELS,
} from "@/lib/labels";
import { BandArt } from "@/components/rp/band-art";
import { usePageMeta } from "@/lib/page-meta";
import { PlatformPointsChip } from "@/components/rp/points";
import { usePoints } from "@/hooks/use-points";
import { trackProductVisit } from "@/lib/apply-link";

function uniqueWinner(
  platforms: InvestmentPlatform[],
  value: (platform: InvestmentPlatform) => number | null,
  direction: "min" | "max" = "min",
): number | null {
  const values = platforms
    .map((platform, index) => ({ index, value: value(platform) }))
    .filter(
      (item): item is { index: number; value: number } =>
        item.value !== null && Number.isFinite(item.value),
    )
    .sort((a, b) =>
      direction === "min" ? a.value - b.value : b.value - a.value,
    );
  return values.length > 1 && values[0].value !== values[1].value
    ? values[0].index
    : null;
}

export default function ComparePlatformsPage() {
  usePageMeta({ title: "مقارنة منصات الاستثمار", description: "قارن منصات الاستثمار جنباً إلى جنب: الرسوم، والحد الأدنى، والعائد المعلن، والسيولة، والترخيص." });
  const [, setLocation] = useLocation();
  const search = useSearch();
  const ids = useMemo(
    () =>
      Array.from(
        new Set(
          (new URLSearchParams(search).get("ids") || "")
            .split(",")
            .map(Number)
            .filter((id) => Number.isInteger(id) && id > 0),
        ),
      ).slice(0, 4),
    [search],
  );
  const idsKey = ids.join(",");
  const canCompare = ids.length >= 2;
  const { data, isLoading, error } = useComparePlatforms(
    { ids: idsKey },
    {
      query: {
        enabled: canCompare,
        queryKey: getComparePlatformsQueryKey({ ids: idsKey }),
      },
    },
  );
  const platforms = data?.platforms || [];
  const points = usePoints();
  const rows = useMemo<CompareRow[]>(() => {
    if (!platforms.length) return [];
    return [
      { label: "الرسوم والحد الأدنى", values: [], section: true },
      {
        label: "الحد الأدنى",
        values: platforms.map((platform) =>
          formatMinInvestment(platform.minInvestment),
        ),
        winner: uniqueWinner(platforms, (platform) => platform.minInvestment),
      },
      {
        label: "الرسوم",
        values: platforms.map((platform) => platform.feesAr || "غير معلن"),
        winner: uniqueWinner(platforms, (platform) => platform.feePercent),
      },
      {
        label: "العائد المعلن",
        values: platforms.map(
          (platform) => platform.publishedReturnAr || "غير معلن",
        ),
      },
      {
        label: "المخاطر والسيولة", values: [], section: true,
      },
      {
        label: "نسبة التعثر",
        values: platforms.map(
          (platform) => platform.defaultRateAr || "غير معلن",
        ),
      },
      {
        label: "السيولة",
        values: platforms.map(
          (platform) =>
            platform.liquidityAr || LIQUIDITY_LABELS[platform.liquidity],
        ),
      },
      {
        label: "مستوى المخاطر",
        values: platforms.map(
          (platform) => RISK_LEVEL_LABELS[platform.riskLevel],
        ),
      },
      {
        label: "الأهلية والترخيص", values: [], section: true,
      },
      {
        label: "التوافق مع الشريعة",
        values: platforms.map((platform) =>
          platform.isShariaCompliant === null ? (
            "غير معلن"
          ) : (
            <BooleanCell value={platform.isShariaCompliant} />
          ),
        ),
      },
      {
        label: "الترخيص والجهة الرقابية",
        values: platforms.map(
          (platform) =>
            `${REGULATOR_LABELS[platform.regulator]} — ${platform.licenseAr}`,
        ),
      },
      {
        label: "أنواع الاستثمار",
        values: platforms.map((platform) =>
          platform.types.map((type) => INVESTMENT_TYPE_LABELS[type]).join("، "),
        ),
      },
      // Points sit in their own row and never choose a winner.
      ...(points ? [{ label: "نقاط «نجوم ريال+»", values: platforms.map((p) => <PlatformPointsChip platformId={p.id} />) }] : []),
    ];
  }, [platforms, points]);

  if (!canCompare) {
    return (
      <div className="rp-compare"><PageBand title="مقارنة منصات الاستثمار" crumbs={[{ label: "المقارنة" }]} /><div className="rp-container py-16">
        <EmptyState art="search"
          title="اختر منصتين على الأقل للمقارنة"
          text="يمكنك اختيار حتى 4 منصات من صفحة الاستثمار."
          action={
            <Link
              href="/investments"
              className="btn-primary inline-flex no-underline"
            >
              تصفح منصات الاستثمار
            </Link>
          }
        />
      </div></div>
    );
  }

  const removePlatform = (id: number) => {
    const next = ids.filter((value) => value !== id);
    setLocation(
      next.length >= 2
        ? `/investments/compare?ids=${next.join(",")}`
        : "/investments",
    );
  };

  return (
    <div className="rp-compare">
      <PageBand art={<BandArt illus="compare" />}
        title="مقارنة منصات الاستثمار"
        updated={platforms.length ? formatDate(platforms.map(platform => platform.updatedAt).sort().at(-1)) : undefined}
        dek="قارن كل معلومة في سطر مستقل. تمييز «الأفضل» يقتصر على الأرقام الموضوعية القابلة للمقارنة."
        crumbs={[
          { label: "الاستثمار", href: "/investments" },
          { label: "المقارنة" },
        ]}
      />
      <div className="rp-container space-y-5 py-8">
        <NoticeBox>
          لا تُعد المعلومات المعروضة نصيحة استثمارية. الاستثمار ينطوي على مخاطر،
          وراجع المصدر الرسمي قبل اتخاذ قرارك.
        </NoticeBox>

        {isLoading ? (
          <div className="h-[560px] animate-pulse bg-[var(--rp-surface-2)]" />
        ) : error || platforms.length < 2 ? (
          <NoticeBox tone="error">
             تعذر تحميل بيانات المقارنة.
          </NoticeBox>
        ) : (
          <>
            <CompareVerdict
              rows={rows}
              names={platforms.map((platform) => platform.nameAr)}
              hrefs={platforms.map((platform) => `/investments/${platform.slug}`)}
              primary={{ label: "كل المنصات", href: "/investments", testId: "link-verdict-platforms" }}
            />
            <div className="rp-compare-grid"><CompareTable
              headers={platforms.map((platform) => (
                <div key={platform.id} className="min-w-[190px]">
                  <div className="flex items-start justify-between gap-3">
                    <BrandMark
                      name={platform.nameAr}
                      src={platform.logoUrl}
                      color={platform.brandColor}
                      size={48}
                    />
                    <button
                      type="button"
                      data-testid={`button-remove-platform-${platform.id}`}
                      onClick={() => removePlatform(platform.id)}
                      aria-label={`إزالة ${platform.nameAr}`}
                      className="grid h-11 w-11 place-items-center text-[var(--rp-ink-500)]"
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                  <Link
                    href={`/investments/${platform.slug}`}
                    className="mt-3 block text-[17px] font-bold text-[var(--rp-ink-900)]"
                  >
                    {platform.nameAr}
                  </Link>
                  <div className="mt-2">
                    <p className="text-[13px] text-[var(--rp-ink-500)]">الحد الأدنى للاستثمار</p>
                    <strong>{formatMinInvestment(platform.minInvestment)}</strong>
                  </div>
                  <PlatformPointsChip platformId={platform.id} className="mt-2" />
                  {platform.website ? (
                    <a
                      href={platform.website || undefined}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => trackProductVisit("platform", platform, "platforms_compare")}
                      className={`btn-primary mt-3 flex w-full items-center justify-center gap-1 no-underline ${!platform.website ? "pointer-events-none opacity-50" : ""}`}
                    >
                      زيارة المنصة
                      <ExternalLink className="h-4 w-4" aria-hidden />
                    </a>
                  ) : (
                    <p className="mt-3 border border-[var(--rp-line)] bg-[var(--rp-surface-2)] p-2 text-[13px] font-semibold text-[var(--rp-ink-500)]">
                       رابط المنصة غير متاح
                    </p>
                  )}
                </div>
              ))}
              rows={rows}
            /></div>
            <div className="border border-[var(--rp-line)] p-4">
              {platforms.map((platform) => (
                <div
                  key={platform.id}
                  className="border-b border-[var(--rp-line)] py-2 last:border-0"
                >
                  <TrustLine
                    label={platform.nameAr}
                    updatedAt={platform.updatedAt}
                    source={platform.source}
                    sourceUrl={platform.sourceUrl}
                  />
                </div>
              ))}
            </div>
          </>
        )}
        <Link
          href="/investments"
          className="btn-outline inline-flex no-underline"
        >
          إضافة منصة أخرى
        </Link>
      </div>
    </div>
  );
}
