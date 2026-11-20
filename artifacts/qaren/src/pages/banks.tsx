import { useMemo } from "react";
import { Building2, CreditCard as CreditCardIcon, Landmark, Smartphone } from "lucide-react";
import { Link } from "wouter";
import {
  useListBanks,
  useListCards,
  type Bank,
  type CreditCard,
} from "@workspace/api-client-react";
import { CardRender } from "@/components/rp/primitives";
import { EmptyState, NoticeBox, SectionHeading } from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { formatDate, formatNumber, formatSAR } from "@/lib/format";
import { useTypicalCardValues } from "@/hooks/use-card-values";
import { MarketSnapshot } from "@/components/rp/market-snapshot";
import { DirectoryGrid, ExploreTiles, HubToolsRow, PicksGrid, RelatedGuides, type TemplatePick } from "@/components/rp/template";
import { CARD_CATEGORY_LABELS } from "@/lib/labels";
import "@/components/rp/hubs.css";
import { BandArt } from "@/components/rp/band-art";
import { usePageMeta } from "@/lib/page-meta";
import { trackBankLinkClick } from "@/lib/apply-link";
import { CardPointsInline } from "@/components/rp/points";
import { COUNT, NAMES, countAr } from "@/lib/names";

function BankCard({ card, bank }: { card: CreditCard; bank: Bank }) {
  return (
    <Link
      href={`/cards/${card.slug}`}
      className="rp-hub-bank-card group flex min-w-0 items-center gap-4 border border-[var(--rp-line)] bg-white p-3 no-underline transition hover:border-[var(--rp-green-700)]"
    >
      <CardRender
        color={card.cardArtColor}
        bankName={bank.nameAr}
        bank={bank}
        cardName={card.nameAr}
        imageUrl={card.imageUrl}
        network={card.network}
        tier={card.tier}
        size="sm"
        className="w-[108px]"
      />
      <span className="min-w-0">
        <strong className="block truncate text-[15px] text-[var(--rp-ink-900)] group-hover:text-[var(--rp-green-700)]">
          {card.nameAr}
        </strong>
        <span className="mt-1 block text-[13px] text-[var(--rp-ink-700)]">
          آخر تحديث: {formatDate(card.updatedAt)}
          {card.annualFee === 0 ? " · بدون رسوم سنوية" : ""}
        </span>
        <CardPointsInline cardId={card.id} className="mt-1 text-[13px]" />
      </span>
    </Link>
  );
}

