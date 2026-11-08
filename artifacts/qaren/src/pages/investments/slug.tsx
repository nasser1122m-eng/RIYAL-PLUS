import { useMemo } from "react";
import {
  getListPlatformMetricsQueryKey,
  getListPlatformProductsQueryKey,
  useGetPlatform,
  useListPlatformMetrics,
  useListPlatformProducts,
  useListPlatforms,
} from "@workspace/api-client-react";
import { Link, useRoute } from "wouter";
import { ChevronLeft, ExternalLink } from "lucide-react";
import {
  PlatformRow,
} from "@/components/rp/platform-row";
import {
  DataTable,
  NoticeBox,
  BrandMark,
  SectionHeading,
  TrustLine,
  type DataColumn,
} from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { ReviewLayout, VerdictBox, TemplateSection, ProsCons, ExploreTiles, MethodologyBlock, FaqBlock } from "@/components/rp/template";
import "@/components/rp/reviews.css";
import { useCompare } from "@/hooks/use-compare";
import {
  INVESTMENT_TYPE_LABELS,
  METRIC_TYPE_LABELS,
  PRODUCT_STATUS_LABELS,
  REGULATOR_LABELS,
} from "@/lib/labels";
import { formatDate, formatMinInvestment, formatPercent, formatSAR, formatNumber } from "@/lib/format";
import { platformFactsA } from "@/components/rp/platform-row";
import type {
  InvestmentProduct,
  PlatformMetric,
} from "@workspace/api-client-react";
import { isNotFoundError, usePageMeta } from "@/lib/page-meta";
import { PlatformPointsChip } from "@/components/rp/points";
import { trackProductVisit } from "@/lib/apply-link";

const TOC = [
  { id: "summary", label: "الخلاصة" },
  { id: "fees", label: "الرسوم والحد الأدنى" },
  { id: "pros-cons", label: "المميزات والعيوب" },
  { id: "license", label: "الترخيص والجهة الرقابية" },
  { id: "performance", label: "البيانات المنشورة" },
  { id: "similar", label: "منصات مشابهة" },
  { id: "fit", label: "هل تناسبك؟" },
];

