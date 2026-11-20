import { Link } from "wouter";
import { DoorTop } from "@/components/rp/door";
import { BestOfferCardsLine } from "@/components/rp/best-offer-cards";
import { PointsCoin } from "@/components/rp/points-coin";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, Search } from "lucide-react";
import { OfferTile, riyadhToday, useHeldWallet, usePublicOffers } from "@/components/rp/offer-tile";
import { trackEvent } from "@/lib/analytics";
import { POINTS_SHOWN } from "@/lib/features";
import { formatDate } from "@/lib/format";
import { OFFER_CATEGORY_AR, foldName, loadChoice, offersAr, saveChoice, type OfferCategory } from "@/lib/my-wallet";
import { CardsAsk } from "@/components/rp/cards-ask";
import { KButton } from "@/components/kit";
import { bankNameAr, coveredCards, dayMonthAr } from "@/lib/offer-words";
import { usePageMeta } from "@/lib/page-meta";
import "@/components/rp/my-wallet.css";
import "@/components/rp/bank-offers.css";
import type { BankOffer } from "@/lib/my-wallet";

const FIRST = 24;
const MORE = 24;
/** The gold line to the stores sits after this many offers (Innovation Scout's brief B2, 19 Nov 2026). */
const GOLD_AFTER = 5;
/** «ينتهي قريب» first (the default: a reason to look today), or «أعلى خصم» (brief B1.3). */
type Sort = "end" | "pct";
const bySort = (sort: Sort) => (a: BankOffer, b: BankOffer): number =>
  sort === "pct" ? (b.pct ?? -1) - (a.pct ?? -1) || a.endsAt.localeCompare(b.endsAt) : a.endsAt.localeCompare(b.endsAt) || (b.pct ?? -1) - (a.pct ?? -1);
const KINDS = Object.keys(OFFER_CATEGORY_AR) as OfferCategory[];

/** The bank asked for in the link (`/offers?bank=sab`, from a card page), when there is one. */
function bankFromLink(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("bank");
}
/** «على بطاقاتك» or «كل البنوك», when the link says which (`/offers?scope=all`). */
type Scope = "mine" | "all";
function scopeFromLink(): Scope | null {
  if (typeof window === "undefined") return null;
  const s = new URLSearchParams(window.location.search).get("scope");
  return s === "mine" || s === "all" ? s : null;
}
/** The freshness rule (Head of Product): «هالأسبوع» only when the banks' pages were read in the last 7 days. */
const FRESH_DAYS = 7;
function kindFromLink(): OfferCategory | null {
  if (typeof window === "undefined") return null;
  const k = new URLSearchParams(window.location.search).get("kind");
  return k && k in OFFER_CATEGORY_AR ? (k as OfferCategory) : null;
}

/**
 * «عروض البطاقات» (/offers), open to everyone since 15 Nov 2026: every live offer the banks publish on their cards,
 * read from each bank's offers page. Filter by bank and kind, search by shop, soonest last day first. Nothing is
 * copied from the terms; each tile opens the offer's own page at the bank.
 *
 * 18 Nov 2026 (decision 4, release A2): with a wallet on this browser, the page opens on the offers that cover his own
 * cards («على بطاقاتك»), with «كل البنوك» one tap away. A bank in the link (from a card page) opens on all its offers.
 */
