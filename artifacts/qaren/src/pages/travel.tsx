import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@clerk/react";
import {
  getListCompaniesQueryKey,
  getListMyOffersQueryKey,
  getListOffersQueryKey,
  useListCards,
  useListCompanies,
  useListMyOffers,
  useListOffers,
  useRecommendCards,
} from "@workspace/api-client-react";
import { Calculator, ChevronLeft, CreditCard, Luggage, Plane, Tag } from "lucide-react";
import { ComparisonHead, ComparisonTable, IconStrip } from "@/components/rp/listing";
import { PageBand } from "@/components/rp/shell";
import { ToolLayout } from "@/components/rp/template";
import { ToolGuide } from "@/components/rp/tool-guide";
import "@/components/rp/tools.css";
import { Link } from "wouter";
import { ToolSlider as Slider } from "@/components/rp/tool-slider";
import { Switch } from "@/components/ui/switch";
import { BoardingPass, MilesGroup, RunnerUpTile } from "@/components/rp/boarding-pass";
import { CompareBar } from "@/components/rp/compare-bar";
import { OfferRow } from "@/components/rp/offer-row";
import { ArticleCard, BrandMark, CardRender, NoticeBox, SectionHeading, StatusChip, TrustLine } from "@/components/rp/primitives";
import { ProductRow } from "@/components/rp/product-row";
import { useCompare } from "@/hooks/use-compare";
import { useCardEligibility, useEligibilityRequest } from "@/hooks/use-card-eligibility";
import { QualifyBar, QualifyMark } from "@/components/rp/qualify";
import { HiddenCards } from "@/components/rp/hidden-cards";
import { trackEvent } from "@/lib/analytics";
import { ARTICLES } from "@/lib/articles";
import { formatDate, formatPercent, formatSAR } from "@/lib/format";
import {
  DEFAULT_TRIP,
  latestUpdate,
  loungeCards,
  rankByFxCost,
  splitVerdict,
  travelOffers,
  travelPartners,
  tripToProfile,
  type Trip,
} from "@/lib/travel";
import { BandArt } from "@/components/rp/band-art";
import { usePageMeta } from "@/lib/page-meta";
import { OFFERS_ENABLED, SALARY_QUESTIONS, isClosed } from "@/lib/features";

const GUIDE_SLUGS = ["travel-card-guide", "points-vs-cashback"];

