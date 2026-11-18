import { useMemo } from "react";
import { PageBand } from "@/components/rp/shell";
import {
  getListInsurancePlansQueryKey,
  getListLoanProductsQueryKey,
  getSearchQueryKey,
  useListInsurancePlans,
  useListLoanProducts,
  useSearch as useSearchApi,
} from "@workspace/api-client-react";
import { INSURANCE_TYPE_LABELS, LOAN_TYPE_LABELS } from "@/lib/labels";
import { aprRangeText, ProviderMark } from "@/components/rp/finance-ui";
import { Link, useLocation, useSearch } from "wouter";
import { Search } from "lucide-react";
import { formatNumber } from "@/lib/format";
import "@/components/rp/utility.css";
import { OfferRow } from "@/components/rp/offer-row";
import { PlatformRow } from "@/components/rp/platform-row";
import { ProductRow } from "@/components/rp/product-row";
import {
  BrandMark,
  EmptyState,
  NoticeBox,
  SectionHeading,
  TrustLine,
} from "@/components/rp/primitives";
import { BandArt } from "@/components/rp/band-art";
import { usePageMeta } from "@/lib/page-meta";
import type { ReactNode } from "react";
import { InsurancePointsChip, LoanPointsChip } from "@/components/rp/points";
import { CARDS_ONLY, INSURANCE_ENABLED, INVESTMENTS_ENABLED, LOANS_ENABLED, OFFERS_ENABLED, isClosed, openLinks } from "@/lib/features";
import { NAMES } from "@/lib/names";

// Searches into a section that is switched off (lib/features.ts) drop out; the card ones fill the row.
const POPULAR = openLinks([
  ["بطاقات كاش باك", "/cards?category=cashback"],
  ["عروض المطاعم", "/offers?category=dining"],
  ["بطاقات بدون رسوم", "/cards?category=no_fee"],
  ["منصات الاستثمار", "/investments"],
  ["التمويل الشخصي", "/loans?type=personal"],
  ["بطاقات الأميال", "/cards?category=miles"],
  ["بطاقات السفر", "/cards?category=travel"],
  [NAMES.ask, "/rayyan"],
] as const).slice(0, 5);

const WHAT = CARDS_ONLY ? "ابحث باسم البطاقة أو البنك." : "ابحث عن بطاقة أو عرض أو شركة أو منصة استثمار أو تأمين أو تمويل.";

