import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, BookOpen, Check, ChevronDown, ExternalLink,
  Menu, Search, ShieldCheck, Sparkles, X,
} from "lucide-react";
import catalogue from "./_catalogue.json";
import { ARTICLES } from "./articles";
import "./_premium.css";

const home = catalogue.home;
const cards = catalogue.cards;
const hrefNewTab = { target: "_blank", rel: "noreferrer" } as const;
const merchantLogos: Record<string, string> = {
  vox: "vox.png", namshi: "namshi.png", starbucks: "starbucks.svg", derayah: "derayah.png",
  almosafer: "almosafer.svg", amazon: "amazon.png", booking: "booking.png", careem: "careem.png",
  extra: "extra.png", flynas: "flynas.png", jahez: "jahez.png", jarir: "jarir.svg",
  hungerstation: "hungerstation.png", noon: "noon.png", niceone: "niceone.png",
  sahm: "sahm.png", saudia: "saudia.png", yelo: "yelo.svg", raqamyah: "raqamyah.png",
  manafa: "manafa.png", aseel: "aseel.png", abyan: "abyan.svg",
};
type CatalogueOffer = {
  id: number;
  company: { slug: string; nameAr: string };
  discountValueAr: string | null;
  titleAr: string;
  eligibilityAr: string;
  maxDiscount: number | null;
  minSpend: number | null;
  daysLeft: number | null;
  termsAr: string | null;
};

