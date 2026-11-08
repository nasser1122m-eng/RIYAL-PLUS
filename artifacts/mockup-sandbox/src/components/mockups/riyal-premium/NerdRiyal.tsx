import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, ExternalLink, Menu,
  Search, ShieldCheck, X,
} from "lucide-react";
import catalogue from "./_catalogue.json";
import { ARTICLES } from "./articles";
import "./_nerd-riyal.css";

const base = "/__mockup/images/riyal-premium/";
const heroImage = `${base}nerd-riyal-hero.jpg`;
const home = catalogue.home;
const cards = catalogue.cards;
const brandAssets: Record<string, string> = {
  vox: "vox.png",
  namshi: "namshi.png",
  starbucks: "starbucks.svg",
  derayah: "derayah.png",
  almosafer: "almosafer.svg",
  amazon: "amazon.png",
  booking: "booking.png",
  careem: "careem.png",
  extra: "extra.png",
  flynas: "flynas.png",
  jahez: "jahez.png",
  jarir: "jarir.svg",
  hungerstation: "hungerstation.png",
  noon: "noon.png",
  niceone: "niceone.png",
  sahm: "sahm.png",
  saudia: "saudia.png",
  yelo: "yelo.svg",
  raqamyah: "raqamyah.png",
  manafa: "manafa.png",
  aseel: "aseel.png",
  abyan: "abyan.svg",
};
const offers = [home.bestOffer, home.mostViewedOffer, ...home.endingSoon, ...home.trending, ...home.newestOffers]
  .filter((item, index, all) => item && all.findIndex((candidate) => candidate?.id === item.id) === index)
  .slice(0, 6);