export default function BankOffersPage() {
  usePageMeta({
    title: "عروض البطاقات الائتمانية في السعودية",
    description: "كل عروض البنوك السعودية على بطاقاتها الائتمانية بمكان واحد: الخصم، المتجر، البطاقات، وآخر يوم، مع رابط صفحة العرض عند البنك.",
  });
  const reply = usePublicOffers();
  const [bank, setBank] = useState<string | null>(bankFromLink);
  const [kind, setKind] = useState<OfferCategory | null>(kindFromLink);
  const wallet = useHeldWallet();
  const held = wallet.cards;
  // 20 Nov 2026 (Nasser, 17:30: «the offers page shows the offers of your cards»; his pick: «ask for cards, all offers
  // one tap away»): the page opens on his cards for everyone. A visitor whose cards we don't know is asked for them
  // first, and «كل البنوك» is the second tab. A link that names a bank or a kind still opens the full list.
  const [scope, setScope] = useState<Scope>(() => scopeFromLink() ?? (bankFromLink() || kindFromLink() ? "all" : "mine"));
  // Whether he (or the link) chose the list. If no offer covers his cards, the page opens on all of them instead.
  const [scopeChosen, setScopeChosen] = useState(() => scopeFromLink() != null);
  // The bank and the kind he chose stay in the address, so a reload or a shared link opens the same list.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (bank) params.set("bank", bank);
    else params.delete("bank");
    if (kind) params.set("kind", kind);
    else params.delete("kind");
    if (scope === "all" && wallet.ids.length > 0) params.set("scope", "all");
    else params.delete("scope");
    const next = `${window.location.pathname}${params.toString() ? `?${params}` : ""}`;
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, "", next);
  }, [bank, kind, scope, wallet.ids.length]);
  const [query, setQuery] = useState("");
  // «اللمسة» (Design board 13, 18 Nov 2026): on a phone the search folds into a chip at the end of the filters' row.
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (searchOpen) searchInput.current?.focus();
  }, [searchOpen]);
  const [shown, setShown] = useState(FIRST);
  const [sort, setSort] = useState<Sort>("end");
  const today = useMemo(riyadhToday, []);

  const offers = reply?.offers ?? [];
  const sources = reply?.sources ?? [];
  // One name per bank, from the fixed list (Design, 18 Nov 2026): «بنك الرياض», never «الرياض».
  const bankName = useMemo(() => new Map(sources.map((s) => [s.bankSlug, bankNameAr(s.bankSlug, s.bankNameAr)])), [sources]);
  // His cards as the tiles match them: the same bank, and the same network when the bank names one.
  const mineList = useMemo(() => offers.filter((o) => coveredCards(o, held).length > 0), [offers, held]);
  // The switch shows once his cards are known; a wallet whose cards are no longer listed counts as none.
  const withWallet = wallet.ids.length > 0 && (!wallet.ready || held.length > 0);
  const loaded = reply != null && !reply.failed && wallet.ready;
  const mine = scope === "mine" && withWallet && !(loaded && !scopeChosen && mineList.length === 0);
  // His cards are not known: the first tab asks for them, and shows no list until he answers.
  const asking = scope === "mine" && !withWallet && wallet.ready;
  const waiting = mine && !wallet.ready;
  const inScope = mine ? mineList : offers;
  const banks = mine
    ? sources.map((s) => ({ ...s, count: mineList.filter((o) => o.bankSlug === s.bankSlug).length })).filter((s) => s.count > 0)
    : sources;
  const q = foldName(query);
  const showBanks = !mine || banks.length > 1;
  // Design, 18 Nov 2026: with a wallet, the first offer shows on the first screen. The top keeps the title, the tabs, the
  // switch, the type chips and one count line; the search shows only when the list runs past one page.
  const showSearch = !withWallet || inScope.length > FIRST || query !== "";
  const inBank = inScope.filter((o) => bank == null || o.bankSlug === bank);
  const kinds = KINDS.filter((k) => inBank.some((o) => o.category === k));
  const list = inBank.filter((o) => (kind == null || o.category === kind) && (!q || foldName(o.merchantAr).includes(q))).sort(bySort(sort));
  const read = sources.reduce<string | null>((m, s) => (!m || s.checkedAt > m ? s.checkedAt : m), null);
  const fresh = read != null && Date.parse(`${today}T00:00:00Z`) - Date.parse(`${read.slice(0, 10)}T00:00:00Z`) <= FRESH_DAYS * 86_400_000;
  const pick = (next: () => void) => {
    next();
    setShown(FIRST);
  };
  // «شوف عروضها» on a best card (18 Nov 2026): that bank's offers, on every card, in the list below.
  const pickBank = (slug: string) => {
    setScope("all");
    setScopeChosen(true);
    setKind(null);
    setQuery("");
    setBank(slug);
    setShown(FIRST);
    trackEvent("offers_best_card", { bank: slug });
    window.requestAnimationFrame(() => document.getElementById("offers-list-top")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const choose = (next: Scope) =>
    pick(() => {
      if (next === (mine || asking ? "mine" : "all")) return;
      setScope(next);
      setScopeChosen(true);
      setBank(null);
      setKind(null);
      trackEvent("offers_scope", { scope: next });
    });

  return (
    <div className="bo-page" dir="rtl">
      {/* 19 Nov 2026 (Innovation Scout's brief, Nasser's «continue»): the same top as «المتاجر», then the offers first.
          Nasser's best cards (18 Nov, 21:05) fold into one line on «كل البنوك», and his gold points move to «المتاجر»
          with one gold line here, after the fifth offer. */}
      <DoorTop active="bank" />
      <div className="rp-container bo-wrap">
        <span id="offers-list-top" className="bo-anchor" aria-hidden />
        <div className="bo-scope" role="group" aria-label="أي عروض تشوف" data-testid="offers-scope">
          <button type="button" className={mine || asking ? "is-on" : undefined} aria-pressed={mine || asking} onClick={() => choose("mine")} data-testid="button-offers-scope-mine">
            على بطاقاتك {withWallet ? <span className="bo-count">{wallet.ready && reply && !reply.failed ? mineList.length : "…"}</span> : null}
          </button>
          <button type="button" className={!mine && !asking ? "is-on" : undefined} aria-pressed={!mine && !asking} onClick={() => choose("all")} data-testid="button-offers-scope-all">
            كل البنوك <span className="bo-count">{reply && !reply.failed ? offers.length : "…"}</span>
          </button>
        </div>
        {asking ? (
          <div className="k k-stack bo-ask">
            <CardsAsk
              line="اختر بطاقاتك مرة وحدة، ونوريك عروضها هي بس."
              doneAr="ورني عروض بطاقاتي"
              testId="offers-cards-ask"
              onDone={(ids) => {
                saveChoice({ ...loadChoice(), ids });
                wallet.reload();
                setShown(FIRST);
                trackEvent("offers_wallet_cards", { cards: ids.length });
              }}
            />
            <div className="k-row">
              <KButton variant="link" onClick={() => choose("all")} testId="button-offers-ask-all">
                أو شوف عروض كل البنوك{reply && !reply.failed ? ` (${offers.length})` : ""}
              </KButton>
            </div>
          </div>
        ) : null}
        {asking ? null : (
        <>
        {!mine ? <BestOfferCardsLine cards={reply && !reply.failed ? reply.bestCards ?? [] : []} heldIds={wallet.ids} onPick={pickBank} /> : null}
        <div className="bo-tools">
          {showSearch ? (
            <label className={`mw-search bo-search${searchOpen || query ? " is-open" : ""}`}>
              <Search size={18} aria-hidden />
              <input ref={searchInput} type="search" value={query} onChange={(e) => pick(() => setQuery(e.target.value))} placeholder="اسم المتجر أو الفندق أو المطعم" aria-label="ابحث باسم المتجر" data-testid="input-offers-search" />
            </label>
          ) : null}
          {/* On a phone: the bank, the kinds and the search chip in one row that swipes (Design board 13). On a wide
              screen the row isn't a box of its own and everything sits as before. */}
          <div className="bo-tools-row">
          {/* On a phone the eleven banks are one list to pick from; on a wide screen, one chip each. On his cards, only
              his banks, and no bank filter at all when they're from one bank. */}
          {showBanks ? (
            <>
              <label className="bo-select">
                <span>البنك</span>
                <select
                  value={bank ?? ""}
                  onChange={(e) =>
                    pick(() => {
                      setBank(e.target.value || null);
                      setKind(null);
                    })
                  }
                  data-testid="select-offers-bank"
                >
                  <option value="">{mine ? `كل بطاقاتك (${mineList.length})` : `كل البنوك (${offers.length})`}</option>
                  {banks.map((s) => (
                    <option key={s.bankSlug} value={s.bankSlug}>
                      {bankName.get(s.bankSlug)} ({s.count})
                    </option>
                  ))}
                </select>
              </label>
              <div className="bo-row bo-banks" role="group" aria-label="البنك">
                <button type="button" className={`mw-chip${bank == null ? " is-on" : ""}`} aria-pressed={bank == null} onClick={() => pick(() => setBank(null))} data-testid="button-offers-bank-all">
                  {mine ? "كل بطاقاتك" : "كل البنوك"}
                </button>
                {banks.map((s) => (
                  <button
                    type="button"
                    key={s.bankSlug}
                    className={`mw-chip${bank === s.bankSlug ? " is-on" : ""}`}
                    aria-pressed={bank === s.bankSlug}
                    onClick={() =>
                      pick(() => {
                        setBank(bank === s.bankSlug ? null : s.bankSlug);
                        setKind(null);
                        trackEvent("offers_filter", { bank: s.bankSlug });
                      })
                    }
                    data-testid={`button-offers-bank-${s.bankSlug}`}
                  >
                    {bankName.get(s.bankSlug)} <span className="bo-count">{s.count}</span>
                  </button>
                ))}
              </div>
            </>
          ) : null}
          {kinds.length > 1 ? (
            <div className="bo-row bo-kinds" role="group" aria-label="نوع العرض">
              <button type="button" className={`mw-chip${kind == null ? " is-on" : ""}`} aria-pressed={kind == null} onClick={() => pick(() => setKind(null))} data-testid="button-offers-kind-all">
                كل الأنواع
              </button>
              {kinds.map((k) => (
                <button type="button" key={k} className={`mw-chip${kind === k ? " is-on" : ""}`} aria-pressed={kind === k} onClick={() => pick(() => setKind(kind === k ? null : k))} data-testid={`button-offers-kind-${k}`}>
                  {OFFER_CATEGORY_AR[k]}
                </button>
              ))}
            </div>
          ) : null}
          {showSearch && !(searchOpen || query) ? (
            <button type="button" className="mw-chip bo-search-chip" onClick={() => setSearchOpen(true)} data-testid="button-offers-search-open">
              <Search size={16} aria-hidden /> بحث
            </button>
          ) : null}
          <label className="bo-sort">
            <span>الترتيب</span>
            <select
              value={sort}
              onChange={(e) =>
                pick(() => {
                  setSort(e.target.value as Sort);
                  trackEvent("offers_sort", { sort: e.target.value });
                })
              }
              data-testid="select-offers-sort"
            >
              <option value="end">ينتهي قريب</option>
              <option value="pct">أعلى خصم</option>
            </select>
          </label>
          </div>
        </div>

        {reply == null || waiting ? (
          <p className="bo-line" role="status">نجيب العروض…</p>
        ) : reply.failed ? (
          <p className="bo-line" role="alert" data-testid="text-offers-failed">
            ما قدرنا نجيب العروض الحين.{" "}
            <button type="button" className="btn-outline" onClick={() => reply.retry?.()}>
              جرّب مرة ثانية
            </button>
          </p>
        ) : (
          <>
            {mine && mineList.length === 0 ? null : (
            <p className="bo-line" data-testid="text-offers-count">
              {offersAr(list.length)}
              {mine ? ` على بطاقاتك${fresh ? " هالأسبوع" : ""}` : ""}
              {bank ? ` من ${bankName.get(bank) ?? bank}` : ""}
              {/* The order is the sort's own words now, in the row above; each tile carries «بالبطاقة نفسها» itself. */}
              {read ? ` · آخر تحديث ${dayMonthAr(read.slice(0, 10), today)}` : ""}
            </p>
            )}
            {list.length === 0 && mine && mineList.length === 0 ? (
              <div className="bo-none" data-testid="text-offers-none-mine">
                <p className="bo-line">ما لقينا عروض على بطاقاتك الحين.</p>
                <button type="button" className="btn-outline" onClick={() => choose("all")}>
                  شوف كل البنوك
                </button>
              </div>
            ) : list.length === 0 ? (
              <p className="bo-line">ما لقينا عرض بهذا الاسم. جرّب اسم ثاني أو شيل الفلتر.</p>
            ) : (
              <ul className="ot-tiles" data-testid="list-offers">
                {list.slice(0, shown).flatMap((o, i) => {
                  const tile = <OfferTile key={o.id} offer={o} today={today} held={held} bankAr={bankName.get(o.bankSlug) ?? null} where="offers_page" />;
                  return POINTS_SHOWN && i === GOLD_AFTER - 1 ? [tile, <GoldLine key="gold" />] : [tile];
                })}
              </ul>
            )}
            {list.length > shown ? (
              <button type="button" className="btn-outline bo-more" onClick={() => setShown(shown + MORE)} data-testid="button-offers-more">
                شوف {offersAr(Math.min(MORE, list.length - shown))} زيادة
              </button>
            ) : null}
            <details className="bo-sources">
              <summary>من وين العروض؟</summary>
              <p>
                قرأنا كل عرض من صفحة العروض عند البنك نفسه، وتأكدنا من آخر يوم له. الشروط وطريقة الاستخدام والرموز في صفحة كل عرض عند البنك، وما ننسخها هنا.
              </p>
              <ul>
                {sources.map((s) => (
                  <li key={s.bankSlug}>
                    <a href={s.url} target="_blank" rel="noopener">
                      {s.titleAr}
                    </a>
                    : {offersAr(s.count)}، قرأناها {formatDate(s.checkedAt)}.
                  </li>
                ))}
              </ul>
            </details>
          </>
        )}
        </>
        )}
      </div>
    </div>
  );
}

/**
 * One gold line after the fifth offer (Innovation Scout's brief B2, 19 Nov 2026): Riyal+ points are earned at the
 * stores, not on the banks' offers, so the full points section lives on «المتاجر» and this line leads there.
 */
function GoldLine() {
  return (
    <li className="ot-gold">
      <Link href="/shops" onClick={() => trackEvent("offers_gold_line", {})} data-testid="link-offers-gold">
        <PointsCoin size={20} />
        <span>+ نقاط ريال+ على مشترياتك من المتاجر</span>
        <small className="ot-gold-label">مثال، قريباً</small>
        <ChevronLeft aria-hidden />
      </Link>
    </li>
  );
}