function money(value: number | null | undefined) {
  if (value == null) return "غير محددة";
  if (value === 0) return "بدون رسوم";
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value)} ر.س`;
}

function reward(card: (typeof cards)[number]) {
  if (card.cashbackRate != null) {
    const rates = Object.values(card.earnRates ?? {}).filter((rate) => rate > 0);
    const max = rates.length ? Math.max(...rates) : card.cashbackRate;
    const number = new Intl.NumberFormat("en-US");
    return {
      value: max > card.cashbackRate
        ? `${number.format(card.cashbackRate)}–${number.format(max)}%`
        : `${number.format(card.cashbackRate)}%`,
      sub: "كاش باك",
    };
  }
  if (card.pointsPerRiyal && card.pointsProgram) return { value: `${new Intl.NumberFormat("en-US").format(card.pointsPerRiyal)} نقطة / ر.س`, sub: card.pointsProgram };
  if (card.milesPerRiyal && card.milesProgram) return { value: `${new Intl.NumberFormat("en-US").format(card.milesPerRiyal)} ميل / ر.س`, sub: card.milesProgram };
  return { value: card.pointsProgram || card.milesProgram || "مكافآت البطاقة" };
}

function ProductFeature({ card }: { card: (typeof cards)[number] }) {
  const fee = card.annualFee === 0
    ? "بدون رسوم سنوية"
    : card.annualFee == null
      ? "الرسوم السنوية غير محددة"
      : `${money(card.annualFee)} سنوياً${card.firstYearFree ? " · السنة الأولى مجاناً" : ""}`;
  return (
    <article className="rp-card-feature">
      {card.imageUrl && <div className="rp-card-visual">
        <img src={card.imageUrl} alt={card.imageAltAr || `تصميم ${card.nameAr}`} />
      </div>}
      <div className="rp-card-copy">
        <p className="rp-overline">{card.bank.shortNameAr || card.bank.nameAr}</p>
        <h3>{card.nameAr}</h3>
        <div className="rp-benefit-line"><span><bdi dir="ltr">{reward(card).value}</bdi></span><small>{reward(card).sub || "الميزة الأبرز"}</small></div>
        <p className="rp-cost-line">{fee}</p>
        <details className="rp-disclosure">
          <summary>الشروط والتفاصيل <ChevronDown size={17} aria-hidden="true" /></summary>
          <div className="rp-disclosure-body">
            {card.minSalary != null && <p><b>الحد الأدنى للراتب:</b> {money(card.minSalary)}</p>}
            {card.cashbackMaxMonthly != null && <p><b>الحد الأقصى للكاش باك شهرياً:</b> {money(card.cashbackMaxMonthly)}</p>}
            {card.eligibilityAr && <p><b>الأهلية:</b> {card.eligibilityAr}</p>}
            {card.benefitsAr.slice(0, 3).map((benefit) => <p key={benefit}><Check size={15} aria-hidden="true" /> {benefit}</p>)}
            {card.bank.website && <a href={card.bank.website} {...hrefNewTab}>تحقق من الشروط لدى البنك <ExternalLink size={14} /></a>}
          </div>
        </details>
        <a className="rp-text-link" href={`/cards/${card.slug}`} {...hrefNewTab}>عرض البطاقة <ArrowLeft size={16} /></a>
      </div>
    </article>
  );
}

function OfferFeature({ offer }: { offer: CatalogueOffer }) {
  const logoFile = merchantLogos[offer.company.slug];
  return (
    <article className="rp-offer-feature">
      <div className="rp-offer-top">
        {logoFile
          ? <img className="rp-offer-logo" src={`/__mockup/images/riyal-premium/${logoFile}`} alt={`شعار ${offer.company.nameAr}`} />
          : <span className="rp-offer-company">{offer.company.nameAr}</span>}
      </div>
      <h3><a href={`/offers/${offer.id}`} {...hrefNewTab}>{offer.discountValueAr || offer.titleAr}</a></h3>
      <p className="rp-offer-title">{offer.titleAr}</p>
      <p className="rp-offer-qualifier">{offer.eligibilityAr}</p>
      <details className="rp-disclosure rp-offer-details">
        <summary>شروط العرض <ChevronDown size={17} aria-hidden="true" /></summary>
        <div className="rp-disclosure-body">
          {offer.maxDiscount != null && <p><b>الحد الأقصى:</b> {money(offer.maxDiscount)}</p>}
          {offer.minSpend != null && <p><b>الحد الأدنى للإنفاق:</b> {money(offer.minSpend)}</p>}
          {offer.daysLeft != null && <p><b>ينتهي خلال:</b> {offer.daysLeft === 0 ? "اليوم" : `${offer.daysLeft} يوماً`}</p>}
          {offer.termsAr && <p>{offer.termsAr}</p>}
        </div>
      </details>
      <a className="rp-text-link" href={`/offers/${offer.id}`} {...hrefNewTab}>تفاصيل العرض <ArrowLeft size={16} /></a>
    </article>
  );
}

export function Premium() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const searchDialogRef = useRef<HTMLElement>(null);
  const closeSearch = () => {
    setSearchOpen(false);
    window.setTimeout(() => searchButtonRef.current?.focus(), 0);
  };
  useEffect(() => {
    if (!searchOpen && !menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (searchOpen) closeSearch();
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen, searchOpen]);
  useEffect(() => {
    if (searchOpen) searchDialogRef.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [searchOpen]);
  const allOffers = useMemo(() => {
    const seen = new Set<number>();
    return [home.bestOffer, home.mostViewedOffer, ...home.endingSoon, ...home.trending, ...home.newestOffers]
      .filter((offer) => offer && !seen.has(offer.id) && !!seen.add(offer.id))
      .slice(0, 3) as CatalogueOffer[];
  }, []);
  const featuredCards = [home.topCashbackCard, home.bestTravelCard]
    .filter((card, index, list) => card && list.findIndex((candidate) => candidate?.id === card.id) === index);
  const searchResults = useMemo(() => {
    const term = query.trim();
    if (!term) return [];
    const cardResults = cards.filter((card) => `${card.nameAr} ${card.bank.nameAr} ${card.summaryAr || ""}`.includes(term))
      .slice(0, 3)
      .map((card) => ({ label: card.nameAr, detail: card.bank.nameAr, href: `/cards/${card.slug}` }));
    const offerResults = allOffers.filter((offer) => `${offer.titleAr} ${offer.company.nameAr}`.includes(term)
      || offer.company.nameAr.toLowerCase().includes(term.toLowerCase()))
      .map((offer) => ({ label: offer.titleAr, detail: offer.company.nameAr, href: `/offers/${offer.id}` }));
    return [...cardResults, ...offerResults].slice(0, 5);
  }, [allOffers, query]);

  return (
    <main className="riy-premium" dir="rtl">
      <header className="rp-header">
        <a className="rp-wordmark" href="/" aria-label="ريال+ الصفحة الرئيسية">ريال<span className="rp-plus">+</span></a>
        <nav className="rp-desktop-nav" aria-label="التنقل الرئيسي">
          <a href="/cards" {...hrefNewTab}>البطاقات</a><a href="/offers" {...hrefNewTab}>العروض</a>
          <a href="/investments" {...hrefNewTab}>الاستثمار</a><a href="/travel" {...hrefNewTab}>السفر</a>
          <a href="/calculators" {...hrefNewTab}>الحاسبات</a>
        </nav>
        <div className="rp-header-actions">
          <button ref={searchButtonRef} className="rp-icon-button" type="button" aria-label="ابحث في ريال+" onClick={() => { setSearchOpen(true); setMenuOpen(false); }}>
            <Search size={20} />
          </button>
          <a className="rp-header-cta" href="/sign-in" {...hrefNewTab}>تسجيل الدخول</a>
          <button className="rp-icon-button rp-menu-button" type="button" aria-label={menuOpen ? "إغلاق القائمة" : "فتح القائمة"} aria-expanded={menuOpen} onClick={() => setMenuOpen((value) => !value)}>
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </header>

      {menuOpen && <nav className="rp-mobile-menu" aria-label="قائمة الموقع">
        {[["الرئيسية", "/"], ["البطاقات", "/cards"], ["العروض", "/offers"], ["الاستثمار", "/investments"], ["السفر", "/travel"], ["الحاسبات", "/calculators"], ["أفضل بطاقة لك", "/best-card"], ["صمّم محفظتك", "/wallet"], ["البنوك", "/banks"], ["الشركات", "/companies"], ["قارن البطاقات", "/compare"], ["تعلّم", "/learn"], ["كيف نقارن؟", "/how-we-compare"], ["المفضلة", "/favorites"], ["حسابي", "/account"], ["تسجيل الدخول", "/sign-in"], ["إنشاء حساب", "/sign-up"]].map(([label, href]) =>
          <a key={href} href={href} {...hrefNewTab} onClick={() => setMenuOpen(false)}>{label}<ArrowLeft size={16} /></a>)}
      </nav>}

      <section className="rp-hero" aria-labelledby="rp-title">
        <div className="rp-hero-copy">
          <p className="rp-kicker"><span className="rp-kicker-mark" aria-hidden="true"></span> قرارك المالي، أوضح</p>
          <h1 id="rp-title">فلوسك<br /><span>تستحق أكثر.</span></h1>
          <p className="rp-hero-description">قارن بطاقاتك، مكافآتك، استثماراتك وعروضك في مكان واحد.</p>
          <div className="rp-hero-actions">
            <a className="rp-action-primary" href="/wallet" {...hrefNewTab}>صمّم محفظتك <ArrowLeft className="rp-action-arrow" size={19} /></a>
            <div className="rp-hero-secondary">
              <a href="/offers" {...hrefNewTab}>اكتشف عروض بطاقاتك <ArrowLeft size={16} /></a>
              <a href="/compare" {...hrefNewTab}>قارن البطاقات <ArrowLeft size={16} /></a>
            </div>
          </div>
          <p className="rp-hero-assurance"><ShieldCheck size={17} /> أرقام واضحة. شروط ظاهرة. والقرار لك.</p>
        </div>
        <aside className="rp-hero-visual" aria-label="معاينة بطاقة من كتالوج ريال+">
          {home.topCashbackCard.imageUrl
            ? <img className="rp-hero-card-image" src={home.topCashbackCard.imageUrl} alt={home.topCashbackCard.imageAltAr || `تصميم ${home.topCashbackCard.nameAr}`} />
            : <div className="rp-hero-card-fallback"><strong>{home.topCashbackCard.nameAr}</strong><bdi dir="ltr">{reward(home.topCashbackCard).value}</bdi></div>}
        </aside>
      </section>

      <section className="rp-section rp-cards-section" aria-labelledby="rp-cards-title">
        <div className="rp-section-heading">
          <div><p className="rp-kicker">البطاقات</p>
            <h2 id="rp-cards-title">قارن ما يهمك.<br /><em>اترك الباقي لنا.</em></h2></div>
          <p className="rp-section-intro">ابدأ بالميزة التي تبحث عنها، ثم انظر إلى الرسوم والشروط قبل أن تقرر.</p>
        </div>
        <div className="rp-cards-layout">
          {featuredCards.map((card, index) => <ProductFeature key={card.id} card={card} />)}
          <aside className="rp-card-aside">
            <span className="rp-aside-index">مقارنة بلا تعقيد</span>
            <p>النسبة وحدها لا تحكي القصة كاملة.</p>
            <span className="rp-aside-rule"></span>
            <p className="rp-aside-small">اطّلع على الرسوم والأهلية والحدود الشهرية في مكان واحد.</p>
            <a href="/compare" {...hrefNewTab}>قارن البطاقات <ArrowLeft size={16} /></a>
          </aside>
        </div>
        <a className="rp-section-more" href="/cards" {...hrefNewTab}>تصفّح جميع البطاقات <ArrowLeft size={17} /></a>
      </section>

      <section className="rp-offers-section" aria-labelledby="rp-offers-title">
        <div className="rp-offers-intro">
          <p className="rp-kicker">العروض</p>
          <h2 id="rp-offers-title">مزايا حقيقية.<br /><em>وشروط واضحة.</em></h2>
          <p>قبل ما تستفيد من أي عرض، اعرف لمن ينطبق ومتى ينتهي.</p>
          <a href="/offers" {...hrefNewTab}>كل العروض <ArrowLeft size={16} /></a>
        </div>
        <div className="rp-offers-list">
          {allOffers.map((offer) => <OfferFeature key={offer.id} offer={offer} />)}
        </div>
      </section>

      <section className="rp-calculator" aria-labelledby="rp-calc-title">
        <div className="rp-calc-index" aria-hidden="true"></div>
        <div className="rp-calc-copy">
          <p className="rp-kicker">ابدأ بأرقامك أنت</p>
          <h2 id="rp-calc-title">لا تختار من الإعلان.<br /><em>احسبها على إنفاقك.</em></h2>
          <p>أدخل راتبك وإنفاقك الشهري، وشاهد البطاقات مرتبة حسب صافي القيمة السنوية بعد الرسوم.</p>
          <a href="/best-card" {...hrefNewTab}>جرّب حاسبة أفضل بطاقة <ArrowLeft size={17} /></a>
        </div>
        <div className="rp-calc-steps" aria-label="كيف تعمل الحاسبة">
          {[
            ["اكتب", "راتبك وإنفاقك الشهري"],
            ["نحسب", "المكافآت المتوقعة والرسوم"],
            ["قارن", "النتيجة بأرقامك أنت"],
          ].map(([verb, description], i) => <div className="rp-calc-step" key={verb}><span>٠{i + 1}</span><p><b>{verb}</b>{description}</p></div>)}
        </div>
      </section>

      <section className="rp-platform-section" aria-labelledby="rp-platform-title">
        <div className="rp-section-heading rp-platform-heading">
          <div><p className="rp-kicker">الاستثمار يبدأ بالفهم</p>
            <h2 id="rp-platform-title">اعرف الرسوم.<br /><em>ثم قرّر.</em></h2></div>
          <p className="rp-section-intro">قارن الرسوم والسيولة والترخيص، وتذكّر أن الاستثمار ينطوي على مخاطر.</p>
        </div>
        {home.featuredPlatform && <article className="rp-platform-feature">
          <img className="rp-platform-logo" src={`/__mockup/images/riyal-premium/${merchantLogos[home.featuredPlatform.slug] || "derayah.png"}`} alt={`شعار ${home.featuredPlatform.nameAr}`} />
          <div className="rp-platform-main">
            <p className="rp-overline">منصة في الكتالوج</p><h3>{home.featuredPlatform.nameAr}</h3>
            <p>{home.featuredPlatform.summaryAr}</p>
            <div className="rp-platform-license"><ShieldCheck size={16} />{home.featuredPlatform.licenseAr}</div>
          </div>
          <dl className="rp-platform-facts">
            <div><dt>الرسوم</dt><dd>{home.featuredPlatform.feesAr || "غير معلنة"}</dd></div>
            <div><dt>السيولة</dt><dd>{home.featuredPlatform.liquidityAr || "غير معلنة"}</dd></div>
            <div><dt>الحد الأدنى</dt><dd>{home.featuredPlatform.minInvestment == null ? "غير محدد" : money(home.featuredPlatform.minInvestment)}</dd></div>
          </dl>
          <a href={`/investments/${home.featuredPlatform.slug}`} {...hrefNewTab}>تفاصيل المنصة <ArrowLeft size={16} /></a>
        </article>}
        <p className="rp-risk-note">المعلومات ليست نصيحة استثمارية. راجع المصدر الرسمي وافهم المخاطر قبل الاستثمار.</p>
      </section>

      <section className="rp-learn-section" aria-labelledby="rp-learn-title">
        <div className="rp-learn-heading">
          <div><p className="rp-kicker">المعرفة حقك</p><h2 id="rp-learn-title">افهم قبل<br /><em>أن تختار.</em></h2></div>
          <p>مقالات قصيرة، بلغة واضحة، تساعدك تقرأ التفاصيل بنفسك.</p>
        </div>
        <div className="rp-articles">
          {ARTICLES.slice(0, 3).map((article) => <a className="rp-article" key={article.slug} href={`/learn/${article.slug}`} {...hrefNewTab}>
            <span className="rp-article-index"><BookOpen size={16} /></span>
            <span className="rp-article-category">{article.category} · {article.minutes} دقائق</span>
            <strong>{article.title}</strong><span className="rp-article-summary">{article.summary}</span>
            <span className="rp-article-link">اقرأ المقال <ArrowLeft size={16} /></span>
          </a>)}
        </div>
        <a className="rp-section-more" href="/learn" {...hrefNewTab}>مكتبة المعرفة <ArrowLeft size={17} /></a>
      </section>

      <section className="rp-principles" aria-labelledby="rp-principles-title">
        <div className="rp-principles-title">
          <p className="rp-kicker">ثقة تُبنى بالتفاصيل</p><h2 id="rp-principles-title">معلومة واضحة.<br /><em>وقرار لك.</em></h2>
          <a href="/how-we-compare" {...hrefNewTab}>كيف نقارن؟ <ArrowLeft size={16} /></a>
        </div>
        <div className="rp-principle">
          <span>الدقة</span><h3>نقارن البيانات المتاحة</h3>
          <p>قارن الرسوم والمكافآت والمزايا، وتأكد من أحدث الشروط لدى الجهة المقدّمة قبل اتخاذ قرارك.</p>
        </div>
        <div className="rp-principle">
          <span>الاستقلالية</span><h3>الترتيب لا يُشترى</h3>
          <p>قد نحصل على عمولة عند التقديم عبر بعض الروابط، لكنها لا تؤثر في ترتيب البطاقات أو تقييمها.</p>
        </div>
        <div className="rp-principle">
          <span>الوضوح</span><h3>لا نقدّم نصيحة شخصية</h3>
          <p>نساعدك على المقارنة بأرقامك أنت. القرار النهائي لك، ولا نقدّم توصية ائتمانية أو استثمارية شخصية.</p>
        </div>
      </section>

      <footer className="rp-footer">
        <div className="rp-footer-brand"><a className="rp-wordmark" href="/" aria-label="ريال+">ريال<span className="rp-plus">+</span></a>
          <p>قرارات مالية أوضح، لكل يوم.</p></div>
        <div className="rp-footer-nav"><a href="/cards" {...hrefNewTab}>البطاقات</a><a href="/offers" {...hrefNewTab}>العروض</a><a href="/investments" {...hrefNewTab}>الاستثمار</a><a href="/travel" {...hrefNewTab}>السفر</a><a href="/calculators" {...hrefNewTab}>الحاسبات</a><a href="/learn" {...hrefNewTab}>المعرفة</a><a href="/how-we-compare" {...hrefNewTab}>كيف نقارن؟</a></div>
        <p className="rp-footer-note">تحقق من الشروط والمعلومات لدى المصدر الرسمي قبل اتخاذ أي قرار مالي.</p>
        <div className="rp-footer-bottom"><span>ريال+ <span dir="ltr">©</span></span><span>معلومات أوضح. خيارات أوسع.</span></div>
      </footer>

      {searchOpen && <div className="rp-search-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeSearch(); }}>
        <section ref={searchDialogRef} className="rp-search-panel" role="dialog" aria-modal="true" aria-labelledby="rp-search-title" onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'));
          if (!items.length) return;
          const first = items[0];
          const last = items[items.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }}>
          <div className="rp-search-title-row"><div><p className="rp-kicker">ابحث محلياً في الكتالوج</p><h2 id="rp-search-title">وش تدور عليه؟</h2></div>
            <button type="button" className="rp-icon-button" aria-label="إغلاق البحث" onClick={closeSearch}><X size={20} /></button></div>
          <label className="rp-search-field"><Search size={19} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="اسم بطاقة، بنك، أو عرض" /></label>
          <div className="rp-search-results" aria-live="polite">
            {!query.trim() ? <p className="rp-search-hint"><Sparkles size={16} /> اكتب كلمة للبحث في البطاقات والعروض المتاحة.</p>
              : searchResults.length ? searchResults.map((result) => <a key={result.href + result.label} href={result.href} {...hrefNewTab} onClick={closeSearch}><span><b>{result.label}</b><small>{result.detail}</small></span><ArrowLeft size={17} /></a>)
                : <p className="rp-search-hint">ما لقينا نتيجة مطابقة. جرّب كلمة ثانية.</p>}
          </div>
          <button className="rp-search-close" type="button" onClick={closeSearch}>إغلاق البحث</button>
        </section>
      </div>}
    </main>
  );
}
