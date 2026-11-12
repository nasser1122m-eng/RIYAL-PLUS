import { useMemo, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { ArrowLeft, ChevronLeft, ChevronRight, CreditCard as CardIcon, Landmark, Search, ShieldCheck } from "lucide-react";
import { useListBanks, useListLoanProducts, type CreditCard } from "@workspace/api-client-react";
import { INSURANCE_ENABLED, LOANS_ENABLED } from "@/lib/features";
import { loanLogoUrl } from "@/lib/loan-brand";
import { groupCards, type CardGroupKey } from "@/lib/card-groups";
import { formatNumber } from "@/lib/format";
import { feeLine } from "@/lib/card-facts";
import { CardRender } from "./primitives";
import "./home-merge.css";

/**
 * The merge of the two home designs (owner's call, 6 Nov 2026): the green home keeps its identity — photo, colours,
 * Arabic logo — and takes two working pieces from the indigo twin (/v2): the search with tabs in the hero, and the
 * three boxes under it (lowest personal-finance rates, top cashback cards, the wallet designer).
 */

type Tab = "cards" | "loans" | "insurance";

export function HeroSearch() {
  const [, navigate] = useLocation();
  const [tab, setTab] = useState<Tab>("cards");
  const [q, setQ] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    if (tab === "cards") navigate(term ? `/cards?q=${encodeURIComponent(term)}` : "/cards");
    else if (tab === "loans") navigate("/loans");
  };
  const tabBtn = (key: Tab, label: string, Icon: typeof CardIcon, disabled = false) => (
    <button type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-on" : ""} disabled={disabled} onClick={() => setTab(key)} data-testid={`tab-hero-${key}`}>
      <Icon size={17} aria-hidden />{label}{disabled && <em>قريباً</em>}
    </button>
  );
  return (
    <form className={`hm-search is-${tab}`} onSubmit={submit} role="search" aria-label="قارن">
      <div className="hm-tabs" role="tablist">
        {tabBtn("cards", "البطاقات", CardIcon)}
        {tabBtn("loans", "التمويل", Landmark)}
        {tabBtn("insurance", "التأمين", ShieldCheck, !INSURANCE_ENABLED)}
      </div>
      <div className="hm-row">
        {tab === "cards" ? (
          <label className="hm-field">
            <Search size={19} aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم البطاقة أو البنك" aria-label="ابحث عن بطاقة" data-testid="input-hero-search" />
          </label>
        ) : (
          <p className="hm-hint">قل لنا الراتب والمبلغ، ونرتّب لك عروض البنوك بالقسط والتكلفة الكاملة.</p>
        )}
        <button type="submit" className="hm-go" aria-label={tab === "loans" ? "قارن عروض التمويل" : "قارن الآن"} data-testid="button-hero-compare"><span className="hm-go-label">{tab === "loans" ? "قارن عروض التمويل" : "قارن الآن"}</span> <ArrowLeft size={18} aria-hidden /></button>
      </div>
    </form>
  );
}

/** The monthly amounts offered as one-tap answers; the field takes any other. Rayyan accepts 1,000 and up. */
const SPEND_CHIPS = [3000, 5000, 8000, 12000, 20000];
const SPEND_MIN = 1000;

/**
 * The hero of the cards website: Rayyan's first question, asked right on the home page. The visitor taps an amount
 * (or types one) and lands in the conversation with it already answered («/rayyan?total=…»).
 */
export function HeroStarter() {
  const [, navigate] = useLocation();
  const [amount, setAmount] = useState(String(SPEND_CHIPS[1]));
  const value = Number(amount.replace(/[^\d]/g, ""));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    navigate(value >= SPEND_MIN ? `/rayyan?total=${value}` : "/rayyan");
  };
  return (
    <form className="hm-search hm-starter" onSubmit={submit} aria-labelledby="hm-starter-q">
      <p className="hm-q" id="hm-starter-q">كم تصرف على بطاقتك بالشهر؟</p>
      <div className="hm-tabs" role="group" aria-label="مبالغ جاهزة">
        {SPEND_CHIPS.map((n) => (
          <button key={n} type="button" className={value === n ? "is-on" : ""} aria-pressed={value === n} onClick={() => setAmount(String(n))} data-testid={`chip-hero-spend-${n}`}>
            <bdi dir="ltr">{formatNumber(n)}</bdi>
          </button>
        ))}
      </div>
      <div className="hm-row">
        <label className="hm-field">
          <input value={value ? formatNumber(value) : ""} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" size={7} maxLength={9} dir="ltr" aria-label="صرفك الشهري بالريال" data-testid="input-hero-spend" />
          <span className="hm-unit">ر.س بالشهر</span>
        </label>
        <button type="submit" className="hm-go" aria-label="احسب لي مع ريّان" data-testid="button-hero-start"><span className="hm-go-label">احسب لي</span> <ArrowLeft size={18} aria-hidden /></button>
      </div>
    </form>
  );
}

