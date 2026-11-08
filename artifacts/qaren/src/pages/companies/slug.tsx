import { useMemo } from "react";
import {
  getListCompanyOffersQueryKey,
  type CardRef,
  type Offer,
  useGetCompany,
  useListCompanies,
  useListCompanyOffers,
} from "@workspace/api-client-react";
import { Link, useRoute } from "wouter";
import { ExternalLink } from "lucide-react";
import { FavoriteButton } from "@/components/shared/favorite-button";
import { OfferRow } from "@/components/rp/offer-row";
import {
  DataTable,
  EmptyState,
  NoticeBox,
  PickLabel,
  SectionHeading,
  StickyToc,
  TrustLine,
  type DataColumn,
} from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { OFFER_CATEGORY_LABELS } from "@/lib/labels";
import { formatDate, formatNumber, formatPercent, formatSAR } from "@/lib/format";
import { FactGrid } from "@/components/rp/primitives";
import { RelatedGuides } from "@/components/rp/template";
import "@/components/rp/hubs.css";
import { isNotFoundError, usePageMeta } from "@/lib/page-meta";

type OfferCardRow = {
  key: string;
  offer: Offer;
  card: CardRef | null;
};

const TOC = [
  { id: "best", label: "أعلى خصم معلن حالياً" },
  { id: "table", label: "جدول البطاقات والعروض" },
  { id: "best-card", label: "وش أفضل بطاقة؟" },
  { id: "offers", label: "كل العروض" },
  { id: "similar", label: "شركات مشابهة" },
];

