import { useMemo } from "react";
import { OfferCategory, useListCompanies, useListOffers } from "@workspace/api-client-react";
import { Link, useLocation, useSearch } from "wouter";
import {
  Car,
  Clapperboard,
  HeartPulse,
  Hotel,
  Laptop,
  Plane,
  PlaneTakeoff,
  Search,
  Shirt,
  ShoppingBag,
  Store,
  Truck,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { CategoryTabs } from "@/components/rp/category-tabs";
import {
  EmptyState,
  NoticeBox,
  SectionHeading,
  TrustLine,
} from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { OFFER_CATEGORY_LABELS } from "@/lib/labels";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";
import { MarketSnapshot } from "@/components/rp/market-snapshot";
import { ExploreTiles, HubToolsRow, PicksGrid, RelatedGuides, type TemplatePick } from "@/components/rp/template";
import "@/components/rp/hubs.css";
import { BandArt } from "@/components/rp/band-art";
import { usePageMeta } from "@/lib/page-meta";

const CATEGORY_ICONS: Record<OfferCategory, LucideIcon> = {
  travel: Plane,
  hotels: Hotel,
  flights: PlaneTakeoff,
  dining: Utensils,
  shopping: ShoppingBag,
  fashion: Shirt,
  electronics: Laptop,
  entertainment: Clapperboard,
  cars: Car,
  delivery: Truck,
  health_beauty: HeartPulse,
};

export default function CompaniesPage() {
  usePageMeta({ title: "دليل الشركات والمتاجر وعروضها", description: "تصفح الشركات والمتاجر التي لديها عروض على البطاقات البنكية، وأعلى خصم متاح لدى كل منها." });
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const q = params.get("q") || "";
  const rawCategory = params.get("category") as OfferCategory | null;
  const category =
    rawCategory && rawCategory in OFFER_CATEGORY_LABELS ? rawCategory : null;
  const {
    data: companies,
    isLoading,
    error,
    refetch,
  } = useListCompanies({
    q: q || undefined,
    category: category || undefined,
  });
  const allCompanies = useListCompanies();
  const offersQuery = useListOffers();
  const offers = offersQuery.data ?? [];
  const highest = [...offers].filter(offer => offer.discountType === "percent" && offer.discountPercent != null).sort((a, b) => b.discountPercent! - a.discountPercent!)[0];
  const ending = [...offers].filter(offer => offer.expiresAt && Date.parse(offer.expiresAt) > Date.now()).sort((a, b) => Date.parse(a.expiresAt!) - Date.parse(b.expiresAt!))[0];
  const most = [...(allCompanies.data ?? [])].filter(company => company.offersCount > 0).sort((a, b) => b.offersCount - a.offersCount)[0];
  const picks: TemplatePick[] = [];
  if (highest) picks.push({ label: "أعلى خصم نسبي معلن", name: highest.titleAr, href: `/offers/${highest.id}`, media: highest.company.logoUrl ? <img src={highest.company.logoUrl} alt="" /> : null, fact: { label: "الخصم قبل تطبيق الشروط", value: formatPercent(highest.discountPercent) }, cta: { href: `/offers/${highest.id}`, label: "راجع شروط العرض" } });
  if (ending) picks.push({ label: "الأقرب انتهاءً بتاريخ معلن", name: ending.titleAr, href: `/offers/${ending.id}?pick=expiry`, media: ending.company.logoUrl ? <img src={ending.company.logoUrl} alt="" /> : null, fact: { label: "ينتهي في", value: formatDate(ending.expiresAt) }, cta: { href: `/offers/${ending.id}`, label: "تفاصيل العرض" } });
  if (most) picks.push({ label: "الأكثر عروضاً نشطة في الدليل", name: most.nameAr, href: `/companies/${most.slug}`, media: most.logoUrl ? <img src={most.logoUrl} alt="" /> : null, fact: { label: "العروض المتاحة", value: formatNumber(most.offersCount) }, cta: { href: `/companies/${most.slug}`, label: "استعرض العروض" } });

  return (
    <div className="rp-hub">
      <PageBand art={<BandArt illus="tag" />}
        updated={formatDate([...(companies ?? []), ...(allCompanies.data ?? []), ...offers].reduce((date, record) => record.updatedAt > date ? record.updatedAt : date, ""))}
        title="دليل الشركات"
        dek="استكشف الشركات والعلامات التجارية، واعرف البطاقات التي تمنحك أفضل شروط الخصم لدى كل شركة."
        crumbs={[{ label: "دليل الشركات" }]}
      />
      <div className="rp-container rp-hub-content">
        <MarketSnapshot variant="hub" defaultTab="offers" />
        <HubToolsRow tools={["/where-to-pay", "/wallet", "/travel"]} />
        {picks.length > 0 && <PicksGrid title="اختياراتنا بمعايير واضحة" picks={picks} />}
        <ExploreTiles title="استكشف الشركات حسب الفئة" tiles={Object.entries(OFFER_CATEGORY_LABELS).map(([key, label]) => ({ href: `/companies?category=${key}`, label, meta: `${formatNumber((allCompanies.data ?? []).filter(company => company.category === key).length)} شركة` }))} />
      <div className="rp-hub-directory">
      <CategoryTabs
        active={category ? `/companies?category=${category}` : "/companies"}
        items={[
          { label: "الكل", href: "/companies", icon: Store },
          ...(Object.keys(OFFER_CATEGORY_LABELS) as OfferCategory[]).map(
            (item) => ({
              label: OFFER_CATEGORY_LABELS[item],
              href: `/companies?category=${item}`,
              icon: CATEGORY_ICONS[item],
            }),
          ),
        ]}
      />

      <div className="py-8">

        <div className="my-6 flex flex-wrap items-end justify-between gap-4">
          <SectionHeading
            title="كل الشركات"
            description={
              isLoading ? "جاري التحميل…" : `${formatNumber(companies?.length ?? 0)} شركة`
            }
          />
          <form
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              const value = String(
                new FormData(event.currentTarget).get("q") || "",
              ).trim();
              const next = new URLSearchParams(params);
              if (value) next.set("q", value);
              else next.delete("q");
              setLocation(`/companies${next.toString() ? `?${next}` : ""}`);
            }}
            className="relative w-full sm:w-72"
          >
            <Search
              className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--rp-ink-500)]"
              aria-hidden
            />
            <input
              name="q"
              aria-label="ابحث عن شركة"
              data-testid="input-company-search"
              defaultValue={q}
              type="search"
              className="h-11 w-full rounded-[var(--rp-r-1)] border border-[var(--rp-line-strong)] bg-white pe-3 ps-10 text-[15px]"
              placeholder="ابحث عن شركة"
            />
          </form>
        </div>

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((item) => (
              <div
                key={item}
                className="h-52 animate-pulse bg-[var(--rp-surface-2)]"
              />
            ))}
          </div>
        ) : error ? (
          <NoticeBox tone="error">تعذر جلب دليل الشركات. <button type="button" className="btn-outline" onClick={() => void refetch()}>إعادة المحاولة</button></NoticeBox>
        ) : companies?.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {companies.map((company) => (
              <article
                key={company.id}
                className="flex flex-col border border-[var(--rp-line)] bg-white p-5 hover:border-[var(--rp-line-strong)]"
              >
                <Link
                  href={`/companies/${company.slug}`}
                  data-testid={`link-company-${company.slug}`}
                  className="flex items-start gap-4 text-[var(--rp-ink-900)] no-underline"
                >
                  {company.logoUrl && <img src={company.logoUrl} alt="" className="h-14 w-14 shrink-0 object-contain" />}
                  <span className="min-w-0">
                    <span className="block text-[18px] font-bold">
                      {company.nameAr}
                    </span>
                    <span className="mt-1 block text-[13px] text-[var(--rp-ink-500)]">
                      {OFFER_CATEGORY_LABELS[company.category]}
                    </span>
                  </span>
                </Link>
                <dl className="mt-5 grid grid-cols-2 border-y border-[var(--rp-line)]">
                  <div className="py-3">
                    <dt className="text-[13px] text-[var(--rp-ink-500)]">
                      العروض المتاحة
                    </dt>
                    <dd className="text-[17px] font-bold tabular-nums">
                      {formatNumber(company.offersCount)}
                    </dd>
                  </div>
                  <div className="border-s border-[var(--rp-line)] py-3 ps-4">
                    <dt className="text-[13px] text-[var(--rp-ink-500)]">
                      أعلى خصم
                    </dt>
                    <dd className="text-[17px] font-bold tabular-nums">
                      {company.maxDiscountPercent !== null
                        ? formatPercent(company.maxDiscountPercent)
                        : "غير معلن"}
                    </dd>
                  </div>
                </dl>
                <div className="mt-auto pt-4">
                  <TrustLine
                    updatedAt={company.updatedAt}
                    source={company.source}
                  />
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState art="search"
            title="لا توجد نتائج"
            text="لم نعثر على شركة تطابق بحثك أو الفئة المختارة."
            action={
              <button
                type="button"
                className="btn-primary"
                onClick={() => setLocation("/companies")}
              >
                عرض كل الشركات
              </button>
            }
          />
        )}

        <nav className="mt-12 flex gap-6 border-t border-[var(--rp-line)] pt-6 text-[15px] font-semibold">
          <Link href="/offers">تصفح كل العروض</Link>
          <Link href="/cards">قارن البطاقات</Link>
        </nav>
      </div>
      </div>
      <RelatedGuides category="العروض" />
      </div>
    </div>
  );
}
