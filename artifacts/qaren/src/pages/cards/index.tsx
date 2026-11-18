import { useEffect, useMemo, useRef, useState } from "react";
import {
  CardCategory,
  CardSort,
  getListCardsQueryKey,
  useListBanks,
  useListCards,
  type CreditCard,
  type ListCardsParams,
} from "@workspace/api-client-react";
import { Link, useLocation, useSearch } from "wouter";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { CARD_CATEGORY_LABELS, CARD_SORT_LABELS } from "@/lib/labels";
import { formatDate } from "@/lib/format";
import { ComparisonDisclaimer, EmptyState, NoticeBox } from "@/components/rp/primitives";
import {
  DEFAULT_CARD_FILTERS,
  countActiveFilters,
  type CardFilters,
} from "@/components/rp/filter-panel";
import { FilterSheet } from "@/components/rp/filter-sheet";
import { PageBand } from "@/components/rp/shell";
import { CardSheet, useCardOpener } from "@/components/rp/card-sheet";
import { CardTile } from "@/components/rp/card-tile";
import { RayyanPromo } from "@/components/rp/rayyan-promo";
import { CardRow, rowFigure } from "@/components/rp/card-row";
import { CardPointsNote } from "@/components/rp/card-shop-points";
import { useCompare } from "@/hooks/use-compare";
import { trackEvent } from "@/lib/analytics";
import { useCardValues } from "@/hooks/use-card-values";
import { useMySpending } from "@/hooks/use-my-spending";
import { cardGroup, groupMembers, isCardGroupKey, type CardGroup, type CardGroupKey } from "@/lib/card-groups";
import { formatNumber } from "@/lib/format";
import { DEFAULT_BUCKET } from "@/lib/wallet-designer";
import { cardsAr } from "@/lib/my-wallet";
import { usePageMeta } from "@/lib/page-meta";
import "@/components/rp/lists.css";
import "@/components/rp/cards-page.css";
import { ASK_PUBLIC, isClosed } from "@/lib/features";
import { COUNT, NAMES, countAr } from "@/lib/names";

/** Editorial intro per category — the "why this list" paragraph under the title (category deep links). */
const CATEGORY_DEK: Record<CardCategory, string> = {
  cashback:
    "بطاقات تعيد لك نسبة من كل عملية شراء. قارنّا النسب الفعلية على المطاعم والبقالة والصرف العام، والحدود الشهرية للاسترداد.",
  travel:
    "بطاقات للمسافرين: صالات المطارات، تأمين السفر، ورسوم العملة برا هي ما يفرق فعلاً بين بطاقة وأخرى.",
  miles:
    "بطاقات تجمع أميال طيران. انتبه إلى قيمة الميل الفعلية وشروط التحويل قبل الانبهار بالرقم.",
  no_fee:
    "بطاقات بدون رسوم سنوية أو معفاة في السنة الأولى. مناسبة إذا كان صرفك لا يبرر دفع رسوم.",
  dining: "بطاقات تمنح أعلى نسب استرداد على المطاعم والمقاهي وخدمات التوصيل.",
  shopping: "بطاقات للتسوّق أونلاين والمتاجر مع عروض من شركات التجزئة.",
  premium:
    "بطاقات الفئة العليا: مزايا سفر وتأمين شاملة مقابل رسوم أعلى وحد أدنى مرتفع للراتب.",
  islamic: "بطاقات متوافقة مع أحكام الشريعة بحسب ما تعلنه البنوك المصدرة.",
  starter:
    "بطاقات أول خطوة: حد أدنى منخفض للراتب وشروط بسيطة لبناء سجل ائتماني.",
};