export default function TravelPage() {
  usePageMeta({ title: "أفضل بطاقة ائتمانية للسفر", description: "صف رحلتك، ونحسب لك رسوم العملات، وصالات المطارات، والتأمين، وصافي القيمة السنوية لكل بطاقة بنمط سفرك." });
  const { isSignedIn } = useAuth();
  const [trip, setTrip] = useState<Trip>(DEFAULT_TRIP);
  const [myCardsOnly, setMyCardsOnly] = useState(false);
  const { cardIds, toggleCard, clearCards } = useCompare();

  const recommend = useRecommendCards();
  const mutate = recommend.mutate;
  const timer = useRef<number | undefined>(undefined);
  const trackedResult = useRef<unknown>(undefined);
  const qualify = useEligibilityRequest();
  // «أتأهل لها»: the ranking request carries the situation; the catalogue sections below use the same check.
  const eligibility = useCardEligibility();
  const profile = useMemo(() => ({ ...tripToProfile(trip), eligibility: qualify.filter }), [trip, qualify.filter]);

  useEffect(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => mutate({ data: profile }), 350);
    return () => window.clearTimeout(timer.current);
  }, [profile, mutate]);
  const calculateNow = () => {
    window.clearTimeout(timer.current);
    trackEvent("calculator_submitted", { calculator: "travel" });
    mutate({ data: profile });
    document.getElementById("travel-result")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  useEffect(() => {
    if (!recommend.data || trackedResult.current === recommend.data) return;
    trackedResult.current = recommend.data;
    trackEvent("calculator_completed", { calculator: "travel", result_count: recommend.data.results.length });
  }, [recommend.data]);

  const verdict = useMemo(
    () => (recommend.data ? splitVerdict(recommend.data.results, trip.usesLounges) : null),
    [recommend.data, trip.usesLounges],
  );

  const cards = useListCards({ sort: "best", limit: 250 });
  const offerParams = { status: "active", sort: "highest_discount", limit: 100 } as const;
  const offers = useListOffers(offerParams, { query: { enabled: OFFERS_ENABLED, queryKey: getListOffersQueryKey(offerParams) } });
  const companies = useListCompanies({ limit: 100 }, { query: { enabled: OFFERS_ENABLED, queryKey: getListCompaniesQueryKey({ limit: 100 }) } });
  const myOffers = useListMyOffers({ query: { enabled: OFFERS_ENABLED && Boolean(isSignedIn), queryKey: getListMyOffersQueryKey() } });

  const { hides } = eligibility;
  const gettable = useMemo(() => (cards.data ?? []).filter((card) => !hides(card.id)), [cards.data, hides]);
  const fx = useMemo(() => rankByFxCost(gettable, trip), [gettable, trip]);
  const lounges = useMemo(() => loungeCards(gettable), [gettable]);
  const milesCards = useMemo(() => gettable.filter((card) => Boolean(card.milesProgram)), [gettable]);
  const myOfferIds = useMemo(() => new Set((myOffers.data ?? []).map((offer) => offer.id)), [myOffers.data]);
  const shownOffers = useMemo(
    () => travelOffers(offers.data ?? [], isSignedIn && myCardsOnly ? myOfferIds : undefined),
    [offers.data, isSignedIn, myCardsOnly, myOfferIds],
  );
  const partners = useMemo(() => travelPartners(companies.data ?? []), [companies.data]);
  const updatedAt = latestUpdate([
    ...(verdict?.best ? [verdict.best.card] : []),
    ...(verdict?.runnersUp.map((r) => r.card) ?? []),
    ...fx.ranked.slice(0, 3).map((r) => r.card),
    ...lounges.slice(0, 3),
  ]);
  const guides = GUIDE_SLUGS.map((slug) => ARTICLES.find((a) => a.slug === slug)).filter((a) => a !== undefined);

  const update = <K extends keyof Trip>(key: K, value: Trip[K]) => setTrip((current) => ({ ...current, [key]: value }));

  return (
    <div className="rp-tool rp-travel">
      <IconStrip
        active="/travel"
        label="السفر"
        items={[
          { label: "جاهز للسفر", href: "/travel", icon: Luggage },
          { label: "بطاقات السفر", href: "/cards?category=travel", icon: Plane },
          { label: "كل البطاقات", href: "/cards", icon: CreditCard },
          { label: "عروض السفر", href: "/offers?category=travel", icon: Tag },
          { label: "حاسبة الأميال", href: "/calculators#miles", icon: Calculator },
        ].filter((item) => !isClosed(item.href))}
      />
      <PageBand art={<BandArt illus="travel" />} title="أي بطاقة تأخذها معك في رحلتك؟" dek="صف رحلتك، ونحسب لك رسوم العملات، وصالات المطارات، والتأمين، وصافي القيمة السنوية لكل بطاقة بنمط سفرك." crumbs={[{ label: "البطاقات", href: "/cards" }, { label: "جاهز للسفر" }]} updated={cards.data ? formatDate(latestUpdate(cards.data)) : null} />
      <div className="rp-container">
        <ToolLayout inputsTitle="رحلتك" resultTitle="بطاقتك لهذه الرحلة" resultId="travel-result" inputs={
          <form
            className="rp-trip-form"
            onSubmit={(event) => {
              event.preventDefault();
              calculateNow();
            }}
            aria-label="رحلتك"
          >
            <div className="mt-4">
              <SliderField
                label="إنفاقك خارج المملكة في الرحلة"
                testId="input-trip-abroad"
                value={trip.abroadSpend}
                max={40000}
                step={500}
                onChange={(value) => update("abroadSpend", value)}
              />
              <SliderField
                label="عدد رحلاتك في السنة"
                testId="input-trip-count"
                value={trip.tripsPerYear}
                min={1}
                max={12}
                step={1}
                format={(value) => (value === 1 ? "رحلة واحدة" : value === 2 ? "رحلتان" : `${value} رحلات`)}
                onChange={(value) => update("tripsPerYear", value)}
              />
              <details className="rp-expander mb-4">
                <summary data-testid="button-trip-details">{SALARY_QUESTIONS ? "تفصيل: الطيران والفنادق، الراتب، الصالات والأميال" : "تفصيل: الطيران والفنادق، الصالات والأميال"}</summary>
                <div className="pt-4">
                  <SliderField
                    label="ميزانية الطيران والفنادق في السنة"
                    testId="input-trip-flights"
                    value={trip.flightsHotelsPerYear}
                    max={60000}
                    step={1000}
                    onChange={(value) => update("flightsHotelsPerYear", value)}
                  />
                  {SALARY_QUESTIONS && <SliderField
                    label="الراتب الشهري"
                    testId="input-trip-salary"
                    value={trip.monthlySalary}
                    max={100000}
                    step={1000}
                    onChange={(value) => update("monthlySalary", value)}
                  />}
                  <label className="mb-3 flex items-center justify-between gap-3 text-[15px] font-semibold">
                    أستخدم صالات المطارات
                    <Switch data-testid="switch-trip-lounges" checked={trip.usesLounges} onCheckedChange={(v) => update("usesLounges", v)} />
                  </label>
                  <label className="mb-1 flex items-center justify-between gap-3 text-[15px] font-semibold">
                    أجمع أميال طيران
                    <Switch data-testid="switch-trip-miles" checked={trip.collectsMiles} onCheckedChange={(v) => update("collectsMiles", v)} />
                  </label>
                </div>
              </details>
              <p className="border-t border-[var(--rp-line)] pt-3 text-[13px] text-[var(--rp-ink-500)]">
                إنفاق سفر تقريبي في السنة: {formatSAR(trip.abroadSpend * trip.tripsPerYear + trip.flightsHotelsPerYear)}
              </p>
              <button type="submit" data-testid="button-travel-calculate" className="btn-primary mt-4 w-full" disabled={recommend.isPending}>
                {recommend.isPending ? "جاري الحساب…" : "اعرف بطاقة سفرك"}
              </button>
            </div>
          </form>
        } result={<>
          <p className="rp-dek">{recommend.data?.profileSummaryAr || "تظهر النتيجة تلقائياً بعد وصف رحلتك."}</p>
          <div className="mt-4">
            <QualifyBar
              scope="الترتيب"
              hiddenCount={recommend.data?.hiddenCount ?? null}
              pending={recommend.isPending}
              showHidden={qualify.showHidden}
              onShowHiddenChange={qualify.setShowHidden}
            />
          </div>
          {recommend.isError && (
            <div className="mt-5">
              <NoticeBox tone="error">تعذر حساب توصية الرحلة. عدّل أحد المدخلات أو حاول مرة أخرى.<button type="button" className="btn-outline mt-3" onClick={calculateNow}>إعادة المحاولة</button></NoticeBox>
            </div>
          )}
          {!recommend.data && recommend.isPending && (
            <div className="mt-5 h-80 animate-pulse rounded-[var(--rp-radius-card,24px)] bg-[var(--rp-surface-2)]" aria-busy="true" />
          )}
          {verdict && !verdict.best && (
            <div className="mt-5" data-testid="notice-travel-empty">
              <NoticeBox>لا توجد بطاقات يمكن ترتيبها وفق هذه الرحلة حالياً. جرّب تعديل الأرقام، وتحقق من الرسوم المنشورة لدى البنك.</NoticeBox>
            </div>
          )}
          {verdict && (
            <div className={`mt-5 space-y-6 ${recommend.isPending ? "opacity-60" : ""}`}>
              {(verdict.loungePreferred || verdict.loungeUnavailable) && (
                <NoticeBox>
                  {verdict.loungePreferred
                    ? "رتّبنا البطاقات حسب صافي القيمة، ثم قدّمنا أول بطاقة توفر صالات مطارات لأنك تستخدمها."
                    : "لا توجد بطاقة توفر صالات مطارات ضمن البطاقات التي أمكن ترتيبها لهذه الرحلة."}
                </NoticeBox>
              )}
              {trip.collectsMiles && <MilesGroup cards={milesCards} />}
              <BoardingPass verdict={verdict} trip={trip} cardIds={cardIds} onCompareToggle={toggleCard} />
              {verdict.runnersUp.length > 0 && (
                <div className="grid gap-4 md:grid-cols-2">
                  {verdict.runnersUp.map((result) => (
                    <RunnerUpTile key={result.card.id} result={result} trip={trip} cardIds={cardIds} onCompareToggle={toggleCard} />
                  ))}
                </div>
              )}
              {!trip.collectsMiles && <MilesGroup cards={milesCards} />}
              {qualify.showHidden && recommend.data && (
                <HiddenCards items={recommend.data.hiddenResults} cardIds={cardIds} onCompareToggle={toggleCard} />
              )}
              <p className="text-[13px] leading-6 text-[var(--rp-ink-500)]">
                رسوم العملات لكل رحلة تقدير بسيط: إنفاقك بالخارج × نسبة الرسوم المعلنة، دون فروق أسعار الصرف. {recommend.data?.disclaimerAr}
              </p>
            </div>
          )}
        </>} />
        <ToolGuide kind="travel" />
      </div>
      <div className="rp-container space-y-14 py-10 md:space-y-24 md:py-16">
        <section>
          <SectionHeading
            title="رسوم العملات الأجنبية"
            description={`ترتيب البطاقات حسب ما تدفعه فعلاً على ${formatSAR(trip.abroadSpend)} خارج المملكة في الرحلة الواحدة.`}
            href="/cards?category=travel"
            linkLabel="كل بطاقات السفر"
          />
          {cards.isLoading && <div className="mt-5 h-64 animate-pulse rounded-[var(--rp-radius-card,24px)] bg-[var(--rp-surface-2)]" aria-busy="true" />}
          {cards.isError && (
            <div className="mt-5">
              <NoticeBox tone="error">تعذر تحميل البطاقات. حاول مرة أخرى.</NoticeBox>
            </div>
          )}
          {cards.data && (
            <>
              <ol className="rp-fx-list mt-5 divide-y divide-[var(--rp-line)] rounded-[var(--rp-radius-card,24px)] border border-[var(--rp-line)] bg-white">
                {fx.ranked.slice(0, 3).map(({ card, perTrip, perYear }, index) => (
                  <li key={card.id} data-testid={`fx-row-${card.id}`} className="grid grid-cols-[28px_88px_minmax(0,1fr)] items-center gap-4 p-4 md:grid-cols-[28px_104px_minmax(0,1fr)_auto] md:p-5">
                    <span className="text-[20px] font-bold tabular-nums text-[var(--rp-ink-500)]">{index + 1}</span>
                    <CardRender color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} size="sm" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/cards/${card.slug}`} className="text-[18px] font-bold text-[var(--rp-ink-900)] no-underline hover:text-[var(--rp-green-700)]">
                          {card.nameAr}
                        </Link>
                        {perTrip === 0 && <StatusChip tone="green">بدون رسوم عملات</StatusChip>}
                      </div>
                      <p className="text-[14px] text-[var(--rp-ink-500)]">{card.bank.nameAr}</p>
                      <QualifyMark q={eligibility.active ? eligibility.byId.get(card.id) : undefined} />
                      <dl className="mt-2 grid grid-cols-3 gap-3 text-[14px]">
                        <div>
                          <dt className="text-[var(--rp-ink-500)]">الرسوم</dt>
                          <dd className="font-bold tabular-nums">{formatPercent(card.foreignTxFee)}</dd>
                        </div>
                        <div>
                          <dt className="text-[var(--rp-ink-500)]">لكل رحلة</dt>
                          <dd className="font-bold tabular-nums">{perTrip === 0 ? "0 ريال" : formatSAR(perTrip)}</dd>
                        </div>
                        <div>
                          <dt className="text-[var(--rp-ink-500)]">في السنة</dt>
                          <dd className="font-bold tabular-nums">{perYear === 0 ? "0 ريال" : formatSAR(perYear)}</dd>
                        </div>
                      </dl>
                    </div>
                    <Link href={`/cards/${card.slug}`} className="col-span-3 btn-outline btn-sm w-full justify-center no-underline md:col-span-1 md:w-auto">
                      التفاصيل
                    </Link>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-[13px] text-[var(--rp-ink-500)]">
                {fx.ranked.length} بطاقة أعلنت رسوم العملات ودخلت الترتيب.
                {fx.unknown.length > 0 && ` ${fx.unknown.length} بطاقة رسومها «غير متوفر» ولم تدخل الترتيب: ${fx.unknown.map((c) => c.nameAr).join("، ")}.`}
              </p>
            </>
          )}
        </section>

        <section>
          <SectionHeading
            title="صالات المطارات"
            description="البطاقات التي تدخلك الصالات، بعدد الزيارات والرسوم السنوية والحد الأدنى للراتب."
            href="/cards?category=travel"
            linkLabel="كل بطاقات السفر"
          />
          {cards.data && lounges.length === 0 && (
            <div className="mt-5">
              <NoticeBox>لا توجد بطاقة توفر صالات مطارات في الكتالوج حالياً.</NoticeBox>
            </div>
          )}
          {lounges.length > 0 && (
            <div className="mt-5">
              <ComparisonTable
                testId="table-lounge-cards"
                head={<ComparisonHead columns={["البطاقة", "مناسبة لـ", "الرسوم السنوية", "المكافآت", "الحد الأدنى للراتب", "الإجراء"]} />}
              >
                {lounges.slice(0, 3).map((card) => (
                  <ProductRow key={card.id} card={card} variant="compact" layout="table" qualification={eligibility.active ? eligibility.byId.get(card.id) : undefined} isCompared={cardIds.includes(card.id)} onCompareToggle={toggleCard} />
                ))}
              </ComparisonTable>
            </div>
          )}
        </section>

        {/* Travel offers and partners belong to the offers section; they go when it is switched off. */}
        {OFFERS_ENABLED && (
        <section>
          <SectionHeading
            title="عروض السفر الآن"
            description="عروض الطيران والفنادق والسفر السارية على البطاقات الائتمانية."
            href="/offers?category=travel"
            linkLabel="كل عروض السفر"
          />
          {isSignedIn && (
            <label className="mt-4 inline-flex items-center gap-3 text-[15px] font-semibold">
              <Switch data-testid="switch-my-cards-only" checked={myCardsOnly} onCheckedChange={setMyCardsOnly} />
              على بطاقاتي فقط
            </label>
          )}
          {offers.isError && (
            <div className="mt-5">
              <NoticeBox tone="error">تعذر تحميل العروض. حاول مرة أخرى.</NoticeBox>
            </div>
          )}
          {offers.data && shownOffers.length === 0 && (
            <div className="mt-5" data-testid="notice-travel-offers-empty">
              <NoticeBox>
                {isSignedIn && myCardsOnly
                  ? "لا توجد عروض سفر سارية على بطاقاتك حالياً. أضف بطاقاتك من «بطاقاتي» أو أوقف التصفية لرؤية كل العروض."
                  : "لا توجد عروض سفر سارية حالياً."}
              </NoticeBox>
            </div>
          )}
          {shownOffers.length > 0 && (
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {shownOffers.slice(0, 3).map((offer) => (
                <OfferRow key={offer.id} offer={offer} variant="compact" />
              ))}
            </div>
          )}
          {partners.length > 0 && (
            <div className="rp-partner-strip mt-8 flex flex-wrap items-center gap-x-6 gap-y-4 border-t border-[var(--rp-line)] pt-6">
              <span className="text-[14px] font-semibold text-[var(--rp-ink-500)]">شركاء السفر</span>
              <ul className="flex flex-wrap items-center gap-x-6 gap-y-4">
                {partners.map((company) => (
                  <li key={company.id}>
                    <Link
                      href={`/companies/${company.slug}`}
                      data-testid={`link-travel-partner-${company.slug}`}
                      className="inline-flex items-center gap-2 text-[15px] font-semibold text-[var(--rp-ink-900)] no-underline hover:text-[var(--rp-green-700)]"
                    >
                      <BrandMark name={company.nameAr} color={company.brandColor} size={36} src={company.logoUrl} />
                      {company.nameAr}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
        )}

        <section>
          <SectionHeading title="قبل أن تسافر" description="ما تحتاج تعرفه عن الرسوم والصالات والتأمين والأميال قبل اختيار البطاقة." href="/learn" linkLabel="كل المقالات" />
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {guides.map((article) => (
              <ArticleCard key={article.slug} category={article.category} title={article.title} summary={article.summary} minutes={article.minutes} href={`/learn/${article.slug}`} />
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rp-line)] pt-4">
            {updatedAt && (
              <div data-testid="travel-trust">
                <TrustLine updatedAt={updatedAt} />
              </div>
            )}
            <Link href="/how-we-compare" className="inline-flex items-center gap-1 text-[15px] font-bold text-[var(--rp-green-800)]">
              كيف نقارن؟
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </section>
      </div>

      <CompareBar ids={cardIds} onClear={clearCards} onRemove={(id) => toggleCard(id, false)} />
    </div>
  );
}

function SliderField({
  label,
  testId,
  value,
  min = 0,
  max,
  step,
  format = formatSAR,
  onChange,
}: {
  label: string;
  testId: string;
  value: number;
  min?: number;
  max: number;
  step: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="mb-5">
      <div className="flex items-center justify-between gap-3 text-[15px]">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums text-[var(--rp-ink-700)]">{format(value)}</span>
      </div>
      <Slider dir="ltr" data-testid={testId} className="mt-2" value={[value]} min={min} max={max} step={step} aria-label={label} onValueChange={(next) => onChange(next[0])} />
    </div>
  );
}
