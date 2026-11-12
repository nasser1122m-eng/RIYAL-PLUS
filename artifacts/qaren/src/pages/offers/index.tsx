import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/react";
import {
  OfferCategory,
  OfferSort,
  getListMyCardsQueryKey,
  getListMyOffersQueryKey,
  useListBanks,
  useListMyCards,
  useListMyOffers,
  useListOffers,
  type Offer,
} from "@workspace/api-client-react";
import { Link, useLocation, useSearch } from "wouter";
import { BedDouble, Bike, Car, Clapperboard, PlaneTakeoff, Plane, Shirt, ShoppingBag, Smartphone, Sparkles, Utensils, type LucideIcon } from "lucide-react";
import { ComparisonDisclaimer, EmptyState, NoticeBox } from "@/components/rp/primitives";
import { BankRow } from "@/components/rp/bank-row";
import { OfferTicket } from "@/components/rp/offer-ticket";
import { OfferSheet, useOfferOpener } from "@/components/rp/offer-sheet";
import { OffersTabs } from "@/components/rp/offers-tabs";
import { useMyBank } from "@/hooks/use-my-bank";
import { honestOrder, offerOnMyCard, type MyCardContext } from "@/lib/my-bank";
import { OFFER_CATEGORY_LABELS, OFFER_SORT_LABELS } from "@/lib/labels";
import { formatCountAr, formatDate } from "@/lib/format";
import { trackEvent } from "@/lib/analytics";
import { usePageMeta } from "@/lib/page-meta";
import "@/components/rp/lists.css";
import "@/components/rp/offers-page.css";
import "@/components/rp/offers-v2.css";

const PAGE_SIZE = 12;
/** «ما نرتّب بالمشاهدات»: the views-based sort is not offered here. */
const SORTS: OfferSort[] = (Object.keys(OFFER_SORT_LABELS) as OfferSort[]).filter((s) => s !== OfferSort.popular);
const offersCount = (n: number) => formatCountAr(n, ["عرض واحد", "عرضين", "عروض", "عرض"]);
const merchantsCount = (n: number) => formatCountAr(n, ["تاجر واحد", "تاجرين", "تجار", "تاجر"]);
const CATEGORY_ICONS: Partial<Record<OfferCategory, LucideIcon>> = {
  travel: Plane, hotels: BedDouble, flights: PlaneTakeoff, dining: Utensils, shopping: ShoppingBag, fashion: Shirt,
  electronics: Smartphone, entertainment: Clapperboard, cars: Car, delivery: Bike, health_beauty: Sparkles,
};

