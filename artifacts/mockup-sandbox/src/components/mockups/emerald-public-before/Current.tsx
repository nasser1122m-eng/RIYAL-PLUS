import { useMemo, type ReactNode } from "react";
import {
  useGetHome,
  useListCards,
  useListMyCards,
  useListMyOffers,
  getListMyCardsQueryKey,
  getListMyOffersQueryKey,
} from "./api";
import type { Offer } from "./api-types";
import { useAuth, Link, useLocation } from "./runtime";
import {
  BadgePercent,
  Calculator,
  ChevronLeft,
  Plane,
  Search,
  Tag,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  ArticleCard,
  BrandMark,
  CardRender,
  NoticeBox,
  SectionHeading,
} from "./primitives";
import { ProductRow } from "./product-row";
import { OfferRow } from "./offer-row";
import { PlatformRow } from "./platform-row";
import { ARTICLES } from "./articles";
import { getCardImage } from "./card-assets";
import { SiteFooter, SiteHeader, MobileBottomNav } from "./shell";
import "./_group.css";

const CATEGORY_TILES = [
  {
    icon: Wallet,
    title: "بطاقة كاش باك",
    text: "أعلى نسب استرداد على المطاعم والبقالة",
    href: "/cards?category=cashback",
  },
  {
    icon: Plane,
    title: "بطاقة سفر",
    text: "صالات مطارات وتأمين سفر ورسوم عملات أقل",
    href: "/cards?category=travel",
  },
  {
    icon: BadgePercent,
    title: "بطاقة بدون رسوم",
    text: "مكافآت بلا رسوم سنوية",
    href: "/cards?category=no_fee",
  },
  {
    icon: Tag,
    title: "عروض الشركات",
    text: "خصومات مرتبطة ببطاقتك من المتاجر والمطاعم",
    href: "/offers",
  },
  {
    icon: TrendingUp,
    title: "منصات الاستثمار",
    text: "الرسوم والسيولة والترخيص في جدول واحد",
    href: "/investments",
  },
  {
    icon: Calculator,
    title: "أفضل بطاقة لك",
    text: "أدخل إنفاقك واحصل على ترتيب بصافي القيمة",
    href: "/best-card",
  },
];

const QUICK_LINKS: [string, string][] = [
  ["أفضل بطاقات الكاش باك", "/cards?category=cashback"],
  ["بطاقات السفر", "/cards?category=travel"],
  ["عروض المطاعم", "/offers?category=dining"],
  ["منصات الاستثمار المرخصة", "/investments"],
  ["الحاسبات", "/calculators"],
];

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

