import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { WALLET_GUESS } from "@/lib/my-wallet";
import { CARDS_ONLY, INSURANCE_ENABLED, OFFERS_ENABLED, isClosed, HOME_EXTRAS } from "@/lib/features";
import { SoonRibbon } from "@/components/rp/soon";
import { ArrowLeft, Wallet, CreditCard as CreditCardIcon } from "lucide-react";
import { Link } from "wouter";
import { getGetHomeQueryKey, useGetHome, useListCards, type CreditCard, type Offer } from "@workspace/api-client-react";
import { ARTICLES } from "@/lib/articles";
import { getBrandLogo } from "@/lib/brand-assets";
import { CardRender } from "@/components/rp/primitives";
import { BrandMarquee } from "@/components/rp/brand-marquee";
import { BandArt } from "@/components/rp/band-art";
import { usePageMeta } from "@/lib/page-meta";
import { trackEvent } from "@/lib/analytics";
import { weeklyFigures } from "@/lib/home-figures";
import { HeroSearch, HeroStarter, HomeTrio, QuickAnswer, useQuick } from "@/components/rp/home-merge";
import { HomeWallet } from "@/components/rp/home-wallet";
import { HomeSteps, HomeTopCards } from "@/components/rp/home-cards-only";
import { groupCards, type CardGroupKey } from "@/lib/card-groups";

/**
 * Home page (design approved 2 Nov 2026; calm edition 5 Nov 2026). Same layout: photo hero, three decisions,
 * this week's offers as a marquee, a photo trust band with the bank logos, three photo articles. The calm
 * edition keeps one button in the hero and adds the proof line, five decisions, the four
 * figures of the week (computed, never typed), how it works and the questions people ask. One button in
 * the hero; no scroll-reveal; few words.
 *
 * Cards website (13 Nov 2026): while cards are the only open section (CARDS_ONLY in lib/features.ts) the same page
 * speaks about cards only. The hero asks Rayyan's first question, the five tiles are five kinds of card, the bands
 * are the card tools, and the articles are the card guides. Nothing from a switched-off section is drawn.
 */

const art = (name: string) => `${import.meta.env.BASE_URL}images/riyal-crafted/${name}.webp`;
const illus = (name: string) => `${import.meta.env.BASE_URL}images/riyal-illus/${name}.webp`;
const premium = (name: string) => `${import.meta.env.BASE_URL}images/riyal-premium/${name}`;

/** The three articles on the home page, each with its own photo. */
const homeArticles = [
  { slug: "choose-cashback-card", image: premium("finish-editorial-2.jpg") },
  { slug: CARDS_ONLY ? "points-vs-cashback" : "car-insurance-basics", image: premium("finish-editorial-3.jpg") },
  { slug: "travel-card-guide", image: premium("finish-editorial-4.jpg") },
]
  .map(({ slug, image }) => {
    const article = ARTICLES.find((a) => a.slug === slug) ?? (CARDS_ONLY ? undefined : ARTICLES.find((a) => a.title.includes("تأمين السيارة")));
    return article ? { ...article, image } : null;
  })
  .filter((a): a is NonNullable<typeof a> & { image: string } => !!a);

/** The monthly spend behind the hero's figure. */
const HERO_SPEND = 25000;
const HERO_FAN_SLUGS = ["sab-cashback-visa", "alrajhi-signature-cashback-plus", "riyad-alhilal-platinum-cashback"];
const BAND_CARD_SLUGS = ["riyad-alfursan-visa-infinite", "alrajhi-signature-cashback-plus"];