export default function OffersPage() {
  usePageMeta({
    title: "عروض البطاقات البنكية في السعودية — مرتبة على بطاقتك",
    description: "عروض المتاجر والمطاعم والسفر المرتبطة بالبطاقات البنكية: الخصم والسقف ومتى ينتهي من إعلان العرض نفسه، مرتبة على بطاقتك أول ثم الأقرب انتهاءً.",
  });
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const rawCategory = params.get("category") as OfferCategory | null;
  const category = rawCategory && rawCategory in OFFER_CATEGORY_LABELS ? rawCategory : null;
  const rawSort = params.get("sort") as OfferSort | null;
  // An explicit sort keeps the server's order; otherwise the honest default below.
  const explicitSort: OfferSort | null = rawSort && SORTS.includes(rawSort) ? rawSort : null;
  const q = params.get("q")?.trim() || "";

  const { isLoaded, isSignedIn, userId } = useAuth();
  const signedIn = isLoaded && !!isSignedIn && !!userId;
  const { data: banks } = useListBanks();
  const { data: offers, isLoading, error, refetch } = useListOffers({
    q: q || undefined,
    category: category || undefined,
    sort: explicitSort ?? OfferSort.newest,
    limit: 100,
  });
  // The account's own matches (never fetched for visitors; cache keys carry the user id).
  const { data: myOffers } = useListMyOffers({
    query: { enabled: signedIn, queryKey: [...getListMyOffersQueryKey(), userId ?? "signed-out"], retry: false },
  });
  const myCardsQuery = useListMyCards({
    query: { enabled: signedIn, queryKey: [...getListMyCardsQueryKey(), userId ?? "signed-out"], retry: false },
  });

  /* ---- «وش بطاقتك؟» ---- */
  const { answer, set: setAnswer } = useMyBank();
  const bankById = useMemo(() => new Map((banks ?? []).map((b) => [b.id, b] as const)), [banks]);
  const bankShort = useCallback(
    (bankId: number | null, fallback: string | null): string | null => {
      const bank = bankId != null ? bankById.get(bankId) : undefined;
      return bank?.shortNameAr || bank?.nameAr || fallback;
    },
    [bankById],
  );
  const myIds = useMemo(() => new Set((signedIn ? myOffers ?? [] : []).map((o) => o.id)), [signedIn, myOffers]);
  const ctx = useMemo<MyCardContext>(
    () => ({
      myOfferIds: myIds,
      bankId: answer && answer.none !== true ? answer.bankId ?? null : null,
      cardId: answer && answer.none !== true ? answer.cardId ?? null : null,
    }),
    [myIds, answer],
  );
  const onMine = useCallback((o: Offer) => offerOnMyCard(o, ctx), [ctx]);
  // Saved cards in the account: null while that request is still in flight (the picker holds its place), else the count.
  const savedCards = signedIn ? (myCardsQuery.isLoading ? null : myCardsQuery.data?.length ?? 0) : 0;
  // A card is known when the visitor answered with a bank, or the account has saved cards or matched offers.
  const known = ctx.bankId != null || myIds.size > 0 || (savedCards ?? 0) > 0;

  /* ---- order and groups ---- */
  const all = useMemo(() => offers ?? [], [offers]);
  const ordered = useMemo(
    () => (explicitSort ? [...all].sort((a, b) => Number(onMine(b)) - Number(onMine(a))) : honestOrder(all, onMine)),
    [all, explicitSort, onMine],
  );
  const mine = useMemo(() => ordered.filter(onMine), [ordered, onMine]);

  const [visible, setVisible] = useState(PAGE_SIZE);
  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [category, q, explicitSort, ctx.bankId, ctx.cardId]);

  const opener = useOfferOpener();
  // The filtered grid (a category, a search or an explicit sort): the honest order, paged.

  /* ---- band counts: from the loaded offers only ---- */
  const merchants = useMemo(() => new Set(all.map((o) => o.companyId)).size, [all]);
  const newest = useMemo(() => all.reduce<string | null>((m, o) => (!m || o.updatedAt > m ? o.updatedAt : m), null), [all]);

  /* ---- URL helpers (every link keeps the other params) ---- */
  const hrefWith = (key: "category" | "q" | "sort", value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    return `/offers${next.toString() ? `?${next}` : ""}`;
  };
  const updateSort = (value: string) => {
    trackEvent("list_sort_changed", { entity: "offer", sort: value || "default", control: "select" });
    setLocation(hrefWith("sort", value || null));
  };
  const sortSelect = (testId: string) => (
    <label className="ov-sort">
      <span>ترتيب:</span>
      <select data-testid={testId} value={explicitSort ?? ""} onChange={(event) => updateSort(event.target.value)}>
        <option value="">على بطاقتك، ثم الأقرب انتهاءً</option>
        {SORTS.map((key) => (
          <option key={key} value={key}>{OFFER_SORT_LABELS[key]}</option>
        ))}
      </select>
    </label>
  );

  /* ---- the rows of the front (no category, no search): ending this week · highest cap · one row per category ---- */
  const front = !category && !q && !explicitSort;
  const bankOf = (o: Offer) => (o.bankId != null ? bankById.get(o.bankId) ?? null : null);
  const ticket = (o: Offer) => <OfferTicket key={o.id} offer={o} onMyCard={onMine(o)} bank={bankOf(o)} onOpen={opener.open} linkClick={opener.linkClick} />;
  const mineName = ctx.bankId != null ? bankShort(ctx.bankId, null) : null;
  const mineCardName = ctx.cardId != null ? mine.flatMap((o) => o.eligibleCards).find((c) => c.id === ctx.cardId)?.nameAr ?? null : null;
  const mineLabel = mineCardName ?? (mineName ? `بطاقات ${mineName}` : "بطاقاتك");

  const usedCategories = useMemo(() => {
    const counts = new Map<OfferCategory, number>();
    for (const o of all) counts.set(o.category, (counts.get(o.category) ?? 0) + 1);
    return counts;
  }, [all]);
  // Offers already listed under «على بطاقتك» are not repeated in the list below it.
  const rest = front && known && mine.length > 0 ? ordered.filter((o) => !onMine(o)) : ordered;
  const restShown = rest.slice(0, visible);

  return (
    <div className="rp-lists rp-offers-page rp-offers-v2">
      {/* ---- the hero: the card picker is the page's control ---- */}
      <section className="ov-hero" aria-labelledby="oh-title">
        <div className="rp-container ov-hero-in">
          <OffersTabs current="cards" />
          <h1 id="oh-title">{category ? `عروض ${OFFER_CATEGORY_LABELS[category]} على بطاقتك` : "عروض بطاقتك عند المتاجر"}</h1>
          <p className="ov-hero-sub">
            {!isLoading && !error && all.length > 0 ? <>{offersCount(all.length)} من {merchantsCount(merchants)}{newest ? `، آخر تحديث ${formatDate(newest)}` : ""}. بدون تسجيل.</> : "بدون تسجيل."}
          </p>
          <BankRow banks={banks} answer={answer} onAnswer={setAnswer} offers={all} />
        </div>
      </section>

      <div className="rp-container ov-body">
        {/* ---- categories that have offers ---- */}
        <nav className="ov-chips" aria-label="التصنيفات">
          <Link href={hrefWith("category", null)} className="ov-chip" aria-current={category ? undefined : "page"} data-testid="chip-category-all">الكل</Link>
          {(Object.keys(OFFER_CATEGORY_LABELS) as OfferCategory[]).filter((item) => item === category || (category ? true : usedCategories.has(item))).map((item) => {
            const Icon = CATEGORY_ICONS[item];
            return (
              <Link key={item} href={hrefWith("category", item)} className="ov-chip" aria-current={category === item ? "page" : undefined} data-testid={`chip-category-${item}`}>
                {Icon && <Icon size={17} aria-hidden strokeWidth={2.25} />}{OFFER_CATEGORY_LABELS[item]}{!category && <i>{usedCategories.get(item)}</i>}
              </Link>
            );
          })}
        </nav>

        {q && (
          <p className="op-q" data-testid="text-query">
            نتائج «{q}» · <Link href={hrefWith("q", null)} data-testid="link-clear-query">مسح البحث</Link>
          </p>
        )}

        {isLoading ? (
          <div className="ov-skeleton" role="status" aria-label="جارٍ تحميل العروض">
            {[1, 2, 3, 4, 5, 6].map((item) => <div key={item} />)}
          </div>
        ) : error ? (
          <NoticeBox tone="error">
            <div className="space-y-2">
              <p>تعذر تحميل العروض مؤقتاً. هذا لا يعني أنها حُذفت.</p>
              <button type="button" className="btn-outline" onClick={() => void refetch()}>إعادة المحاولة</button>
            </div>
          </NoticeBox>
        ) : all.length === 0 ? (
          <EmptyState
            art="search"
            title={q || category ? "ما لقينا عروض بهذا الاختيار" : "لا توجد عروض حالياً"}
            text={q || category ? "جرّب تصنيفاً ثانياً أو شِل الفلتر." : "نضيف العروض أولاً بأول؛ عُد لاحقاً أو تصفح البطاقات."}
            action={<button type="button" className="btn-primary" onClick={() => setLocation("/offers")}>كل العروض</button>}
          />
        ) : (
          <>
            {front && known && (
              <section className="ov-sec" aria-labelledby="op-mine-h" data-testid="section-mine">
                <div className="ov-h">
                  <h2 id="op-mine-h">على {mineLabel}<small>{mine.length > 0 ? offersCount(mine.length) : "ما فيه عروض عليها الحين. كل العروض تحت"}</small></h2>
                </div>
                {mine.length > 0 && <ul className="tk-list" data-testid="list-mine">{mine.map((o) => ticket(o))}</ul>}
              </section>
            )}

            {rest.length > 0 && (
              <section className="ov-sec" aria-labelledby="op-all-h" data-testid="section-all">
                <div className="ov-h">
                  <h2 id="op-all-h">
                    {category ? `عروض ${OFFER_CATEGORY_LABELS[category]}` : q ? "نتائج البحث" : front && known && mine.length > 0 ? "باقي العروض" : "كل العروض"}
                    <small>{offersCount(rest.length)}، {explicitSort ? OFFER_SORT_LABELS[explicitSort] : "الأقرب انتهاءً أول"}</small>
                  </h2>
                  {sortSelect("select-sort")}
                </div>
                <ul className="tk-list" data-testid="list-offers">{restShown.map((o) => ticket(o))}</ul>
                {rest.length > visible && (
                  <button type="button" className="ov-more" onClick={() => setVisible((v) => v + PAGE_SIZE)} data-testid="button-offers-more">
                    أظهر {Math.min(PAGE_SIZE, rest.length - visible)} زيادة
                  </button>
                )}
              </section>
            )}
          </>
        )}

        <p className="ov-foot" data-testid="text-offers-foot">
          ما ندفع لأحد يطلع فوق، وما نأخذ فلوس على الترتيب. الخصم والسقف ومتى ينتهي من إعلان العرض نفسه. إذا قدّمت على بطاقة من هنا قد نأخذ عمولة من البنك، وما تغيّر ترتيب شي.{" "}
          <Link href="/how-we-compare">كيف نرتّب؟</Link>
        </p>
        <div className="op-closing">
          <ComparisonDisclaimer />
        </div>
      </div>

      <OfferSheet
        offer={opener.offer}
        open={!!opener.offer}
        onOpenChange={(o) => { if (!o) opener.close(); }}
        onMyCard={opener.offer ? onMine(opener.offer) : false}
        bankShort={bankShort}
        offers={all}
      />
    </div>
  );
}