const PAGE_SIZE = 10;
/** The cards list on its own page (15 Nov 2026): the chips over one list, and how many rows come first. */
type ListChip = "all" | "islamic" | CardGroupKey;
const LIST_CHIPS: [ListChip, string][] = [["all", "الكل"], ["cashback", "كاش باك"], ["miles", "أميال"], ["points", "نقاط"], ["no_fee", "بدون رسوم سنوية"], ["islamic", "متوافقة مع الشريعة"]];
const ROWS_FIRST = 30;
const CATALOGUE_PARAMS: ListCardsParams = { sort: CardSort.best, limit: 250 };

/** The sort select of a group's full list: the group's own order, then the catalogue sorts. */
type ListSort = CardSort | "personal_value" | "group";

/** Descending with unknown values last. */
const desc = (a: number | null | undefined, b: number | null | undefined) => (a == null && b == null ? 0 : a == null ? 1 : b == null ? -1 : b - a);
const asc = (a: number | null | undefined, b: number | null | undefined) => (a == null && b == null ? 0 : a == null ? 1 : b == null ? -1 : a - b);

/** Client-side filters of a group's list: the same facts the server filters read. */
function passesFilters(card: CreditCard, f: CardFilters, islamicOnly: boolean): boolean {
  if (f.bankId && card.bankId !== Number(f.bankId)) return false;
  if (f.network && card.network !== f.network) return false;
  if ((f.isIslamic || islamicOnly) && !card.isIslamic) return false;
  if (f.hasLounge && !card.loungeAccess) return false;
  if (f.maxFee < 5000 && (card.annualFee == null || card.annualFee > f.maxFee)) return false;
  if (f.salary > 0 && card.minSalary != null && card.minSalary > f.salary) return false;
  return true;
}