const sections = [
  ["البطاقات", "/cards", "cards"],
  ["العروض", "/offers", "tag"],
  ["المحفظة", "/wallet", "wallet"],
  ["الاستثمار", "/investments", "growth"],
  ["السفر", "/travel", "travel"],
  ["الحاسبات", "/calculators", "calc"],
  ["المعرفة", "/learn", "book"],
  ["المقارنة", "/compare", "compare"],
  ["المفضلة", "/favorites", "heart"],
  ["البنوك", "/banks", "bank"],
] as const;
const sectionDescriptions: Record<(typeof sections)[number][2], string> = {
  cards: "قارن الرسوم والمكافآت",
  tag: "عروض وشروط واضحة",
  wallet: "رتّب بطاقاتك اليومية",
  growth: "رسوم وسيولة وترخيص",
  travel: "مزايا سفرك ومكافآته",
  calc: "احسب قبل ما تختار",
  book: "معلومة بلغة بسيطة",
  compare: "ضع البطاقات جنباً لجنب",
  heart: "احتفظ بما يهمك",
  bank: "تفاصيل البنوك",
};
const articles = ARTICLES.slice(0, 5);
const resourceGroups = [
  {
    name: "البطاقات",
    title: "اختر بطاقة تكافئ إنفاقك الحقيقي",
    desc: "قارن الرسوم، سقف المكافآت، وشروط الاستحقاق قبل أن تختار.",
    links: [["كل البطاقات", "/cards"], ["احسب أفضل بطاقة", "/best-card"], ["قارن البطاقات", "/compare"]],
  },
  {
    name: "العروض",
    title: "اعرف قيمة العرض قبل ما تستخدمه",
    desc: "شوف الأهلية والحد الأدنى للإنفاق وسقف الخصم في مكان واحد.",
    links: [["تصفح العروض", "/offers"], ["الشركات", "/companies"], ["عروض بطاقاتك", "/account/offers"]],
  },
  {
    name: "الاستثمار",
    title: "قارن المنصات بالتفاصيل المهمة",
    desc: "الرسوم، السيولة، الترخيص، والأرقام المنشورة من المصدر.",
    links: [["كل المنصات", "/investments"], ["كيف نعرض البيانات", "/how-we-compare"]],
  },
  {
    name: "السفر",
    title: "رتّب مكافآت سفرك بوضوح",
    desc: "قارن الأميال والمزايا والرسوم الأجنبية وفق ما يهمك.",
    links: [["بطاقات السفر", "/travel"], ["قارن البطاقات", "/compare"]],
  },
];
const money = (n: number | null | undefined) => {
  if (n == null) return "غير معلنة";
  if (n === 0) return "بدون رسوم";
  return `${new Intl.NumberFormat("en-US").format(n)} ر.س`;
};
function reward(card: (typeof cards)[number]) {
  if (card.cashbackRate != null) {
    const categoryRates = Object.values(card.earnRates ?? {}).filter((rate) => rate > 0);
    const highest = categoryRates.length ? Math.max(...categoryRates) : card.cashbackRate;
    const value = highest > card.cashbackRate
      ? `${card.cashbackRate}–${highest}%`
      : `${card.cashbackRate}%`;
    return {
      value,
      label: highest > card.cashbackRate ? "كاش باك حسب الفئة" : "كاش باك",
    };
  }
  if (card.pointsPerRiyal) return { value: `${card.pointsPerRiyal} نقطة`, label: "لكل ريال" };
  if (card.milesPerRiyal) return { value: `${card.milesPerRiyal} ميل`, label: "لكل ريال" };
  return { value: "مزايا متنوعة", label: "راجع التفاصيل" };
}
const earnRateLabels: Record<string, string> = {
  groceries: "البقالة",
  dining: "المطاعم",
  restaurants: "المطاعم",
  travel: "السفر",
  fuel: "الوقود",
  online: "التسوق الإلكتروني",
  online_shopping: "التسوق الإلكتروني",
  shopping: "التسوق",
  international: "المشتريات الدولية",
};
export function NerdRiyal() {
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [articleIndex, setArticleIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<"cards" | "offers" | "platform">("cards");
  const [resource, setResource] = useState(0);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const resourceRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!searchOpen) return;
    searchInputRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSearchOpen(false);
        setSearch("");
        searchTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen]);

  useEffect(() => {
    if (!menu) return;
    menuRef.current?.querySelector<HTMLAnchorElement>("a")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenu(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menu]);

  const moveTab = (index: number) => {
    const next = (index + 3) % 3;
    setActiveTab((["cards", "offers", "platform"] as const)[next]);
    tabRefs.current[next]?.focus();
  };
  const moveResource = (index: number) => {
    const next = (index + resourceGroups.length) % resourceGroups.length;
    setResource(next);
    resourceRefs.current[next]?.focus();
  };
  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return [
      ...cards
        .filter((card) => `${card.nameAr} ${card.bank.nameAr} ${card.summaryAr || ""}`.toLowerCase().includes(q))
        .slice(0, 3)
        .map((card) => ({
          title: card.nameAr,
          detail: card.bank.nameAr,
          href: `/cards/${card.slug}`,
          kind: "بطاقة",
        })),
      ...offers
        .filter((offer) => `${offer.titleAr} ${offer.company.nameAr}`.toLowerCase().includes(q))
        .slice(0, 3)
        .map((offer) => ({
          title: offer.titleAr,
          detail: offer.company.nameAr,
          href: `/offers/${offer.id}`,
          kind: "عرض",
        })),
      ...ARTICLES
        .filter((article) => `${article.title} ${article.summary}`.toLowerCase().includes(q))
        .slice(0, 2)
        .map((article) => ({
          title: article.title,
          detail: article.category,
          href: `/learn/${article.slug}`,
          kind: "مقال",
        })),
    ].slice(0, 6);
  }, [search]);
  const featured = [
    home.topCashbackCard,
    home.bestTravelCard,
    cards.find((card) => card.categories.includes("no_fee")),
  ]
    .filter((card): card is (typeof cards)[number] => !!card && card.status !== "archived")
    .filter((card, index, list) => list.findIndex((candidate) => candidate.id === card.id) === index)
    .slice(0, 3);
  const activeArticle = articles[articleIndex];
  const selectedResource = resourceGroups[resource];
  return <main className="nr" dir="rtl">
    <header className="nr-header">
      <a className="nr-logo" href="/" target="_blank" rel="noreferrer" aria-label="ريال+">
        ريال<span>+</span>
      </a>
      <nav className="nr-nav" aria-label="التنقل الرئيسي">
        {[["البطاقات", "/cards"], ["العروض", "/offers"], ["الاستثمار", "/investments"], ["السفر", "/travel"], ["المعرفة", "/learn"]].map(([label, href]) =>
          <a key={href} href={href} target="_blank" rel="noreferrer">{label}</a>)}
      </nav>
      <div className="nr-head-tools">
        <div className={`nr-search ${searchOpen ? "is-open" : ""}`}>
          <button
            ref={searchTriggerRef}
            type="button"
            className="nr-search-trigger"
            aria-label={searchOpen ? "إغلاق البحث" : "ابحث"}
            aria-expanded={searchOpen}
            onClick={() => { setSearchOpen((value) => !value); setSearch(""); }}
          >
            <Search size={18} /><span>ابحث</span>
          </button>
          {searchOpen && <div className="nr-search-box">
            <Search size={18} />
            <input
              ref={searchInputRef}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="بطاقة، عرض أو موضوع..."
              aria-label="ابحث في ريال بلس"
            />
            <button type="button" aria-label="إغلاق" onClick={() => { setSearchOpen(false); setSearch(""); searchTriggerRef.current?.focus(); }}>
              <X size={17} />
            </button>
            {search && <div className="nr-search-results" role="status">
              {searchResults.length
                ? searchResults.map((result) => <a key={`${result.kind}-${result.href}`} href={result.href} target="_blank" rel="noreferrer">
                  <span className="nr-result-kind">{result.kind}</span>
                  <b>{result.title}</b><small>{result.detail}</small><ArrowLeft size={16} />
                </a>)
                : <p>ما لقينا نتيجة مطابقة. جرّب كلمة ثانية.</p>}
            </div>}
          </div>}
        </div>
        <a className="nr-signin" href="/sign-in" target="_blank" rel="noreferrer">تسجيل الدخول</a>
        <a className="nr-signup" href="/sign-up" target="_blank" rel="noreferrer">أنشئ حسابك</a>
        <button
          ref={menuButtonRef}
          className="nr-menu-button"
          type="button"
          onClick={() => setMenu((value) => !value)}
          aria-expanded={menu}
          aria-controls="nr-mobile-menu"
          aria-label={menu ? "إغلاق القائمة" : "فتح القائمة"}
        >
          {menu ? <X size={21} /> : <Menu size={21} />}
        </button>
      </div>
      {menu && <nav ref={menuRef} id="nr-mobile-menu" className="nr-mobile-menu" aria-label="كل الأقسام">
        {sections.map(([label, href]) => <a key={href} href={href} target="_blank" rel="noreferrer" onClick={() => setMenu(false)}>
          {label}<ArrowLeft size={16} />
        </a>)}
      </nav>}
    </header>
    <section className="nr-hero">
      <img className="nr-hero-image" src={heroImage} alt="" />
      <div className="nr-hero-shade"/>
      <div className="nr-hero-inner">
        <div className="nr-hero-copy">
          <span className="nr-eyebrow"><i /> معلومات مالية أوضح، على طريقتك</span>
          <h1>فلوسك تستحق أكثر.</h1>
          <p>قارن بطاقاتك، مكافآتك، استثماراتك وعروضك في مكان واحد.</p>
          <div className="nr-hero-actions">
            <a className="nr-cta-white" href="/wallet" target="_blank" rel="noreferrer">صمّم محفظتك <ArrowLeft size={18} /></a>
            <a className="nr-cta-text" href="/compare" target="_blank" rel="noreferrer">قارن البطاقات <ArrowLeft size={16} /></a>
          </div>
          <div className="nr-trust-line"><ShieldCheck size={17} /> نقارن بوضوح. والقرار لك.</div>
        </div>
      </div>
    </section>
    <div className="nr-category-wrap">
      <nav className="nr-category-tray" aria-label="استكشف ريال بلس">
        {sections.map(([label, href, kind]) => <a className="nr-category" href={href} target="_blank" rel="noreferrer" key={href}>
          <span className="nr-category-art">
            <img src={`${base}nerd-icon-${kind}.jpg`} alt="" loading="lazy" />
          </span>
          <b>{label}</b>
          <small>{sectionDescriptions[kind]}</small>
        </a>)}
      </nav>
    </div>

    <section className="nr-trust nr-container">
      <div className="nr-trust-photo" role="img" aria-label="مشهد يومي سعودي، صورة توضيحية وليست شهادة عميل" />
      <div className="nr-trust-content">
        <span className="nr-kicker">ريال+، بوضوح من البداية</span>
        <h2>قرارات مالية على فهمك، مو على التخمين.</h2>
        <p className="nr-lead">نرتّب التفاصيل المبعثرة عشان تعرف وش تقارن، وما الذي تحتاج تسأل عنه قبل القرار.</p>
        <div className="nr-principles">
          <div><span className="nr-check"><Check size={15} /></span><p><b>الأرقام لها مصدر</b><small>نوضح ما نعرفه وما لم يُعلن.</small></p></div>
          <div><span className="nr-check"><Check size={15} /></span><p><b>الشروط جزء من المقارنة</b><small>الرسوم والسقوف والأهلية ظاهرة.</small></p></div>
          <div><span className="nr-check"><Check size={15} /></span><p><b>الترتيب لا يُشترى</b><small>أي علاقة تجارية لا تغيّر المقارنة.</small></p></div>
        </div>
        <a className="nr-arrow-link" href="/how-we-compare" target="_blank" rel="noreferrer">كيف نقارن؟ <ArrowLeft size={16} /></a>
      </div>
    </section>

    <section className="nr-editorial" aria-labelledby="nr-news-title">
      <div className="nr-section-heading nr-container">
        <div><span className="nr-kicker">رؤى مفيدة لحياتك اليومية</span><h2 id="nr-news-title">قراءة تغيّر طريقة المقارنة.</h2></div>
        <a className="nr-arrow-link" href="/learn" target="_blank" rel="noreferrer">كل المقالات <ArrowLeft size={16} /></a>
      </div>
      <div className="nr-carousel nr-container">
        <button type="button" className="nr-carousel-arrow" aria-label="المقال السابق" onClick={() => setArticleIndex((articleIndex + articles.length - 1) % articles.length)}><ArrowRight size={20} /></button>
        <div className="nr-carousel-stage">
          {[((articleIndex + articles.length - 1) % articles.length), articleIndex, ((articleIndex + 1) % articles.length)].map((index, position) => {
            const article = articles[index];
            const visual = <ArticleArtwork article={article} index={index} featured={position === 1} />;
            if (position === 1) {
              return <a key={article.slug} className="nr-feature-story" href={`/learn/${article.slug}`} target="_blank" rel="noreferrer">{visual}</a>;
            }
            return <button
              key={article.slug}
              type="button"
              className={`nr-side-story ${position === 0 ? "nr-side-prev" : "nr-side-next"}`}
              onClick={() => setArticleIndex(index)}
              aria-label={`عرض المقال: ${article.title}`}
            >
              {visual}
            </button>;
          })}
        </div>
        <button type="button" className="nr-carousel-arrow" aria-label="المقال التالي" onClick={() => setArticleIndex((articleIndex + 1) % articles.length)}><ArrowLeft size={20} /></button>
      </div>
      <div className="nr-dots" aria-label={`المقال ${articleIndex + 1} من ${articles.length}`}>
        {articles.map((article, index) => <button key={article.slug} type="button" aria-label={`عرض المقال ${index + 1}`} aria-current={index === articleIndex} onClick={() => setArticleIndex(index)} />)}
      </div>
    </section>

    <section className="nr-comparison nr-container" aria-labelledby="nr-compare-title">
      <div className="nr-comparison-heading">
        <span className="nr-kicker">مقارنة عملية، بلا وعود مبالغ فيها</span>
        <h2 id="nr-compare-title">
          {activeTab === "cards"
            ? "قارن البطاقة بما يهمك."
            : activeTab === "offers"
              ? "اعرف تفاصيل العرض قبل الاستخدام."
              : "شوف المنصة من كل الجهات."}
        </h2>
        <p>المعلومات المعروضة من بيانات الكتالوج المحلي؛ راجع الشروط الأحدث لدى المصدر.</p>
        <a
          className="nr-arrow-link"
          href={activeTab === "cards" ? "/cards" : activeTab === "offers" ? "/offers" : "/investments"}
          target="_blank"
          rel="noreferrer"
        >
          استكشف الكل <ArrowLeft size={16} />
        </a>
      </div>
      <div className="nr-tabs" role="tablist" aria-label="أنواع المقارنة">
        {([["cards", "البطاقات"], ["offers", "العروض"], ["platform", "منصات الاستثمار"]] as const).map(([id, label], index) =>
          <button
            key={id}
            ref={(element) => { tabRefs.current[index] = element; }}
            role="tab"
            aria-selected={activeTab === id}
            tabIndex={activeTab === id ? 0 : -1}
            onClick={() => setActiveTab(id)}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") moveTab(index + 1);
              if (event.key === "ArrowRight") moveTab(index - 1);
              if (event.key === "Home") moveTab(0);
              if (event.key === "End") moveTab(2);
            }}
          >
            {label}
          </button>)}
      </div>
      {activeTab === "cards" && <div className="nr-product-cards">
        {featured.map((card, index) => {
          const cardReward = reward(card);
          return <article className="nr-product-card" key={card.id}>
            <div className="nr-product-top">
              <span className="nr-product-index">0{index + 1}</span>
              <span className="nr-product-type">{card.bank.shortNameAr || card.bank.nameAr}</span>
            </div>
            <h3>{card.nameAr}</h3>
            <p className="nr-product-summary">{card.summaryAr || "قارن المزايا والرسوم وشروط البطاقة."}</p>
            <div className="nr-product-facts">
              <div><small>{cardReward.label}</small><bdi dir="ltr">{cardReward.value}</bdi></div>
              <div><small>الرسوم السنوية</small><b>{money(card.annualFee)}</b></div>
            </div>
            <details className="nr-details">
              <summary>الأهلية والشروط <ChevronDown size={16} /></summary>
              <div>
                {card.minSalary != null && <p>الحد الأدنى للراتب <b>{money(card.minSalary)}</b></p>}
                {card.cashbackMaxMonthly != null && <p>سقف الكاش باك الشهري <b>{money(card.cashbackMaxMonthly)}</b></p>}
                {Object.entries(card.earnRates ?? {}).filter(([, rate]) => rate > 0).map(([category, rate]) =>
                  <p key={category}>{earnRateLabels[category] || category} <bdi dir="ltr"><b>{rate}%</b></bdi></p>)}
                <p>{card.eligibilityAr || card.limitationsAr || "تختلف الشروط بحسب البنك."}</p>
                {card.sourceUrl && <a href={card.sourceUrl} target="_blank" rel="noreferrer">المصدر الرسمي <ExternalLink size={13} /></a>}
              </div>
            </details>
            <a className="nr-product-link" href={`/cards/${card.slug}`} target="_blank" rel="noreferrer">تفاصيل البطاقة <ArrowLeft size={16} /></a>
          </article>;
        })}
      </div>}
      {activeTab === "offers" && <div className="nr-offer-list">
        {offers.slice(0, 3).map((offer) => {
          const logo = brandAssets[offer.company.slug];
          return <article key={offer.id} className="nr-offer-card">
            <span className="nr-offer-mark">
              {logo
                ? <img src={`${base}${logo}`} alt={`شعار ${offer.company.nameAr}`} />
                : <span>{offer.company.nameAr}</span>}
            </span>
            <div><small>{offer.company.nameAr}</small><h3>{offer.titleAr}</h3><p>{offer.eligibilityAr || "تحقق من الشروط لدى الشركة."}</p></div>
            <details className="nr-details">
              <summary>الشروط <ChevronDown size={16} /></summary>
              <div>
                {offer.minSpend != null && <p>الحد الأدنى <b>{money(offer.minSpend)}</b></p>}
                {offer.maxDiscount != null && <p>الحد الأعلى للخصم <b>{money(offer.maxDiscount)}</b></p>}
                {offer.termsAr && <p>{offer.termsAr}</p>}
              </div>
            </details>
            <a href={`/offers/${offer.id}`} target="_blank" rel="noreferrer" aria-label="تفاصيل العرض"><ArrowLeft size={18} /></a>
          </article>;
        })}
      </div>}
      {activeTab === "platform" && home.featuredPlatform && <div className="nr-platform-panel">
        <span className="nr-platform-logo">
          {brandAssets[home.featuredPlatform.slug]
            ? <img src={`${base}${brandAssets[home.featuredPlatform.slug]}`} alt={`شعار ${home.featuredPlatform.nameAr}`} />
            : <span>{home.featuredPlatform.nameAr}</span>}
        </span>
        <div className="nr-platform-main"><small>منصة استثمار ضمن الكتالوج</small><h3>{home.featuredPlatform.nameAr}</h3><p>{home.featuredPlatform.summaryAr}</p><span className="nr-license"><ShieldCheck size={15} />{home.featuredPlatform.licenseAr || "راجع الترخيص لدى الجهة المنظمة"}</span></div>
        <dl><div><dt>الرسوم</dt><dd>{home.featuredPlatform.feesAr || "غير معلنة"}</dd></div><div><dt>السيولة</dt><dd>{home.featuredPlatform.liquidityAr || "غير معلنة"}</dd></div><div><dt>الحد الأدنى</dt><dd>{money(home.featuredPlatform.minInvestment)}</dd></div></dl>
        <a href={`/investments/${home.featuredPlatform.slug}`} target="_blank" rel="noreferrer">عرض التفاصيل <ArrowLeft size={16} /></a>
      </div>}
      <p className="nr-disclaimer-small">الأرقام والشروط قد تتغير. راجع المصدر الرسمي قبل التقديم أو الاستثمار. المعلومات للمقارنة فقط وليست نصيحة مالية شخصية.</p>
    </section>

    <section className="nr-ribbon" aria-label="رسالة ريال بلس">
      <div className="nr-ribbon-line nr-ribbon-one">
        <span>أوضح لك</span><i>+</i><span>أقرب لواقعك</span><i>+</i><span>قرارك أنت</span><i>+</i>
        <span>أوضح لك</span><i>+</i><span>أقرب لواقعك</span>
      </div>
      <div className="nr-ribbon-line nr-ribbon-two">
        <span>قارن بهدوء</span><i>+</i><span>افهم الشروط</span><i>+</i><span>اختر بثقة</span><i>+</i>
        <span>قارن بهدوء</span>
      </div>
    </section>

    <section className="nr-wallet nr-container">
      <div className="nr-wallet-art">
        <div className="nr-wallet-paper">
          <span>محفظتك</span>
          <img className="nr-wallet-real-card" src={cards.find((card) => card.imageUrl)?.imageUrl ?? `${base}card-0.jpg`} alt="بطاقة مصرفية فعلية من كتالوج ريال+" />
          <div className="nr-wallet-mini"><span /><span /><span /></div>
          <div className="nr-wallet-caption">تصميم توضيحي باستخدام بطاقة من الكتالوج</div>
        </div>
        <span className="nr-wallet-orbit nr-orbit-a" /><span className="nr-wallet-orbit nr-orbit-b" />
      </div>
      <div className="nr-wallet-copy">
        <span className="nr-kicker">ميزة المحفظة</span>
        <h2>رتّب بطاقاتك. وشوفها بصورة أوضح.</h2>
        <p>اجمع البطاقات التي تهمك، قارن مزاياها وشروطها، وابدأ بتصميم محفظة تناسب إنفاقك الفعلي.</p>
        <ul><li><Check size={16} /> بطاقاتك المضافة في مكان واحد</li><li><Check size={16} /> مزايا ورسوم قابلة للمقارنة</li><li><Check size={16} /> تحكم كامل بقرارك المالي</li></ul>
        <a className="nr-solid-cta" href="/wallet" target="_blank" rel="noreferrer">ابدأ بتصميم محفظتك <ArrowLeft size={17} /></a>
      </div>
    </section>

    <section className="nr-resources nr-container">
      <div className="nr-section-heading">
        <div><span className="nr-kicker">مركز معرفة يختصر عليك الطريق</span><h2>موارد تساعدك تختار بوعي.</h2><p>شرح واضح للبطاقات والعروض والاستثمار، بدون مصطلحات معقدة.</p></div>
        <BookOpen size={35} />
      </div>
      <div className="nr-resource-layout">
        <div className="nr-resource-nav" role="tablist" aria-label="موضوعات المعرفة">
          {resourceGroups.map((group, index) => <button
            key={group.name}
            ref={(element) => { resourceRefs.current[index] = element; }}
            type="button"
            role="tab"
            aria-selected={resource === index}
            tabIndex={resource === index ? 0 : -1}
            onClick={() => setResource(index)}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") moveResource(index + 1);
              if (event.key === "ArrowRight") moveResource(index - 1);
              if (event.key === "Home") moveResource(0);
              if (event.key === "End") moveResource(resourceGroups.length - 1);
            }}
          >
            <span>{group.name}</span><ArrowLeft size={16} />
          </button>)}
        </div>
        <article className="nr-resource-feature">
          <div className="nr-resource-visual" role="img" aria-label={`صورة توضيحية لموضوع ${selectedResource.name}`} />
          <div className="nr-resource-copy">
            <span className="nr-kicker">دليل ريال+</span>
            <h3>{selectedResource.title}</h3>
            <p>{selectedResource.desc}</p>
            <div>{selectedResource.links.map(([label, href]) => <a key={href} href={href} target="_blank" rel="noreferrer">{label}<ArrowLeft size={15} /></a>)}</div>
          </div>
        </article>
      </div>
    </section>

    <section className="nr-learn-band"><div className="nr-learn-inner nr-container"><div><span className="nr-kicker">تعلّمها ببساطة</span><h2>معلومة صغيرة، فرق كبير.</h2><p>مقالات قصيرة تساعدك تفهم الرسوم والمكافآت قبل ما تقارن.</p><a className="nr-arrow-link" href="/learn" target="_blank" rel="noreferrer">اكتشف مكتبة المعرفة <ArrowLeft size={16}/></a></div><div className="nr-learn-cards">{ARTICLES.slice(0,2).map((a,i)=><a key={a.slug} href={`/learn/${a.slug}`} target="_blank" rel="noreferrer" className={`nr-learn-card nr-learn-${i}`}><span>{a.category} <i/> {a.minutes} دقائق</span><h3>{a.title}</h3><p>{a.summary}</p><ArrowLeft size={18}/></a>)}</div></div></section>
    <div className="nr-footnote">ريال+ منصة معلومات ومقارنة وليست بنكاً أو مستشاراً مالياً. المعلومات لأغراض التوعية والمقارنة ولا تمثل توصية ائتمانية أو استثمارية. قد تختلف الشروط والأهلية والرسوم، وقد تتغير في أي وقت. تحقق دائماً من أحدث التفاصيل لدى الجهة المصدرة أو المنصة الرسمية. الاستثمار ينطوي على مخاطر، بما في ذلك احتمال خسارة رأس المال.</div>
    <footer className="nr-footer"><div className="nr-footer-main nr-container"><div className="nr-footer-brand"><a className="nr-logo" href="/" target="_blank" rel="noreferrer">ريال<span>+</span></a><p>معلومات مالية أوضح، تساعدك تختار على فهم.</p><a className="nr-footer-compare" href="/how-we-compare" target="_blank" rel="noreferrer">منهجية المقارنة <ArrowLeft size={15}/></a></div>
      {[["استكشف",["البطاقات","/cards"],["العروض","/offers"],["السفر","/travel"],["الاستثمار","/investments"],["الحاسبات","/calculators"]],["تعلم وقارن",["المعرفة","/learn"],["قارن البطاقات","/compare"],["أفضل بطاقة لك","/best-card"],["كيف نقارن؟","/how-we-compare"],["الشركات","/companies"]],["حسابك",["محفظتي","/wallet"],["المفضلة","/favorites"],["حسابي","/account"],["تسجيل الدخول","/sign-in"],["إنشاء حساب","/sign-up"]]].map(([title,...items])=><nav className="nr-footer-col" key={String(title)}><h3>{String(title)}</h3>{(items as string[][]).map(([label,href])=><a key={href} href={href} target="_blank" rel="noreferrer">{label}</a>)}</nav>)}
    </div><div className="nr-footer-bottom nr-container"><span>© ريال+ — المعلومات تتغير، راجع المصادر الرسمية دائماً.</span><span>صُنع للمقارنة بوضوح.</span></div></footer>
  </main>;
}
function ArticleArtwork({
  article,
  index,
  featured = false,
}: {
  article: (typeof ARTICLES)[number];
  index: number;
  featured?: boolean;
}) {
  const cardPhoto = index === 0
    ? cards.find((card) => card.imageUrl)?.imageUrl
    : index === 1
      ? cards.find((card) => card.imageUrl?.includes("card-1"))?.imageUrl
      : null;
  const image = cardPhoto ?? heroImage;
  return <div className={`nr-artwork nr-artwork-${index % 5} ${featured ? "nr-artwork-featured" : ""}`}>
    <img src={image} alt="" loading="lazy" />
    <div className="nr-artwork-shade" />
    <div className="nr-artwork-copy">
      <span>{article.category} <i /> {article.minutes} دقائق للقراءة</span>
      <b>{article.title}</b>
      {featured && <small>{article.summary}</small>}
      {featured && <em>اقرأ المقال <ArrowLeft size={16} /></em>}
    </div>
  </div>;
}