export default function Home() {
  const [, setLocation] = useLocation();
  const { data: home, isLoading, error } = useGetHome();
  const { isSignedIn } = useAuth();
  const { data: owned } = useListMyCards({
    query: { enabled: !!isSignedIn, queryKey: getListMyCardsQueryKey() },
  });
  const { data: myOffers } = useListMyOffers({
    query: { enabled: !!isSignedIn, queryKey: getListMyOffersQueryKey() },
  });
  const { data: noFeeCards } = useListCards({
    category: "no_fee",
    sort: "best",
    limit: 1,
  });
  const { data: heroPool } = useListCards({ sort: "best", limit: 20 });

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

  if (isLoading) {
    return (
      <div className="rp-container space-y-6 py-16">
        <div className="h-64 animate-pulse bg-[var(--rp-surface-2)]" />
        <div className="h-40 animate-pulse bg-[var(--rp-surface-2)]" />
      </div>
    );
  }
  if (error || !home) {
    return (
      <div className="rp-container py-16">
        <NoticeBox tone="error">
          تعذر تحميل بيانات الصفحة الرئيسية. حاول مرة أخرى.
        </NoticeBox>
      </div>
    );
  }

  const picks = [
    { card: home.topCashbackCard, reason: "الأفضل للكاش باك" },
    { card: home.bestTravelCard, reason: "الأفضل للسفر" },
    ...(noFeeCards?.[0] &&
    noFeeCards[0].id !== home.topCashbackCard.id &&
    noFeeCards[0].id !== home.bestTravelCard.id
      ? [{ card: noFeeCards[0], reason: "الأفضل بدون رسوم سنوية" }]
      : []),
  ];
  const hasDemo = [
    home.topCashbackCard,
    home.bestTravelCard,
    home.bestOffer,
    home.featuredPlatform,
  ].some((x) => x.verificationStatus !== "verified");
  // Hero artwork: prefer the editorial picks, but only fan cards whose official
  // image exists; fill from the best-ranked cards that have artwork.
  const heroCandidates = [
    home.topCashbackCard,
    home.bestTravelCard,
    ...(heroPool ?? []),
  ];
  const heroCards = heroCandidates
    .filter(
      (c, i, arr) =>
        !!getCardImage(c.nameAr) && arr.findIndex((x) => x.id === c.id) === i,
    )
    .slice(0, 2);
  const { stats } = home;

  return (
    <>
      <section className="bg-[var(--rp-green-800)] pb-16 pt-12 text-white md:pb-20 md:pt-16">
        <div className="rp-container grid items-center gap-10 md:grid-cols-[minmax(0,1fr)_400px]">
          <div>
            <h1 className="text-[36px] font-bold leading-[1.15] md:text-[48px]">
              اختيارك المالي صار أسهل
            </h1>
            <p className="mt-4 max-w-xl text-[17px] leading-8 text-white/90 md:text-[19px]">
              قارن البطاقات الائتمانية، منصات الاستثمار، والعروض في مكان واحد.
            </p>
            <form
              role="search"
              className="relative mt-7 max-w-2xl"
              onSubmit={(e) => {
                e.preventDefault();
                const q =
                  (new FormData(e.currentTarget).get("q") as string) || "";
                setLocation(`/search?q=${encodeURIComponent(q.trim())}`);
              }}
            >
              <Search
                className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--rp-ink-500)]"
                aria-hidden
              />
              <input
                name="q"
                type="search"
                autoComplete="off"
                aria-label="ابحث في ريال بلس"
                data-testid="input-home-search"
                className="h-14 w-full rounded-[4px] border-0 bg-white pe-24 ps-12 text-[17px] text-[var(--rp-ink-900)] placeholder:text-[var(--rp-ink-500)]"
                placeholder="ابحث عن بطاقة، بنك، شركة، منصة أو عرض"
              />
              <button
                type="submit"
                data-testid="button-home-search"
                className="btn-primary absolute end-1.5 top-1/2 -translate-y-1/2"
              >
                بحث
              </button>
            </form>
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[15px]">
              {QUICK_LINKS.map(([label, href]) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="inline-flex items-center gap-0.5 text-white underline-offset-4 hover:underline"
                  >
                    {label}
                    <ChevronLeft className="h-4 w-4" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative hidden h-[240px] md:block" aria-hidden>
            {heroCards.map((c, i) => (
              <div
                key={c.id}
                className="absolute"
                style={{
                  top: i ? 70 : 10,
                  insetInlineStart: i ? 120 : 0,
                  transform: `rotate(${i ? -6 : 4}deg)`,
                  zIndex: i ? 2 : 1,
                }}
              >
                <CardRender
                  size="lg"
                  color={c.cardArtColor}
                  bankName={c.bank.nameAr}
                  cardName={c.nameAr}
                  network={c.network}
                  tier={c.tier}
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="rp-container">
        <section
          aria-labelledby="what-are-you-looking-for"
          className="-mt-8 border border-[var(--rp-line)] bg-white p-5 shadow-[0_2px_8px_rgba(0,0,0,0.06)] md:p-6"
        >
          <h2 id="what-are-you-looking-for" className="text-[20px] font-bold">
            وش تدور عليه؟
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CATEGORY_TILES.map(({ icon: Icon, title, text, href }) => (
              <Link
                key={href}
                href={href}
                data-testid={`link-tile-${href.replace(/[^a-z_]/g, "")}`}
                className="group flex items-start gap-3 border border-[var(--rp-line)] p-4 text-[var(--rp-ink-900)] no-underline hover:border-[var(--rp-green-700)]"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--rp-green-50)] text-[var(--rp-green-700)]">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[17px] font-bold group-hover:text-[var(--rp-green-700)]">
                    {title}
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-5 text-[var(--rp-ink-500)]">
                    {text}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        {hasDemo && (
          <div className="mt-6">
            <NoticeBox>
              هذه نسخة تجريبية من ريال بلس — البيانات المعروضة توضيحية لأغراض
              المراجعة، ولم يتم التحقق منها من المصدر بعد.
            </NoticeBox>
          </div>
        )}

        <div className="space-y-16 py-12">
          {isSignedIn && owned?.length ? (
            <section>
              <SectionHeading
                title="عروض بطاقاتك"
                description="عروض تقدر تستخدمها الآن بالبطاقات المسجلة في حسابك."
                href="/account/offers"
                linkLabel="كل عروض بطاقاتك"
              />
              <div className="mt-5 grid gap-4 md:grid-cols-3">
                {myOffers?.length ? (
                  myOffers
                    .slice(0, 3)
                    .map((o) => (
                      <OfferRow key={o.id} offer={o} variant="compact" />
                    ))
                ) : (
                  <div className="md:col-span-3">
                    <NoticeBox>لا توجد عروض مطابقة لبطاقاتك الآن.</NoticeBox>
                  </div>
                )}
              </div>
            </section>
          ) : null}

          <section>
            <SectionHeading
              title="أفضل الاختيارات هذا الأسبوع"
              description="اختيارات محرري ريال بلس بناءً على الرسوم والمكافآت المنشورة."
              href="/cards"
              linkLabel="كل البطاقات"
            />
            <div className="mt-5 grid gap-5">
              {picks.map(({ card, reason }) => (
                <ProductRow
                  key={card.id}
                  card={card}
                  variant="compact"
                  pickReason={reason}
                />
              ))}
            </div>
          </section>

          <section>
            <SectionHeading
              title="أقوى العروض الآن"
              description="خصومات الشركات المرتبطة بالبطاقات، مرتبة حسب القيمة وقرب الانتهاء."
              href="/offers"
              linkLabel="كل العروض"
            />
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {offers.map((o) => (
                <OfferRow key={o.id} offer={o} variant="compact" />
              ))}
            </div>
          </section>

          {home.topCompanies.length > 0 && (
            <section>
              <SectionHeading
                title="دليل الشركات"
                description="لكل شركة صفحة تجمع كل عروضها حسب البطاقة والبنك."
                href="/companies"
                linkLabel="كل الشركات"
              />
              <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {home.topCompanies.slice(0, 6).map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/companies/${c.slug}`}
                      data-testid={`link-company-${c.slug}`}
                      className="flex h-full flex-col items-center gap-2 border border-[var(--rp-line)] p-4 text-center text-[var(--rp-ink-900)] no-underline hover:border-[var(--rp-green-700)]"
                    >
                      <BrandMark
                        name={c.nameAr}
                        color={c.brandColor}
                        size={48}
                      />
                      <span className="text-[15px] font-bold">{c.nameAr}</span>
                      <span className="text-[13px] text-[var(--rp-ink-500)]">
                        {c.offersCount} {c.offersCount === 1 ? "عرض" : "عروض"}
                        {c.maxDiscountPercent
                          ? ` · حتى ${c.maxDiscountPercent}%`
                          : ""}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="grid gap-8 border border-[var(--rp-line)] bg-[var(--rp-surface-2)] p-6 md:grid-cols-[minmax(0,1fr)_320px] md:p-8">
            <div>
              <p className="text-[13px] font-semibold text-[var(--rp-green-700)]">
                حاسبة أفضل بطاقة لك
              </p>
              <h2 className="mt-1 text-[26px] font-bold leading-tight">
                احسب قبل ما تقرر
              </h2>
              <p className="mt-3 max-w-lg text-[17px] leading-8 text-[var(--rp-ink-700)]">
                أدخل راتبك وإنفاقك الشهري على المطاعم والبقالة والسفر، ونرتّب لك
                البطاقات حسب صافي القيمة السنوية بعد خصم الرسوم — لا حسب النسبة
                المعلنة.
              </p>
              <Link
                href="/best-card"
                data-testid="link-best-card"
                className="btn-primary mt-5 inline-flex no-underline"
              >
                جرّب الحاسبة
              </Link>
            </div>
            <dl className="grid grid-cols-2 gap-px border border-[var(--rp-line)] bg-[var(--rp-line)]">
              {[
                ["بطاقة", stats.cardsCount],
                ["بنك", stats.banksCount],
                ["عرض", stats.offersCount],
                ["منصة استثمار", stats.platformsCount],
              ].map(([label, n]) => (
                <div key={String(label)} className="bg-white p-4">
                  <dd className="text-[26px] font-bold leading-none tabular-nums">
                    {n}
                  </dd>
                  <dt className="mt-1 text-[13px] text-[var(--rp-ink-500)]">
                    {label}
                  </dt>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <SectionHeading
              title="منصات الاستثمار"
              description="نعرض فقط ما تنشره المنصات رسمياً؛ كل رقم غير منشور يظهر «غير معلن»."
              href="/investments"
              linkLabel="كل المنصات"
            />
            <div className="mt-5">
              <PlatformRow
                platform={home.featuredPlatform}
                variant="compact"
                pickReason="منصة مميزة هذا الأسبوع"
              />
            </div>
            <div className="mt-4">
              <NoticeBox>
                لا تُعد المعلومات المعروضة نصيحة استثمارية. الاستثمار ينطوي على
                مخاطر، وراجع المصدر الرسمي قبل اتخاذ قرارك.
              </NoticeBox>
            </div>
          </section>

          <section>
            <SectionHeading
              title="تعلم قبل ما تختار"
              description="مقالات قصيرة بلغة واضحة عن البطاقات والعروض والاستثمار."
              href="/learn"
              linkLabel="كل المقالات"
            />
            <div className="mt-5 grid gap-4 md:grid-cols-3">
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
          </section>

          <section className="grid gap-6 border-t border-[var(--rp-line)] pt-10 md:grid-cols-3">
            {[
              {
                title: "نقارن الأرقام المنشورة فقط",
                text: "كل رقم في ريال بلس له مصدر وتاريخ تحقق. ما لم يُنشر رسمياً يظهر «غير معلن» — لا نقدّره ولا نخترعه.",
              },
              {
                title: "الترتيب لا يُشترى",
                text: "قد نحصل على عمولة عند التقديم عبر بعض الروابط، لكنها لا تؤثر في ترتيب البطاقات ولا في تقييمها.",
              },
              {
                title: "لا نقدّم نصيحة شخصية",
                text: "نساعدك على المقارنة بأرقامك أنت — راتبك وإنفاقك الفعلي — والقرار النهائي لك. لا نقدّم توصية ائتمانية أو استثمارية شخصية.",
              },
            ].map((b) => (
              <div key={b.title}>
                <h2 className="text-[17px] font-bold">{b.title}</h2>
                <p className="mt-2 text-[15px] leading-7 text-[var(--rp-ink-700)]">
                  {b.text}
                </p>
              </div>
            ))}
            <div className="md:col-span-3">
              <Link
                href="/how-we-compare"
                className="inline-flex items-center gap-1 font-semibold"
              >
                اقرأ كيف نقارن
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div dir="rtl" className="min-h-[100dvh] flex flex-col bg-background">
      <SiteHeader />
      <main className="flex flex-1 flex-col pb-16 md:pb-0">{children}</main>
      <SiteFooter />
      <MobileBottomNav />
    </div>
  );
}

export function Current() {
  return (
    <div className="min-h-screen" dir="rtl">
      <Shell>
        <Home />
      </Shell>
    </div>
  );
}
