import { useEffect, useMemo } from "react";
import {
  getCompareCardsQueryKey,
  useCompareCards,
  useListCards,
  type CreditCard,
  type SpendCategory,
} from "@workspace/api-client-react";
import { Link, useLocation, useSearch } from "wouter";
import { ChevronLeft, ExternalLink } from "lucide-react";
import { cardGroup, groupCards, groupMembers } from "@/lib/card-groups";
import { CompareSearch } from "@/components/rp/compare-search";
import {
  BooleanCell,
  CardRender,
  CompareTable,
  EmptyState,
  NoticeBox,
  TrustLine,
  type CompareRow,
} from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { loungeText, rewardHeadline } from "@/components/rp/product-row";
import { useCompare } from "@/hooks/use-compare";
import { formatDate, formatNumber, formatPercent, formatSAR } from "@/lib/format";
import { CardValue } from "@/components/rp/value";
import "@/components/rp/compare.css";
import { CompareVerdict } from "@/components/rp/decision";
import {
  CARD_NETWORK_LABELS,
  CARD_TIER_LABELS,
  SPEND_CATEGORY_LABELS,
} from "@/lib/labels";
import { usePageMeta } from "@/lib/page-meta";
import { cardApplyTarget, trackCardApplyClick } from "@/lib/apply-link";
import { CardPointsChip } from "@/components/rp/points";
import { usePoints } from "@/hooks/use-points";
import { OFFERS_ENABLED } from "@/lib/features";
import { trackEvent } from "@/lib/analytics";
import { COUNT, NAMES, countAr } from "@/lib/names";
import { liveWelcome } from "@/lib/welcome-bonus";