export default function SearchPage() {
  usePageMeta({ title: "البحث", description: WHAT });
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const q = params.get("q") || "";
  const {
    data: found,
    isLoading,
    error,
  } = useSearchApi(
    { q },
    {
      query: {
        enabled: q.trim().length > 0,
        queryKey: getSearchQueryKey({ q }),
      },
    },
  );
  // The server searches everything it holds; what belongs to a switched-off section is left out here.
  const results = useMemo(() => {
    if (!found) return found;
    const kept = {
      ...found,
      offers: OFFERS_ENABLED ? found.offers : [],
      companies: OFFERS_ENABLED ? found.companies : [],
      platforms: INVESTMENTS_ENABLED ? found.platforms : [],
      intent: found.intent && !isClosed(found.intent.href) ? found.intent : undefined,
    };
    const all = OFFERS_ENABLED && INVESTMENTS_ENABLED;
    return { ...kept, totalCount: all ? found.totalCount : kept.cards.length + kept.offers.length + kept.companies.length + kept.platforms.length };
  }, [found]);
  const finderParams = { q: q.trim(), limit: 6 };
  const enabled = q.trim().length > 0;
  const insurance = useListInsurancePlans(finderParams, {
    query: { enabled: enabled && INSURANCE_ENABLED, queryKey: getListInsurancePlansQueryKey(finderParams) },
  });
  const loans = useListLoanProducts(finderParams, {
    query: { enabled: enabled && LOANS_ENABLED, queryKey: getListLoanProductsQueryKey(finderParams) },
  });
  const insuranceHits = insurance.data ?? [];
  const loanHits = loans.data ?? [];
  const hasResults =
    !!results &&
    (results.cards.length > 0 ||
      results.offers.length > 0 ||
      results.companies.length > 0 ||
      results.platforms.length > 0 ||
      insuranceHits.length > 0 ||
      loanHits.length > 0);

  return (
    <div className="rp-utility"><PageBand art={<BandArt illus="empty-search" />} disclosure={false} title="البحث في ريال+" dek={WHAT} crumbs={[{ label: "البحث" }]} /><div className="rp-container py-10">
      <header className="border-b border-[var(--rp-line)] pb-8">
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            const value = String(
              new FormData(event.currentTarget).get("q") || "",
            ).trim();
            setLocation(`/search?q=${encodeURIComponent(value)}`);
          }}
          className="relative mt-6 max-w-3xl"
        >
          <Search
            className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--rp-ink-500)]"
            aria-hidden
          />
          <input
            key={q}
            name="q"
            data-testid="input-search"
            defaultValue={q}
            type="search"
            aria-label="كلمة البحث"
            className="h-14 w-full rounded-[4px] border border-[var(--rp-line-strong)] bg-white pe-24 ps-12 text-[17px]"
            placeholder={CARDS_ONLY ? "اسم البطاقة أو البنك" : "ابحث عن بطاقة، شركة، منصة أو عرض"}
          />
          <button
            type="submit"
            data-testid="button-search-submit"
            className="btn-primary absolute end-1.5 top-1/2 -translate-y-1/2"
          >
            بحث
          </button>
        </form>
      </header>

      <div className="py-8">
        {results?.intent && <aside className="rp-utility-intent"><p>بحث ذكي</p><Link href={results.intent.href} data-testid="link-search-intent">{results.intent.labelAr} ←</Link></aside>}
        {!q ? (
          <EmptySearch
            title="ابدأ بكلمة بحث"
            text="جرّب أحد عمليات البحث الشائعة."
          />
        ) : isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-44 animate-pulse bg-[var(--rp-surface-2)]"
              />
            ))}
          </div>
        ) : error || !results ? (
          <NoticeBox tone="error">تعذر إكمال البحث. حاول مرة أخرى.</NoticeBox>
        ) : !hasResults ? (
          <EmptySearch
            title={`لا توجد نتائج لـ«${q}»`}
            text="جرّب كلمة أقصر أو تصفح أحد الأقسام الشائعة."
          />
        ) : (
          <div className="space-y-14">
            <p className="text-[15px] text-[var(--rp-ink-500)]">
              {formatNumber(results.totalCount + insuranceHits.length + loanHits.length)} نتيجة لـ«{q}»
            </p>

            {results.cards.length > 0 && (
              <section>
                <SectionHeading
                  title={`البطاقات (${formatNumber(results.cards.length)})`}
                  href={`/cards?q=${encodeURIComponent(q)}`}
                  linkLabel="عرض الكل"
                />
                <div className="mt-5 space-y-4">
                  {results.cards.map((card) => (
                    <ProductRow key={card.id} card={card} variant="compact" />
                  ))}
                </div>
              </section>
            )}

            {results.offers.length > 0 && (
              <section>
                <SectionHeading
                  title={`العروض (${formatNumber(results.offers.length)})`}
                  href={`/offers?q=${encodeURIComponent(q)}`}
                  linkLabel="عرض الكل"
                />
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {results.offers.map((offer) => (
                    <OfferRow key={offer.id} offer={offer} variant="compact" />
                  ))}
                </div>
              </section>
            )}

            {results.companies.length > 0 && (
              <section>
                <SectionHeading
                  title={`الشركات (${formatNumber(results.companies.length)})`}
                  href={`/companies?q=${encodeURIComponent(q)}`}
                  linkLabel="عرض الكل"
                />
                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {results.companies.map((company) => (
                    <article
                      key={company.id}
                      className="border border-[var(--rp-line)] p-4"
                    >
                      <Link
                        href={`/companies/${company.slug}`}
                        data-testid={`link-company-${company.slug}`}
                        className="flex items-center gap-3 text-[var(--rp-ink-900)] no-underline"
                      >
                        {company.logoUrl && <BrandMark
                          name={company.nameAr}
                          src={company.logoUrl}
                          color={company.brandColor}
                          size={52}
                        />}
                        <span>
                          <b className="block text-[17px]">{company.nameAr}</b>
                          <span className="text-[13px] text-[var(--rp-ink-500)]">
                            {formatNumber(company.offersCount)} عروض متاحة
                          </span>
                        </span>
                      </Link>
                      <div className="mt-4">
                        <TrustLine
                          updatedAt={company.updatedAt}
                          source={company.source}
                        />
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {results.platforms.length > 0 && (
              <section>
                <SectionHeading
                  title={`المنصات (${formatNumber(results.platforms.length)})`}
                  href={`/investments?q=${encodeURIComponent(q)}`}
                  linkLabel="عرض الكل"
                />
                <div className="mt-5 space-y-4">
                  {results.platforms.map((platform) => (
                    <PlatformRow
                      key={platform.id}
                      platform={platform}
                      source="search"
                      variant="compact"
                    />
                  ))}
                </div>
              </section>
            )}

            {insuranceHits.length > 0 && (
              <section data-testid="search-insurance">
                <SectionHeading title={`التأمين (${formatNumber(insuranceHits.length)})`} href="/insurance" linkLabel="كل التأمين" />
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {insuranceHits.map((plan) => (
                    <FinanceHit key={plan.id} href={`/insurance/${plan.slug}`} testId={`link-search-insurance-${plan.slug}`} name={plan.nameAr} provider={plan.providerNameAr} color={plan.brandColor} meta={INSURANCE_TYPE_LABELS[plan.type]} points={<InsurancePointsChip plan={plan} />} />
                  ))}
                </div>
              </section>
            )}

            {loanHits.length > 0 && (
              <section data-testid="search-loans">
                <SectionHeading title={`التمويل (${formatNumber(loanHits.length)})`} href="/loans" linkLabel="كل التمويل" />
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {loanHits.map((loan) => (
                    <FinanceHit key={loan.id} href={`/loans/${loan.slug}`} testId={`link-search-loan-${loan.slug}`} name={loan.nameAr} provider={loan.providerNameAr} color={loan.brandColor} meta={`${LOAN_TYPE_LABELS[loan.type]} · النسبة السنوية ${aprRangeText(loan)}`} points={<LoanPointsChip product={loan} />} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div></div>
  );
}

function FinanceHit({ href, testId, name, provider, color, meta, points }: { href: string; testId: string; name: string; provider: string; color: string; meta: string; points?: ReactNode }) {
  // The points chip is its own link, so it sits beside the result link rather than inside it.
  return (
    <div className="flex flex-col gap-2 border border-[var(--rp-line)] p-4">
      <Link href={href} data-testid={testId} className="flex items-center gap-3 text-[var(--rp-ink-900)] no-underline">
        <ProviderMark name={provider} color={color} size={64} />
        <span className="min-w-0">
          <b className="block text-[17px]">{name}</b>
          <span className="block text-[15px] text-[var(--rp-ink-500)]">{provider} · {meta}</span>
        </span>
      </Link>
      {points && <div className="ps-[76px]">{points}</div>}
    </div>
  );
}

function EmptySearch({ title, text }: { title: string; text: string }) {
  return (
    <EmptyState art="search"
      title={title}
      text={text}
      action={
        <nav
          aria-label="عمليات بحث شائعة"
          className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-[15px] font-semibold"
        >
          {POPULAR.map(([label, href]) => (
            <Link key={href} href={href}>
              {label}
            </Link>
          ))}
        </nav>
      }
    />
  );
}