export default function PlatformDetail() {
  const [, params] = useRoute("/investments/:slug");
  const slug = params?.slug || "";
  const { data: platform, isLoading, error, refetch } = useGetPlatform(slug);
  usePageMeta({
    title: platform ? `${platform.nameAr}: الرسوم والعائد والترخيص` : null,
    description: platform?.summaryAr || null,
    noindex: isNotFoundError(error),
  });
  const { data: metrics } = useListPlatformMetrics(slug, {
    query: {
      enabled: !!slug,
      queryKey: getListPlatformMetricsQueryKey(slug),
    },
  });
  const { data: products } = useListPlatformProducts(slug, {
    query: {
      enabled: !!slug,
      queryKey: getListPlatformProductsQueryKey(slug),
    },
  });
  const { data: allPlatforms } = useListPlatforms({ limit: 100 });
  const { platformIds, togglePlatform } = useCompare();

  const similar = useMemo(() => {
    if (!platform || !allPlatforms) return [];
    return allPlatforms
      .filter(
        (candidate) =>
          candidate.id !== platform.id &&
          candidate.types.some((type) => platform.types.includes(type)),
      )
      .slice(0, 3);
  }, [platform, allPlatforms]);

  if (isLoading) {
    return (
      <div className="rp-review"><PageBand title="تفاصيل المنصة" crumbs={[{ label: "الاستثمار", href: "/investments" }]} /><div className="rp-container space-y-4 py-12" role="status" aria-label="جارٍ تحميل المنصة">
        <div className="h-10 w-2/3 animate-pulse bg-[var(--rp-surface-2)]" />
        <div className="h-64 animate-pulse bg-[var(--rp-surface-2)]" />
      </div></div>
    );
  }
  if (error || !platform) {
    return (
      <div className="rp-review"><PageBand title="المنصة غير متاحة" crumbs={[{ label: "الاستثمار", href: "/investments" }]} /><div className="rp-container py-20">
        <NoticeBox tone="error">لم نتمكن من العثور على هذه المنصة.</NoticeBox>
        <button type="button" className="btn-outline mt-4" onClick={() => void refetch()}>إعادة المحاولة</button>
        <Link
          href="/investments"
          className="btn-primary mt-4 inline-flex no-underline"
        >
          العودة إلى منصات الاستثمار
        </Link>
      </div></div>
    );
  }

  const metricColumns: DataColumn<PlatformMetric>[] = [
    {
      key: "type",
      header: "المؤشر",
      cell: (row) => METRIC_TYPE_LABELS[row.metricType],
    },
    { key: "period", header: "الفترة", cell: (row) => row.period },
    {
      key: "value",
      header: "القيمة المنشورة",
      cell: (row) =>
        row.unit === "percent"
          ? formatPercent(row.value)
          : row.unit === "sar"
            ? formatSAR(row.value)
            : formatNumber(row.value),
    },
  ];
  const productColumns: DataColumn<InvestmentProduct>[] = [
    { key: "name", header: "الفرصة", cell: (row) => row.nameAr },
    {
      key: "type",
      header: "النوع",
      cell: (row) => INVESTMENT_TYPE_LABELS[row.type],
    },
    {
      key: "return",
      header: "العائد المعلن",
      cell: (row) => row.expectedReturnAr || "غير معلن",
    },
    {
      key: "term",
      header: "المدة",
      cell: (row) => (row.termMonths ? `${formatNumber(row.termMonths)} شهر` : "غير معلن"),
    },
    {
      key: "status",
      header: "الحالة",
      cell: (row) => PRODUCT_STATUS_LABELS[row.status],
    },
    {
      key: "trust",
      header: "بيانات المصدر",
      cell: (row) => (
        <TrustLine
          updatedAt={row.updatedAt}
        />
      ),
      className: "min-w-[220px]",
    },
  ];

  return (
    <div className="rp-review">
      <PageBand
        tone="band"
        updated={formatDate(platform.updatedAt)}
         title={platform.nameAr}
         dek={platform.summaryAr}
        crumbs={[
          { label: "الاستثمار", href: "/investments" },
          { label: platform.nameAr },
        ]}
      />

      <div className="rp-container rp-review-content">
        <ReviewLayout toc={TOC.filter(item => item.id !== "pros-cons" || platform.prosAr.length || platform.consAr.length)}>
          <div id="summary" data-testid="answer-platform-verdict"><VerdictBox heading={platform.nameAr}
            sub={<PlatformPointsChip platformId={platform.id} size="md" />}
            media={<BrandMark name={platform.nameAr} color="var(--rp-green-700)" src={platform.logoUrl} size={120} />}
            facts={[{ label: "العائد المعلن", value: platform.publishedReturnAr || "غير معلن" }, ...platformFactsA(platform).slice(0, 2), { label: "الجهة الرقابية", value: REGULATOR_LABELS[platform.regulator] }]}
            actions={<>{platform.website && <a href={platform.website} target="_blank" rel="noreferrer" className="btn-primary" data-testid="link-visit-platform-verdict" onClick={() => trackProductVisit("platform", platform, "platform_page")}>زيارة المنصة <ExternalLink size={16} aria-hidden /></a>}<a href="#license" data-testid="link-verdict-summary" className="btn-outline">التفاصيل والترخيص</a><Link data-testid="link-verdict-platform-compare" className="btn-outline" href={`/investments/compare?ids=${[...new Set([...platformIds, platform.id])].join(",")}`}>قارنها بغيرها</Link></>}>
            <p>{platform.summaryAr}</p>
            <p className="rp-review-note">الاستثمار ينطوي على مخاطر وقد يؤدي إلى خسارة رأس المال؛ العوائد السابقة لا تضمن عوائد مستقبلية.</p>
          </VerdictBox></div>
          <TemplateSection id="fees" title="الرسوم والحد الأدنى">
            <dl className="rp-review-facts">
              <div><dt>الحد الأدنى للاستثمار</dt><dd>{formatMinInvestment(platform.minInvestment)}</dd></div>
              <div><dt>الرسوم</dt><dd>{platform.feesAr || "غير معلن"}</dd></div>
              <div><dt>نسبة الرسوم الرئيسية</dt><dd>{platform.feePercent == null ? "غير معلن" : formatPercent(platform.feePercent)}</dd></div>
            </dl>
          </TemplateSection>
          {(platform.prosAr.length > 0 || platform.consAr.length > 0) && <TemplateSection id="pros-cons" title="المزايا وما يجب الانتباه له"><ProsCons pros={platform.prosAr} cons={platform.consAr} /></TemplateSection>}

          <section id="license" className="scroll-mt-24">
            <SectionHeading title="الترخيص والجهة الرقابية" />
            <dl className="mt-5 divide-y divide-[var(--rp-line)] border-y border-[var(--rp-line)] text-[15px]">
              <Detail
                label="الجهة الرقابية"
                value={REGULATOR_LABELS[platform.regulator]}
              />
              <Detail
                label="حالة الترخيص"
                value={platform.isLicensed ? "مرخصة" : "غير مرخصة"}
              />
              <Detail label="تفاصيل الترخيص" value={platform.licenseAr} />
            </dl>
          </section>

          <section id="performance" className="scroll-mt-24">
            <SectionHeading
              title="المراجعة التفصيلية"
              description="سجل المؤشرات والفرص كما ورد من مصدر المنصة، من دون تقدير أرقام ناقصة."
            />
            <div className="mt-5 space-y-6">
              <div id="numbers"><PlatformRow platform={platform} source="platform_page" /></div>
              <DataTable
                columns={metricColumns}
                rows={metrics || []}
                rowKey={(row) => row.id}
                empty="لا توجد مؤشرات تاريخية منشورة."
              />
              {products?.length ? (
                <DataTable
                  columns={productColumns}
                  rows={products}
                  rowKey={(row) => row.id}
                  caption="الفرص الاستثمارية الحالية"
                />
              ) : null}
            </div>
          </section>

          <section id="similar" className="scroll-mt-24">
            <SectionHeading title="قارنها بغيرها" href="/investments" linkLabel="عرض الكل" />
            <div className="mt-5 space-y-4 rp-swipe">{similar.length ? similar.map(candidate => <PlatformRow key={candidate.id} platform={candidate} source="platform_page" variant="compact" isCompared={platformIds.includes(candidate.id)} onCompareToggle={togglePlatform} />) : <p>لا توجد منصات أخرى من نفس النوع حالياً.</p>}</div>
          </section>
          <section id="fit" className="scroll-mt-24">
            <SectionHeading title="هل تناسبك؟" />
            <ul className="rp-review-fit mt-5"><li>الحد الأدنى المنشور: {formatMinInvestment(platform.minInvestment)}.</li><li>السيولة المنشورة: {platform.liquidityAr || "غير معلن"}.</li></ul>
            <div className="mt-5 grid gap-6 md:grid-cols-2">
              <div className="border-s-[3px] border-[var(--rp-green-700)] ps-4">
                <h3 className="font-bold">قد تناسبك إذا…</h3>
                <p className="mt-2 text-[15px] leading-7 text-[var(--rp-ink-700)]">
                  {platform.prosAr.slice(0, 2).join("، ") ||
                    "كانت خصائص المنصة المنشورة توافق هدفك الاستثماري."}
                </p>
              </div>
              <div className="border-s-[3px] border-[var(--rp-ink-300)] ps-4">
                <h3 className="font-bold">قد لا تناسبك إذا…</h3>
                <p className="mt-2 text-[15px] leading-7 text-[var(--rp-ink-700)]">
                  {platform.consAr.slice(0, 2).join("، ") ||
                    "كنت تحتاج سيولة أو مستوى مخاطر مختلفاً."}
                </p>
              </div>
            </div>
          </section>

          <ExploreTiles title="تبحث عن شيء آخر؟" tiles={platform.types.map(type => ({ href: `/investments?type=${type}`, label: INVESTMENT_TYPE_LABELS[type] }))} />
          <MethodologyBlock href="/how-we-compare" points={[{ title: "خصائص منشورة، لا تقييمات", text: "نقارن الحدود الدنيا والرسوم والجهات الرقابية كما ترد في بيانات المنصات، دون اختلاق عائد أو تقييم." }, { title: "المخاطر", text: "الاستثمار ينطوي على مخاطر وقد يؤدي إلى خسارة رأس المال. العوائد السابقة لا تضمن عوائد مستقبلية. تحقق من أحدث التفاصيل لدى الجهة المصدرة." }]} />
          <FaqBlock jsonLd items={[{ q: "ما الحد الأدنى للاستثمار؟", a: formatMinInvestment(platform.minInvestment) }, { q: "ما الرسوم المعلنة؟", a: platform.feesAr || "غير معلن" }, { q: "من الجهة الرقابية؟", a: REGULATOR_LABELS[platform.regulator] }]} />
          <nav className="flex flex-wrap gap-x-6 gap-y-2 border-t border-[var(--rp-line)] pt-6 text-[15px] font-semibold">
            <Link href={`/investments?type=${platform.types[0]}`}>
              شوف منصات {INVESTMENT_TYPE_LABELS[platform.types[0]]}
              <ChevronLeft className="inline h-4 w-4" aria-hidden />
            </Link>
              <button
                type="button"
                data-testid={`button-compare-platform-${platform.id}`}
                onClick={() =>
                  togglePlatform(platform.id, !platformIds.includes(platform.id))
                }
                className="min-h-11 text-[var(--rp-link)]"
              >
                {platformIds.includes(platform.id)
                  ? "إزالة المنصة من المقارنة"
                  : "أضف المنصة إلى مقارنة"}
              </button>
            {platformIds.length >= 2 && (
              <Link href={`/investments/compare?ids=${platformIds.join(",")}`}>
                عرض المقارنة
                <ChevronLeft className="inline h-4 w-4" aria-hidden />
              </Link>
            )}
          </nav>
        </ReviewLayout>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[180px_minmax(0,1fr)]">
      <dt className="text-[var(--rp-ink-500)]">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