export default function CompanyDetail() {
  const [, params] = useRoute("/companies/:slug");
  const slug = params?.slug || "";
  const { data: company, isLoading, error } = useGetCompany(slug);
  usePageMeta({
    title: company ? `عروض ${company.nameAr}` : null,
    description: company ? (company.descriptionAr || `العروض والخصومات المتاحة لدى ${company.nameAr} على البطاقات البنكية، مع تاريخ انتهاء كل عرض.`) : null,
    noindex: isNotFoundError(error),
  });
  const { data: offers, isLoading: offersLoading, isError: offersError, refetch: refetchOffers } = useListCompanyOffers(
    slug,
    {
      query: {
        enabled: !!slug,
        queryKey: getListCompanyOffersQueryKey(slug),
      },
    },
  );
  const { data: companies } = useListCompanies();

  const sortedOffers = useMemo(
    () =>
      [...(offers ?? [])].sort(
        (a, b) =>
          (b.discountPercent ?? -1) - (a.discountPercent ?? -1) ||
          (b.maxDiscount ?? -1) - (a.maxDiscount ?? -1),
      ),
    [offers],
  );
  const best = sortedOffers[0];
  const rows = useMemo<OfferCardRow[]>(
    () =>
      (offers ?? []).flatMap<OfferCardRow>((offer) =>
        offer.eligibleCards.length
          ? offer.eligibleCards.map((card) => ({
              key: `${offer.id}-${card.id}`,
              offer,
              card,
            }))
          : [{ key: `${offer.id}-all`, offer, card: null }],
      ),
    [offers],
  );
  const cardStats = useMemo(() => {
    const counts = new Map<
      number,
      { card: CardRef; count: number; highest: number }
    >();
    for (const offer of offers ?? []) {
      for (const card of offer.eligibleCards) {
        const current = counts.get(card.id);
        counts.set(card.id, {
          card,
          count: (current?.count ?? 0) + 1,
          highest: Math.max(
            current?.highest ?? -1,
            offer.discountPercent ?? -1,
          ),
        });
      }
    }
    return [...counts.values()].sort(
      (a, b) => b.highest - a.highest || b.count - a.count,
    );
  }, [offers]);
  const similar = useMemo(
    () =>
      (companies ?? [])
        .filter(
          (item) =>
            item.id !== company?.id && item.category === company?.category,
        )
        .slice(0, 4),
    [companies, company],
  );

  if (isLoading) {
    return (
      <div className="rp-hub">
      <PageBand title="جارٍ تحميل الشركة" crumbs={[{ label: "دليل الشركات", href: "/companies" }]} />
      <div className="rp-container space-y-5 py-12" role="status" aria-label="جارٍ تحميل الشركة">
        <div className="h-12 w-2/3 animate-pulse bg-[var(--rp-surface-2)]" />
        <div className="h-64 animate-pulse bg-[var(--rp-surface-2)]" />
      </div>
      </div>
    );
  }
  if (error || !company) {
    return (
      <div className="rp-hub">
      <PageBand title="الشركة غير موجودة" crumbs={[{ label: "دليل الشركات", href: "/companies" }]} />
      <div className="rp-container py-16">
        <NoticeBox tone="error">لم نتمكن من العثور على الشركة.</NoticeBox>
        <Link
          href="/companies"
          className="btn-primary mt-4 inline-flex no-underline"
        >
          العودة إلى دليل الشركات
        </Link>
      </div>
      </div>
    );
  }

  const columns: DataColumn<OfferCardRow>[] = [
    {
      key: "card",
      header: "البنك / البطاقة",
      cell: ({ card, offer }) =>
        card ? (
          <div>
            <Link href={`/cards/${card.slug}`} className="font-bold">
              {card.nameAr}
            </Link>
            <p className="text-[13px] text-[var(--rp-ink-500)]">
              {card.bankNameAr}
            </p>
          </div>
        ) : (
          <div>
            <Link href={`/offers/${offer.id}`} className="font-bold">
              {offer.bankNameAr || "غير مرتبطة ببطاقة محددة"}
            </Link>
            <p className="max-w-56 text-[13px] text-[var(--rp-ink-500)]">
              {offer.eligibilityAr}
            </p>
          </div>
        ),
    },
    {
      key: "discount",
      header: "الخصم",
      cell: ({ offer }) => (
        <Link href={`/offers/${offer.id}`} className="font-bold">
          {offer.discountPercent !== null
            ? formatPercent(offer.discountPercent)
            : offer.discountValueAr}
        </Link>
      ),
    },
    {
      key: "max",
      header: "الحد الأقصى",
      cell: ({ offer }) =>
        offer.maxDiscount !== null ? formatSAR(offer.maxDiscount) : "غير معلن",
    },
    {
      key: "min",
      header: "الحد الأدنى للإنفاق",
      cell: ({ offer }) =>
        offer.minSpend !== null ? formatSAR(offer.minSpend) : "غير معلن",
    },
    {
      key: "expiry",
      header: "ينتهي",
      cell: ({ offer }) =>
        offer.expiresAt ? formatDate(offer.expiresAt) : "غير معلن",
    },
  ];

  return (
    <div className="rp-hub">
      <PageBand
        updated={formatDate([company, ...(offers ?? [])].reduce((date, record) => record.updatedAt > date ? record.updatedAt : date, ""))}
        title={company.nameAr}
        dek={
          company.descriptionAr ||
          `كل عروض ${company.nameAr} النشطة، مع البطاقة والبنك وشروط الإنفاق وتاريخ الانتهاء.`
        }
        crumbs={[
          { label: "دليل الشركات", href: "/companies" },
          { label: company.nameAr },
        ]}
      >{company.logoUrl && <img className="rp-hub-logo" src={company.logoUrl} alt={`شعار ${company.nameAr}`} />}</PageBand>

      <div className="rp-container grid gap-10 py-8 lg:grid-cols-[minmax(0,768px)_300px]">
        <div className="min-w-0 space-y-12">
          <FactGrid facts={[
            { label: "العروض النشطة", value: offersLoading ? "جارٍ التحميل…" : offersError ? "تعذر التحميل" : formatNumber(offers?.length ?? 0) },
            { label: "الفئة", value: OFFER_CATEGORY_LABELS[company.category] },
            { label: "الموقع الرسمي", value: company.website ? <a href={company.website} target="_blank" rel="noreferrer">زيارة الموقع <ExternalLink size={16} aria-hidden /></a> : "غير معلن" },
          ]} />

          <section
            id="best"
            className="scroll-mt-24 border border-[var(--rp-line)] p-5 md:p-7"
          >
            <div className="rp-hub-institution-top flex items-start justify-between gap-4">
              <div className="rp-hub-institution-top flex min-w-0 items-start gap-4">
                {company.logoUrl && <img className="rp-hub-logo" src={company.logoUrl} alt="" />}
                <div className="min-w-0">
                  {best?.discountPercent != null && <PickLabel reason="أعلى خصم نسبي معلن حالياً" />}
                  {best ? (
                    <>
                      <p className="mt-4 text-[44px] font-bold leading-none tabular-nums text-[var(--rp-green-700)]">
                        {best.discountValueAr}
                      </p>
                      <p className="mt-3 text-[17px] font-semibold">
                        {best.eligibilityAr}
                      </p>
                    </>
                  ) : (
                    <p className="mt-4 text-[17px] text-[var(--rp-ink-500)]">
                      {offersLoading ? "جارٍ تحميل العروض…" : offersError ? "تعذر تحميل العروض." : "لا يوجد عرض نشط حالياً."}
                    </p>
                  )}
                </div>
              </div>
              <FavoriteButton entityType="company" entityId={company.id} />
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              {best && (
                <Link
                  href={`/offers/${best.id}`}
                  className="btn-primary inline-flex no-underline"
                >
                  تفاصيل العرض
                </Link>
              )}
              {company.website && (
                <a
                  href={company.website}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-outline inline-flex items-center gap-1 no-underline"
                >
                  موقع الشركة
                  <ExternalLink className="h-4 w-4" aria-hidden />
                </a>
              )}
            </div>
            <div className="mt-5">
              <TrustLine
                updatedAt={best?.updatedAt ?? company.updatedAt}
                source={best?.source ?? company.source}
              />
            </div>
          </section>

          <section id="table" className="scroll-mt-24">
            <SectionHeading
              title="البطاقات والعروض المتاحة"
              description="كل صف يمثل عرضاً واحداً وبطاقة مؤهلة واحدة؛ كل شروط الصف مأخوذة من العرض نفسه."
            />
            <div className="mt-5">
              {offersError ? <NoticeBox tone="error">تعذر تحميل العروض. <button className="btn-outline" onClick={() => void refetchOffers()}>إعادة المحاولة</button></NoticeBox> : offersLoading ? (
                <div className="h-52 animate-pulse bg-[var(--rp-surface-2)]" />
              ) : (
                <DataTable
                  columns={columns}
                  rows={rows}
                  rowKey={(row) => row.key}
                  caption={`عروض ${company.nameAr} حسب البطاقة`}
                  empty="لا توجد عروض نشطة لهذه الشركة حالياً."
                />
              )}
            </div>
          </section>

          <section id="best-card" className="scroll-mt-24">
            <SectionHeading title={`أي بطاقة مرتبطة بأعلى خصم نسبي لدى ${company.nameAr}؟`} rule />
            <p className="mt-4 text-[17px] leading-8 text-[var(--rp-ink-700)]">
              {cardStats[0]
                ? `بحسب العروض المنشورة حالياً، بطاقة ${cardStats[0].card.nameAr} من ${cardStats[0].card.bankNameAr} ترتبط بـ${formatNumber(cardStats[0].count)} ${cardStats[0].count === 1 ? "عرض" : "عروض"}، وأعلى خصم نسبي لها ${cardStats[0].highest >= 0 ? formatPercent(cardStats[0].highest) : "غير معلن"}. نرتب هنا بالخصم النسبي ثم عدد العروض عند التعادل. راجع شروط كل عرض لأن الحد الأدنى وسقف الخصم قد يغيّران قيمة التوفير الفعلية.`
                : `لا توجد بطاقة محددة مرتبطة بعروض ${company.nameAr} حالياً. راجع الأهلية في كل عرض، فقد يكون متاحاً لجميع بطاقات بنك معيّن أو لجميع العملاء.`}
            </p>
          </section>

          <section id="offers" className="scroll-mt-24">
            <SectionHeading title={`كل عروض ${company.nameAr}`} />
            <div className="mt-5 space-y-4">
              {offersError ? <NoticeBox tone="error">تعذر تحميل العروض. <button className="btn-outline" onClick={() => void refetchOffers()}>إعادة المحاولة</button></NoticeBox> : offersLoading ? <div role="status" className="h-52 animate-pulse bg-[var(--rp-surface-2)]">جارٍ تحميل العروض…</div> : sortedOffers.length ? (
                sortedOffers.map((offer) => (
                  <OfferRow key={offer.id} offer={offer} />
                ))
              ) : (
                <EmptyState art="search"
                  title="لا توجد عروض نشطة"
                  text="ارجع لاحقاً للاطلاع على أحدث العروض."
                />
              )}
            </div>
          </section>

          <section id="similar" className="scroll-mt-24">
            <SectionHeading
              title="شركات مشابهة"
              description={`شركات أخرى في فئة ${OFFER_CATEGORY_LABELS[company.category]}.`}
              href={`/companies?category=${company.category}`}
              linkLabel="عرض الكل"
            />
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {similar.map((item) => (
                <article
                  key={item.id}
                  className="border border-[var(--rp-line)] p-4 hover:border-[var(--rp-line-strong)]"
                >
                  <Link
                    href={`/companies/${item.slug}`}
                    className="flex items-center gap-3 text-[var(--rp-ink-900)] no-underline"
                  >
                    {item.logoUrl && <img src={item.logoUrl} alt="" className="h-12 w-12 shrink-0 object-contain" />}
                    <span>
                      <b className="block">{item.nameAr}</b>
                      <span className="text-[13px] text-[var(--rp-ink-500)]">
                        {formatNumber(item.offersCount)} عروض
                      </span>
                    </span>
                  </Link>
                  <div className="mt-3">
                    <TrustLine
                      updatedAt={item.updatedAt}
                      source={item.source}
                    />
                  </div>
                </article>
              ))}
            </div>
          </section>

          <nav className="flex gap-6 border-t border-[var(--rp-line)] pt-6 text-[15px] font-semibold">
            <Link href="/companies">دليل الشركات</Link>
            <Link href="/offers">كل العروض</Link>
          </nav>
          <RelatedGuides category="العروض" />
        </div>
        <aside>
          <StickyToc items={TOC} />
        </aside>
      </div>
    </div>
  );
}