const face = (c: CreditCard) => <CardRender size="sm" color={c.cardArtColor} bankName={c.bank.nameAr} bank={c.bank} cardName={c.nameAr} imageUrl={c.imageUrl} network={c.network} tier={c.tier} />;

/** One box of the trio: the first five cards of a group, one at a time, in the cards page's own order. */
function TopCards({ cards, groupKey, title }: { cards: CreditCard[]; groupKey: CardGroupKey; title: string }) {
  const [pick, setPick] = useState(0);
  // Same order and criterion as the cards page's row for this group.
  const group = useMemo(() => groupCards(cards).find((g) => g.group.key === groupKey), [cards, groupKey]);
  const featured = (group?.cards ?? []).slice(0, 5);
  const shown = featured.length ? featured[pick % featured.length] : undefined;
  return (
    <article className="hm-box" data-testid={`box-home-top-${groupKey}`}>
      <header className="hm-box-head"><h2>{title}</h2><Link href={`/cards?group=${groupKey}`} className="hm-more">الكل <ArrowLeft size={15} aria-hidden /></Link></header>
      {shown && group && (
        <div className="hm-feat">
          <button type="button" className="hm-arrow" aria-label="البطاقة السابقة" onClick={() => setPick((p) => (p + featured.length - 1) % featured.length)}><ChevronRight size={19} /></button>
          <Link href={`/cards/${shown.slug}`} className="hm-feat-body" data-testid={groupKey === "cashback" ? "link-home-featured-card" : `link-home-featured-${groupKey}`}>
            <span className="hm-feat-art">{face(shown)}</span>
            <span className="hm-feat-name">{shown.nameAr}</span>
            <span className="hm-feat-facts"><bdi dir="auto">{group.group.pill(shown)}</bdi><small>{feeLine(shown)}</small></span>
          </Link>
          <button type="button" className="hm-arrow" aria-label="البطاقة التالية" onClick={() => setPick((p) => (p + 1) % featured.length)}><ChevronLeft size={19} /></button>
        </div>
      )}
      <p className="hm-crit">{group?.group.criterion}</p>
    </article>
  );
}

export function HomeTrio({ cards }: { cards: CreditCard[] }) {
  const { data: loans } = useListLoanProducts({ limit: 100 }, { query: { enabled: LOANS_ENABLED, queryKey: ["/api/loans", "home-trio"] } });
  const { data: banks } = useListBanks({ query: { enabled: LOANS_ENABLED, queryKey: ["/api/banks", "home-trio"] } });

  const topLoans = useMemo(
    () => (loans ?? []).filter((l) => l.type === "personal" && l.aprMin != null).sort((a, b) => (a.aprMin ?? 99) - (b.aprMin ?? 99)).slice(0, 3),
    [loans],
  );

  return (
    <section className={`hf-wrap hm-trio${LOANS_ENABLED ? "" : " hm-trio--cards"}`} aria-label="ابدأ من هنا">
      {LOANS_ENABLED && <article className="hm-box">
        <header className="hm-box-head"><h2>أقل نسب التمويل الشخصي</h2><Link href="/loans" className="hm-more">الكل <ArrowLeft size={15} aria-hidden /></Link></header>
        <div className="hm-loans">
          {topLoans.map((l, i) => {
            const logo = loanLogoUrl(l, banks);
            return (
              <Link key={l.id} href={`/loans/${l.slug}`} className="hm-loan" data-testid={`link-home-loan-${l.slug}`}>
                {i === 0 && <span className="hm-flag">الأقل نسبة</span>}
                <span className="hm-loan-logo">{logo ? <img src={logo} alt="" loading="lazy" /> : <b>{l.providerNameAr.charAt(0)}</b>}</span>
                <span className="hm-loan-name">{l.providerNameAr}</span>
                <span className="hm-loan-label">نسبة تبدأ من</span>
                <strong><span className="hm-from">من </span><bdi dir="ltr">{l.aprMin}%</bdi></strong>
              </Link>
            );
          })}
        </div>
        <p className="hm-crit">مرتبة بأقل نسبة سنوية معلنة</p>
      </article>}

      <TopCards cards={cards} groupKey="cashback" title="أعلى بطاقات الكاش باك" />
      {!LOANS_ENABLED && <TopCards cards={cards} groupKey="miles" title="أعلى بطاقات الأميال" />}

      <article className="hm-box hm-box--wallet">
        <img src={`${import.meta.env.BASE_URL}images/riyal-illus/wallet.webp`} alt="" className="hm-wallet-art" loading="lazy" />
        <div className="hm-wallet-text">
          <h2>صمّم محفظتك</h2>
          <p>ريّان يسولف معك عن صرفك، ويحسب لك كم ترجّع لك كل بطاقة بالسنة.</p>
        </div>
        <Link href="/rayyan" className="hm-wallet-cta" data-testid="link-home-design-wallet">ابدأ الحين <ArrowLeft size={18} aria-hidden /></Link>
      </article>
    </section>
  );
}
