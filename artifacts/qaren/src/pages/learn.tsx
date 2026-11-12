import { ChevronLeft } from "lucide-react";
import { Link } from "wouter";
import {
  ArticleCard,
  SectionHeading,
  StickyToc,
} from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { ARTICLES } from "@/lib/articles";
import "@/components/rp/hubs.css";
import { BandArt } from "@/components/rp/band-art";
import { usePageMeta } from "@/lib/page-meta";
import { CARDS_ONLY } from "@/lib/features";

const ALL_CATEGORIES = ["البطاقات", "الاستثمار", "العروض", "التأمين", "التمويل"] as const;
// Only the topics that still have articles: a switched-off section takes its articles with it (lib/articles.ts).
const CATEGORIES = ALL_CATEGORIES.filter((category) => ARTICLES.some((article) => article.category === category));
const CATEGORY_IDS: Record<(typeof ALL_CATEGORIES)[number], string> = {
  البطاقات: "cards",
  الاستثمار: "investing",
  العروض: "offers",
  التأمين: "insurance",
  التمويل: "loans",
};
const TOC = CATEGORIES.map((label) => ({ id: CATEGORY_IDS[label], label }));

export default function Learn() {
  usePageMeta(CARDS_ONLY
    ? { title: "تعلم قبل ما تختار: أدلة البطاقات", description: "مقالات قصيرة عملية تجيب عن أسئلة الناس الحقيقية عن البطاقات: الكاش باك، النقاط، الأميال، الرسوم والسفر." }
    : { title: "تعلم قبل ما تختار: أدلة البطاقات والاستثمار والعروض", description: "مقالات قصيرة عملية تجيب عن أسئلة الناس الحقيقية عن البطاقات والاستثمار والعروض والتأمين والتمويل." });
  return (
    <div className="rp-hub">
      <PageBand art={<BandArt illus="book" />} disclosure={false}
        title="تعلم قبل ما تختار"
        dek={CARDS_ONLY ? "مقالات عملية تساعدك على قراءة الرسوم والمكافآت والشروط بلغة واضحة، قبل ما تختار بطاقتك." : "مقالات عملية تساعدك على قراءة الرسوم والمكافآت والعوائد والشروط بلغة واضحة، قبل أن تتخذ قرارك."}
        crumbs={[{ label: "تعلم" }]}
      />

      <div className="rp-container rp-hub-content">
        <section className="rp-hub-featured" aria-label="الدليل المختار">
          <ArticleCard {...ARTICLES[0]} href={`/learn/${ARTICLES[0].slug}`} />
        </section>
        <div className={CATEGORIES.length > 1 ? "grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]" : "grid gap-8"}>
        <div className="rp-hub-topic-list min-w-0">
          {CATEGORIES.map((category, index) => (
            <section key={category} id={TOC[index].id} className="scroll-mt-24">
              <SectionHeading title={category} rule />
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {ARTICLES.filter(
                  (article) => article.category === category,
                ).map((article) => (
                  <ArticleCard
                    key={article.slug}
                    category={article.category}
                    title={article.title}
                    summary={article.summary}
                    minutes={article.minutes}
                    href={`/learn/${article.slug}`}
                  />
                ))}
              </div>
            </section>
          ))}

          <section className="border-t border-[var(--rp-line)] pt-8">
            <h2 className="text-[22px] font-bold md:text-[24px]">كيف نقارن؟</h2>
            <p className="mt-2 max-w-2xl text-[17px] leading-8 text-[var(--rp-ink-700)]">
              {CARDS_ONLY ? "نوضح طريقة حساب قيمة كل بطاقة وحدود المقارنة. تحقق من أحدث التفاصيل لدى البنك المصدر." : "نوضح طريقة حساب القيمة وحدود المقارنة، ولا نفترض عائداً استثمارياً لم تنشره المنصة. تحقق من أحدث التفاصيل لدى الجهة المصدرة."}
            </p>
            <Link
              href="/how-we-compare"
              data-testid="link-learn-methodology"
              className="mt-4 inline-flex items-center gap-1 text-[15px] font-semibold"
            >
              اقرأ منهجية ريال بلس
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </Link>
          </section>
        </div>

        {CATEGORIES.length > 1 && <aside>
          <StickyToc items={TOC} title="تصنيفات المقالات" />
        </aside>}
        </div>
      </div>
    </div>
  );
}
