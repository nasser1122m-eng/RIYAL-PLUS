import { useRef, useState, type FormEvent, type MouseEvent } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUpLeft, BookOpen, Check, ChevronDown, CreditCard as CardIcon, ExternalLink, Landmark, Menu, Search, ShieldCheck, Tag, Wallet, X,
} from "lucide-react";
import { Link, useGetHome, useListCards, useCompare, type CreditCard } from "./_local-state";
import { ARTICLES } from "./articles";
import { BrandMark, EmptyState, NoticeBox, FavoriteButton } from "./_primitives";
import "./_group.css";
import "./crafted.css";

// Source: qaren/src/pages/premium-home.tsx, rp/shell.tsx, public-footer.tsx.
// Signed-out extraction; catalogue snapshots were fetched without credentials from
// GET /api/home and GET /api/cards?sort=best&limit=100. No private endpoints.
const base = "/__mockup/images/riyal-reference/";
const img = (name: string) => `${base}${name}`;
const art = (name: string) => `/__mockup/images/riyal-crafted/${name}.webp`;
const editorialImages = [img("finish-editorial-2.jpg"), art("groceries"), art("planning"), img("finish-editorial-3.jpg"), img("finish-editorial-4.jpg")];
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
const editorialAlts = [
  "صورة توضيحية: مراجعة مصاريف الشهر على طاولة في بيت سعودي",
  "صورة توضيحية: تسوّق يومي ودفع بالبطاقة",
  "صورة توضيحية: تخطيط رحلة سفر في ضوء النهار",
  "صورة توضيحية: قراءة شروط منتج مالي بهدوء",
  "صورة توضيحية: ترتيب أولويات الادخار في المنزل",
];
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
function reward(card: CreditCard) {
  if (card.cashbackRate != null) {
    const categoryRates = Object.values(card.earnRates ?? {}).filter((rate) => rate > 0);
    const highest = categoryRates.length ? Math.max(...categoryRates) : card.cashbackRate;
    const value = highest > card.cashbackRate ? `${card.cashbackRate}–${highest}%` : `${card.cashbackRate}%`;
    return { value, label: highest > card.cashbackRate ? "كاش باك حسب الفئة" : "كاش باك" };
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
function strongestCategory(card: CreditCard) {
  const entries = Object.entries(card.earnRates ?? {}).filter(([, rate]) => rate > 0).sort((a, b) => b[1] - a[1]);
  return entries[0] ? earnRateLabels[entries[0][0]] ?? null : null;
}

function PremiumHome({ onSearch }: { onSearch: (query: string) => void }) {
  const { data: home, isLoading, isError, refetch } = useGetHome();
  const { data: cards = [], isLoading: cardsLoading, isError: cardsError, refetch: refetchCards } = useListCards({ sort: "best", limit: 100 });
  const { cardIds, toggleCard } = useCompare();
  const [articleIndex, setArticleIndex] = useState(1);
  const [activeTab, setActiveTab] = useState<"cards" | "offers" | "platform">("cards");
  const [resource, setResource] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const resourceRefs = useRef<Array<HTMLButtonElement | null>>([]);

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
  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get("q") || "").trim();
    onSearch(q);
  };
  const offers = home ? [home.bestOffer, home.mostViewedOffer, ...home.endingSoon, ...home.trending, ...home.newestOffers]
    .filter((item, index, all) => item && all.findIndex((candidate) => candidate?.id === item.id) === index)
    .slice(0, 6) : [];
  const featured = [
    home?.topCashbackCard,
    home?.bestTravelCard,
    cards.find((card) => card.categories.includes("no_fee")),
  ]
    .filter((card): card is CreditCard => !!card && card.status === "active")
    .filter((card, index, list) => list.findIndex((candidate) => candidate.id === card.id) === index)
    .slice(0, 3);
  const ownedWithArt: CreditCard[] = [];
  const walletCards = (ownedWithArt.length ? ownedWithArt : cards.filter((card) => !!card.imageUrl)).slice(0, 3);
  const selectedResource = resourceGroups[resource];
  const prevIndex = (articleIndex + articles.length - 1) % articles.length;
  const nextIndex = (articleIndex + 1) % articles.length;

  return <div className="hf nr-home" dir="rtl">
    <section className="hf-hero">
      <img className="hf-hero-photo" src={art("home")} alt="صورة توضيحية: رجل سعودي يتصفح هاتفه في منزله، في ضوء النهار" fetchPriority="high" />
      <div className="hf-hero-shade" aria-hidden />
      <div className="hf-wrap hf-hero-inner">
        <div className="hf-hero-copy">
          <span className="hf-eyebrow"><i /> دليلك المالي في السعودية</span>
          <h1>وراء كل قرار مالي أذكى،<br /><em>صورة أوضح.</em></h1>
          <p>بطاقات، عروض، واستثمار. نفكّ لك التفاصيل، وتختار أنت.</p>
          <form className="hf-hero-search" role="search" onSubmit={submitSearch}>
            <Search size={22} aria-hidden />
            <input name="q" type="search" aria-label="ابحث في ريال+" placeholder="ابحث عن بطاقة، عرض، أو منصة" data-testid="input-hero-search" />
            <button type="submit" data-testid="button-hero-search">ابحث</button>
          </form>
          <div className="hf-hero-actions">
            <Link className="hf-cta-light" href="/wallet" data-testid="link-hero-wallet">صمّم محفظتك <ArrowLeft size={18} /></Link>
            <Link className="hf-cta-line" href="/compare" data-testid="link-hero-compare">قارن البطاقات <ArrowLeft size={17} /></Link>
          </div>
        </div>
      </div>
    </section>

    <nav className="hf-wrap hf-tray" aria-label="استكشف ريال بلس">
      {sections.map(([label, href, kind]) => <Link className="hf-tile" href={href} key={href} data-testid={href === "/offers" ? "link-hero-offers" : undefined}>
        <ArrowUpLeft className="hf-tile-arrow" size={20} aria-hidden />
        <img src={kind === "cards" && home?.topCashbackCard?.imageUrl ? home.topCashbackCard.imageUrl : art(kind)} alt="" width={100} height={100} loading="lazy" />
        <b>{label}</b>
        <small>{sectionDescriptions[kind]}</small>
      </Link>)}
    </nav>

    <section className="hf-section hf-wrap hf-trust">
      <img className="hf-trust-photo" src={art("planning")} alt="صورة توضيحية: تدوين الأولويات المالية على طاولة في المنزل، وليست شهادة عميل" loading="lazy" />
      <div>
        <span className="hf-kicker">وضوح أكثر. ضجيج أقل.</span>
        <h2>مو كل عرض حلو، يناسبك.<br />وهنا يبدأ دورنا.</h2>
        <p className="hf-lead">نرتّب لك المعلومة، ونضع الشروط بجانب المزايا. عشان يكون قرارك مبنياً على ما يهمك، مو على الإعلان.</p>
        <ul className="hf-principles">
          <li><span><Check size={16} /></span><p><b>الأرقام لها مصدر</b><small>نوضح ما نعرفه وما لم يُعلن.</small></p></li>
          <li><span><Check size={16} /></span><p><b>الشروط جزء من المقارنة</b><small>الرسوم والسقوف والأهلية ظاهرة.</small></p></li>
          <li><span><Check size={16} /></span><p><b>قارن وفق احتياجك</b><small>الاختيار يعتمد على إنفاقك وشروط المنتج.</small></p></li>
        </ul>
        <Link className="hf-link" href="/how-we-compare">كيف نقارن؟ <ArrowLeft size={17} /></Link>
      </div>
    </section>

    <section className="hf-section hf-editorial" aria-labelledby="hf-news-title">
      <div className="hf-wrap hf-heading">
        <div><span className="hf-kicker">رؤى مفيدة لحياتك اليومية</span><h2 id="hf-news-title">قراءة تستحق وقتك.</h2></div>
        <Link className="hf-link" href="/learn">كل المقالات <ArrowLeft size={17} /></Link>
      </div>
      <div className="hf-wrap hf-carousel">
        <button type="button" className="hf-arrow" aria-label="المقال السابق" onClick={() => setArticleIndex(prevIndex)}><ArrowRight size={20} /></button>
        <div className="hf-stage">
          {[prevIndex, articleIndex, nextIndex].map((index, position) => {
            const article = articles[index];
            const body = <>
              <img src={editorialImages[index]} alt={editorialAlts[index]} loading={position === 1 ? "eager" : "lazy"} />
              <div className="hf-story-copy">
                <span>{article.category} <i /> {article.minutes} دقائق للقراءة</span>
                <b>{article.title}</b>
                {position === 1 && <small>{article.summary}</small>}
                {position === 1 && <em>اقرأ المقال <ArrowLeft size={16} /></em>}
              </div>
            </>;
            if (position === 1) return <Link key={article.slug} className="hf-story hf-story-main" href={`/learn/${article.slug}`}>{body}</Link>;
            return <button key={article.slug} type="button" className="hf-story hf-story-side" onClick={() => setArticleIndex(index)} aria-label={`عرض المقال: ${article.title}`}>{body}</button>;
          })}
        </div>
        <button type="button" className="hf-arrow" aria-label="المقال التالي" onClick={() => setArticleIndex(nextIndex)}><ArrowLeft size={20} /></button>
      </div>
      <div className="hf-dots" aria-label={`المقال ${articleIndex + 1} من ${articles.length}`}>
        {articles.map((article, index) => <button key={article.slug} type="button" aria-label={`عرض المقال ${index + 1}`} aria-current={index === articleIndex} onClick={() => setArticleIndex(index)} />)}
      </div>
    </section>

    <section className="hf-section hf-wrap cr-comparison" aria-labelledby="hf-compare-title">
      <div className="hf-compare">
        <div className="hf-heading">
          <div>
            <span className="hf-kicker">مقارنة عملية، بلا وعود مبالغ فيها</span>
            <h2 id="hf-compare-title">{activeTab === "cards" ? "تفاصيل صغيرة. فرق في اختيارك." : activeTab === "offers" ? "وش وراء العرض؟" : "استثمارك يبدأ بفهم المنصة."}</h2>
            <p>معلومات من دليل ريال+ المحدّث؛ راجع الشروط الأحدث لدى المصدر.</p>
          </div>
          <Link className="hf-link" href={activeTab === "cards" ? "/cards" : activeTab === "offers" ? "/offers" : "/investments"}>استكشف الكل <ArrowLeft size={17} /></Link>
        </div>
        <div className="hf-tabs" role="tablist" aria-label="أنواع المقارنة">
          {([["cards", "البطاقات"], ["offers", "العروض"], ["platform", "منصات الاستثمار"]] as const).map(([id, label], index) =>
            <button key={id} ref={(element) => { tabRefs.current[index] = element; }} role="tab" aria-selected={activeTab === id} tabIndex={activeTab === id ? 0 : -1} onClick={() => setActiveTab(id)}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") moveTab(index + 1);
                if (event.key === "ArrowRight") moveTab(index - 1);
                if (event.key === "Home") moveTab(0);
                if (event.key === "End") moveTab(2);
              }}>{id === "cards" ? <CardIcon size={19} aria-hidden /> : id === "offers" ? <Tag size={19} aria-hidden /> : <Landmark size={19} aria-hidden />}{label}</button>)}
        </div>
        {(isLoading || cardsLoading) && <div className="hf-skeleton" role="status" aria-label="جارٍ تحميل المقارنات"><span /><span /><span /></div>}
        {(isError || cardsError) && <NoticeBox tone="error"><div><p>تعذر تحميل بعض بيانات المقارنة. حاول مرة أخرى للحصول على أحدث البيانات.</p><button className="btn-outline" onClick={() => { void refetch(); void refetchCards(); }}>إعادة المحاولة</button></div></NoticeBox>}
        {!isLoading && !cardsLoading && !isError && !cardsError && activeTab === "cards" && featured.length === 0 && <EmptyState title="لا توجد بطاقات متاحة حالياً" text="يمكنك العودة لاحقاً للاطلاع على البيانات المنشورة." />}
        {activeTab === "cards" && <div className="hf-products">
          {featured.map((card) => {
            const cardReward = reward(card);
            const inCompare = cardIds.includes(card.id);
            return <article className="hf-product" key={card.id}>
              <div className="hf-product-top">
                {card.imageUrl ? <img src={card.imageUrl} alt={`صورة بطاقة ${card.nameAr}`} loading="lazy" /> : <span className="hf-product-noart">صورة البطاقة غير متاحة</span>}
                <span className="hf-chip">{card.bank.shortNameAr || card.bank.nameAr}</span>
              </div>
              <h3>{card.nameAr}</h3>
              <p className="hf-product-summary">{card.summaryAr || "قارن المزايا والرسوم وشروط البطاقة."}</p>
              <div className="hf-facts">
                <div><small>{cardReward.label}</small><bdi dir="ltr">{cardReward.value}</bdi></div>
                <div><small>الرسوم السنوية</small><b>{money(card.annualFee)}</b></div>
              </div>
              <details className="hf-details">
                <summary>الأهلية والشروط <ChevronDown size={16} /></summary>
                <div>
                  {card.minSalary != null && <p>الحد الأدنى للراتب <b>{money(card.minSalary)}</b></p>}
                  {card.cashbackMaxMonthly != null && <p>سقف الكاش باك الشهري <b>{money(card.cashbackMaxMonthly)}</b></p>}
                  {Object.entries(card.earnRates ?? {}).filter(([, rate]) => rate > 0).map(([category, rate]) =>
                    <p key={category}>{earnRateLabels[category] || category} <bdi dir="ltr"><b>{rate}%</b></bdi></p>)}
                  <p>{card.eligibilityAr || card.limitationsAr || "تختلف الشروط بحسب البنك."}</p>
                  {card.sourceUrl && <a href={card.sourceUrl} target="_blank" rel="noreferrer">المصدر الرسمي <ExternalLink size={14} /></a>}
                </div>
              </details>
              <Link className="hf-product-link" href={`/cards/${card.slug}`}>تفاصيل البطاقة <ArrowLeft size={17} /></Link>
              <div className="hf-product-actions">
                <button type="button" className="hf-compare-toggle" aria-pressed={inCompare} onClick={() => toggleCard(card.id, !inCompare)}>{inCompare ? "أزل من المقارنة" : "أضف للمقارنة"}</button>
                <FavoriteButton entityType="card" entityId={card.id} />
              </div>
            </article>;
          })}
        </div>}
        {activeTab === "offers" && <div className="hf-offers">
          {offers.slice(0, 3).map((offer) => <article key={offer.id} className="hf-offer">
            <span className="hf-mark"><BrandMark name={offer.company.nameAr} src={offer.company.logoUrl} color="#14392f" /></span>
            <div><small>{offer.company.nameAr}</small><h3>{offer.titleAr}</h3><p>{offer.eligibilityAr || "تحقق من الشروط لدى الشركة."}</p></div>
            <details className="hf-details">
              <summary>الشروط <ChevronDown size={16} /></summary>
              <div>
                {offer.minSpend != null && <p>الحد الأدنى <b>{money(offer.minSpend)}</b></p>}
                {offer.maxDiscount != null && <p>الحد الأعلى للخصم <b>{money(offer.maxDiscount)}</b></p>}
                {offer.termsAr && <p>{offer.termsAr}</p>}
              </div>
            </details>
            <Link className="hf-offer-go" href={`/offers/${offer.id}`} aria-label={`تفاصيل ${offer.titleAr}`}><ArrowLeft size={18} /></Link>
          </article>)}
        </div>}
        {activeTab === "offers" && !!home?.topCompanies?.length && <nav className="hf-companies" aria-label="الشركات">
          {home.topCompanies.slice(0, 3).map((company) => <Link key={company.id} href={`/companies/${company.slug}`} data-testid={`link-company-${company.slug}`}>{company.nameAr}<ArrowLeft size={15} /></Link>)}
          <Link href="/companies">كل الشركات <ArrowLeft size={15} /></Link>
        </nav>}
        {!isLoading && !isError && activeTab === "offers" && offers.length === 0 && <EmptyState title="لا توجد عروض متاحة حالياً" text="تصفح دليل الشركات أو عد لاحقاً." />}
        {!isLoading && !isError && activeTab === "platform" && !home?.featuredPlatform && <EmptyState title="لا توجد منصة مميزة حالياً" text="يمكنك تصفح دليل منصات الاستثمار." />}
        {activeTab === "platform" && home?.featuredPlatform && <div className="hf-platform">
          <span className="hf-mark"><BrandMark name={home.featuredPlatform.nameAr} src={home.featuredPlatform.logoUrl} color="#14392f" /></span>
          <div><small>منصة استثمار ضمن الكتالوج</small><h3>{home.featuredPlatform.nameAr}</h3><p>{home.featuredPlatform.summaryAr}</p><span className="hf-license"><ShieldCheck size={16} />{home.featuredPlatform.licenseAr || "راجع الترخيص لدى الجهة المنظمة"}</span></div>
          <dl><div><dt>الرسوم</dt><dd>{home.featuredPlatform.feesAr || "غير معلنة"}</dd></div><div><dt>السيولة</dt><dd>{home.featuredPlatform.liquidityAr || "غير معلنة"}</dd></div><div><dt>الحد الأدنى</dt><dd>{money(home.featuredPlatform.minInvestment)}</dd></div></dl>
          <Link className="hf-link" href={`/investments/${home.featuredPlatform.slug}`}>عرض التفاصيل <ArrowLeft size={17} /></Link>
        </div>}
        <p className="hf-fine">الأرقام والشروط قد تتغير. راجع المصدر الرسمي قبل التقديم أو الاستثمار. المعلومات للمقارنة فقط وليست نصيحة مالية شخصية.</p>
        {cardIds.length >= 2
          ? <Link href={`/cards/compare?ids=${cardIds.join(",")}`} className="hf-link">افتح مقارنة البطاقات المختارة <ArrowLeft size={17} /></Link>
          : cardIds.length === 1 && <p className="hf-fine" role="status">اختر بطاقة ثانية لفتح المقارنة.</p>}
        <div className="hf-comparison-assurance"><span><BookOpen size={15} /> بيانات من المصادر المنشورة</span><span><ShieldCheck size={15} /> الشروط جزء من الصورة</span></div>
      </div>
    </section>

    <section className="hf-ribbon" aria-label="رسالة ريال بلس">
      <div><span>أوضح لك</span><i>+</i><span>أقرب لواقعك</span><i>+</i><span>قرارك أنت</span><i>+</i><span>قارن بهدوء</span><i>+</i><span>افهم الشروط</span></div>
    </section>

    <section className="hf-section hf-wrap hf-wallet">
      <div className="hf-wallet-stage" role="img" aria-label="صورة توضيحية خلف واجهة مخطط المحفظة">
        <img className="hf-wallet-photo" src={art("home")} alt="" loading="lazy" />
        <div className="hf-frame" aria-hidden>
          <div className="hf-frame-bar"><i /><i /><i /><span>ريال+ / صمّم محفظتك</span></div>
          <div className="hf-frame-body">
            <div className="hf-frame-form">
              <b>كم بطاقة تريد؟</b>
              <span>بطاقة واحدة</span><span className="on">بطاقتان</span><span>ثلاث بطاقات</span>
              <em>رتّب محفظتي</em>
            </div>
            <div className="hf-frame-result">
              <b>{walletCards.length ? (ownedWithArt.length ? "بطاقاتك" : "بطاقات من الكتالوج") : "محفظتك تبدأ من إنفاقك"}</b>
              {walletCards.length ? walletCards.map((card) => {
                const category = strongestCategory(card);
                return <div className="hf-frame-row" key={card.id}>
                  <img src={card.imageUrl!} alt="" loading="lazy" />
                  <p><strong>{card.nameAr}</strong><small>{category ? `لمصاريف ${category}` : card.bank.shortNameAr || card.bank.nameAr}</small></p>
                  <span><small>الرسوم السنوية</small>{money(card.annualFee)}</span>
                </div>;
              }) : <div className="hf-frame-empty"><Wallet size={26} /><p>أدخل إنفاقك الشهري، ونوزّعه على البطاقات التي تكافئك أكثر.</p></div>}
            </div>
          </div>
        </div>
      </div>
      <div>
        <span className="hf-kicker">ميزة المحفظة</span>
        <h2>بطاقاتك كثيرة؟<br />خلّ كل وحدة في مكانها.</h2>
        <p className="hf-lead">اجمع البطاقات التي تهمك، قارن مزاياها وشروطها، وابدأ بتصميم محفظة تناسب إنفاقك الفعلي.</p>
        <ul className="hf-checks"><li><Check size={17} /> بطاقاتك المضافة في مكان واحد</li><li><Check size={17} /> مزايا ورسوم قابلة للمقارنة</li><li><Check size={17} /> تحكم كامل بقرارك المالي</li></ul>
        <Link className="hf-cta-solid" href="/wallet">ابدأ بتصميم محفظتك <ArrowLeft size={18} /></Link>
        {walletCards.length > 0 && <p className="hf-fine">الواجهة توضيحية وتستخدم صور بطاقات محفوظة في الكتالوج{ownedWithArt.length ? " من بطاقاتك" : ""}.</p>}
      </div>
    </section>

    <section className="hf-section hf-wrap hf-resources">
      <div className="hf-heading">
        <div><span className="hf-kicker">مركز معرفة يختصر عليك الطريق</span><h2>خذ الخطوة الجاية بفهم.</h2><p>من أول بطاقة إلى أول استثمار، هنا أدلة وأدوات تختصر عليك الطريق.</p></div>
        <BookOpen size={36} aria-hidden />
      </div>
      <div className="hf-resource-layout">
        <div className="hf-resource-nav" role="tablist" aria-label="موضوعات المعرفة">
          {resourceGroups.map((group, index) => <button key={group.name} ref={(element) => { resourceRefs.current[index] = element; }} type="button" role="tab" aria-selected={resource === index} tabIndex={resource === index ? 0 : -1} onClick={() => setResource(index)}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") moveResource(index + 1);
              if (event.key === "ArrowRight") moveResource(index - 1);
              if (event.key === "Home") moveResource(0);
              if (event.key === "End") moveResource(resourceGroups.length - 1);
            }}><span>{group.name}</span><ArrowLeft size={17} /></button>)}
        </div>
        <article className="hf-resource">
          <div className={`cr-resource-art cr-resource-art-${resource}`}>
            {resource === 0 && home?.topCashbackCard?.imageUrl
              ? <img src={home.topCashbackCard.imageUrl} alt={`صورة من الكتالوج: ${home.topCashbackCard.nameAr}`} loading="lazy" />
              : <img src={art(["wallet","tag","growth","travel"][resource])} alt={`صورة توضيحية لموضوع ${selectedResource.name}`} loading="lazy" />}
          </div>
          <div>
            <span className="hf-kicker">دليل ريال+</span>
            <h3>{selectedResource.title}</h3>
            <p>{selectedResource.desc}</p>
            <div className="hf-resource-links">{selectedResource.links.map(([label, href]) => <Link key={href} href={href}>{label}<ArrowLeft size={16} /></Link>)}</div>
          </div>
        </article>
      </div>
    </section>

    <section className="hf-section hf-learn"><div className="hf-wrap hf-learn-inner">
      <div><span className="hf-kicker">تعلّمها ببساطة</span><h2>معلومة صغيرة، فرق كبير.</h2><p className="hf-lead">مقالات قصيرة تساعدك تفهم الرسوم والمكافآت قبل ما تقارن.</p><Link className="hf-link" href="/learn">اكتشف مكتبة المعرفة <ArrowLeft size={17} /></Link></div>
      <div className="hf-learn-cards">{ARTICLES.slice(0, 2).map((a) => <Link key={a.slug} href={`/learn/${a.slug}`} className="hf-learn-card"><span>{a.category} <i /> {a.minutes} دقائق</span><h3>{a.title}</h3><p>{a.summary}</p><ArrowLeft size={19} /></Link>)}</div>
    </div></section>
  </div>;
}