/** The three products after the cards: the product's own illustration on a tinted panel, one promise, one button each. No figures until their data is real. */
const ALL_PRODUCT_BANDS = [
  { key: "loans", image: illus("loans"), tint: "#d8efe3", title: "حصّلت البيت أو السيارة؟ خلّ التمويل علينا.", text: "قل لنا السعر والمدة، ونقارن لك عروض كل البنوك ونطلع لك أذكى خطة تمويل — أقل تكلفة كاملة، مو أقل قسط — ونوديك للبنك مباشرة.", sub: "بدون تسجيل ولا بياناتك.", cta: "قارن عروض التمويل", href: "/loans" },
  { key: "investments", image: illus("growth"), tint: "#dff0f7", title: "عندك مبلغ ومحتار وين تحطه؟ نرتّب لك الطريق.", text: "كل منصات الاستثمار المرخّصة في السعودية بمكان واحد: تداول أسهم، استثمار تلقائي، تمويل جماعي، عقار، وصكوك — بالحد الأدنى والرسوم والترخيص كما تنشرها كل منصة.", sub: "بدون تسجيل. والرقم اللي ما تنشره المنصة نكتبه «غير معلن».", cta: "قارن منصات الاستثمار", href: "/investments" },
  { key: "insurance", image: illus("insurance"), tint: "#fbeed6", title: "الأنسب مو الأرخص.", text: "نقارن تأمين السيارات بالتغطية والتحمّل وسرعة التعويض قبل السعر — عشان ما تكتشف الفرق يوم الحادث.", sub: "التغطية أول، والسعر بعدها.", cta: "قارن التأمين", href: "/insurance" },
] as const;
const PRODUCT_BANDS = ALL_PRODUCT_BANDS.filter((b) => !isClosed(b.href));

/** The card tools after the wallet designer: two real cards on a tinted panel, one promise, one button each. */
const CARD_BANDS = [
  { key: "compare", tint: "#fbeed6", title: "محتار بين بطاقتين؟ حطّهم جنب بعض.", text: "الرسوم والكاش باك والأميال والصالات ورسوم العملة، صف بصف. تشوف الفرق قبل ما تقدّم.", sub: "أضف البطاقات اللي تبيها من صفحة البطاقات.", cta: "قارن البطاقات", href: "/compare" },
  { key: "travel", tint: "#dff0f7", title: "مسافر؟ خذ البطاقة الصح معك.", text: "قل لنا وجهتك وكم بتصرف، ونحسب لك رسوم العملة والصالات والأميال لكل بطاقة قبل ما تحجز.", sub: "رسوم العملة الأجنبية تختلف من بطاقة لبطاقة.", cta: "جهّز رحلتك", href: "/travel" },
] as const;

/** «وش تبي من بطاقتك؟»: five kinds of card, each opening the cards page already narrowed. */
const CARD_GOALS: { key: string; label: string; href: string; group?: CardGroupKey }[] = [
  { key: "cashback", label: "كاش باك", href: "/cards?group=cashback", group: "cashback" },
  { key: "miles", label: "أميال", href: "/cards?group=miles", group: "miles" },
  { key: "points", label: "نقاط", href: "/cards?group=points", group: "points" },
  { key: "no_fee", label: "بدون رسوم سنوية", href: "/cards?group=no_fee", group: "no_fee" },
  { key: "travel", label: "مزايا سفر", href: "/cards?category=travel" },
];

const FAQ: { q: string; a: string }[] = [
  { q: "هل ريال+ مجاني؟", a: "نعم، كل شي مجاني وبدون تسجيل. إذا قدّمت على بطاقة من رابطنا قد يدفع لنا البنك عمولة — وهذا ما يغيّر الترتيب ولا الأرقام." },
  { q: "من وين تجيبون الأرقام؟", a: "من صفحة البنك نفسها: النسبة والسقف والرسوم والشروط. عند كل رقم رابط المصدر وتاريخ التحقق، وإذا ما نشر البنك رقماً نكتب «غير معلن» بدل ما نخمّن." },
  { q: "هل تقدّمون نصيحة مالية؟", a: "لا. نحسب لك كم ترجّع كل بطاقة حسب صرفك ونرتّب بمعيار مكتوب — والقرار لك. راجع شروط البنك قبل التقديم." },
  { q: "ليش ما فيه تقييمات ونجوم؟", a: "لأن التقييمات تنشرى وتنكتب. نرتّب بالأرقام المنشورة فقط، وكل «أفضل» عندنا لها معيار تشوفه قبل القائمة." },
];

