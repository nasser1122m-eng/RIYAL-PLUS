import {SiteHeader,SiteFooter,MobileBottomNav} from "./shell";
import "./_group.css";
import { useMemo } from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";
import {
  useGetHome,
  useListCards,
  useListMyCards,
  useListMyOffers,
  getListMyCardsQueryKey,
  getListMyOffersQueryKey,
  type CreditCard,
  type Offer,
} from "./api";
import { useAuth } from "./runtime";
import { Link } from "./runtime";
import { ChevronLeft, Scale, ShieldCheck, Tag, UserRound, Wallet } from "lucide-react";
import {
  ArticleCard,
  BrandMark,
  CardRender,
  EmptyState,
  NoticeBox,
  SectionHeading,
} from "./primitives";
import { ProductRow } from "./product-row";
import { OfferRow } from "./offer-row";
import { PlatformRow } from "./platform-row";
import { OfferTile, PickTile, PlatformTile } from "./home-tiles";
import { HeroTrustLine } from "./home-hero";
import { useIsMobile } from "./use-mobile";
import { ARTICLES } from "./articles";
import { getCardImage } from "./card-assets";
import { fadeUp, fadeUpTransition, revealViewport } from "./motion";

function uniqueOffers(list: (Offer | undefined)[]): Offer[] {
  const seen = new Set<number>();
  const out: Offer[] = [];
  for (const o of list) {
    if (!o || seen.has(o.id)) continue;
    seen.add(o.id);
    out.push(o);
  }
  return out;
}

