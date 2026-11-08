import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, BookOpen, Calculator, Check, ChevronDown, ExternalLink,
  Menu, Search, ShieldCheck, X,
} from "lucide-react";
import catalogue from "./_catalogue.json";
import { ARTICLES } from "./articles";
import "./_product-led.css";

const home = catalogue.home;
const cardCatalogue = catalogue.cards;
const outbound = { target: "_blank", rel: "noreferrer" } as const;
const officialMarks: Record<string, string> = {
  vox: "vox.png", namshi: "namshi.png", starbucks: "starbucks.svg", derayah: "derayah.png",
  almosafer: "almosafer.svg", amazon: "amazon.png", booking: "booking.png", careem: "careem.png",
  extra: "extra.png", flynas: "flynas.png", jahez: "jahez.png", jarir: "jarir.svg",
  hungerstation: "hungerstation.png", noon: "noon.png", niceone: "niceone.png",
  sahm: "sahm.png", saudia: "saudia.png", yelo: "yelo.svg", raqamyah: "raqamyah.png",
  manafa: "manafa.png", aseel: "aseel.png", abyan: "abyan.svg",
};

type Card = (typeof cardCatalogue)[number];
type Offer = {
  id: number;
  titleAr: string;
  discountValueAr: string | null;
  eligibilityAr: string;
  maxDiscount: number | null;
  minSpend: number | null;
  daysLeft: number | null;
  termsAr: string | null;
  company: { nameAr: string; slug: string };
};
type Shelf = "cards" | "offers" | "investing";

