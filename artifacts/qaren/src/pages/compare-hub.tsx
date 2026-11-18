import { useMemo } from "react";
import { getListPlatformsQueryKey, useListCards, useListPlatforms } from "@workspace/api-client-react";
import { Link } from "wouter";
import { ChevronLeft, X } from "lucide-react";
import {
  BrandMark,
  CardRender,
  SectionHeading,
  TrustLine,
} from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { useCompare } from "@/hooks/use-compare";
import { RelatedTools } from "@/components/rp/template";
import "@/components/rp/compare.css";
import { BandArt } from "@/components/rp/band-art";
import { usePageMeta } from "@/lib/page-meta";
import { CARDS_ONLY, INVESTMENTS_ENABLED, isClosed } from "@/lib/features";
import { NAMES } from "@/lib/names";

export default function CompareHub() {
  usePageMeta(CARDS_ONLY ? { title: "قارن البطاقات قبل ما تقرر", description: "قارن البطاقات الائتمانية جنب بعض: الرسوم والمكافآت والسفر والحماية." } : { title: "قارن قبل ما تقرر", description: "قارن البطاقات الائتمانية ومنصات الاستثمار وخطط التأمين ومنتجات التمويل جنباً إلى جنب." });
  const {
    cardIds,
    platformIds,
    toggleCard,
    togglePlatform,
    clearCards,
    clearPlatforms,
  } = useCompare();
  const { data: cards } = useListCards({ limit: 200 });
  const { data: platforms } = useListPlatforms({ limit: 100 }, { query: { enabled: INVESTMENTS_ENABLED, queryKey: getListPlatformsQueryKey({ limit: 100 }) } });
  const selectedCards = useMemo(
    () =>
      cardIds
        .map((id) => cards?.find((card) => card.id === id))
        .filter((card): card is NonNullable<typeof card> => !!card),
    [cardIds, cards],
  );
  const selectedPlatforms = useMemo(
    () =>
      platformIds
        .map((id) => platforms?.find((platform) => platform.id === id))
        .filter(
          (platform): platform is NonNullable<typeof platform> => !!platform,
        ),
    [platformIds, platforms],
  );
  const popularPairs = useMemo(() => {
    if (!cards) return [];
    const ranked = [...cards]
      .sort((a, b) => b.popularityScore - a.popularityScore)
      .slice(0, 4);
    return [
      [ranked[0], ranked[1]],
      [ranked[0], ranked[2]],
      [ranked[1], ranked[3]],
    ].filter(
      (
        pair,
      ): pair is [
        NonNullable<(typeof ranked)[number]>,
        NonNullable<(typeof ranked)[number]>,
      ] => !!pair[0] && !!pair[1] && pair[0].id !== pair[1].id,
    );
  }, [cards]);
  return (
    <div className="rp-compare">
      <PageBand art={<BandArt illus="compare" />}
        title="قارن قبل ما تقرر"
        dek={CARDS_ONLY ? "حط بطاقاتك جنب بعض، وشوف فرق الرسوم والمكافآت والمزايا قبل ما تقرر." : "ضع خياراتك جنباً إلى جنب لتفهم فرق الرسوم والمكافآت والمخاطر قبل اتخاذ القرار."}
        crumbs={[{ label: "المقارنات" }]}
      />
      <div className="rp-container py-8">
        <div className={INVESTMENTS_ENABLED ? "mt-6 grid gap-6 lg:grid-cols-2" : "mt-6 grid gap-6"}>
          <section className="flex flex-col border border-[var(--rp-line)] bg-white p-5 md:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--rp-line)] pb-4">
              <div>
                <h2 className="text-[24px] font-bold">البطاقات</h2>
                <p className="mt-1 text-[15px] text-[var(--rp-ink-500)]">
                  الرسوم والمكافآت والسفر والحماية
                </p>
              </div>
              <span className="text-[13px] font-semibold text-[var(--rp-ink-500)]">
                {cardIds.length} من 4
              </span>
            </div>

            <div className="flex-1">
              {selectedCards.length ? (
                <ul className="divide-y divide-[var(--rp-line)]">
                  {selectedCards.map((card) => (
                    <li key={card.id} className="py-4">
                      <div className="flex items-start gap-3">
                        <CardRender
                          size="sm"
                          color={card.cardArtColor}
                          bankName={card.bank.nameAr} bank={card.bank}
                          cardName={card.nameAr}
                          imageUrl={card.imageUrl}
                          network={card.network}
                          tier={card.tier}
                        />
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/cards/${card.slug}`}
                            className="font-bold text-[var(--rp-ink-900)]"
                          >
                            {card.nameAr}
                          </Link>
                          <p className="text-[13px] text-[var(--rp-ink-500)]">
                            {card.bank.nameAr}
                          </p>
                        </div>
                        <button
                          type="button"
                          data-testid={`button-remove-card-${card.id}`}
                          onClick={() => toggleCard(card.id, false)}
                          aria-label={`إزالة ${card.nameAr}`}
                          className="grid h-11 w-11 place-items-center"
                        >
                          <X className="h-4 w-4" aria-hidden />
                        </button>
                      </div>
                      <div className="mt-3">
                        <TrustLine
                          updatedAt={card.updatedAt}
                          source={card.source}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-8 text-[15px] leading-7 text-[var(--rp-ink-500)]">
                  لم تختر بطاقات بعد. ابدأ من صفحة البطاقات وأضف ما يصل إلى 4
                  خيارات.
                </p>
              )}
            </div>

            <div className="mt-5 flex flex-wrap gap-3 border-t border-[var(--rp-line)] pt-5">
              <Link
                href={`/cards/compare?ids=${cardIds.join(",")}`}
                data-testid="link-compare-selected-cards"
                className={`btn-primary no-underline ${cardIds.length < 2 ? "pointer-events-none opacity-50" : ""}`}
              >
                قارن البطاقات
              </Link>
              <Link href="/cards" className="btn-outline no-underline">
                {cardIds.length ? "إضافة بطاقة" : "تصفح البطاقات"}
              </Link>
              {cardIds.length > 0 && (
                <button
                  type="button"
                  data-testid="button-clear-cards"
                  onClick={clearCards}
                  className="min-h-11 text-[14px] font-semibold text-[var(--rp-link)]"
                >
                  مسح
                </button>
              )}
            </div>
          </section>

          {INVESTMENTS_ENABLED && (
          <section className="flex flex-col border border-[var(--rp-line)] bg-white p-5 md:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--rp-line)] pb-4">
              <div>
                <h2 className="text-[24px] font-bold">المنصات</h2>
                <p className="mt-1 text-[15px] text-[var(--rp-ink-500)]">
                  الحد الأدنى والرسوم والسيولة والترخيص
                </p>
              </div>
              <span className="text-[13px] font-semibold text-[var(--rp-ink-500)]">
                {platformIds.length} من 4
              </span>
            </div>

            <div className="flex-1">
              {selectedPlatforms.length ? (
                <ul className="divide-y divide-[var(--rp-line)]">
                  {selectedPlatforms.map((platform) => (
                    <li key={platform.id} className="py-4">
                      <div className="flex items-start gap-3">
                        <BrandMark
                          name={platform.nameAr}
                          color={platform.brandColor}
                          size={48}
                        />
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/investments/${platform.slug}`}
                            className="font-bold text-[var(--rp-ink-900)]"
                          >
                            {platform.nameAr}
                          </Link>
                          <p className="text-[13px] text-[var(--rp-ink-500)]">
                            {platform.licenseAr}
                          </p>
                        </div>
                        <button
                          type="button"
                          data-testid={`button-remove-platform-${platform.id}`}
                          onClick={() => togglePlatform(platform.id, false)}
                          aria-label={`إزالة ${platform.nameAr}`}
                          className="grid h-11 w-11 place-items-center"
                        >
                          <X className="h-4 w-4" aria-hidden />
                        </button>
                      </div>
                      <div className="mt-3">
                        <TrustLine
                          updatedAt={platform.updatedAt}
                          source={platform.source}
                          sourceUrl={platform.sourceUrl}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-8 text-[15px] leading-7 text-[var(--rp-ink-500)]">
                  لم تختر منصات بعد. ابدأ من صفحة الاستثمار وأضف ما يصل إلى 4
                  خيارات.
                </p>
              )}
            </div>

            <div className="mt-5 flex flex-wrap gap-3 border-t border-[var(--rp-line)] pt-5">
              <Link
                href={`/investments/compare?ids=${platformIds.join(",")}`}
                data-testid="link-compare-selected-platforms"
                className={`btn-primary no-underline ${platformIds.length < 2 ? "pointer-events-none opacity-50" : ""}`}
              >
                قارن المنصات
              </Link>
              <Link href="/investments" className="btn-outline no-underline">
                {platformIds.length ? "إضافة منصة" : "تصفح المنصات"}
              </Link>
              {platformIds.length > 0 && (
                <button
                  type="button"
                  data-testid="button-clear-platforms"
                  onClick={clearPlatforms}
                  className="min-h-11 text-[14px] font-semibold text-[var(--rp-link)]"
                >
                  مسح
                </button>
              )}
            </div>
          </section>
          )}
        </div>

        <section className="mt-14">
          <SectionHeading
            title="مقارنات شائعة"
            description="مقارنات بين البطاقات الأكثر مشاهدة حالياً."
          />
          <ul className="mt-5 divide-y divide-[var(--rp-line)] border-y border-[var(--rp-line)]">
            {popularPairs.map(([first, second]) => (
              <li key={`${first.id}-${second.id}`}>
                <Link
                  href={`/cards/compare?ids=${first.id},${second.id}`}
                  data-testid={`link-popular-compare-${first.id}-${second.id}`}
                  className="flex min-h-14 items-center justify-between gap-4 py-3 text-[15px] font-semibold text-[var(--rp-ink-900)] no-underline hover:text-[var(--rp-green-700)]"
                >
                  <span>
                    {first.nameAr} مقابل {second.nameAr}
                  </span>
                  <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <nav className="mt-12 flex flex-wrap gap-x-6 gap-y-2 border-t border-[var(--rp-line)] pt-6 text-[15px] font-semibold">
          {isClosed("/best-card") ? (
            <Link href="/rayyan">
              {NAMES.ask}
              <ChevronLeft className="inline h-4 w-4" aria-hidden />
            </Link>
          ) : (
            <Link href="/best-card">
              جرّب حاسبة أفضل بطاقة لك
              <ChevronLeft className="inline h-4 w-4" aria-hidden />
            </Link>
          )}
          <Link href="/how-we-compare">
            {NAMES.method}
            <ChevronLeft className="inline h-4 w-4" aria-hidden />
          </Link>
        </nav>
        <RelatedTools tools={["/best-card", "/wallet", "/travel"]} />
      </div>
    </div>
  );
}