/** White text on dark brands, ink on bright ones (yellow, orange). */
function isLightColor(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

function OfferTile({ offer, hidden = false }: { offer: Offer; hidden?: boolean }) {
  const color = offer.company.brandColor || "#0b3b2d";
  const logo = offer.company.logoUrl || getBrandLogo(offer.company.nameAr);
  const urgent = offer.daysLeft != null && offer.daysLeft >= 0 && offer.daysLeft <= 7;
  const urgency = offer.daysLeft === 0 ? "ينتهي اليوم" : offer.daysLeft === 1 ? "ينتهي غداً" : offer.daysLeft != null ? `${offer.daysLeft} أيام` : null;
  const headline = offer.discountPercent != null ? `${offer.discountPercent}%` : offer.discountValueAr || offer.titleAr;
  const sub = offer.discountPercent != null && offer.discountValueAr && offer.discountValueAr !== headline ? offer.discountValueAr : offer.eligibilityAr || offer.titleAr;
  return <Link href={`/offers/${offer.id}`} className={`dh-of${isLightColor(color) ? " dh-of--dark" : ""}`} style={{ "--brand": color } as CSSProperties} aria-hidden={hidden || undefined} tabIndex={hidden ? -1 : undefined}>
    <span className="dh-of-top">
      {logo ? <span className="dh-of-logo"><img src={logo} alt={hidden ? "" : offer.company.nameAr} loading="lazy" /></span> : <span className="dh-of-name">{offer.company.nameAr}</span>}
      {urgent && urgency && <em>{urgency}</em>}
    </span>
    <strong dir="ltr">{headline}</strong>
    <span className="dh-of-sub">{sub}</span>
  </Link>;
}

export default function DecisionHome() {
  usePageMeta({});
  // The funnel's first step (15 Nov 2026): one per visit to the home page.
  useEffect(() => trackEvent("home_view", {}), []);
  // The cards website's home page reads the cards list only; the old home feed (it needs the old offers) is not asked for.
  const { data: home } = useGetHome({ query: { enabled: !CARDS_ONLY, queryKey: getGetHomeQueryKey() } });
  const { data: cards = [] } = useListCards({ limit: 250 });

  const activeCards = useMemo(() => cards.filter((card) => card.status === "active"), [cards]);
  // The hero's promise (owner, 16 Nov 2026: «low for some spenders»): what «صمّم محفظتي» itself returns for a
  // bigger spender, 25,000 ريال a month spread like the site's typical month, asked from the same engine. The
  // spend is written right under it, so the figure is never read as everyone's.
  const [topReturn, setTopReturn] = useState<string | null>(null);
  // «ضاعف» is said only while it holds: the best wallet for the typical month (8,000 ريال) returns at least twice
  // what the middle card in our own ranking returns for the same month.
  const [times, setTimes] = useState(0);
  useEffect(() => {
    if (!CARDS_ONLY) return;
    let alive = true;
    const base = Object.values(WALLET_GUESS).reduce((t, v) => t + v, 0);
    const ask = (total: number) => {
      const amounts = Object.fromEntries(Object.entries(WALLET_GUESS).filter(([k]) => k !== "other").map(([k, v]) => [k, Math.round((v * total) / base)]));
      return fetch("/api/advisor/holdings/best", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ monthlyTotal: total, amounts, preference: "best" }) })
        .then((r) => (r.ok ? (r.json() as Promise<{ net?: number }>) : null))
        .catch(() => null);
    };
    void ask(HERO_SPEND).then((d) => {
      if (alive && d && typeof d.net === "number" && d.net > 0) setTopReturn(Math.round(d.net).toLocaleString("en-US"));
    });
    void ask(base).then((d) => {
      if (alive && d && typeof d.net === "number") setTypicalWallet(d.net);
    });
    return () => {
      alive = false;
    };
  }, []);
  const [typicalWallet, setTypicalWallet] = useState<number | null>(null);
  useEffect(() => {
    const nets = activeCards.map((c) => c.catalogNetValue).filter((v): v is number => typeof v === "number").sort((a, b) => a - b);
    if (!nets.length || typicalWallet == null) return;
    const middle = nets[Math.floor(nets.length / 2)];
    // The owner asked for «4 أضعاف»: said as the real multiple, at most 4, and only from 2 up.
    setTimes(middle > 0 ? Math.min(4, Math.floor(typicalWallet / middle)) : 0);
  }, [activeCards, typicalWallet]);
  const figures = useMemo(() => weeklyFigures(cards), [cards]);
  const face = (card: CreditCard, size?: "sm") => <CardRender size={size} color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} />;
  // The hero fan: three fixed cards chosen for their art (teal, mosaic, royal blue), the catalogue's first three otherwise.
  const fanCards = HERO_FAN_SLUGS.map((slug) => activeCards.find((c) => c.slug === slug)).filter((c): c is CreditCard => !!c);
  const heroFan = (fanCards.length === 3 ? fanCards : activeCards.slice(0, 3)).map((card) => ({ key: card.id, node: face(card, "sm") }));
  // The cards band: two cards chosen for their art — the Al Fursan black and the teal cashback — the first two otherwise.
  const bandPick = BAND_CARD_SLUGS.map((slug) => activeCards.find((c) => c.slug === slug)).filter((c): c is CreditCard => !!c);
  const bandCards = bandPick.length === 2 ? bandPick : activeCards.slice(0, 2);
  const topCard = home?.topCashbackCard && home.topCashbackCard.status === "active" ? home.topCashbackCard : activeCards[0];

  // The cards website: one real card on each tile and two on each tool band, never the same card twice on the page's tiles.
  const groups = useMemo(() => groupCards(activeCards), [activeCards]);
  const goals = useMemo(() => {
    const used = new Set<number>();
    return CARD_GOALS.map((goal) => {
      const pool = goal.group ? groups.find((g) => g.group.key === goal.group)?.cards ?? [] : activeCards.filter((c) => c.categories.includes("travel"));
      const card = pool.find((c) => !used.has(c.id)) ?? pool[0];
      if (card) used.add(card.id);
      return { ...goal, card };
    }).filter((goal) => goal.card);
  }, [groups, activeCards]);
  const bandArt = useMemo(() => {
    const second = (key: CardGroupKey) => { const cards = groups.find((g) => g.group.key === key)?.cards ?? []; return cards[1] ?? cards[0]; };
    const travel = activeCards.filter((c) => c.loungeAccess).sort((a, b) => (a.foreignTxFee ?? 9) - (b.foreignTxFee ?? 9));
    return {
      compare: [second("cashback"), second("miles")].filter((c): c is CreditCard => !!c),
      travel: travel.slice(0, 2),
    };
  }, [groups, activeCards]);

  const offers = home
    ? [...home.endingSoon, home.bestOffer, home.mostViewedOffer, ...home.trending, ...home.newestOffers]
      .filter((item, index, all) => item && item.status === "active" && all.findIndex((candidate) => candidate?.id === item.id) === index)
      .slice(0, 8)
    : [];
  const marqueeStyle = { "--dh-mq-duration": `${Math.max(24, offers.length * 6)}s` } as CSSProperties;
  const newest = activeCards.reduce<string | null>((m, c) => (!m || c.updatedAt > m ? c.updatedAt : m), null);
  const updated = newest ? new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { day: "numeric", month: "long", year: "numeric" }).format(new Date(newest)) : null;

  // The hero box and Rayyan's answer under the hero share one question at a time.
  const quick = useQuick();

  return <div className={`rp-home hf dh${CARDS_ONLY ? " is-one-path" : ""}`} dir="rtl">
    {/* ---------- HERO: on the cards website the hero is the wallet itself: what he spends, and the phone answers
        (owner, 14 Nov 2026: the hero box, Rayyan's answer and the wallet section said the same thing three times). ---------- */}
    {/* 15 Nov 2026, owner: «the old one, person with phone»: the photo hero is back, with the wording of 15 Nov
        (the question, the line about what we save him, one button to «صمّم محفظتي», the offers link). */}
    {CARDS_ONLY ? <section className="hf-wrap gh" data-testid="home-my-wallet" aria-labelledby="dh-hero-title">
      {/* 15 Nov 2026, owner: «design the whole website like this» (his black glass screen). The hero is one round
          glass tile: the words and the white button on one side, three Riyal+ cards in a stack on the other. */}
      <div className="gh-tile">
        <div className="gh-copy">
          {/* 16 Nov 2026 (owner: «creative but explanatory»; feedback: new visitors did not know what the site is for).
              The owner's line stays as the hook; the title right under it says plainly what the site does. */}
          <p className="gh-hook">يطلع منك ريال… يرجع لك ريال+</p>
          {/* 16 Nov 2026 (owner: «still not obvious… not aggressively attracting»): a figure is the promise. It is the
              best card's yearly return after fees in our own ranking (8,000 ريال a month), read from the catalogue. */}
          <h1 id="dh-hero-title">{times >= 2 ? <>خلّ <b className="gh-cash">الكاش باك</b> و<b className="gh-pts">النقاط</b> ترجع لك <span className="gh-x">{times === 2 ? "ضعفين" : `${times} أضعاف`}</span></> : <>اعرف أي بطاقة <span>ترجّع لك أكثر</span></>}</h1>
          <p>{topReturn ? <>نختار لك أفضل بطاقات البنوك لصرفك: لين <b className="gh-num">{topReturn} ريال</b> بالسنة.</> : "نختار لك أفضل بطاقات البنوك لصرفك، ونقول لك كم ترجّع لك."}</p>
          <Link href="/my-wallet" className="gh-cta" data-testid="link-home-my-wallet"><span className="gh-app" aria-hidden><Wallet size={20} /></span> احسب كم ترجع لك <ArrowLeft size={18} aria-hidden /></Link>
          <p className="gh-note">مجاناً، بدون تسجيل.{topReturn ? ` الرقم لصرف ${HERO_SPEND.toLocaleString("en-US")} ريال بالشهر.` : ""}</p>
          <p className="gh-lead2">طلّع <b className="gh-cash">أقصى فايدة</b> من بطاقاتك</p>
          <Link href="/offers" className="gh-second" data-testid="link-home-offers"><CreditCardIcon size={20} aria-hidden /><span>شوف العروض <b className="gh-pts">الحصرية</b> لبطاقاتك</span><ArrowLeft size={16} aria-hidden /></Link>
        </div>
        <div className="gh-phone" aria-hidden>
          <span className="gh-phone-notch" />
          {/* Real bank cards on the screen: the drawn «ريال+» cards made Riyal+ look like a bank issuing its own card. */}
          {heroFan.map((c, i) => (
            <span key={c.key} className={`gh-card gh-card--real gh-card--${"abc"[i]}`}>{c.node}</span>
          ))}
        </div>
      </div>
    </section> : <section className="hf-hero">
      <img className="hf-hero-photo" src={art("home")} alt="صورة توضيحية: رجل سعودي يتصفح هاتفه في منزله، في ضوء النهار" fetchPriority="high" />
      <div className="hf-hero-shade" aria-hidden />
      <div className="hf-wrap hf-hero-inner">
        <div className="hf-hero-copy">
          <h1>ريالك ريالنا،<br /><em>ومكسبك مكسبنا.</em></h1>
          {CARDS_ONLY ? <>
            <p>قل لنا كم تصرف، ونقول لك أي بطاقة ترجّع لك أكثر بالريال بعد الرسوم.</p>
            <HeroStarter quick={quick} />
            <p className="dh-quiet">بدون تسجيل.<br className="dh-br-phone" /> أو <Link href="/cards" data-testid="link-hero-all-cards">تصفّح كل البطاقات</Link></p>
          </> : <>
            <p>وفّر في كل قرار مالي — بطاقتك، تمويلك، تأمينك، واستثمارك. نقارن عنك ونقول لك الأنسب بالأرقام.</p>
            <HeroSearch />
            <p className="dh-quiet">بدون تسجيل.<br className="dh-br-phone" /> أو <Link href="/rayyan" data-testid="link-hero-design-wallet">صمّم محفظتك</Link></p>
          </>}
        </div>
        {heroFan.length >= 2 && <div className="hf-hero-fan" aria-hidden><BandArt fan={heroFan} /></div>}
      </div>
    </section>}

    {/* ---------- Cards website (15 Nov 2026): three steps, then the top cards behind one row of tabs ---------- */}
    {CARDS_ONLY && <HomeSteps />}
    {CARDS_ONLY && <HomeTopCards cards={activeCards} />}

    {/* ---------- FIVE WAYS IN: the five sections (the five kinds of card repeated the top cards; off since 15 Nov) ---------- */}
    {!CARDS_ONLY && (
    <section className="hf-wrap dh-decide" aria-labelledby="dh-decide-title">
      <p className="dh-flash" id="dh-decide-title">قرارك <b>الجاي</b> في:</p>
      <div className="dh-decisions dh-decisions--5">
        <Link href="/cards" className="dh-dec" data-testid="link-decision-cards">
          <span className="dh-dec-art" aria-hidden>{topCard ? face(topCard) : <img src={illus("wallet")} alt="" width={76} height={76} />}</span>
          <b>البطاقات</b>
        </Link>
        {!isClosed("/offers") && <Link href="/offers" className="dh-dec" data-testid="link-decision-offers">
          <span className="dh-dec-art dh-dec-art--illus" aria-hidden><img src={illus("tag")} alt="" width={76} height={76} loading="lazy" /></span>
          <b>العروض</b>
        </Link>}
        {!isClosed("/investments") && <Link href="/investments" className="dh-dec" data-testid="link-decision-investments">
          <span className="dh-dec-art dh-dec-art--illus" aria-hidden><img src={illus("growth")} alt="" width={76} height={76} loading="lazy" /></span>
          <b>الاستثمار</b>
        </Link>}
        {INSURANCE_ENABLED ? (
          <Link href="/insurance" className="dh-dec" data-testid="link-decision-insurance">
            <span className="dh-dec-art dh-dec-art--illus" aria-hidden><img src={illus("insurance")} alt="" width={76} height={76} loading="lazy" /></span>
            <b>التأمين</b>
          </Link>
        ) : (
          <div className="dh-dec dh-dec--soon" data-testid="link-decision-insurance" aria-disabled="true">
            <SoonRibbon corner />
            <span className="dh-dec-art dh-dec-art--illus" aria-hidden><img src={illus("insurance")} alt="" width={76} height={76} loading="lazy" /></span>
            <b>التأمين</b>
          </div>
        )}
        {!isClosed("/loans") && <Link href="/loans" className="dh-dec" data-testid="link-decision-loans">
          <span className="dh-dec-art dh-dec-art--illus" aria-hidden><img src={illus("loans")} alt="" width={76} height={76} loading="lazy" /></span>
          <b>التمويل</b>
        </Link>}
      </div>
    </section>
    )}

    {/* ---------- THE TOP CARDS of three kinds (with HOME_EXTRAS or loans: the older trio) ---------- */}
    {!CARDS_ONLY && <HomeTrio cards={activeCards} />}


    {/* ---------- THE BANKS WE COMPARE ---------- */}
    {HOME_EXTRAS && <div className="hf-wrap dh-banks"><BrandMarquee quiet /></div>}

    {/* ---------- FOUR FIGURES OF THE WEEK (computed) ---------- */}
    {HOME_EXTRAS && figures.length > 0 && <section className="dh-nums" aria-labelledby="dh-nums-title" data-testid="home-figures">
      <div className="hf-wrap">
        <div className="hf-heading dh-heading">
          <div><h2 id="dh-nums-title">أرقام هذا الأسبوع</h2><p>من بياناتنا، وكل رقم بمعياره المكتوب.</p></div>
          <Link className="hf-link dh-link-light" href="/cards">كل البطاقات ←</Link>
        </div>
        <div className="dh-nums-grid">
          {figures.map((f) => (
            <Link key={f.key} href={`/cards/${f.slug}`} className="dh-num" data-testid={`link-home-figure-${f.key}`}>
              <strong><bdi>{f.value}</bdi><small>{f.unit}</small></strong>
              <span>{f.criterion}</span>
              <small>{f.who}</small>
            </Link>
          ))}
        </div>
        {updated && <p className="dh-nums-src">آخر تحديث للبيانات {updated} · <Link href="/how-we-compare">كيف نرتّب؟</Link></p>}
      </div>
    </section>}

    {/* ---------- THREE PRODUCT BANDS: loans, investments, insurance (photo + promise + the way in) ---------- */}
    {HOME_EXTRAS && (
    <section className="hf-wrap dh-bands" aria-label={CARDS_ONLY ? "أدوات البطاقات" : "البطاقات والتمويل والاستثمار والتأمين"}>
      <div className="dh-bands-row rp-swipe">
      <article className="dh-pb" data-testid="band-cards">
        <div className="dh-pb-art dh-pb-art--cards" style={{ "--tint": "#d8efe3" } as CSSProperties} aria-hidden>
          {bandCards.map((card, i) => <div key={card.id} className={`dh-pb-card dh-pb-card--${i + 1}`}>{face(card)}</div>)}
        </div>
        <div className="dh-pb-copy">
          <h2>بطاقتك ترجّع لك فلوس، لو اخترتها صح.</h2>
          <p>كاش باك أو أميال؟ ريال+ يحسب لك كم ترجّع كل بطاقة بالريال في السنة بعد الرسوم، حسب صرفك أنت. ويقول لك ليش هذي قبل تلك.</p>
          <p className="dh-pb-sub">بدون تسجيل.</p>
          <Link className="dh-pb-cta" href={CARDS_ONLY ? "/my-wallet" : "/rayyan"} data-testid="link-band-cards">{CARDS_ONLY ? "صمّم محفظتك" : "صمّم محفظتك"} <ArrowLeft size={18} aria-hidden /></Link>
        </div>
      </article>
      {PRODUCT_BANDS.map((b) => (
        <article key={b.key} className="dh-pb" data-testid={`band-${b.key}`}>
          <div className="dh-pb-art" style={{ "--tint": b.tint } as CSSProperties} aria-hidden><img src={b.image} alt="" loading="lazy" /></div>
          <div className="dh-pb-copy">
            <h2>{b.title}</h2>
            <p>{b.text}</p>
            <p className="dh-pb-sub">{b.sub}</p>
            <Link className="dh-pb-cta" href={b.href} data-testid={`link-band-${b.key}`}>{b.cta} <ArrowLeft size={18} aria-hidden /></Link>
          </div>
        </article>
      ))}
      {CARDS_ONLY && CARD_BANDS.map((b) => (
        <article key={b.key} className="dh-pb" data-testid={`band-${b.key}`}>
          <div className="dh-pb-art dh-pb-art--cards" style={{ "--tint": b.tint } as CSSProperties} aria-hidden>
            {bandArt[b.key].map((card, i) => <div key={card.id} className={`dh-pb-card dh-pb-card--${i + 1}`}>{face(card)}</div>)}
          </div>
          <div className="dh-pb-copy">
            <h2>{b.title}</h2>
            <p>{b.text}</p>
            <p className="dh-pb-sub">{b.sub}</p>
            <Link className="dh-pb-cta" href={b.href} data-testid={`link-band-${b.key}`}>{b.cta} <ArrowLeft size={18} aria-hidden /></Link>
          </div>
        </article>
      ))}
      </div>
    </section>
    )}

    {/* ---------- OFFERS MARQUEE ---------- */}
    {OFFERS_ENABLED && offers.length > 0 && <section className="dh-offers" aria-labelledby="dh-offers-title">
      <div className="hf-wrap hf-heading dh-heading">
        <div><h2 id="dh-offers-title">عروض على بطاقاتك</h2></div>
        <Link className="hf-link" href="/offers">كل العروض ←</Link>
      </div>
      <div className="dh-mq" style={marqueeStyle}>
        <div className="dh-mq-track">
          {offers.map((offer) => <OfferTile key={offer.id} offer={offer} />)}
          {offers.map((offer) => <OfferTile key={`dup-${offer.id}`} offer={offer} hidden />)}
        </div>
      </div>
    </section>}

    {/* ---------- TRUST: photo + three reasons, then the banks ---------- */}
    <section className={`dh-trust${CARDS_ONLY ? " dh-trust--plain" : ""}`} aria-labelledby="dh-trust-title">
      {!CARDS_ONLY && <img src={premium("finish-trust.jpg")} alt="" loading="lazy" />}
      <div className="dh-trust-copy">
        <h2 id="dh-trust-title">ليش تثق بالرقم؟</h2>
        <p><b>لأنه من موقع البنك</b>النسبة والسقف والرسوم من صفحة البنك نفسها، وعند كل رقم رابط المصدر وتاريخ التحقق.</p>
        <p><b>لأن المعيار مكتوب</b>«الأفضل» عندنا لها معيار واضح تشوفه قبل القائمة: صافي القيمة بعد الرسوم.</p>
        <p><b>لأن ما أحد يدفع يطلع فوق</b>إذا قدّمت من عندنا قد نأخذ عمولة من البنك، وما تغيّر الترتيب ولا الرقم.</p>
        <Link className="hf-link" href="/how-we-compare" data-testid="link-home-methodology">منهجيتنا كاملة ←</Link>
      </div>
    </section>

    {/* ---------- ARTICLES ---------- */}
    {HOME_EXTRAS && homeArticles.length > 0 && <section className="hf-wrap dh-articles" aria-labelledby="dh-articles-title">
      <div className="hf-heading dh-heading">
        <div><h2 id="dh-articles-title">اقرأ قبل ما تقرر</h2></div>
        <Link className="hf-link" href="/learn">كل المقالات ←</Link>
      </div>
      <div className="dh-agrid rp-swipe">
        {homeArticles.map((a) => <Link key={a.slug} href={`/learn/${a.slug}`} className="dh-ac">
          <img src={a.image} alt="" loading="lazy" />
          <span className="dh-ac-txt"><span className="dh-ac-cat">{a.category}</span><h3>{a.title}</h3></span>
        </Link>)}
      </div>
    </section>}

    {/* ---------- HOW IT WORKS + QUESTIONS (text only) ---------- */}
    <section className="hf-wrap dh-howfaq">
      {!CARDS_ONLY && <div className="dh-how" aria-labelledby="dh-how-title">
        <h2 id="dh-how-title">كيف يشتغل ريال+؟</h2>
        <ol>
          <li><b>جاوب عن صرفك</b><span>كم تصرف، على وش، وكم بطاقة تبي. بدون تسجيل.</span></li>
          <li><b>شوف الرقم والسبب</b><span>كم ترجّع لك كل بطاقة بالسنة بعد الرسوم، وليش هذي قبل تلك.</span></li>
          <li><b>قدّم عند البنك مباشرة</b><span>الزر يوديك لصفحة البنك نفسها. ما نطلب بياناتك.</span></li>
        </ol>
      </div>}
      <div className="dh-faq" aria-labelledby="dh-faq-title">
        <h2 id="dh-faq-title">أسئلة تتكرر</h2>
        {FAQ.map((f, i) => (
          <details key={f.q} open={!CARDS_ONLY && i === 0} data-testid={`faq-home-${i + 1}`}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </div>
    </section>

    {/* On the cards website the footer carries the same notice, a few lines below. */}
    {!CARDS_ONLY && <p className="hf-wrap hf-fine dh-fine">الأرقام والشروط قد تتغير. راجع المصدر الرسمي قبل التقديم. المعلومات للمقارنة فقط وليست نصيحة مالية.</p>}
  </div>;
}
