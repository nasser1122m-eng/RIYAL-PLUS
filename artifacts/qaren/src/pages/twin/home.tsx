import { useMemo, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { ArrowLeft, ChevronLeft, ChevronRight, CreditCard as CardIcon, Landmark, Lock, ShieldCheck, Star, Zap, Search, Check } from "lucide-react";
import { CardSort, getListCardsQueryKey, useListBanks, useListCards, useListLoanProducts, type ListCardsParams } from "@workspace/api-client-react";
import { INSURANCE_ENABLED } from "@/lib/features";
import { loanLogoUrl, institutionLogo } from "@/lib/loan-brand";
import { getBrandLogo } from "@/lib/brand-assets";
import { usePageMeta } from "@/lib/page-meta";
import { TwinShell } from "./twin-shell";
import { cardFacts } from "@/lib/card-facts";
import { CardRender } from "@/components/rp/primitives";
import type { CreditCard } from "@workspace/api-client-react";

const face = (c: CreditCard) => <CardRender color={c.cardArtColor} bankName={c.bank.nameAr} bank={c.bank} cardName={c.nameAr} imageUrl={c.imageUrl} network={c.network} tier={c.tier} />;
/** Same cards as the current home hero, so both versions show the same faces. */
const HERO_SLUGS = ["sab-cashback-visa", "alrajhi-signature-cashback-plus"];

const PARAMS: ListCardsParams = { sort: CardSort.best, limit: 250 };

/** Riyadh skyline, drawn (no stock photo): Kingdom Centre, Al Faisaliah and the towers around them. */
function Skyline() {
  return (
    <svg className="tw-sky" viewBox="0 0 520 360" aria-hidden="true" preserveAspectRatio="xMinYMax meet">
      <defs>
        <linearGradient id="twTower" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8c84e8" /><stop offset="1" stopColor="#c9c3f7" /></linearGradient>
        <linearGradient id="twFar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b5aef2" /><stop offset="1" stopColor="#e3e0fb" /></linearGradient>
        <linearGradient id="twGround" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d9d5fa" /><stop offset="1" stopColor="#f4f2ff" stopOpacity="0" /></linearGradient>
      </defs>
      {/* far towers */}
      <g fill="url(#twFar)" opacity=".75">
        <rect x="18" y="232" width="26" height="100" rx="2" /><rect x="52" y="250" width="20" height="82" rx="2" />
        <rect x="230" y="214" width="30" height="118" rx="2" /><rect x="268" y="244" width="22" height="88" rx="2" />
        <rect x="300" y="200" width="18" height="132" rx="2" /><rect x="350" y="236" width="28" height="96" rx="2" />
        <rect x="392" y="258" width="34" height="74" rx="2" /><rect x="440" y="226" width="22" height="106" rx="2" />
      </g>
      {/* Al Faisaliah: four-sided taper, sphere, spire */}
      <g fill="url(#twTower)">
        <path d="M78 332 L102 120 L126 332 Z" />
        <circle cx="102" cy="168" r="11" fill="#e9e6ff" />
        <rect x="100.5" y="86" width="3" height="40" rx="1.5" />
      </g>
      {/* Kingdom Centre: tall tower with the parabolic opening at the top and the sky bridge */}
      <g fill="url(#twTower)">
        <path d="M150 332 L162 40 C170 70 192 70 200 40 L212 332 Z" />
        <path d="M168 62 C174 96 188 96 194 62 L196 120 C188 128 174 128 166 120 Z" fill="#f4f2ff" />
        <rect x="166" y="118" width="30" height="5" rx="2" fill="#a59df0" />
      </g>
      <rect x="0" y="326" width="520" height="34" fill="url(#twGround)" />
    </svg>
  );
}

export default function TwinHome() {
  usePageMeta({ title: "ريال+ — مقارنة أذكى لقرارات مالية أفضل", description: "قارن البطاقات الائتمانية والتمويل والاستثمار في السعودية بالأرقام المنشورة.", noindex: true });
  const [, navigate] = useLocation();
  const cards = useListCards(PARAMS, { query: { queryKey: getListCardsQueryKey(PARAMS), staleTime: 300_000 } }).data ?? [];
  const { data: loans } = useListLoanProducts({ limit: 100 });
  const { data: banks } = useListBanks();
  const [tab, setTab] = useState<"cards" | "loans" | "insurance">("cards");
  const [q, setQ] = useState("");
  const [pick, setPick] = useState(0);

  const withImg = useMemo(() => cards.filter((c) => c.imageUrl), [cards]);
  const heroCards = useMemo(() => { const hit = HERO_SLUGS.map((s) => cards.find((c) => c.slug === s)).filter((c): c is CreditCard => !!c); return hit.length === 2 ? hit : withImg.slice(0, 2); }, [cards, withImg]);
  const featured = withImg.slice(0, 5);
  const shown = featured[pick % Math.max(featured.length, 1)];
  const bankCount = new Set(cards.map((c) => c.bankId)).size;

  const topLoans = useMemo(
    () => (loans ?? []).filter((l) => l.type === "personal" && l.aprMin != null).sort((a, b) => (a.aprMin ?? 99) - (b.aprMin ?? 99)).slice(0, 3),
    [loans],
  );
  const bankLogos = useMemo(
    () => (banks ?? []).map((b) => ({ id: b.id, name: b.shortNameAr || b.nameAr, logo: b.logoUrl || institutionLogo(b.nameAr) || getBrandLogo(b.nameEn) })).filter((b) => b.logo).slice(0, 6),
    [banks],
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (tab === "cards") navigate(q.trim() ? `/v2/cards?q=${encodeURIComponent(q.trim())}` : "/v2/cards");
    else if (tab === "loans") navigate("/loans");
  };

  return (
    <TwinShell>
      <section className="tw-hero">
        <div className="tw-wrap tw-hero-in">
          <div className="tw-hero-copy">
            <div className="tw-hero-logo">Riyal<b>+</b></div>
            <h1>مقارنة <span>أذكى</span> .. لقرارات مالية أفضل</h1>
            <p>قارن البطاقات الائتمانية، التمويل، والاستثمار في مكان واحد — بالأرقام المنشورة من البنوك.</p>
            <form className="tw-search" onSubmit={submit}>
              <div className="tw-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={tab === "cards"} className={tab === "cards" ? "is-on" : ""} onClick={() => setTab("cards")}><CardIcon size={18} />البطاقات الائتمانية</button>
                <button type="button" role="tab" aria-selected={tab === "loans"} className={tab === "loans" ? "is-on" : ""} onClick={() => setTab("loans")}><Landmark size={18} />التمويل</button>
                <button type="button" role="tab" aria-selected={tab === "insurance"} className={tab === "insurance" ? "is-on" : ""} disabled={!INSURANCE_ENABLED} onClick={() => setTab("insurance")}><ShieldCheck size={18} />التأمين{!INSURANCE_ENABLED && <em>قريباً</em>}</button>
              </div>
              <div className="tw-search-row">
                <label className="tw-search-field">
                  <Search size={20} />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === "cards" ? "ابحث باسم البطاقة أو البنك" : "قارن عروض التمويل"} aria-label="ابحث" />
                </label>
                <button type="submit" className="tw-btn tw-btn--solid tw-btn--lg">قارن الآن <ArrowLeft size={18} /></button>
              </div>
            </form>
          </div>
          <div className="tw-hero-art">
            <Skyline />
            {heroCards.map((c, i) => (
              <div key={c.id} className={`tw-float-card tw-float-card--${i}`}>{face(c)}</div>
            ))}
            {cards.length > 0 && (
              <div className="tw-badge"><span>قارن بين</span><b>{cards.length} بطاقة</b><span>من {bankCount} بنك</span></div>
            )}
          </div>
        </div>
        <div className="tw-wrap">
          <ul className="tw-trust">
            <li><Lock size={26} /><span><b>بدون تسجيل</b>ما نطلب بياناتك</span></li>
            <li><Star size={26} /><span><b>كل «أفضل» بمعيار</b>مكتوب جنب الترتيب</span></li>
            <li><Zap size={26} /><span><b>مقارنة سريعة</b>وسهلة من الجوال</span></li>
            <li><ShieldCheck size={26} /><span><b>كل رقم من مصدره</b>صفحة البنك نفسها</span></li>
          </ul>
        </div>
      </section>

      <section className="tw-wrap tw-trio">
        <article className="tw-box">
          <header className="tw-box-head"><h2>أقل نسب التمويل الشخصي</h2><Link href="/loans" className="tw-more">عرض الكل <ArrowLeft size={16} /></Link></header>
          <div className="tw-loans">
            {topLoans.map((l, i) => {
              const logo = loanLogoUrl(l, banks);
              return (
                <div key={l.id} className="tw-loan">
                  {i === 0 && <span className="tw-flag">الأقل نسبة</span>}
                  <div className="tw-loan-brand">{logo ? <img src={logo} alt="" /> : <span className="tw-initial">{l.providerNameAr.charAt(0)}</span>}<b>{l.providerNameAr}</b></div>
                  <span className="tw-loan-label">نسبة تبدأ من</span>
                  <strong className="tw-loan-rate">{l.aprMin}%</strong>
                  <Link href={`/loans/${l.slug}`} className="tw-btn tw-btn--solid tw-btn--sm">قدّم الآن</Link>
                </div>
              );
            })}
          </div>
        </article>

        <article className="tw-box">
          <header className="tw-box-head"><h2>أبرز بطاقات الائتمان</h2><Link href="/v2/cards" className="tw-more">عرض الكل <ArrowLeft size={16} /></Link></header>
          {shown && (
            <div className="tw-feat">
              <button type="button" className="tw-arrow" aria-label="السابقة" onClick={() => setPick((p) => (p + featured.length - 1) % featured.length)}><ChevronRight size={20} /></button>
              <div className="tw-feat-body">
                <div className="tw-feat-img">{face(shown)}</div>
                <h3>{shown.nameAr}</h3>
                <p>{cardFacts(shown, 2).join(" · ") || shown.bank.nameAr}</p>
                <Link href={`/cards/${shown.slug}`} className="tw-btn tw-btn--solid tw-btn--sm">تفاصيل البطاقة</Link>
              </div>
              <button type="button" className="tw-arrow" aria-label="التالية" onClick={() => setPick((p) => (p + 1) % featured.length)}><ChevronLeft size={20} /></button>
            </div>
          )}
          <div className="tw-dots">{featured.map((c, i) => <span key={c.id} className={i === pick % featured.length ? "is-on" : ""} />)}</div>
        </article>

        <article className="tw-box tw-box--green">
          <div className="tw-start">
            <div className="tw-start-copy">
              <h2>ابدأ رحلتك المالية بذكاء</h2>
              <p>قل لنا راتبك وصرفك، ونرتّب لك البطاقات بكم ترجّع لك بالسنة.</p>
              <Link href="/cards" className="tw-btn tw-btn--green">ابدأ المقارنة الآن <ArrowLeft size={18} /></Link>
            </div>
            <div className="tw-phone" aria-hidden="true"><div className="tw-phone-screen"><Check size={34} strokeWidth={3} /></div></div>
          </div>
        </article>
      </section>

      <section className="tw-wrap">
        <div className="tw-banks">
          <h2>البنوك اللي نقارن منتجاتها</h2>
          <div className="tw-banks-logos">
            {bankLogos.map((b) => <img key={b.id} src={b.logo!} alt={b.name} title={b.name} />)}
          </div>
          <Link href="/banks" className="tw-more">والمزيد من البنوك <ArrowLeft size={16} /></Link>
        </div>
      </section>
    </TwinShell>
  );
}