export function Crafted() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notice, setNotice] = useState<{ title: string; text: string } | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const showSearch = (query: string) => {
    const q = query.trim();
    const matches = ARTICLES.filter((a) => `${a.title} ${a.summary}`.includes(q));
    setNotice({
      title: q ? `البحث عن «${q}»` : "اكتب ما تريد البحث عنه",
      text: !q ? "جرّب اسم بطاقة، أو «كاش باك»، أو «الاستثمار»." : matches.length ? `من مكتبة المعرفة: ${matches[0].title}. هذه معاينة محلية؛ صفحة النتائج متاحة في الموقع الكامل.` : "هذه معاينة محلية؛ البحث في الكتالوج متاح في الموقع الكامل. يمكنك استكشاف الأقسام والمقارنة أدناه.",
    });
  };
  const handleNavigation = (event: MouseEvent<HTMLDivElement>) => {
    const anchor = (event.target as HTMLElement).closest<HTMLAnchorElement>("a[href]");
    const href = anchor?.getAttribute("href");
    if (!anchor || !href || /^https?:/.test(href)) return;
    event.preventDefault();
    if (href.startsWith("#")) {
      document.getElementById(href.slice(1))?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      return;
    }
    setNotice({
      title: anchor.textContent?.replace(/\s+/g, " ").trim() || "استكشف ريال+",
      text: `هذه معاينة للصفحة الرئيسية فقط. وجهة هذا الرابط في الموقع الكامل: ${href}. يمكنك تجربة تبويبات المقارنة، الشروط، والمقالات هنا.`,
    });
    setMenuOpen(false);
  };
  return <div dir="rtl" lang="ar" className="riyal-reference riyal-crafted" onClick={handleNavigation}>
    <header className="cr-header">
      <div className="cr-wrap cr-header-inner">
        <a href="#cr-home" className="cr-logo" aria-label="ريال بلس، الرئيسية">ريال<span>+</span></a>
        <nav aria-label="القائمة الرئيسية">
          {sections.slice(0, 7).map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
          <Link href="/banks">البنوك</Link>
          <details className="cr-more"><summary>المزيد <ChevronDown size={13} /></summary><div>
            <Link href="/compare">المقارنة</Link><Link href="/favorites">المفضلة</Link><Link href="/companies">الشركات</Link><Link href="/best-card">احسب أفضل بطاقة</Link><Link href="/how-we-compare">كيف نقارن؟</Link>
          </div></details>
        </nav>
        <div className="cr-header-actions">
          <button type="button" aria-label={searchOpen ? "إغلاق البحث" : "فتح البحث"} aria-expanded={searchOpen} onClick={() => setSearchOpen(!searchOpen)}>{searchOpen ? <X size={20} /> : <Search size={20} />}</button>
          <Link className="cr-auth" href="/sign-in">تسجيل الدخول</Link>
          <Link className="cr-auth cr-join" href="/sign-up">أنشئ حسابك</Link>
          <button className="cr-menu-button" type="button" aria-label="قائمة الأقسام" aria-expanded={menuOpen} aria-controls="cr-mobile-menu" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={21} /> : <Menu size={21} />}</button>
        </div>
      </div>
    </header>
    {menuOpen && <nav id="cr-mobile-menu" className="cr-mobile-menu" aria-label="الأقسام على الجوال">{sections.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}<Link href="/sign-in">تسجيل الدخول</Link><Link href="/companies">الشركات</Link></nav>}
    {searchOpen && <form className="cr-search-bar" role="search" onSubmit={(e) => { e.preventDefault(); showSearch(String(new FormData(e.currentTarget).get("q") || "")); }}><input name="q" aria-label="البحث في ريال بلس" placeholder="ما الذي تريد معرفته؟" autoFocus /><button type="submit">ابحث</button></form>}
    <main id="cr-home"><PremiumHome onSearch={showSearch} /></main>
    <footer className="cr-footer">
      <div className="cr-wrap">
        <div className="cr-footer-top">
          <div><a href="#cr-home" className="cr-logo" aria-label="ريال بلس، إلى أعلى الصفحة">ريال<span>+</span></a><p>معلومة أوضح، وقرار على فهمك.<br />دليلك للبطاقات والعروض والاستثمار في السعودية.</p></div>
          <nav aria-label="اكتشف"><h3>اكتشف وقارن</h3><Link href="/cards">البطاقات</Link><Link href="/offers">العروض</Link><Link href="/investments">منصات الاستثمار</Link><Link href="/travel">السفر</Link><Link href="/banks">البنوك</Link><Link href="/companies">الشركات</Link></nav>
          <nav aria-label="أدواتك"><h3>أدواتك المالية</h3><Link href="/wallet">صمّم محفظتك</Link><Link href="/compare">المقارنة</Link><Link href="/calculators">الحاسبات</Link><Link href="/best-card">احسب أفضل بطاقة</Link><Link href="/favorites">المفضلة</Link><Link href="/account/offers">عروض بطاقاتك</Link></nav>
          <nav aria-label="عن ريال بلس"><h3>المعلومة قبل القرار</h3><Link href="/learn">مكتبة المعرفة</Link><Link href="/how-we-compare">كيف نقارن؟</Link><Link href="/about">عن ريال+</Link><Link href="/contact">تواصل معنا</Link><Link href="/privacy">الخصوصية</Link><Link href="/terms">شروط الاستخدام</Link></nav>
        </div>
        <div className="cr-footer-bottom"><span>ريال+ — وضوح أكثر لقرارك المالي.</span><span>المعلومات للمقارنة والتوعية، وليست نصيحة مالية شخصية. تحقّق من الشروط لدى المصدر الرسمي.</span></div>
      </div>
    </footer>
    {notice && <div className="cr-prototype" role="status" aria-live="polite" ref={noticeRef}><div><b>{notice.title}</b><p>{notice.text}</p></div><button type="button" aria-label="إغلاق التنبيه" onClick={() => setNotice(null)}><X size={18} /></button></div>}
  </div>;
}