function uniqueWinner(
  cards: CreditCard[],
  value: (card: CreditCard) => number | null,
  direction: "min" | "max" = "min",
): number | null {
  const values = cards
    .map((card, index) => ({ index, value: value(card) }))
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

const spendCategories = Object.keys(SPEND_CATEGORY_LABELS) as SpendCategory[];

/**
 * «قارن» in the header opens this page with nothing chosen (14 Nov 2026). Instead of a dead end it offers the
 * first two cards of each kind, in the same order and by the same criterion as the cards page.
 */
function ReadyPairs() {
  const { data: cards = [] } = useListCards({ limit: 250 });
  const pairs = useMemo(
    () =>
      groupCards(cards)
        .filter(({ group, cards: members }) => ["cashback", "miles", "points", "no_fee"].includes(group.key) && members.length >= 2)
        .map(({ group, cards: members }) => ({ group, first: members[0], second: members[1] })),
    [cards],
  );
  if (pairs.length === 0) return null;
  return (
    <section className="mx-auto mt-10 max-w-[720px]" aria-labelledby="ready-pairs-title">
      <h2 id="ready-pairs-title" className="text-[20px] font-extrabold text-[var(--rp-ink-900)]">أو ابدأ بمقارنة جاهزة</h2>
      <p className="mt-1 text-[15px] font-semibold text-[var(--rp-ink-700)]">أول بطاقتين من كل نوع، بنفس ترتيب صفحة البطاقات.</p>
      <ul className="mt-4 divide-y divide-[var(--rp-line)] border-y border-[var(--rp-line)]">
        {pairs.map(({ group, first, second }) => (
          <li key={group.key}>
            <Link
              href={`/cards/compare?ids=${first.id},${second.id}`}
              data-testid={`link-ready-compare-${group.key}`}
              className="flex min-h-14 items-center justify-between gap-4 py-3 text-[15px] font-semibold text-[var(--rp-ink-900)] no-underline hover:text-[var(--rp-green-700)]"
            >
              <span>
                <b className="font-extrabold">{group.title}:</b> {first.nameAr} مقابل {second.nameAr}
                <span className="block text-[13px] font-semibold text-[var(--rp-ink-700)]">{group.criterion}</span>
              </span>
              <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function CompareCardsPage() {
  usePageMeta({ title: NAMES.compare, description: "ضع البطاقات الائتمانية جنباً إلى جنب وقارن الرسوم والمكافآت والشروط وكم ترجع لك بالسنة لصرفك." });
  const [, setLocation] = useLocation();
  const search = useSearch();
  const { cardIds: tray, toggleCard, replaceCards } = useCompare();
  const { data: catalogue = [] } = useListCards({ limit: 250 });
  const ids = useMemo(
    () =>
      Array.from(
        new Set(
          (new URLSearchParams(search).get("ids") || "")
            .split(",")
            .filter((value) => /^[1-9]\d*$/.test(value))
            .map(Number)
            .filter((id) => Number.isSafeInteger(id)),
        ),
      ).slice(0, 4),
    [search],
  );
  const idsKey = ids.join(",");
  const canCompare = ids.length >= 2;
  // Never empty (15 Nov 2026): with nothing chosen, the cards already in the compare tray, else the top two cashback
  // cards (the kind with a riyal figure for every card), in the cards page's order.
  useEffect(() => {
    if (ids.length > 0) return;
    const start = tray.length >= 2 ? tray.slice(0, 4) : groupMembers(catalogue, cardGroup("cashback")).slice(0, 2).map((c) => c.id);
    if (start.length >= 2) setLocation(`/cards/compare?ids=${start.join(",")}`, { replace: true });
  }, [ids.length, tray, catalogue, setLocation]);
  // An old link or an old tray can hold cards we no longer list. Drop them and top up to two cards,
  // so the page shows cards instead of an error.
  useEffect(() => {
    if (!catalogue.length || ids.length === 0) return;
    const listed = new Set(catalogue.map((c) => c.id));
    const kept = ids.filter((id) => listed.has(id));
    if (kept.length === ids.length) return;
    const fill = groupMembers(catalogue, cardGroup("cashback")).map((c) => c.id).filter((id) => !kept.includes(id));
    const next = kept.length >= 2 ? kept : [...kept, ...fill].slice(0, 2);
    replaceCards(next);
    setLocation(`/cards/compare?ids=${next.join(",")}`, { replace: true });
  }, [catalogue, ids, replaceCards, setLocation]);
  const goTo = (next: number[]) => setLocation(`/cards/compare?ids=${next.join(",")}`);
  const addCard = (id: number) => {
    if (ids.includes(id) || ids.length >= 4) return;
    toggleCard(id, true);
    trackEvent("compare_add", { card: id, where: "compare_search" });
    goTo([...ids, id]);
  };
  const { data, isLoading, error, refetch } = useCompareCards(
    { ids: idsKey },
    {
      query: {
        enabled: canCompare,
        queryKey: getCompareCardsQueryKey({ ids: idsKey }),
      },
    },
  );
  const cards = data?.cards || [];
  useEffect(() => {
    if (!canCompare || !data) return;
    // The URL is authoritative, but only cards confirmed by the public API
    // should be carried back into the browsing tray.
    const available = new Set(data.cards.map((card) => card.id));
    replaceCards(ids.filter((id) => available.has(id)));
  }, [canCompare, data, ids, replaceCards]);
  const points = usePoints();
  const rows = useMemo<CompareRow[]>(() => {
    if (!cards.length) return [];
    return [
      { label: "الرسوم", values: [], section: true },
      {
        label: "الرسوم السنوية",
        values: cards.map((card) =>
          card.annualFee == null ? "غير معلن" : card.annualFee === 0 ? "بدون رسوم" : formatSAR(card.annualFee),
        ),
        winner: uniqueWinner(cards, (card) => card.annualFee),
      },
      {
        label: "السنة الأولى مجاناً",
        // Release A3 (E3): a card with no annual fee is free every year, not «✗» for its first year.
        values: cards.map((card) => (card.annualFee === 0 ? "بدون رسوم أصلاً" : <BooleanCell value={card.firstYearFree} />)),
      },
      {
        label: "رسوم العملة برا",
        values: cards.map((card) =>
          card.foreignTxFee == null ? "غير معلن" : card.foreignTxFee === 0
            ? "بدون رسوم"
            : formatPercent(card.foreignTxFee),
        ),
        winner: uniqueWinner(cards, (card) => card.foreignTxFee),
      },
      {
        label: "الحد الأدنى للراتب",
        values: cards.map((card) => card.minSalary == null ? "غير معلن" : formatSAR(card.minSalary)),
        winner: uniqueWinner(cards, (card) => card.minSalary),
      },
      { label: "المكافآت", values: [], section: true },
      {
        label: "نسبة المكافآت",
        values: cards.map((card) => {
          const reward = rewardHeadline(card);
          return reward.sub ? `${reward.value} — ${reward.sub}` : reward.value;
        }),
        // Cashback % and points/miles are different units — only rank when
        // every compared card publishes a cashback rate.
        winner: cards.every((card) => card.cashbackRate !== null)
          ? uniqueWinner(cards, (card) => card.cashbackRate, "max")
          : null,
      },
      {
        label: "المكافأة الترحيبية",
        values: cards.map((card) => liveWelcome(card.welcomeBonusAr) || "غير معلن"),
      },
      {
        label: "الحد الأقصى الشهري للكاش باك",
        values: cards.map((card) =>
          card.cashbackMaxMonthly === null
            ? "غير معلن"
            : formatSAR(card.cashbackMaxMonthly),
        ),
      },
      ...spendCategories.map<CompareRow>((category) => ({
        label: `معدل الكسب — ${SPEND_CATEGORY_LABELS[category]}`,
        values: cards.map((card) =>
          (card.earnRates?.[category] ?? 0) > 0
            ? card.cashbackRate !== null
              ? formatPercent(card.earnRates![category])
              : `${formatNumber(card.earnRates![category])} / ريال`
            : "غير متاح",
        ),
      })),
      { label: "السفر والحماية", values: [], section: true },
      {
        label: "صالات المطارات",
        values: cards.map((card) => loungeText(card)),
      },
      {
        label: "تأمين السفر",
        values: cards.map((card) =>
          card.travelBenefitsAr.length
            ? card.travelBenefitsAr.join("، ")
            : "غير متاح",
        ),
      },
      {
        label: "التأمين والحماية",
        values: cards.map((card) =>
          card.insuranceBenefitsAr.length
            ? card.insuranceBenefitsAr.join("، ")
            : "غير متاح",
        ),
      },
      { label: "أخرى", values: [], section: true },
      {
        label: "الشبكة",
        values: cards.map((card) => card.network ? CARD_NETWORK_LABELS[card.network] : "غير مكتمل"),
      },
      {
        label: "الفئة",
        values: cards.map((card) => card.tier ? CARD_TIER_LABELS[card.tier] : "غير مكتمل"),
      },
      {
        label: "متوافقة مع الشريعة",
        values: cards.map((card) => <BooleanCell value={card.isIslamic} />),
      },
      // The offers count is the old offers section's (examples); it shows only with that section.
      ...(OFFERS_ENABLED ? [{ label: "العروض الحالية", values: cards.map((card) => countAr(card.offersCount, COUNT.offer)) }] : []),
      // Points sit in their own row and never choose a winner.
      ...(points ? [{ label: "نقاط «نجوم ريال+»", values: cards.map((card) => <CardPointsChip cardId={card.id} />) }] : []),
    ];
  }, [cards, points]);

  if (!canCompare) {
    return (
      <div className="rp-compare"><PageBand title={NAMES.compare} crumbs={[{ label: NAMES.compare }]} /><div className="rp-container py-16">
        {ids.length === 1 ? (
          <div className="mx-auto max-w-[720px]">
            <p className="text-[17px] font-bold text-[var(--rp-ink-900)]" data-testid="text-compare-one">
              معك بطاقة وحدة: {catalogue.find((c) => c.id === ids[0])?.nameAr ?? "…"}. أضف ثانية عشان نقارن.
            </p>
            <div className="mt-4">
              <CompareSearch cards={catalogue} taken={ids} onPick={addCard} label="أضف بطاقة ثانية" />
            </div>
          </div>
        ) : (
          <div className="h-[200px] animate-pulse bg-[var(--rp-surface-2)]" role="status" aria-label="نجهز المقارنة" />
        )}
        <ReadyPairs />
      </div></div>
    );
  }

  const removeCard = (id: number) => {
    toggleCard(id, false);
    goTo(ids.filter((value) => value !== id));
  };

  return (
    <div className="rp-compare">
      <PageBand
        title={NAMES.compare}
        updated={cards.length ? formatDate(cards.map(card => card.updatedAt).sort().at(-1)) : undefined}
        dek="قارن الرسوم والمكافآت ومزايا السفر جنباً إلى جنب. علامة «الأفضل» تخص السطر الرقمي نفسه فقط."
        crumbs={[{ label: "البطاقات", href: "/cards" }, { label: "المقارنة" }]}
      />
      <div className="rp-container space-y-5 pb-8 pt-4">
        {isLoading ? (
          <div className="h-[600px] animate-pulse bg-[var(--rp-surface-2)]" />
        ) : error || cards.length < 2 ? (
          <div>
            <NoticeBox tone="error">تعذر تحميل بيانات المقارنة.</NoticeBox>
            <button type="button" className="btn-outline mt-4" onClick={() => void refetch()} data-testid="button-compare-retry">
              جرّب مرة ثانية
            </button>
          </div>
        ) : (
          <>
            <div key={idsKey} className="rp-compare-grid">
              <CompareTable
                headers={cards.map((card) => (
                   <div key={card.id} className="min-w-[190px] md:min-w-[245px]">
                     <div className="relative w-full">
                      <CardRender
                        className="rp-compare-art"
                        size="sm"
                        color={card.cardArtColor}
                        bankName={card.bank.nameAr} bank={card.bank}
                        cardName={card.nameAr}
                        imageUrl={card.imageUrl}
                        network={card.network}
                        tier={card.tier}
                      />
                    </div>
                    <button type="button" className="cs-remove" data-testid={`button-remove-card-${card.id}`} onClick={() => removeCard(card.id)} aria-label={`شيل ${card.nameAr} من المقارنة`}>
                      شيلها
                    </button>
                    <Link
                      href={`/cards/${card.slug}`}
                      className="mt-3 block text-[17px] font-bold text-[var(--rp-ink-900)]"
                    >
                      {card.nameAr}
                    </Link>
                    <p className="text-[14px] font-semibold text-[var(--rp-ink-700)]">
                      {card.bank.nameAr}
                    </p>
                    <div className="mt-3"><p>ترجع لك</p><CardValue cardId={card.id} size="compare" /></div>
                    <CompareApplyLink card={card} />
                  </div>
                ))}
                rows={rows}
                names={cards.map((card) => card.nameAr)}
                thumbs={cards.map((card) => (
                  <CardRender key={card.id} size="sm" color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} />
                ))}
              />
            </div>
            <CompareVerdict
              rows={rows}
              names={cards.map((card) => card.nameAr)}
              hrefs={cards.map((card) => `/cards/${card.slug}`)}
              primary={{ label: "رتّب بطاقاتي", href: "/my-wallet", testId: "link-verdict-best-card" }}
            />
            <NoticeBox>قد تتغير الرسوم والمزايا وشروط الأهلية. تحقق من أحدث التفاصيل لدى الجهة المصدرة قبل التقديم.</NoticeBox>
            <div className="border border-[var(--rp-line)] p-4">
              {cards.map((card) => (
                <div
                  key={card.id}
                  className="border-b border-[var(--rp-line)] py-2 last:border-0"
                >
                  <TrustLine
                    label={card.nameAr}
                    updatedAt={card.updatedAt}
                    source={card.source}
                    sourceUrl={card.sourceUrl}
                  />
                </div>
              ))}
            </div>
          </>
        )}
        {ids.length < 4 ? (
          <CompareSearch cards={catalogue} taken={ids} onPick={addCard} label={`أضف بطاقة للمقارنة (${ids.length} من 4)`} />
        ) : (
          <p className="text-[15px] font-semibold text-[var(--rp-ink-900)]">المقارنة فيها 4 بطاقات، وهذا الحد. شيل وحدة عشان تضيف غيرها.</p>
        )}
      </div>
    </div>
  );
}

/** «قدّم الآن» in a compare column: the card's own application page when set, else the bank site. */
function CompareApplyLink({ card }: { card: CreditCard }) {
  const apply = cardApplyTarget(card);
  return (
    <a
      data-testid={`link-apply-card-${card.id}`}
      href={apply?.href}
      target="_blank"
      rel="noopener"
      aria-disabled={!apply}
      onClick={apply ? () => trackCardApplyClick(card, "compare", "apply", apply.destination) : undefined}
      className={`btn-primary mt-3 flex w-full items-center justify-center gap-1 no-underline ${!apply ? "pointer-events-none opacity-50" : ""}`}
    >
      قدّم الآن
      <ExternalLink className="h-4 w-4" aria-hidden />
    </a>
  );
}