export default function CardsPage() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const category = params.get("category") as CardCategory | null;
  const validCategory = category && category in CARD_CATEGORY_LABELS ? category : null;
  const q = params.get("q")?.trim() || "";
  const groupParam = params.get("group");
  const group: CardGroup | null = isCardGroupKey(groupParam) ? cardGroup(groupParam) : null;
  // «group»: one catalogue group's full list · «legacy»: a category or search deep link · «home»: the designer and the grouped catalogue.
  const mode: "home" | "group" | "legacy" = group ? "group" : validCategory || q ? "legacy" : "home";

  usePageMeta({
    title: group ? `بطاقات ${group.title} في السعودية: قارن الرسوم والمكافآت` : validCategory ? `بطاقات ${CARD_CATEGORY_LABELS[validCategory]} في السعودية: قارن الرسوم والمكافآت` : "البطاقات الائتمانية في السعودية: قارن الرسوم والمكافآت",
    description: "قارن البطاقات الائتمانية من البنوك السعودية: الرسوم السنوية، والكاش باك والنقاط والأميال، وشروط الراتب، وصمّم محفظتك حسب صرفك.",
  });

  const { isSet } = useMySpending();
  const values = useCardValues();
  const sortParam = params.get("sort");
  const sort: ListSort = sortParam && (sortParam === "personal_value" || (sortParam === "group" && mode === "group") || sortParam in CARD_SORT_LABELS)
    ? (sortParam as ListSort)
    : mode === "group" ? "group" : isSet ? "personal_value" : CardSort.best;

  const [filters, setFilters] = useState<CardFilters>(DEFAULT_CARD_FILTERS);
  const [islamicOnly, setIslamicOnly] = useState(false);
  const [chip, setChip] = useState<ListChip>(() => {
    const show = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("show");
    return LIST_CHIPS.some(([key]) => key === show) ? (show as ListChip) : "all";
  });
  // The chosen kind stays in the address, so a reload or a shared link opens the same list.
  useEffect(() => {
    if (mode !== "home") return;
    const next = new URLSearchParams(window.location.search);
    if (chip === "all") next.delete("show");
    else next.set("show", chip);
    const url = `${window.location.pathname}${next.toString() ? `?${next}` : ""}`;
    if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, "", url);
  }, [chip, mode]);
  const [rows, setRows] = useState(ROWS_FIRST);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const filtersButtonRef = useRef<HTMLButtonElement>(null);
  const { data: banks } = useListBanks();
  const opener = useCardOpener();

  // The whole published catalogue in «الأفضل» order: the band counts, the groups and every group list read it.
  const catalogue = useListCards(CATALOGUE_PARAMS, { query: { queryKey: getListCardsQueryKey(CATALOGUE_PARAMS), staleTime: 5 * 60 * 1000 } });
  // A category or search deep link keeps the server's own filtering and sorting.
  const legacyParams: ListCardsParams = {
    q: q || undefined,
    category: validCategory || undefined,
    sort: sort === "personal_value" || sort === "group" ? CardSort.best : sort,
    bankId: filters.bankId ? Number(filters.bankId) : undefined,
    isIslamic: filters.isIslamic || islamicOnly || undefined,
    hasLounge: filters.hasLounge || undefined,
    maxAnnualFee: filters.maxFee < 5000 ? filters.maxFee : undefined,
    maxMinSalary: filters.salary > 0 ? filters.salary : undefined,
    limit: 250,
  };
  const legacy = useListCards(legacyParams, { query: { queryKey: getListCardsQueryKey(legacyParams), enabled: mode === "legacy" } });

  const all = catalogue.data;
  const bankCount = useMemo(() => new Set((all ?? []).map((c) => c.bankId)).size, [all]);
  // The one list: the whole catalogue in its «الأفضل» order, a group in the group's own order, or the Sharia cards.
  const chipList = useMemo(() => {
    const cards = all ?? [];
    if (chip === "all") return cards;
    if (chip === "islamic") return cards.filter((c) => c.isIslamic);
    return groupMembers(cards, cardGroup(chip));
  }, [all, chip]);
  const reference = `${formatNumber(DEFAULT_BUCKET)} ريال`;
  const chipSort =
    chip === "all" || chip === "islamic"
      ? `مرتبة بكم ترجع لك بالسنة بعد الرسوم، لو تصرف ${reference} بالشهر. البطاقات اللي ما ينشر بنكها قيمة مكافأتها بالريال، مثل أغلب بطاقات الأميال، بعدها.`
      : chip === "cashback"
        ? `مرتبة بكم ترجع لك بالسنة بعد الرسوم، لو تصرف ${reference} بالشهر.`
        : `${cardGroup(chip).criterion}.`;

  // The full list of the current view (group or legacy), filtered and sorted.
  const listed = useMemo<CreditCard[] | undefined>(() => {
    const position = (card: CreditCard) => {
      const value = values.byId.get(card.id);
      return value?.status === "valued" ? value.rank ?? 999 : value?.status === "miles" || card.milesProgram ? 100001 : 100000;
    };
    if (mode === "group" && group) {
      if (!all) return undefined;
      const members = groupMembers(all.filter((c) => passesFilters(c, filters, islamicOnly)), group);
      if (sort === "group") return members;
      const byCatalogue = new Map(all.map((c, i) => [c.id, i]));
      const sorted = [...members];
      switch (sort) {
        case "personal_value": sorted.sort((a, b) => position(a) - position(b)); break;
        case CardSort.best: sorted.sort((a, b) => (byCatalogue.get(a.id) ?? 0) - (byCatalogue.get(b.id) ?? 0)); break;
        case CardSort.cashback: sorted.sort((a, b) => desc(a.cashbackRate, b.cashbackRate)); break;
        case CardSort.lowest_fee: sorted.sort((a, b) => asc(a.annualFee, b.annualFee)); break;
        case CardSort.popular: sorted.sort((a, b) => desc(a.popularityScore, b.popularityScore)); break;
        case CardSort.newest: sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt)); break;
      }
      return sorted;
    }
    if (mode === "legacy") {
      const filtered = legacy.data?.filter((c) => !filters.network || c.network === filters.network);
      if (sort !== "personal_value" || !filtered) return filtered;
      return [...filtered].sort((a, b) => position(a) - position(b));
    }
    return undefined;
  }, [mode, group, all, filters, islamicOnly, sort, values.results, legacy.data]);

  const { cardIds, toggleCard } = useCompare();

  // `/cards?compare_start=ID` pre-selects a card for comparison (used by detail pages).
  const consumed = useRef<number | null>(null);
  const start = Number(params.get("compare_start"));
  useEffect(() => {
    if (!Number.isInteger(start) || start <= 0 || consumed.current === start) return;
    consumed.current = start;
    if (!cardIds.includes(start)) toggleCard(start, true);
    const p = new URLSearchParams(params);
    p.delete("compare_start");
    setLocation(`/cards${p.toString() ? `?${p}` : ""}`);
  }, [start, cardIds, toggleCard, params, setLocation]);

  // A new list starts at the first page.
  useEffect(() => { setVisible(PAGE_SIZE); }, [mode, groupParam, validCategory, q, sort, filters, islamicOnly]);

  const reset = () => setFilters(DEFAULT_CARD_FILTERS);
  const updateSort = (v: string) => {
    trackEvent("list_sort_changed", { entity: "card", sort: v, control: "select" });
    const p = new URLSearchParams(params);
    p.set("sort", v);
    setLocation(`/cards?${p}`);
  };
  const groupHref = (g: CardGroup) => `/cards?group=${g.key}`;

  const isLoading = mode === "legacy" ? legacy.isLoading : catalogue.isLoading;
  const error = mode === "legacy" ? legacy.error : catalogue.error;
  const refetch = mode === "legacy" ? legacy.refetch : catalogue.refetch;
  const newest = (mode === "legacy" ? legacy.data : all)?.reduce<string | null>((acc, c) => (acc && acc > c.updatedAt ? acc : c.updatedAt), null) ?? null;

  const title = group
    ? `بطاقات ${group.title} في السعودية`
    : validCategory
      ? `بطاقات ${CARD_CATEGORY_LABELS[validCategory]} في السعودية`
      : "البطاقات الائتمانية في السعودية";
  const dek = group
    ? `${listed ? `${countAr(listed.length, COUNT.card)} · ` : ""}${group.criterion}.`
    : validCategory
      ? validCategory === CardCategory.cashback
        ? "قارن نسب الاسترداد والرسوم وحدود المكافآت المنشورة لكل بطاقة."
        : CATEGORY_DEK[validCategory]
      : q
        ? `نتائج البحث عن «${q}».`
        : all
          ? `${countAr(all.length, COUNT.card)} من ${countAr(bankCount, COUNT.bank)}، كل رقم من مصدر البنك. صمّم محفظتك أو تصفّح البطاقات مرتبة تحت.`
          : "كل رقم من مصدر البنك. صمّم محفظتك أو تصفّح البطاقات مرتبة تحت.";
  const activeFilters = countActiveFilters(filters);
  const crumbs = group
    ? [{ label: "البطاقات", href: "/cards" }, { label: group.title }]
    : validCategory
      ? [{ label: "البطاقات", href: "/cards" }, { label: CARD_CATEGORY_LABELS[validCategory] }]
      : [{ label: "البطاقات" }];

  return (
    <div className="rp-lists rp-cards-page" data-mode={mode}>
      {/* A menu page: on phones the menu bar already says where you are, so the trail shows on computers only (Design, 18 Nov 2026). */}
      <PageBand tone="band" updated={newest ? formatDate(newest) : null} title={title} dek={dek} crumbs={crumbs} crumbsWide={!group && !validCategory}>
        {validCategory === "travel" && !isClosed("/travel") && (
          <Link href="/travel" data-testid="link-travel-hub" className="btn-outline btn-sm mt-4 inline-flex items-center gap-1 no-underline">
            جاهز للسفر؟ اعرف بطاقة سفرك ←
          </Link>
        )}
      </PageBand>

      <div className="rp-container rp-list-page">
        <div className="min-w-0">
          {mode === "home" ? (
            <>
              <RayyanPromo compact where="cards" />

              <div className="cl-table-head rp-cards-groups-head" id="all-cards">
                <h2 data-testid="text-table-title">{NAMES.cards}</h2>
              </div>
              <div className="crow-chips" role="group" aria-label="نوع البطاقة">
                {LIST_CHIPS.map(([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    className={`crow-chip${chip === key ? " is-on" : ""}`}
                    aria-pressed={chip === key}
                    onClick={() => {
                      setChip(key);
                      setRows(ROWS_FIRST);
                      trackEvent("cards_chip", { chip: key });
                    }}
                    data-testid={`button-cards-chip-${key}`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {catalogue.isLoading ? (
                <div className="rp-cards-groups-skeleton" role="status" aria-label="جارٍ تحميل البطاقات">
                  {[1, 2, 3].map((i) => <div key={i} />)}
                </div>
              ) : catalogue.error ? (
                <NoticeBox tone="error">
                  <div className="space-y-2">
                    <p>تعذر تحميل البطاقات مؤقتاً. هذا لا يعني أنها حُذفت.</p>
                    <button type="button" className="btn-outline" onClick={() => void catalogue.refetch()}>إعادة المحاولة</button>
                  </div>
                </NoticeBox>
              ) : chipList.length ? (
                <>
                  <p className="crow-sort" data-testid="text-cards-sort">
                    {cardsAr(chipList.length)}، {chipSort}
                    <CardPointsNote />
                  </p>
                  <div className="crow-list" role="list" aria-label={`قائمة البطاقات: ${chipList.length}`} data-testid="list-cards-rows">
                    {chipList.slice(0, rows).map((c, i) => (
                      <div role="listitem" key={c.id}>
                        <CardRow card={c} rank={i + 1} figure={rowFigure(c)} onLinkClick={opener.linkClick(c)} />
                      </div>
                    ))}
                  </div>
                  {chipList.length > rows ? (
                    <button type="button" className="btn-outline crow-more" onClick={() => setRows(rows + ROWS_FIRST)} data-testid="button-cards-more">
                      شوف {Math.min(ROWS_FIRST, chipList.length - rows)} زيادة ({chipList.length - rows} باقية)
                    </button>
                  ) : null}
                </>
              ) : (
                <EmptyState art="search" title="لا توجد بطاقات منشورة حالياً" text="عد لاحقاً." />
              )}
            </>
          ) : (
            <>
              <Link href="/cards" className="rp-cards-back" data-testid="link-all-groups">← كل المجموعات</Link>
              <RayyanPromo compact where="cards-list" />

              {/* Toolbar: count · filters · sort. Everything else waits behind «تصفية». */}
              <div className="rp-list-toolbar">
                <p data-testid="text-results-count" className="rp-list-count">
                  {isLoading ? "جاري التحميل…" : error ? "العدد غير متاح" : <><b>{listed?.length || 0}</b> بطاقة</>}
                  {q && (
                    <>
                      {" "}لنتائج «{q}» ·{" "}
                      <Link href={validCategory ? `/cards?category=${validCategory}` : "/cards"} data-testid="link-clear-query">مسح البحث</Link>
                    </>
                  )}
                </p>
                <div className="rp-list-toolbar-actions">
                  <button
                    type="button"
                    ref={filtersButtonRef}
                    data-testid="button-open-filters"
                    className={`rp-list-tool ${activeFilters ? "is-active" : ""}`}
                    onClick={() => {
                      trackEvent("filter_opened", { entity: "card", device: "mobile" });
                      setSheetOpen(true);
                    }}
                  >
                    <SlidersHorizontal className="h-[18px] w-[18px]" aria-hidden />
                    تصفية{activeFilters ? ` (${activeFilters})` : ""}
                  </button>
                  <label className="rp-list-sort">
                    <span>ترتيب:</span>
                    <select data-testid="select-sort" value={sort} onChange={(e) => updateSort(e.target.value)}>
                      {group && <option value="group">ترتيب المجموعة</option>}
                      {isSet && <option value="personal_value">الأعلى قيمة لك</option>}
                      {Object.entries(CARD_SORT_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                    <ChevronDown className="h-[18px] w-[18px]" aria-hidden />
                  </label>
                </div>
              </div>

              {isLoading ? (
                <div className="ct-grid" role="status" aria-label="جارٍ تحميل البطاقات">
                  {[1, 2, 3].map((i) => <div key={i} className="h-44 animate-pulse rounded-[18px] bg-[var(--rp-surface-2)]" />)}
                </div>
              ) : error ? (
                <NoticeBox tone="error">
                  <div className="space-y-2">
                    <p>تعذر تحميل البطاقات مؤقتاً. هذا لا يعني أنها حُذفت.</p>
                    <button type="button" className="btn-outline" onClick={() => void refetch()}>إعادة المحاولة</button>
                  </div>
                </NoticeBox>
              ) : listed?.length ? (
                <>
                  <div className="cl-table-head" id="all-cards">
                    <h2 data-testid="text-table-title">{group ? `${group.title}: ${countAr(listed.length, COUNT.card)}` : countAr(listed.length, COUNT.card)}</h2>
                    <p>{group ? `${group.criterion}. اضغط أي بطاقة لكل تفاصيلها.` : "اضغط أي بطاقة لكل تفاصيلها."}</p>
                  </div>
                  <div className="ct-grid" data-testid="table-cards" role="list" aria-label={`قائمة البطاقات: ${listed.length}`}>
                    {listed.slice(0, visible).map((c) => (
                      <div role="listitem" key={c.id}>
                        <CardTile card={c} figure={group ? group.pill(c) : undefined} onOpen={opener.open} />
                      </div>
                    ))}
                  </div>
                  {listed.length > visible && (
                    <button type="button" className="rp-cards-more" onClick={() => setVisible((v) => v + PAGE_SIZE)} data-testid="button-show-more">
                      شوف {Math.min(PAGE_SIZE, listed.length - visible)} زيادة ({listed.length - visible} باقية)
                    </button>
                  )}
                </>
              ) : (
                <EmptyState
                  art="search"
                  title={(mode === "legacy" ? legacy.data : all)?.length === 0 ? "لا توجد بطاقات منشورة حالياً" : "لا توجد بطاقات تطابق الفلاتر"}
                  text={(mode === "legacy" ? legacy.data : all)?.length === 0 ? "تصفح تصنيفات البطاقات أو عد لاحقاً." : "جرّب رفع سقف الرسوم أو إزالة أحد الفلاتر."}
                  action={<button type="button" className="btn-primary" onClick={() => { reset(); setIslamicOnly(false); }}>مسح الفلاتر</button>}
                />
              )}
            </>
          )}

          <div className="mt-8"><ComparisonDisclaimer /></div>

          <p className="rp-cards-foot">
            مو متأكد؟ <Link href={isClosed("/best-card") ? (ASK_PUBLIC ? "/rayyan" : "/my-wallet") : "/best-card"} data-testid="link-answer-best-card-calc">احسبها بمصاريفك بالتفصيل</Link> أو <Link href="/how-we-compare">شوف كيف نختار</Link>.
            <br />
            الترتيب حسب أرقام البنوك المنشورة، مو إعلان ولا توصية ائتمانية. تحقق من الشروط لدى البنك.
          </p>

        </div>
      </div>

      <FilterSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        openerRef={filtersButtonRef}
        banks={banks}
        filters={filters}
        onChange={setFilters}
        onClear={reset}
        count={listed?.length || 0}
      />
      <CardSheet card={opener.card} open={!!opener.card} onOpenChange={(open) => { if (!open) opener.close(); }} />
    </div>
  );
}