export default function BanksPage() {
  usePageMeta({ title: "البنوك السعودية وبطاقاتها", description: "تصفح البنوك السعودية وعدد بطاقاتها الائتمانية وعروضها، وانتقل إلى بطاقات كل بنك لمقارنتها." });
  const banksQuery = useListBanks();
  // The public cards endpoint returns the complete active catalog when no
  // limit is supplied. Do not add a global cap here: cards are grouped under
  // every bank and a cap would silently hide cards belonging to later banks.
  const cardsQuery = useListCards();
  const typical = useTypicalCardValues();
  const cardsByBank = useMemo(() => {
    const grouped = new Map<number, CreditCard[]>();
    for (const card of cardsQuery.data ?? []) {
      const list = grouped.get(card.bankId) ?? [];
      list.push(card);
      grouped.set(card.bankId, list);
    }
    return grouped;
  }, [cardsQuery.data]);

  const loading = banksQuery.isLoading || cardsQuery.isLoading;
  const error = banksQuery.error || cardsQuery.error;
  const banks = (banksQuery.data ?? []).filter((bank) => !bank.archivedAt);
  const cards = cardsQuery.data ?? [];
  const topValue = typical.results.find(value => value.rank === 1 && value.status === "valued");
  const topCard = cards.find(card => card.id === topValue?.cardId);
  const cheapest = [...cards].filter(card => card.categories.includes("cashback") && card.annualFee != null).sort((a, b) => a.annualFee! - b.annualFee!)[0];
  const mostCards = [...banks].sort((a, b) => (cardsByBank.get(b.id)?.length ?? 0) - (cardsByBank.get(a.id)?.length ?? 0))[0];
  const picks: TemplatePick[] = [];
  const art = (card: CreditCard) => <CardRender color={card.cardArtColor} network={card.network} tier={card.tier} cardName={card.nameAr} bankName={card.bank.nameAr} bank={card.bank} imageUrl={card.imageUrl} size="md" />;
  if (topCard && topValue) picks.push({ label: "اللي ترجع أكثر على صرف نموذجي", name: topCard.nameAr, href: `/cards/${topCard.slug}`, media: art(topCard), fact: { label: typical.labelAr, value: formatSAR(topValue.netValue) }, cta: { href: `/cards/${topCard.slug}`, label: "تفاصيل البطاقة" } });
  if (cheapest) picks.push({ label: "من الأقل رسوماً بين بطاقات الكاش باك", name: cheapest.nameAr, href: `/cards/${cheapest.slug}?pick=fee`, media: art(cheapest), fact: { label: "الرسوم السنوية", value: formatSAR(cheapest.annualFee) }, cta: { href: `/cards/${cheapest.slug}`, label: "راجع الرسوم والشروط" } });
  if (mostCards && cards.length) picks.push({ label: "الأكثر بطاقات في دليلنا", name: mostCards.nameAr, href: `/cards?bankId=${mostCards.id}`, media: mostCards.logoUrl ? <img src={mostCards.logoUrl} alt="" /> : null, fact: { label: "بطاقات في الدليل", value: formatNumber(cardsByBank.get(mostCards.id)?.length ?? 0) }, cta: { href: `/cards?bankId=${mostCards.id}`, label: "شوف البطاقات" } });

  return (
    <div className="rp-hub">
      <PageBand art={<BandArt illus="bank" />}
        updated={formatDate([...banks, ...cards].reduce((date, record) => record.updatedAt > date ? record.updatedAt : date, ""))}
        title="البنوك السعودية"
        dek="تعرّف على البنوك العاملة في السعودية، بما فيها البنوك الرقمية، وشوف بطاقاتها في مكان واحد."
        crumbs={[{ label: "البنوك" }]}
      />
      <div className="rp-container rp-hub-content">
        <MarketSnapshot variant="hub" defaultTab="cards" />
        <HubToolsRow tools={["/best-card", "/wallet", "/cards/compare"]} />
        {picks.length > 0 && <PicksGrid title="اختياراتنا بمعايير واضحة" picks={picks} />}
        {/* «Hide until real» (Nasser's builder prompt, 20 Nov 2026): a kind with no card counted is not drawn, and the
            block leaves when every kind reads «0 بطاقة». */}
        {(() => {
          const tiles = Object.entries(CARD_CATEGORY_LABELS)
            .map(([category, label]) => ({ href: `/cards?category=${category}`, label, n: cards.filter(card => card.categories.some(item => item === category)).length }))
            .filter(t => t.n > 0)
            .map(({ n, ...t }) => ({ ...t, meta: countAr(n, COUNT.card) }));
          return tiles.length > 0 ? <ExploreTiles title="شوف البطاقات حسب احتياجك" tiles={tiles} /> : null;
        })()}
        {!loading && !error && <DirectoryGrid title={NAMES.banks} items={banks.map(bank => ({ name: bank.nameAr, logoUrl: bank.logoUrl, href: `/cards?bankId=${bank.id}`, meta: countAr(cardsByBank.get(bank.id)?.length ?? 0, COUNT.card) }))} />}
        <section className="rp-hub-directory" aria-label="بطاقات كل بنك">
        {loading ? (
          <div className="grid gap-6 md:grid-cols-2" aria-label="جاري التحميل">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="h-56 animate-pulse bg-[var(--rp-surface-2)]" />
            ))}
          </div>
        ) : error ? (
          <NoticeBox tone="error">
            تعذر تحميل البنوك الآن. حاول تحديث الصفحة مرة أخرى.
            <button type="button" className="btn-outline" onClick={() => { void banksQuery.refetch(); void cardsQuery.refetch(); }}>إعادة المحاولة</button>
          </NoticeBox>
        ) : banks.length === 0 ? (
          <EmptyState art="search" title="لا توجد بنوك منشورة حالياً" text="سيظهر الدليل هنا عند توفر بيانات البنوك." />
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {banks.map((bank) => {
              const cards = cardsByBank.get(bank.id) ?? [];
              const digital = bank.bankType === "digital";
              return (
                <section key={bank.id} className="border border-[var(--rp-line)] bg-white p-5">
                  <header className="flex items-start justify-between gap-4 border-b border-[var(--rp-line)] pb-4">
                    <div className="flex min-w-0 items-center gap-3">
                      {bank.logoUrl ? (
                        <img src={bank.logoUrl} alt="" className="h-12 w-12 rounded object-contain" />
                      ) : (
                        <span className="grid h-12 w-12 shrink-0 place-items-center rounded bg-[var(--rp-surface-2)]">
                          {digital ? <Smartphone className="h-6 w-6" /> : <Building2 className="h-6 w-6" />}
                        </span>
                      )}
                      <div className="min-w-0">
                        <h2 className="truncate text-[19px] font-bold">{bank.nameAr}</h2>
                        <p className="mt-1 text-[13px] text-[var(--rp-ink-500)]">
                          {digital
                            ? "بنك رقمي"
                            : bank.bankType === "foreign"
                              ? "فرع بنك أجنبي"
                              : bank.bankType === "other"
                                ? "مؤسسة مصرفية"
                                : bank.isIslamic
                                  ? "بنك إسلامي"
                                  : "بنك تجاري"}
                        </p>
                      </div>
                    </div>
                    <Landmark className="h-5 w-5 shrink-0 text-[var(--rp-green-700)]" aria-hidden />
                  </header>
                  <div className="mt-4 flex items-center justify-between text-[13px] text-[var(--rp-ink-500)]">
                    <span className="inline-flex items-center gap-1"><CreditCardIcon className="h-4 w-4" /> {countAr(cards.length, COUNT.card)}</span>
                    {bank.website && <a href={bank.website} target="_blank" rel="noopener" className="inline-flex min-h-[44px] items-center underline" data-testid={`link-bank-website-${bank.id}`} onClick={() => trackBankLinkClick(bank, "banks_directory")}>الموقع الرسمي</a>}
                  </div>
                  {cards.length ? (
                    <div className="mt-3 grid gap-3">
                      {cards.map((card) => <BankCard key={card.id} card={card} bank={bank} />)}
                    </div>
                  ) : (
                    <p className="mt-4 border border-dashed border-[var(--rp-line)] p-4 text-center text-[13px] text-[var(--rp-ink-500)]">
                      لا توجد بطاقات منشورة لهذا البنك بعد.
                    </p>
                  )}
                </section>
              );
            })}
          </div>
        )}
        </section>
        <section className="mt-12">
          <SectionHeading title="كيف نتحقق من الدليل؟" rule />
          <p className="mt-4 max-w-3xl text-[16px] leading-8 text-[var(--rp-ink-700)]">
            نعرض البيانات المسجلة في الدليل وتاريخ آخر تحديث. قد تتغير الرسوم والمزايا؛ تحقق من أحدث التفاصيل لدى الجهة المصدرة.
          </p>
        </section>
        <RelatedGuides category="البطاقات" />
      </div>
    </div>
  );
}
