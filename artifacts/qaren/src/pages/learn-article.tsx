import { Link, useRoute } from "wouter";
import { getListCardsQueryKey, getListOffersQueryKey, getListPlatformsQueryKey, useListCards, useListOffers, useListPlatforms } from "@workspace/api-client-react";
import { EmptyState, NoticeBox } from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { ArticleLayout, NextStep, RelatedGuides, SummaryBox, TemplateSection } from "@/components/rp/template";
import { ProductRow } from "@/components/rp/product-row";
import { OfferRow } from "@/components/rp/offer-row";
import { PlatformRow } from "@/components/rp/platform-row";
import { ARTICLE_BY_SLUG, ARTICLES } from "@/lib/articles";
import { formatNumber } from "@/lib/format";
import "@/components/rp/hubs.css";
import { usePageMeta } from "@/lib/page-meta";
import { NAMES } from "@/lib/names";

export default function LearnArticle() {
  const [, params] = useRoute("/learn/:slug");
  const article = params?.slug && Object.hasOwn(ARTICLE_BY_SLUG, params.slug) ? ARTICLE_BY_SLUG[params.slug] : undefined;
  usePageMeta({ title: article?.title ?? "المقال غير موجود", description: article?.summary ?? null, noindex: !article });
  const cardParams = { category: article?.slug === "travel-card-guide" ? "travel" as const : article?.slug === "choose-cashback-card" ? "cashback" as const : article?.slug === "annual-fee-worth-it" ? "premium" as const : undefined };
  const cards = useListCards(cardParams, { query: { queryKey: getListCardsQueryKey(cardParams), enabled: article?.category === "البطاقات" } });
  const offers = useListOffers(undefined, { query: { queryKey: getListOffersQueryKey(), enabled: article?.category === "العروض" } });
  const platforms = useListPlatforms(undefined, { query: { queryKey: getListPlatformsQueryKey(), enabled: article?.category === "الاستثمار" } });
  if (!article) return <div className="rp-hub">
    <PageBand disclosure={false} title="المقال غير موجود" crumbs={[{ label: NAMES.learn, href: "/learn" }]} />
    <div className="rp-container rp-hub-content">
      <NoticeBox tone="error">لم نتمكن من العثور على المقال المطلوب. قد يكون الرابط قد تغيّر.</NoticeBox>
      <Link href="/learn" data-testid="link-learn-not-found" className="btn-primary mt-4 inline-flex">العودة إلى تعلّم</Link>
    </div>
  </div>;
  const related = ARTICLES.filter(item => item.slug !== article.slug && item.category === article.category);
  const hasListedOptions = article.category === "البطاقات" || article.category === "العروض" || article.category === "الاستثمار";
  const query = article.category === "البطاقات" ? cards : article.category === "العروض" ? offers : platforms;
  const toc = article.headings.map((label, index) => ({ id: `section-${index}`, label }));
  return <div className="rp-hub rp-hub--article">
    <PageBand disclosure={false} title={article.title} dek={article.summary} crumbs={[{ label: NAMES.learn, href: "/learn" }, { label: article.title }]}>
      <p>قراءة {formatNumber(article.minutes)} دقائق</p>
    </PageBand>
    <div className="rp-container rp-hub-content">
      <SummaryBox points={article.takeaways} />
      <ArticleLayout toc={toc}>
        <article className="rp-hub-prose">
          {article.body.map((body, index) => <section id={toc[index].id} key={toc[index].id}><h2>{toc[index].label}</h2><p>{body}</p></section>)}
          <p>تحقق من أحدث التفاصيل لدى الجهة المصدرة.</p>
          {article.category === "الاستثمار" && <NoticeBox>الاستثمار ينطوي على مخاطر، وقد تنخفض قيمة رأس المال. المعلومات ليست نصيحة استثمارية.</NoticeBox>}
        </article>
      </ArticleLayout>
      <NextStep title="خطوتك التالية" text="انتقل من قراءة الشروط إلى مقارنة الخيارات المتاحة." action={{ href: article.href, label: article.category === "التأمين" ? "قدّر تكلفة تأمينك" : article.category === "التمويل" ? "احسب قسطك" : "شوف الخيارات" }} />
      <Link href={article.href} data-testid="link-article-next-step" className="inline-flex min-h-11 items-center">قارن التفاصيل والشروط قبل الاختيار</Link>
      {/* Insurance and finance guides send readers to their hub's estimator instead (NextStep above). */}
      {hasListedOptions && <TemplateSection title="خيارات مرتبطة بهذا الدليل" description="من البيانات المتاحة في الدليل، وليست توصية شخصية.">
        {query.isLoading ? <div role="status" className="h-52 animate-pulse bg-[var(--rp-surface-2)]">جارٍ تحميل الخيارات…</div>
          : query.isError ? <NoticeBox tone="error">تعذر تحميل الخيارات. <button className="btn-outline" onClick={() => void query.refetch()}>إعادة المحاولة</button></NoticeBox>
          : !query.data?.length ? <EmptyState art="search" title="لا توجد خيارات منشورة" text="راجع الدليل لاحقاً للاطلاع على المستجدات." />
          : <div className="space-y-4">
            {article.category === "البطاقات" && cards.data?.slice(0, 3).map(card => <ProductRow key={card.id} card={card} variant="compact" />)}
            {article.category === "العروض" && offers.data?.slice(0, 3).map(offer => <OfferRow key={offer.id} offer={offer} variant="compact" />)}
            {article.category === "الاستثمار" && platforms.data?.slice(0, 3).map(platform => <PlatformRow key={platform.id} platform={platform} variant="compact" />)}
          </div>}
      </TemplateSection>}
      <RelatedGuides slugs={(related.length ? related : ARTICLES.filter(item => item.slug !== article.slug)).map(item => item.slug)} />
    </div>
  </div>;
}