function Home() {
  const reduceMotion = useReducedMotion();
  // Phones (< 768px) get swipe-able tiles; tablets and desktops keep the full rows.
  const isPhone = useIsMobile();
  const { data: home, isLoading, refetch } = useGetHome();
  const { isSignedIn } = useAuth();
  const { data: owned } = useListMyCards({
    query: { enabled: !!isSignedIn, queryKey: getListMyCardsQueryKey() },
  });
  const { data: myOffers } = useListMyOffers({
    query: { enabled: !!isSignedIn, queryKey: getListMyOffersQueryKey() },
  });
  // One ranked catalogue request supplies both the third pick and hero artwork.
  const { data: heroPool, isLoading: heroPoolLoading } = useListCards({ sort: "best", limit: 100 });

  const offers = useMemo(
    () =>
      home
        ? uniqueOffers([
            home.bestOffer,
            home.mostViewedOffer,
            ...home.endingSoon,
            ...home.trending,
            ...home.newestOffers,
          ]).slice(0, 6)
        : [],
    [home],
  );

  if (isLoading || heroPoolLoading) {
    return (
      <div className="rp-container space-y-6 py-16">
        <div className="h-64 animate-pulse bg-[var(--rp-surface-2)]" />
        <div className="h-40 animate-pulse bg-[var(--rp-surface-2)]" />
      </div>
    );
  }
  const noFeeCard = heroPool?.find((card) => card.categories.includes("no_fee"));
  const picks = home ? [
    { card: home.topCashbackCard, reason: "الأفضل للكاش باك" },
    ...(home.bestTravelCard.id !== home.topCashbackCard.id
      ? [{ card: home.bestTravelCard, reason: "الأفضل للسفر" }]
      : []),
    ...(noFeeCard &&
    noFeeCard.id !== home.topCashbackCard.id &&
    noFeeCard.id !== home.bestTravelCard.id
      ? [{ card: noFeeCard, reason: "الأفضل بدون رسوم سنوية" }]
      : []),
  ] : [];
  // Only fan cards with an image explicitly saved through the admin catalogue.
  const heroCandidates = home ? [
    home.topCashbackCard,
    home.bestTravelCard,
    ...(heroPool ?? []),
  ] : [];
  const heroCards = heroCandidates
    .filter(
      (c, i, arr) =>
        !!getCardImage(c.nameAr, c.imageUrl) && arr.findIndex((x) => x.id === c.id) === i,
    )
    .slice(0, 2);
  const sectionReveal = {
    initial: reduceMotion ? "visible" : "hidden",
    whileInView: "visible" as const,
    viewport: revealViewport,
    variants: fadeUp,
    transition: fadeUpTransition,
  };
  const heroCount = heroCards.length;

  return (
    <div className="rp-home">
      {/* Hero: one headline, one line, three buttons, real card art. */}
      <section className="rp-hero relative pb-10 pt-7 md:pb-20 md:pt-24">
        {/* The single phone column is minmax(0,1fr) so the edge-bleed promise row cannot widen the track. */}
        <div className={`rp-container grid grid-cols-[minmax(0,1fr)] items-center gap-6 md:gap-10 lg:gap-16 ${heroCount ? "md:grid-cols-[minmax(0,1fr)_460px]" : ""}`}>
          {/*
           * On phones the actions wrapper collapses (`contents`) so the order can be
           * headline → dek → primary button → search → text link, without a second
           * copy of any element. From md up the wrapper is a plain block again.
           */}
          <motion.div
            className="flex min-w-0 flex-col md:block"
            initial={reduceMotion ? "visible" : "hidden"}
            animate="visible"
            variants={fadeUp}
            transition={fadeUpTransition}
          >
            <h1 className="rp-display max-w-3xl text-balance">
              فلوسك تستحق أكثر.
            </h1>
            <p className="rp-hero-dek mt-3 max-w-xl text-[16px] leading-7 md:mt-5 md:text-[20px] md:leading-9">
              قارن بطاقاتك، مكافآتك، استثماراتك وعروضك في مكان واحد
            </p>
            <div className="mt-6 grid gap-3 md:mt-8 md:max-w-xl md:grid-cols-2">
              <Link
                href="/wallet"
                data-testid="link-hero-wallet"
                className="rp-hero-cta no-underline"
              >
                <Wallet className="h-6 w-6 shrink-0" aria-hidden />
                <span>
                  صمّم محفظتك
                  <small>أفضل بطاقتين أو ثلاث لإنفاقك</small>
                </span>
              </Link>
              <Link
                href="/offers"
                data-testid="link-hero-offers"
                className="rp-hero-cta no-underline"
              >
                <Tag className="h-6 w-6 shrink-0" aria-hidden />
                <span>
                  اكتشف عروض بطاقاتك
                  <small>خصومات المطاعم والسفر والتسوق</small>
                </span>
              </Link>
              <Link
                href="/compare"
                data-testid="link-hero-compare"
                className="rp-hero-cta rp-hero-cta-ghost no-underline md:col-span-2"
              >
                <Scale className="h-5 w-5 shrink-0" aria-hidden />
                <span>قارن البطاقات</span>
              </Link>
            </div>
            {/* Promises already documented on /how-we-compare. Owner rule (Oct 2026): no figures, no bank names in the hero. */}
            <HeroTrustLine />
          </motion.div>

          {heroCount > 0 && (
            <>
              <div className={`relative hidden md:block ${heroCount === 1 ? "h-[380px]" : "h-[360px]"}`} aria-hidden>
                <span className="rp-hero-glow" />
                {heroCards.map((c, i) => (
                  <HeroCardArt
                    key={c.id}
                    card={c}
                    index={i}
                    count={heroCount}
                    reduceMotion={!!reduceMotion}
                    mobile={false}
                  />
                ))}
              </div>
              {/* Phone: the same real cards, fanned small enough to stay in the first screen. */}
              <div
                className={`relative mx-auto w-full max-w-[344px] md:hidden ${heroCount === 1 ? "h-auto" : "h-[182px]"}`}
                aria-hidden
              >
                <span className="rp-hero-glow" />
                {heroCards.map((c, i) => (
                  <HeroCardArt
                    key={c.id}
                    card={c}
                    index={i}
                    count={heroCount}
                    reduceMotion={!!reduceMotion}
                    mobile
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      <div className="rp-container">
        {home ? <div className="space-y-14 py-10 md:space-y-32 md:py-20">
          {isSignedIn && owned?.length ? (
            <motion.section {...sectionReveal}>
              <SectionHeading
                title="عروض بطاقاتك"
                description="عروض تقدر تستخدمها الآن بالبطاقات المسجلة في حسابك."
                href="/account/offers"
                linkLabel="كل عروض بطاقاتك"
              />
              <div className={`mt-5 md:mt-8 ${isPhone ? "rp-snap-row" : "grid gap-5 md:grid-cols-3"}`}>
                {myOffers?.length ? (
                  myOffers
                    .slice(0, 3)
                    .map((o) =>
                      isPhone ? (
                        <OfferTile key={o.id} offer={o} />
                      ) : (
                        <OfferRow key={o.id} offer={o} variant="compact" />
                      ),
                    )
                ) : (
                  <div className="md:col-span-3">
                    <NoticeBox>لا توجد عروض مطابقة لبطاقاتك الآن.</NoticeBox>
                  </div>
                )}
              </div>
            </motion.section>
          ) : null}

          <motion.section {...sectionReveal}>
            <SectionHeading
              title="أفضل الاختيارات هذا الأسبوع"
              description="ترتيب محسوب من الرسوم والمكافآت المدخلة، وفق ملف إنفاق مرجعي موحّد."
              href="/cards"
              linkLabel="كل البطاقات"
            />
            <div className={`mt-5 md:mt-8 ${isPhone ? "rp-snap-row" : "grid gap-5"}`}>
              {picks.map(({ card, reason }) =>
                isPhone ? (
                  <PickTile key={card.id} card={card} reason={reason} />
                ) : (
                  <ProductRow
                    key={card.id}
                    card={card}
                    variant="compact"
                    pickReason={reason}
                    showTrustLine={false}
                  />
                ),
              )}
            </div>
          </motion.section>

          <motion.section {...sectionReveal}>
            <SectionHeading
              title="أقوى العروض الآن"
              description="خصومات الشركات المرتبطة بالبطاقات، مرتبة حسب القيمة وقرب الانتهاء."
              href="/offers"
              linkLabel="كل العروض"
            />
            <div className={`mt-5 md:mt-8 ${isPhone ? "rp-snap-row" : "grid gap-5 md:grid-cols-3"}`}>
              {offers.slice(0, 3).map((o) =>
                isPhone ? (
                  <OfferTile key={o.id} offer={o} />
                ) : (
                  <OfferRow key={o.id} offer={o} variant="compact" />
                ),
              )}
            </div>
            {home.topCompanies.length > 0 && (
              <div className="rp-brand-strip mt-6 flex flex-wrap items-center gap-x-6 gap-y-4 border-t border-[var(--rp-line)] pt-5 md:mt-8 md:pt-6">
                <span className="text-[15px] font-semibold text-[var(--rp-ink-500)]">أبرز الشركات</span>
                <ul className="flex flex-wrap items-center gap-x-6 gap-y-3">
                  {home.topCompanies.slice(0, 6).map((c) => (
                    <li key={c.id}>
                      <Link
                        href={`/companies/${c.slug}`}
                        data-testid={`link-company-${c.slug}`}
                        title={`${c.offersCount} ${c.offersCount === 1 ? "عرض" : "عروض"}${c.maxDiscountPercent ? ` · حتى ${c.maxDiscountPercent}%` : ""}`}
                        className="inline-flex items-center gap-2 text-[15px] font-semibold text-[var(--rp-ink-900)] no-underline hover:text-[var(--rp-green-700)]"
                      >
                        <BrandMark name={c.nameAr} color={c.brandColor} size={36} />
                        {c.nameAr}
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link href="/companies" className="ms-auto inline-flex items-center gap-1 text-[15px] font-semibold">
                  كل الشركات <ChevronLeft className="h-4 w-4" aria-hidden />
                </Link>
              </div>
            )}
          </motion.section>

          <motion.section
            className="rp-green-band rp-home-band grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_400px] md:items-center md:gap-10 md:p-14"
            initial={reduceMotion ? "visible" : "hidden"}
            whileInView="visible"
            viewport={revealViewport}
            variants={fadeUp}
            transition={fadeUpTransition}
          >
            <div>
              <p className="rp-eyebrow">حاسبة أفضل بطاقة لك</p>
              <h2 className="rp-h2 mt-3 text-balance">احسب قبل ما تقرر.</h2>
              <p className="rp-band-muted mt-3 max-w-lg text-[15px] leading-7 md:mt-4 md:text-[18px] md:leading-8">
                أدخل راتبك وإنفاقك الشهري، ونرتّب لك البطاقات حسب صافي القيمة
                السنوية بعد خصم الرسوم — لا حسب النسبة المعلنة.
              </p>
              <Link
                href="/best-card"
                data-testid="link-best-card"
                className="btn-primary mt-5 inline-flex justify-center no-underline max-md:w-full md:mt-7"
              >
                جرّب الحاسبة
              </Link>
              <p className="mt-3 text-[15px] md:mt-4">
                <Link href="/wallet" data-testid="link-home-wallet" className="font-semibold">
                  أو صمّم محفظة من بطاقتين أو ثلاث
                  <ChevronLeft className="inline h-4 w-4" aria-hidden />
                </Link>
              </p>
            </div>
            <ol className="grid gap-2 md:gap-3">
              {[
                ["أدخل راتبك وإنفاقك الشهري", "المطاعم، البقالة، السفر، والوقود."],
                ["نحسب صافي القيمة السنوية", "المكافآت المتوقعة ناقص الرسوم السنوية."],
                ["تحصل على ترتيب بأرقامك", "لا حسب النسبة المعلنة في الإعلان."],
              ].map(([t, d], i) => (
                <li key={t} className="rp-band-step flex items-start gap-3 p-3 md:gap-4 md:p-4">
                  <span className="rp-band-num grid h-8 w-8 shrink-0 place-items-center rounded-full text-[14px] font-bold tabular-nums md:h-9 md:w-9 md:text-[15px]">{i + 1}</span>
                  <span className="min-w-0">
                    <b className="block text-[15px] font-bold md:text-[16px]">{t}</b>
                    <span className="mt-0.5 block text-[14px] leading-6">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </motion.section>

          <motion.section {...sectionReveal}>
            <SectionHeading
              title="منصات الاستثمار"
              description="قارن الرسوم والسيولة والترخيص بين منصات الاستثمار."
              href="/investments"
              linkLabel="كل المنصات"
            />
            <div className="mt-5 md:mt-8">
              {home.featuredPlatform ? (
                isPhone ? (
                  <PlatformTile
                    platform={home.featuredPlatform}
                    pickReason="منصة مميزة هذا الأسبوع"
                  />
                ) : (
                  <PlatformRow
                    platform={home.featuredPlatform}
                    variant="compact"
                    pickReason="منصة مميزة هذا الأسبوع"
                  />
                )
              ) : (
                <div data-testid="empty-featured-platform">
                  <EmptyState
                    title="لا توجد منصة للعرض حالياً"
                    text="تصفح المنصات المتاحة في قسم الاستثمار."
                    action={
                      <Link href="/investments" className="btn-primary no-underline">
                        تصفّح المنصات
                      </Link>
                    }
                  />
                </div>
              )}
            </div>
            <p className="rp-home-note mt-3 text-[14px] leading-6 text-[var(--rp-ink-500)] md:mt-4">
              لا تُعد المعلومات المعروضة نصيحة استثمارية. الاستثمار ينطوي على
              مخاطر، وراجع المصدر الرسمي قبل اتخاذ قرارك.
            </p>
          </motion.section>

          <motion.section {...sectionReveal}>
            <SectionHeading
              title="تعلم قبل ما تختار"
              description="مقالات قصيرة بلغة واضحة عن البطاقات والعروض والاستثمار."
              href="/learn"
              linkLabel="كل المقالات"
            />
            <div className={`mt-5 md:mt-8 ${isPhone ? "rp-snap-row" : "grid gap-5 md:grid-cols-3"}`}>
              {ARTICLES.slice(0, 3).map((a) => (
                <ArticleCard
                  key={a.slug}
                  category={a.category}
                  title={a.title}
                  summary={a.summary}
                  minutes={a.minutes}
                  href={`/learn/${a.slug}`}
                />
              ))}
            </div>
          </motion.section>

          {/* Trust band: coverage numbers and the three promises in one place. */}
          <motion.section {...sectionReveal} aria-labelledby="why-riyal-plus" className="rp-section-band rp-home-trust p-5 md:p-14">
            <div className="grid gap-7 md:gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-16">
              <div>
                <p className="rp-eyebrow">لماذا ريال+؟</p>
                <h2 id="why-riyal-plus" className="rp-h2 mt-3 text-balance">مقارنة تحترم وقتك وأموالك.</h2>
                <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 md:mt-8 md:gap-y-7">
                  {[
                    ["بطاقة ائتمانية", home.stats.cardsCount],
                    ["بنك", home.stats.banksCount],
                    ["عرض نشط", home.stats.offersCount],
                    ["منصة استثمار", home.stats.platformsCount],
                  ].map(([label, value]) => (
                    <div key={String(label)}>
                      <dd className="rp-stat">{value}</dd>
                      <dt className="mt-1.5 text-[15px] font-semibold text-[var(--rp-ink-500)] md:mt-2">{label}</dt>
                    </div>
                  ))}
                </dl>
              </div>
              <ul className="grid gap-3 md:gap-4">
                {[
                  {
                    icon: Scale,
                    title: "نقارن البيانات المتاحة",
                    text: "قارن الرسوم والمكافآت ومزايا البطاقات، وتأكد من أحدث الشروط لدى البنك قبل اتخاذ قرارك.",
                  },
                  {
                    icon: ShieldCheck,
                    title: "الترتيب لا يُشترى",
                    text: "قد نحصل على عمولة عند التقديم عبر بعض الروابط، لكنها لا تؤثر في ترتيب البطاقات ولا في تقييمها.",
                  },
                  {
                    icon: UserRound,
                    title: "لا نقدّم نصيحة شخصية",
                    text: "نساعدك على المقارنة بأرقامك أنت — راتبك وإنفاقك الفعلي — والقرار النهائي لك. لا نقدّم توصية ائتمانية أو استثمارية شخصية.",
                  },
                ].map(({ icon: Icon, title, text }) => (
                  <li key={title} className="rp-card flex items-start gap-3 border border-[var(--rp-line)] bg-white p-4 md:gap-4 md:p-5">
                    <span className="rp-tile-icon shrink-0">
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                    <div>
                      <h3 className="text-[15px] font-bold md:text-[17px]">{title}</h3>
                      <p className="mt-1 text-[15px] leading-7 text-[var(--rp-ink-700)]">{text}</p>
                    </div>
                  </li>
                ))}
                <li>
                  <Link
                    href="/how-we-compare"
                    className="inline-flex items-center gap-1 font-semibold underline underline-offset-4"
                  >
                    اقرأ كيف نقارن
                    <ChevronLeft className="h-4 w-4" aria-hidden />
                  </Link>
                </li>
              </ul>
            </div>
          </motion.section>
        </div> : (
          <div className="py-12">
            <NoticeBox tone="error">
              <div className="space-y-3">
                <p>بيانات البطاقات والعروض غير متاحة مؤقتاً، ولا يعني ذلك أنها حُذفت. يمكنك تصفح أقسام الموقع أو المحاولة مجدداً.</p>
                <button type="button" className="btn-outline" onClick={() => void refetch()}>
                  إعادة المحاولة
                </button>
              </div>
            </NoticeBox>
            <section className="mt-10">
              <SectionHeading title="تعلم قبل ما تختار" href="/learn" linkLabel="كل المقالات" />
              <div className="mt-5 grid gap-4 md:grid-cols-3">
                {ARTICLES.slice(0, 3).map((article) => (
                  <ArticleCard
                    key={article.slug}
                    category={article.category}
                    title={article.title}
                    summary={article.summary}
                    minutes={article.minutes}
                    href={`/learn/${article.slug}`}
                  />
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

function HeroCardArt({
  card,
  index,
  count,
  reduceMotion,
  mobile,
}: {
  card: CreditCard;
  index: number;
  count: number;
  reduceMotion: boolean;
  mobile: boolean;
}) {
  const x = useSpring(useMotionValue(0), { stiffness: 160, damping: 22 });
  const y = useSpring(useMotionValue(0), { stiffness: 160, damping: 22 });
  // Glare spot follows the pointer across the front card only.
  const glareX = useSpring(useMotionValue(50), { stiffness: 160, damping: 22 });
  const glareY = useSpring(useMotionValue(50), { stiffness: 160, damping: 22 });
  const glareOpacity = useSpring(useMotionValue(0), { stiffness: 120, damping: 20 });
  const glare = useMotionTemplate`radial-gradient(260px circle at ${glareX}% ${glareY}%, rgba(255, 255, 255, .30), transparent 62%)`;
  const validImage = !!getCardImage(card.nameAr, card.imageUrl);
  const front = index === count - 1;
  const tilts = !mobile && validImage && !reduceMotion;
  // Phone: a single card sits centred; two cards fan inside a 344×182 box so the
  // art stays within the first screen. Only the front card floats on phones;
  // on desktop both float, the back card on a later beat.
  const phoneFan = mobile && count > 1;
  const floats = validImage && !reduceMotion && (!mobile || !phoneFan || front);

  return (
    <motion.div
      className={
        mobile
          ? phoneFan
            ? "rp-card-art absolute w-[204px]"
            : "rp-card-art relative z-[1] mx-auto w-full max-w-[250px]"
          : `rp-card-art absolute ${count === 1 ? "w-[420px]" : "w-[350px]"}`
      }
      style={
        mobile
          ? phoneFan
            ? {
                top: index ? 34 : 6,
                insetInlineStart: index ? 124 : 6,
                rotate: index ? -6 : 5,
                zIndex: index ? 2 : 1,
              }
            : undefined
          : {
              top: index ? 112 : count === 1 ? 56 : 10,
              insetInlineStart: index ? 112 : count === 1 ? 30 : 0,
              rotate: count === 1 ? -2 : index ? -6 : 4,
              zIndex: index ? 2 : 1,
            }
      }
      initial={reduceMotion || mobile ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={fadeUpTransition}
      whileHover={tilts ? { scale: 1.02 } : undefined}
      onMouseMove={
        tilts
          ? (event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              const dx = (event.clientX - rect.left) / rect.width - 0.5;
              const dy = (event.clientY - rect.top) / rect.height - 0.5;
              x.set(dy * -9);
              y.set(dx * 11);
              if (front) {
                glareX.set((dx + 0.5) * 100);
                glareY.set((dy + 0.5) * 100);
                glareOpacity.set(1);
              }
            }
          : undefined
      }
      onMouseLeave={
        tilts
          ? () => {
              x.set(0);
              y.set(0);
              glareOpacity.set(0);
            }
          : undefined
      }
    >
      <motion.div
        className="w-full"
        animate={floats ? { y: [0, mobile ? -5 : -7, 0] } : undefined}
        transition={
          floats
            ? { duration: mobile ? 4.5 : 6, repeat: Infinity, ease: "easeInOut", delay: !mobile && !front ? 1.6 : 0 }
            : undefined
        }
      >
        <motion.div
          className="relative w-full"
          style={tilts ? { rotateX: x, rotateY: y, transformPerspective: 900 } : undefined}
        >
          <CardRender
            size="lg"
            color={card.cardArtColor}
            bankName={card.bank.nameAr}
            cardName={card.nameAr}
            imageUrl={card.imageUrl}
            network={card.network}
            tier={card.tier}
          />
          {tilts && front && (
            <motion.span
              className="rp-hero-glare"
              aria-hidden
              style={{ backgroundImage: glare, opacity: glareOpacity }}
            />
          )}
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

export function Current(){return <div dir="rtl" className="rp-public"><SiteHeader/><Home/><SiteFooter/><MobileBottomNav/></div>;}