function sar(value: number | null | undefined) {
  if (value == null) return "غير محددة";
  if (value === 0) return "بدون رسوم";
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value)} ر.س`;
}

function reward(card: Card) {
  if (card.cashbackRate != null) {
    const rates = Object.values(card.earnRates ?? {}).filter((rate) => rate > 0);
    const maxRate = rates.length ? Math.max(...rates) : card.cashbackRate;
    const format = new Intl.NumberFormat("en-US");
    return {
      amount: maxRate > card.cashbackRate
        ? `${format.format(card.cashbackRate)}–${format.format(maxRate)}%`
        : `${format.format(card.cashbackRate)}%`,
      label: "كاش باك",
    };
  }
  if (card.pointsPerRiyal && card.pointsProgram) {
    return { amount: `${new Intl.NumberFormat("en-US").format(card.pointsPerRiyal)} نقطة`, label: `لكل ر.س · ${card.pointsProgram}` };
  }
  if (card.milesPerRiyal && card.milesProgram) {
    return { amount: `${new Intl.NumberFormat("en-US").format(card.milesPerRiyal)} ميل`, label: `لكل ر.س · ${card.milesProgram}` };
  }
  return { amount: card.pointsProgram || card.milesProgram || "مكافآت البطاقة", label: "تفاصيل المكافآت" };
}

function collectOffers(): Offer[] {
  const seen = new Set<number>();
  return [home.bestOffer, home.mostViewedOffer, ...home.endingSoon, ...home.trending, ...home.newestOffers]
    .filter((item) => item && !seen.has(item.id) && !!seen.add(item.id))
    .slice(0, 6) as Offer[];
}

function CardResult({ card }: { card: Card }) {
  const cash = reward(card);
  const annual = card.annualFee == null
    ? "الرسوم غير محددة"
    : card.annualFee === 0
      ? "بدون رسوم سنوية"
      : `${sar(card.annualFee)} سنوياً${card.firstYearFree ? " · السنة الأولى مجاناً" : ""}`;
  return (
    <article className={`pl-card-result ${card.imageUrl ? "pl-card-has-art" : "pl-card-no-art"}`}>
      {card.imageUrl && <a className="pl-mini-art" href={`/cards/${card.slug}`} {...outbound} aria-label={`عرض ${card.nameAr}`}>
        <img src={card.imageUrl} alt={card.imageAltAr || `تصميم ${card.nameAr}`} />
      </a>}
      <div className="pl-card-main">
        <p className="pl-card-bank">{card.bank.shortNameAr || card.bank.nameAr}</p>
        <a className="pl-card-name" href={`/cards/${card.slug}`} {...outbound}>{card.nameAr}</a>
        <div className="pl-card-reward"><bdi className="pl-rate" dir="ltr">{cash.amount}</bdi><span>{cash.label}</span></div>
      </div>
      <div className="pl-card-cost">
        <span className="pl-field-label">الرسوم السنوية</span>
        <b>{annual}</b>
        <details className="pl-detail">
          <summary>الأهلية والشروط <ChevronDown size={16} aria-hidden="true" /></summary>
          <div className="pl-detail-body">
            {card.minSalary != null && <p><b>الحد الأدنى للراتب</b><span>{sar(card.minSalary)}</span></p>}
            {card.cashbackMaxMonthly != null && <p><b>سقف الكاش باك الشهري</b><span>{sar(card.cashbackMaxMonthly)}</span></p>}
            {card.eligibilityAr && <p><b>الأهلية</b><span>{card.eligibilityAr}</span></p>}
            {card.benefitsAr.slice(0, 3).map((benefit) => <p className="pl-benefit-note" key={benefit}><Check size={15} />{benefit}</p>)}
            {card.bank.website && <a className="pl-official-link" href={card.bank.website} {...outbound}>تحقق من البنك <ExternalLink size={14} /></a>}
          </div>
        </details>
      </div>
      <a className="pl-row-link" href={`/cards/${card.slug}`} {...outbound} aria-label={`تفاصيل ${card.nameAr}`}><ArrowLeft size={18} /></a>
    </article>
  );
}

function OfferResult({ offer }: { offer: Offer }) {
  const mark = officialMarks[offer.company.slug];
  return (
    <article className="pl-offer-result">
      <div className="pl-offer-brand">
        {mark
          ? <img src={`/__mockup/images/riyal-premium/${mark}`} alt={`شعار ${offer.company.nameAr}`} />
          : <span>{offer.company.nameAr}</span>}
      </div>
      <div className="pl-offer-main">
        <span className="pl-card-bank">{offer.company.nameAr}</span>
        <h3><a href={`/offers/${offer.id}`} {...outbound}>{offer.discountValueAr || offer.titleAr}</a></h3>
        <p>{offer.eligibilityAr}</p>
      </div>
      <div className="pl-offer-value">
        {offer.maxDiscount != null && <span className="pl-field-label">الحد الأعلى</span>}
        {offer.maxDiscount != null && <b>{sar(offer.maxDiscount)}</b>}
        <details className="pl-detail">
          <summary>شروط العرض <ChevronDown size={16} aria-hidden="true" /></summary>
          <div className="pl-detail-body">
            {offer.minSpend != null && <p><b>حد أدنى للإنفاق</b><span>{sar(offer.minSpend)}</span></p>}
            {offer.daysLeft != null && <p><b>مدة العرض</b><span>{offer.daysLeft === 0 ? "ينتهي اليوم" : `ينتهي خلال ${new Intl.NumberFormat("en-US").format(offer.daysLeft)} يوماً`}</span></p>}
            {offer.termsAr && <p>{offer.termsAr}</p>}
          </div>
        </details>
      </div>
      <a className="pl-row-link" href={`/offers/${offer.id}`} {...outbound} aria-label={`تفاصيل عرض ${offer.company.nameAr}`}><ArrowLeft size={18} /></a>
    </article>
  );
}

export function ProductLed() {
  const [shelf, setShelf] = useState<Shelf>("cards");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [menuOpen, setMenuOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const offers = useMemo(() => collectOffers(), []);
  const noFeeCard = cardCatalogue.find((card) => card.categories.includes("no_fee"));
  const featuredCards = [home.topCashbackCard, home.bestTravelCard, noFeeCard]
    .filter((card, index, list) => card && list.findIndex((item) => item?.id === card.id) === index) as Card[];

  const visibleCards = useMemo(() => featuredCards
    .filter((card) => {
      if (filter === "cashback") return card.categories.includes("cashback");
      if (filter === "no_fee") return card.categories.includes("no_fee");
      if (filter === "travel") return card.categories.includes("travel");
      return true;
    })
    .filter((card) => !search.trim() || `${card.nameAr} ${card.bank.nameAr} ${card.summaryAr || ""}`.includes(search.trim())),
  [featuredCards, filter, search]);
  const visibleOffers = useMemo(() => offers.filter((offer) =>
    !search.trim() || `${offer.company.nameAr} ${offer.titleAr} ${offer.eligibilityAr}`.includes(search.trim())),
  [offers, search]);
  const platform = home.featuredPlatform;
  const article = ARTICLES[0];
  const empty = shelf === "cards" ? visibleCards.length === 0 : shelf === "offers" ? visibleOffers.length === 0 : false;

  useEffect(() => {
    if (!menuOpen) return;
    menuRef.current?.querySelector<HTMLAnchorElement>("a")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
      if (event.key === "Tab" && menuRef.current) {
        const nodes = Array.from(menuRef.current.querySelectorAll<HTMLElement>("a[href]"));
        if (!nodes.length) return;
        if (event.shiftKey && document.activeElement === nodes[0]) {
          event.preventDefault();
          nodes[nodes.length - 1].focus();
        } else if (!event.shiftKey && document.activeElement === nodes[nodes.length - 1]) {
          event.preventDefault();
          nodes[0].focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <main className="riy-product-led" dir="rtl">
      <header className="pl-header">
        <a className="pl-wordmark" href="/" aria-label="ريال+">ريال<span>+</span></a>
        <nav className="pl-nav" aria-label="التنقل الرئيسي">
          <a href="/cards" {...outbound}>البطاقات</a>
          <a href="/offers" {...outbound}>العروض</a>
          <a href="/investments" {...outbound}>الاستثمار</a>
          <a href="/travel" {...outbound}>السفر</a>
        </nav>
        <div className="pl-header-tools">
          <a className="pl-login" href="/sign-in" {...outbound}>تسجيل الدخول</a>
          <button ref={menuButtonRef} className="pl-menu-toggle" type="button" aria-label={menuOpen ? "إغلاق القائمة" : "فتح القائمة"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>
      {menuOpen && <nav ref={menuRef} className="pl-mobile-menu" aria-label="كل أقسام الموقع">
        {[
          ["البطاقات", "/cards"], ["العروض", "/offers"], ["الاستثمار", "/investments"], ["السفر", "/travel"],
          ["الحاسبات", "/calculators"], ["أفضل بطاقة لك", "/best-card"], ["صمّم محفظتك", "/wallet"],
          ["قارن البطاقات", "/compare"], ["البنوك", "/banks"], ["الشركات", "/companies"],
          ["المعرفة", "/learn"], ["كيف نقارن؟", "/how-we-compare"], ["المفضلة", "/favorites"],
          ["حسابي", "/account"], ["تسجيل الدخول", "/sign-in"], ["إنشاء حساب", "/sign-up"],
        ].map(([label, href]) => <a key={href} href={href} {...outbound} onClick={() => setMenuOpen(false)}>{label}<ArrowLeft size={16} /></a>)}
      </nav>}

      <section className="pl-hero" aria-labelledby="pl-title">
        <div className="pl-hero-copy">
          <span className="pl-hero-eyebrow"><i /> وضوح مالي، من أول خطوة</span>
          <h1 id="pl-title">فلوسك تستحق أكثر.</h1>
          <p>قارن بطاقاتك، مكافآتك، استثماراتك وعروضك في مكان واحد.</p>
          <div className="pl-hero-actions">
            <a className="pl-primary-action" href="/wallet" {...outbound}>صمّم محفظتك <ArrowLeft size={18} /></a>
            <a className="pl-hero-link" href="/offers" {...outbound}>اكتشف العروض</a>
            <a className="pl-hero-link" href="/compare" {...outbound}>قارن البطاقات</a>
          </div>
        </div>
        <div className="pl-hero-note" aria-hidden="true">
          <span className="pl-note-rule" />
          <span>اختر ما يهمك.<br />والتفاصيل علينا.</span>
        </div>
      </section>

      <section className="pl-discovery" aria-labelledby="pl-discovery-title">
        <div className="pl-discovery-heading">
          <div>
            <span className="pl-section-kicker">استكشف المنتجات</span>
            <h2 id="pl-discovery-title">واضحة من البداية.</h2>
          </div>
          <label className="pl-search">
            <Search size={19} aria-hidden="true" />
            <input ref={searchRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث عن بطاقة أو عرض" aria-label="ابحث في البطاقات والعروض" />
            {search && <button type="button" aria-label="مسح البحث" onClick={() => { setSearch(""); searchRef.current?.focus(); }}><X size={17} /></button>}
          </label>
        </div>
        <div className="pl-shelf-tabs" role="tablist" aria-label="أنواع المنتجات">
          {([
            ["cards", "بطاقات ائتمانية"],
            ["offers", "عروض"],
            ["investing", "استثمار"],
          ] as [Shelf, string][]).map(([key, label]) =>
            <button key={key} type="button" role="tab" aria-selected={shelf === key} onClick={() => { setShelf(key); setFilter("all"); }}>{label}</button>)}
        </div>

        {shelf === "cards" && <>
          <div className="pl-filter-row" aria-label="تصفية البطاقات">
            <span>عرض حسب</span>
            {[
              ["all", "الكل"], ["cashback", "كاش باك"], ["no_fee", "بدون رسوم"], ["travel", "السفر"],
            ].map(([key, label]) => <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}
            <a href="/cards" {...outbound}>كل البطاقات <ArrowLeft size={15} /></a>
          </div>
          <div className="pl-product-list">
            {visibleCards.map((card) => <CardResult key={card.id} card={card} />)}
          </div>
        </>}

        {shelf === "offers" && <>
          <div className="pl-filter-row">
            <span>عروض تستحق أن تعرفها</span>
            <a href="/offers" {...outbound}>كل العروض <ArrowLeft size={15} /></a>
          </div>
          <div className="pl-product-list">
            {visibleOffers.slice(0, 4).map((offer) => <OfferResult key={offer.id} offer={offer} />)}
          </div>
        </>}

        {shelf === "investing" && platform && <article className="pl-platform">
          {officialMarks[platform.slug] && <img src={`/__mockup/images/riyal-premium/${officialMarks[platform.slug]}`} alt={`شعار ${platform.nameAr}`} />}
          <div className="pl-platform-main">
            <span className="pl-card-bank">منصات الاستثمار</span>
            <h3>{platform.nameAr}</h3>
            <p>{platform.summaryAr}</p>
            <span className="pl-license"><ShieldCheck size={16} /> {platform.licenseAr}</span>
          </div>
          <div className="pl-platform-facts">
            <div><span>الرسوم</span><b>{platform.feesAr || "غير معلنة"}</b></div>
            <div><span>السيولة</span><b>{platform.liquidityAr || "غير معلنة"}</b></div>
            <div><span>الحد الأدنى</span><b>{platform.minInvestment == null ? "غير محدد" : sar(platform.minInvestment)}</b></div>
          </div>
          <a className="pl-primary-action" href={`/investments/${platform.slug}`} {...outbound}>تفاصيل المنصة <ArrowLeft size={17} /></a>
          <p className="pl-risk">المعلومات للمقارنة فقط وليست نصيحة استثمارية. راجع المصدر الرسمي وافهم المخاطر.</p>
        </article>}

        {empty && <div className="pl-empty" role="status"><Search size={20} /><p>ما لقينا نتيجة مطابقة. جرّب كلمة ثانية أو غيّر التصفية.</p></div>}
      </section>

      <section className="pl-next-steps" aria-label="أدوات تساعدك على المقارنة">
        <a className="pl-calculator" href="/best-card" {...outbound}>
          <span className="pl-action-icon" aria-hidden="true"><Calculator size={21} /></span>
          <span><b>احسب أفضل بطاقة لإنفاقك</b><small>قارن صافي المكافآت بعد الرسوم بأرقامك.</small></span>
          <ArrowLeft size={19} />
        </a>
        <a className="pl-wallet" href="/wallet" {...outbound}>
          <span><b>رتّب محفظتك</b><small>ابدأ من البطاقات التي تستخدمها فعلاً.</small></span>
          <ArrowLeft size={19} />
        </a>
      </section>

      <section className="pl-learning" aria-labelledby="pl-learning-title">
        <div className="pl-learning-heading">
          <div><span className="pl-section-kicker">دقيقة معرفة</span><h2 id="pl-learning-title">افهمها ببساطة.</h2></div>
          <a href="/learn" {...outbound}>كل المقالات <ArrowLeft size={16} /></a>
        </div>
        <a className="pl-article" href={`/learn/${article.slug}`} {...outbound}>
          <span className="pl-article-icon"><BookOpen size={19} /></span>
          <span className="pl-article-content"><small>{article.category} · {article.minutes} دقائق</small><b>{article.title}</b><span>{article.summary}</span></span>
          <ArrowLeft size={19} />
        </a>
      </section>

      <section className="pl-trust" aria-label="مبادئ المقارنة">
        <div className="pl-trust-title"><ShieldCheck size={19} /><b>معلومات تساعدك، لا تقرر عنك.</b></div>
        <p>نقارن البيانات المتاحة، ونوضح الرسوم والشروط. قد نحصل على عمولة من بعض الروابط، ولا تؤثر في ترتيب البطاقات. لا نقدّم نصيحة ائتمانية أو استثمارية شخصية.</p>
        <a href="/how-we-compare" {...outbound}>كيف نقارن؟ <ArrowLeft size={16} /></a>
      </section>

      <footer className="pl-footer">
        <div className="pl-footer-top">
          <div><a className="pl-wordmark" href="/" aria-label="ريال+">ريال<span>+</span></a><p>قرارات مالية أوضح، لكل يوم.</p></div>
          <nav aria-label="روابط الموقع">
            <a href="/cards" {...outbound}>البطاقات</a><a href="/offers" {...outbound}>العروض</a>
            <a href="/travel" {...outbound}>السفر</a><a href="/investments" {...outbound}>الاستثمار</a>
            <a href="/calculators" {...outbound}>الحاسبات</a><a href="/learn" {...outbound}>المعرفة</a>
          </nav>
        </div>
        <div className="pl-footer-bottom"><span>ريال+</span><span>تحقق من الشروط لدى المصدر الرسمي قبل اتخاذ أي قرار مالي.</span></div>
      </footer>
    </main>
  );
}
