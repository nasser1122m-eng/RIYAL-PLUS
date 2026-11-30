import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ChangeEvent, type ReactNode } from "react";
import { brandInitial } from "@/lib/brand-initial";
import {
  CardSort,
  getListCardOffersQueryKey,
  getListCardsQueryKey,
  getListMyCardsQueryKey,
  useAddMyCard,
  useGetCard,
  useListBanks,
  useListCardOffers,
  useListCards,
  useListMyCards,
  type Bank,
  type CreditCard,
  type ListCardsParams,
  type Offer,
  type SpendCategory,
} from "@workspace/api-client-react";
import { ACCOUNTS_OPEN, ASK_PUBLIC, OFFERS_ENABLED } from "@/lib/features";
import { useAuth } from "@/lib/auth";
import { Link, useLocation, useRoute } from "wouter";
import { ArrowLeft, ArrowLeftRight, ExternalLink, FileText, Gift, MessageCircle, Receipt, Sparkles, Tag, type LucideIcon } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useCompare } from "@/hooks/use-compare";
import { useCardValues } from "@/hooks/use-card-values";
import { useMySpending } from "@/hooks/use-my-spending";
import { usePoints } from "@/hooks/use-points";
import { formatCountAr, formatDate, formatNumber, formatPercent, formatSAR } from "@/lib/format";
import { APPLICANT_RESIDENCY_LABELS, CARD_NETWORK_LABELS, CARD_TIER_LABELS, EMPLOYER_TYPE_LABELS, SPEND_CATEGORY_LABELS } from "@/lib/labels";
import { perRiyalText, rewardSummary } from "@/lib/card-reward";
import { loungeText } from "@/lib/card-lounge";
import { cardGroup, groupMembers, type CardGroupKey } from "@/lib/card-groups";
import { getBrandLogo } from "@/lib/brand-assets";
import { cardApplyTarget, trackCardApplyClick, type ApplyTarget } from "@/lib/apply-link";
import { isNotFoundError, usePageMeta } from "@/lib/page-meta";
import { notifyCardSaved } from "@/lib/weekly-email";
import { DEFAULT_BUCKET } from "@/lib/wallet-designer";
import { CardRender, NoticeBox } from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { annualFeeFact, fxFeeText } from "@/components/rp/product-row";
import { CardMini } from "@/components/rp/card-mini";
import { OfferLine } from "@/components/rp/offer-line";
import { OfferSheet, useOfferOpener } from "@/components/rp/offer-sheet";
import { DESKTOP_QUERY } from "@/components/rp/card-sheet";
import { openProfileSheet } from "@/components/rp/profile-sheet";
import { CardPointsChip } from "@/components/rp/points";
import { CardEligibilityBlock } from "@/components/rp/qualify";
import { FavoriteButton } from "@/components/shared/favorite-button";
import "@/components/rp/card-groups.css";
import "@/components/rp/card-page.css";
import { OfferTile, riyadhToday, useCardOffers, useHeldCards } from "@/components/rp/offer-tile";
import { CardShopPointsBox } from "@/components/rp/card-shop-points";
import { offersAr } from "@/lib/my-wallet";
import { unstoredCapAr } from "@/lib/card-cap";
import { COUNT, NAMES, countAr } from "@/lib/names";
import { liveWelcome } from "@/lib/welcome-bonus";

const NA = "غير معلن";
/** The whole published catalogue in «الأفضل» order: the verdict rank and «بدائل أقرب» read it. */
const CATALOGUE_PARAMS: ListCardsParams = { sort: CardSort.best, limit: 250 };
/** «8,000 ريال/شهر»: the fixed reference profile behind every `catalogNetValue` (api-server CATALOG_REFERENCE_PROFILE). */
const TYPICAL_MONTHLY = `${formatNumber(DEFAULT_BUCKET)} ريال بالشهر`;
const OFFERS_SHOWN = 5;
const offersCount = (n: number) => formatCountAr(n, ["عرض واحد", "عرضين", "عروض", "عرض"]);

/* ------------------------------------------------------------------ */
/* Layout switch: one DOM for the value / apply block, placed by width  */
/* ------------------------------------------------------------------ */

const canMatch = () => typeof window !== "undefined" && typeof window.matchMedia === "function";
function subscribeDesktop(onChange: () => void) {
  if (!canMatch()) return () => undefined;
  const mql = window.matchMedia(DESKTOP_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}
const desktopNow = () => canMatch() && window.matchMedia(DESKTOP_QUERY).matches;
const desktopNever = () => false;
/** True from 1024px: the sticky side column holds «قيمتها لك» and the apply button; under it they sit in the summary box and the pinned bar. */
function useDesktop(): boolean {
  return useSyncExternalStore(subscribeDesktop, desktopNow, desktopNever);
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function CardDetail() {
  const [, params] = useRoute("/cards/:slug");
  const slug = params?.slug || "";
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { isSignedIn } = useAuth();
  const { cardIds, toggleCard } = useCompare();
  const desktop = useDesktop();

  const { data: card, isLoading, error, refetch } = useGetCard(slug);
  usePageMeta({
    title: card ? `${card.nameAr} من ${card.bank.nameAr}` : null,
    description: card ? (card.summaryAr || `الرسوم السنوية والمكافآت وشروط ${card.nameAr} من ${card.bank.nameAr}${OFFERS_ENABLED ? "، مع العروض المتاحة عليها" : ""}.`) : null,
    noindex: isNotFoundError(error),
  });
  // Merchant offers are switched off with the offers section (lib/features.ts); the bank's own offer on the card stays.
  const { data: offers } = useListCardOffers(slug, { query: { enabled: OFFERS_ENABLED && !!slug, queryKey: getListCardOffersQueryKey(slug) } });
  const catalogue = useListCards(CATALOGUE_PARAMS, { query: { queryKey: getListCardsQueryKey(CATALOGUE_PARAMS), staleTime: 5 * 60 * 1000 } });
  const { data: banks } = useListBanks();
  const { data: mine } = useListMyCards({
    query: { enabled: !!isSignedIn, queryKey: getListMyCardsQueryKey() },
  });
  const addMyCard = useAddMyCard();
  const points = usePoints();
  const opener = useOfferOpener();
  // The banks' own offers this card can be used for (bank and network), read from the banks' offers pages.
  const bankOffers = useCardOffers(card?.id ?? null);
  // 18 Nov 2026 (release A2): an offer names the visitor's own card when it covers one.
  const held = useHeldCards();
  // On a phone the pinned «قدّم الآن» steps aside while the one in the summary is on screen: one button at a time.
  const [inlineApplySeen, setInlineApplySeen] = useState(false);
  const watched = useRef<IntersectionObserver | null>(null);
  const inlineApplyRef = useCallback((el: HTMLDivElement | null) => {
    watched.current?.disconnect();
    watched.current = null;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInlineApplySeen(false);
      return;
    }
    const io = new IntersectionObserver(([entry]) => setInlineApplySeen(entry.isIntersecting), { threshold: 0.01 });
    io.observe(el);
    watched.current = io;
  }, []);
  useEffect(() => () => watched.current?.disconnect(), []);

  // «يحتاج بطاقة الأهلي» on offer rows and in the sheet: a bank id to its short name.
  const bankById = useMemo(() => new Map((banks ?? []).map((b) => [b.id, b] as const)), [banks]);
  const bankShort = useCallback(
    (bankId: number | null, fallback: string | null): string | null => {
      const bank = bankId != null ? bankById.get(bankId) : undefined;
      return bank?.shortNameAr || bank?.nameAr || fallback;
    },
    [bankById],
  );

  // Offers on this card, the one ending soonest first (no expiry last), then the newest.
  const sortedOffers = useMemo<Offer[]>(
    () => [...(offers ?? [])].sort((a, b) => (a.daysLeft ?? Number.POSITIVE_INFINITY) - (b.daysLeft ?? Number.POSITIVE_INFINITY) || b.createdAt.localeCompare(a.createdAt)),
    [offers],
  );

  // Where this card stands in the catalogue by the fixed-profile net value, among the cards that have one.
  const standing = useMemo(() => {
    const all = catalogue.data ?? [];
    const valued = all.filter((c) => c.catalogNetValue != null).sort((a, b) => (b.catalogNetValue ?? 0) - (a.catalogNetValue ?? 0));
    const index = card ? valued.findIndex((c) => c.id === card.id) : -1;
    return { total: valued.length, rank: index >= 0 ? index + 1 : null };
  }, [catalogue.data, card]);

  // «بدائل أقرب»: the same reward kind, in that catalogue group's own order, without this card.
  const alternatives = useMemo(() => {
    if (!card || !catalogue.data) return null;
    const kind = rewardSummary(card).kind;
    const key: CardGroupKey = kind === "none" ? "basic" : kind;
    const group = cardGroup(key);
    const members = groupMembers(catalogue.data, group);
    return { group, count: members.length, cards: members.filter((c) => c.id !== card.id).slice(0, 3) };
  }, [card, catalogue.data]);

  if (isLoading) {
    return (
      <div className="cp-page">
        <div className="rp-container cp-wrap" role="status" aria-label="جارٍ تحميل البطاقة">
          <ol className="cp-crumbs"><li><Link href="/cards">البطاقات</Link></li><li><b>…</b></li></ol>
          <div className="cp-box cp-box--win cp-summary" aria-hidden>
            <span className="cp-skeleton" style={{ width: 72 }} />
            <span className="cp-skeleton" style={{ height: 190 }} />
            <span className="cp-skeleton" style={{ width: "60%" }} />
            <span className="cp-skeleton" style={{ height: 52 }} />
          </div>
        </div>
      </div>
    );
  }
  if (error || !card) {
    // «not found» only when the server says so; anything else is a failed load, and the visitor can try again.
    const missing = !error || (error as { status?: number }).status === 404;
    return (
      <div className="cp-page">
        <PageBand title={missing ? "البطاقة غير متاحة" : "ما قدرنا نفتح البطاقة"} crumbs={[{ label: "البطاقات", href: "/cards" }]} disclosure={false} />
        <div className="rp-container py-20">
          <NoticeBox tone="error">{missing ? "ما لقينا هذي البطاقة." : "تعذر تحميل البطاقة مؤقتاً. جرّب مرة ثانية."}</NoticeBox>
          <button type="button" className="btn-outline mt-4" onClick={() => void refetch()}>إعادة المحاولة</button>
          <Link href="/cards" className="btn-primary mt-4 inline-flex no-underline">{NAMES.cards}</Link>
        </div>
      </div>
    );
  }

  const apply = cardApplyTarget(card);
  const bankName = card.bank.shortNameAr || card.bank.nameAr;
  const owned = !!mine?.some((m) => m.cardId === card.id);
  const compared = cardIds.includes(card.id);
  const reward = rewardSummary(card);
  const rewardWord = reward.kind === "cashback" ? "الكاش باك" : reward.kind === "points" ? "النقاط" : reward.kind === "miles" ? "الأميال" : "المكافآت";
  const fee = annualFeeFact(card);
  const tier = [card.network ? CARD_NETWORK_LABELS[card.network] : null, card.tier ? CARD_TIER_LABELS[card.tier] : null].filter(Boolean).join(" ");
  const source = card.sourceUrl || card.bank.website || null;

  const handleAddMyCard = () => {
    if (!isSignedIn) {
      toast({ title: "تسجيل الدخول مطلوب", description: OFFERS_ENABLED ? "سجّل دخولك عشان تضيف البطاقة وتتابع عروضها." : "سجّل دخولك عشان تضيف البطاقة لمحفظتك." });
      setLocation("/sign-in");
      return;
    }
    addMyCard.mutate(
      { data: { cardId: card.id } },
      {
        onSuccess: () => {
          toast({ description: "أضفناها إلى بطاقاتك" });
          notifyCardSaved();
        },
      },
    );
  };

  const facts: { label: string; value: string; ltr?: boolean }[] = [
    { label: rewardWord, value: reward.value ?? NA, ltr: reward.kind === "cashback" && reward.value != null },
    { label: "الرسوم السنوية", value: fee.sub ? `${fee.value} (الأولى مجاناً)` : fee.value },
    { label: reward.kind === "cashback" ? "سقف الكاش باك" : "السقف الشهري", value: card.cashbackMaxMonthly == null ? unstoredCapAr(card) : `${formatSAR(card.cashbackMaxMonthly)} بالشهر` },
    { label: "رسوم العملات", value: fxFeeText(card) },
  ];

  const tools = <Tools card={card} compared={compared} onCompare={toggleCard} owned={owned} onAdd={handleAddMyCard} pending={addMyCard.isPending} />;
  const applyBlock = <ApplyBlock card={card} apply={apply} bankName={bankName} testId="link-verdict-apply" />;
  const sourceBox = <SourceBox card={card} source={source} bankName={bankName} />;
  // «اسأل ريال+» sits in the page, never floating over it (15 Nov 2026).
  const askLink = ASK_PUBLIC ? (
    <Link href={`/rayyan?q=${encodeURIComponent(`وش مزايا ${card.nameAr}؟`)}`} className="cp-ask" data-testid="link-card-ask-rayyan">
      <MessageCircle size={18} aria-hidden /> اسأل ريال+ عن هذي البطاقة <ArrowLeft size={16} aria-hidden />
    </Link>
  ) : null;
  // Fee and terms rows the bank does not publish are left out; one line says so.
  const feeRows: { label: string; value: string; ink?: boolean }[] = [
    { label: "الرسوم السنوية", value: fee.sub ? `${fee.value} — ${fee.sub}` : fee.value },
    { label: "رسوم العملة برا", value: fxFeeText(card) },
    { label: "الحد الأدنى للراتب", value: card.minSalary == null ? NA : formatSAR(card.minSalary) },
    { label: "تحويل الراتب", value: card.salaryTransferRequired == null ? NA : card.salaryTransferRequired ? "مطلوب" : "غير مطلوب" },
    { label: "من يقدر يقدّم", value: card.applicantResidency == null ? NA : APPLICANT_RESIDENCY_LABELS[card.applicantResidency], ink: true },
    { label: "جهات العمل المقبولة", value: card.employerTypes?.length ? card.employerTypes.map((e) => EMPLOYER_TYPE_LABELS[e]).join("، ") : NA, ink: true },
    { label: "الفئة", value: tier || NA },
  ];
  const publishedFeeRows = feeRows.filter((r) => !isUnpublished(r.value));
  const hiddenFeeRows = feeRows.length - publishedFeeRows.length;
  // Soonest last day first, as the prompt of 15 Nov 2026 asks.
  const cardOffers = [...(bankOffers?.offers ?? [])].sort((a, b) => a.endsAt.localeCompare(b.endsAt) || (b.pct ?? -1) - (a.pct ?? -1));
  const today = riyadhToday();

  return (
    <div className="cp-page">
      <div className="rp-container cp-wrap">
        <nav aria-label="مسار التصفح">
          <ol className="cp-crumbs">
            <li><Link href="/cards">البطاقات</Link></li>
            <li><Link href={`/cards?q=${encodeURIComponent(bankName)}`}>{bankName}</Link></li>
            <li><b aria-current="page">{card.nameAr}</b></li>
          </ol>
        </nav>

        <div className="cp-cols">
          <div className="cp-main">
            {/* ---- الخلاصة ---- */}
            <section className={`cp-box cp-box--win cp-summary${desktop ? " cp-summary--cols" : ""}`} data-testid="answer-card-verdict" aria-labelledby="cp-summary-role">
              <div className="cp-hero">
                <CardRender size="lg" color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} className="rp-card-art" />
              </div>
              <div className="cp-summary-text">
                <span className="cp-role" id="cp-summary-role">الخلاصة</span>
                <div className="cp-id">
                  <BankLogo bank={card.bank} />
                  <div className="cp-nm">
                    <h1>{card.nameAr}</h1>
                    <span>{card.bank.nameAr}{tier ? <> · <bdi dir="auto">{tier}</bdi></> : null}</span>
                  </div>
                </div>
                {card.status && card.status !== "active" && (
                  <p className="cp-status" data-testid="text-card-status">
                    {card.status === "discontinued" ? "البنك أوقف هذي البطاقة؛ الأرقام للمرجع بس." : "البطاقة لسا ما نزلت؛ الأرقام من إعلان البنك."}
                  </p>
                )}
                <Verdict card={card} rank={standing.rank} total={standing.total} />
                <dl className="cp-kv">
                  {facts.map((f) => (
                    <div key={f.label}>
                      <dt>{f.label}</dt>
                      <dd className={f.value === NA ? "is-na" : undefined}>
                        {f.ltr ? <bdi dir="ltr">{f.value}</bdi> : f.value}
                      </dd>
                    </div>
                  ))}
                </dl>
                {!desktop && (
                  <div className="cp-value">
                    <ValueBlock card={card} layout="stack" />
                    <div ref={inlineApplyRef} className="cp-apply-inline">{applyBlock}</div>
                    <CardPointsChip cardId={card.id} size="md" className="cp-points" />
                    <CardShopPointsBox />
                    {tools}
                    {askLink}
                  </div>
                )}
              </div>
            </section>

            <div className="cp-two">
              {/* ---- تفاصيل المكافآت ---- */}
              <SectionHead id="cp-rewards" tint="green" icon={Gift} title="تفاصيل المكافآت">
                <RewardRows card={card} />
              </SectionHead>

              {/* ---- الرسوم والشروط: plain label/value rows, nothing small — a figure the bank does not publish reads «غير معلن» ---- */}
              <SectionHead id="cp-fees" tint="amber" icon={Receipt} title="الرسوم والشروط">
                <dl className="cp-kvl">
                  {publishedFeeRows.map((r) => (
                    <Row key={r.label} label={r.label} value={r.value} ink={r.ink} />
                  ))}
                  {card.additionalCardFee != null && <Row label="البطاقة الإضافية بالسنة" value={card.additionalCardFee === 0 ? "مجاناً" : formatSAR(card.additionalCardFee)} />}
                  {card.cashWithdrawalFeeAr && <Row label="السحب النقدي" value={card.cashWithdrawalFeeAr} ink />}
                </dl>
                {hiddenFeeRows > 0 ? <p className="cp-unlisted" data-testid="text-card-unlisted">بنود ما نشرها البنك ما نعرضها.</p> : null}
                <CardEligibilityBlock card={card} simple />
                {card.bank.website && (
                  <a className="cp-verify" href={card.bank.website} target="_blank" rel="noopener" data-testid={`link-verify-bank-${card.id}`} onClick={() => trackCardApplyClick(card, "card_page", "verify", "bank_site")}>
                    تحقق لدى البنك ↗
                  </a>
                )}
              </SectionHead>
            </div>

            {/* ---- المزايا ---- */}
            <SectionHead id="cp-benefits" tint="indigo" icon={Sparkles} title="المزايا" sub="اللي ينشره البنك بصفحة البطاقة">
              <BenefitRows card={card} />
            </SectionHead>

            {/* ---- عروض هذي البطاقة: the banks' published offers this card can be used for (15 Nov 2026) ---- */}
            {cardOffers.length > 0 ? (
              <SectionHead
                id="cp-bank-offers"
                tint="sky"
                icon={Tag}
                title="عروض هذي البطاقة"
                sub={`${offersAr(cardOffers.length)} من صفحة عروض البنك، الأقرب انتهاءً أول`}
                action={{ href: `/offers?bank=${encodeURIComponent(card.bank.slug)}`, label: "كل العروض ←", testId: "link-card-all-offers" }}
              >
                <ul className="ot-tiles" data-testid="list-card-bank-offers">
                  {cardOffers.slice(0, 6).map((o) => (
                    <OfferTile key={o.id} offer={o} today={today} held={held} where="card_page" />
                  ))}
                </ul>
              </SectionHead>
            ) : null}

            {/* ---- عرض البنك على هذي البطاقة (its welcome offer, from the card's page) ---- */}
            {cardOffers.length === 0 && (OFFERS_ENABLED || card.currentOfferAr) && <SectionHead
              id="cp-offers"
              tint="sky"
              icon={Tag}
              title={OFFERS_ENABLED ? "عروض على هذي البطاقة" : "عرض البنك على هذي البطاقة"}
              sub={sortedOffers.length ? `${offersCount(sortedOffers.length)} الحين · الأقرب انتهاءً أول` : OFFERS_ENABLED ? "من إعلانات التجار والبنك" : "من صفحة البطاقة عند البنك"}
              action={OFFERS_ENABLED ? { href: "/offers", label: "كل العروض ←", testId: "link-card-all-offers" } : undefined}
            >
              {sortedOffers.length ? (
                <div className="cp-offers" data-testid="list-card-offers">
                  {sortedOffers.slice(0, OFFERS_SHOWN).map((offer) => (
                    <OfferLine key={offer.id} offer={offer} onMyCard={owned} bankShort={bankShort} onOpen={opener.open} linkClick={opener.linkClick} />
                  ))}
                  {sortedOffers.length > OFFERS_SHOWN && (
                    <p className="cp-fine">و{offersCount(sortedOffers.length - OFFERS_SHOWN)} غيرها · <Link href="/offers">كل العروض ←</Link></p>
                  )}
                </div>
              ) : card.currentOfferAr ? (
                <p className="cp-empty" data-testid="text-card-bank-offer">عرض البنك الحالي: {card.currentOfferAr}</p>
              ) : (
                <p className="cp-empty" data-testid="text-card-no-offers">ما فيه عروض على هذي البطاقة الحين.</p>
              )}
            </SectionHead>}

            {/* ---- بدائل أقرب ---- */}
            {alternatives && alternatives.cards.length > 0 && (
              <SectionHead
                id="cp-alternatives"
                tint="lime"
                icon={ArrowLeftRight}
                title="بدائل أقرب"
                sub={`نفس الفئة (${alternatives.group.title})، ${alternatives.group.criterion}`}
                action={{ href: `/cards?group=${alternatives.group.key}`, label: `كل ${alternatives.group.title} (${alternatives.count}) ←`, testId: "link-card-alternatives-all" }}
              >
                <div className="cp-alts" role="list" aria-label="بدائل أقرب" data-testid="list-card-alternatives">
                  {alternatives.cards.map((alt) => (
                    <div role="listitem" key={alt.id} className="cp-alt">
                      <CardMini card={alt} figure={alternatives.group.pill(alt)} facts={alternativeFacts(card, alt)} />
                    </div>
                  ))}
                </div>
              </SectionHead>
            )}

            {/* ---- المصدر (phones; the side column carries it from 1024px) ---- */}
            {!desktop && (
              <SectionHead id="cp-source" tint="grey" icon={FileText} title="المصدر">
                <div className="cp-box" data-testid="card-source">{sourceBox}</div>
              </SectionHead>
            )}
          </div>

          {desktop && (
            <aside className="cp-side" aria-label="ترجع لك والتقديم">
              <section className="cp-box cp-box--win" aria-labelledby="cp-side-role">
                <span className="cp-role" id="cp-side-role">ترجع لك</span>
                <ValueBlock card={card} layout="side" />
                {applyBlock}
                <CardPointsChip cardId={card.id} size="md" className="cp-points" />
                <CardShopPointsBox />
                {tools}
                {askLink}
              </section>
              <section className="cp-box" aria-label="المصدر" data-testid="card-source">
                <span className="cp-role cp-role--grey">المصدر</span>
                {sourceBox}
              </section>
              {points && (
                <section className="cp-box" aria-label="نجوم ريال+">
                  <span className="cp-role cp-role--lime">نجوم ريال+</span>
                  <p className="cp-fine" style={{ margin: 0 }}>تكسب نجوم لما تقدّم على بطاقة من هنا، وتصرفها على مزايا لاحقاً. <Link href="/points">كيف تشتغل؟</Link></p>
                </section>
              )}
            </aside>
          )}
        </div>

        <p className="cp-foot">
          الترتيب حسب أرقام البنوك المنشورة، مو إعلان ولا توصية ائتمانية. تحقق من الشروط لدى البنك قبل التقديم. <Link href="/how-we-compare">كيف نحسب؟</Link>
        </p>
      </div>

      {!desktop && (
        <div className={`cp-pin${inlineApplySeen ? " is-away" : ""}`} data-testid="card-apply-bar" aria-hidden={inlineApplySeen || undefined}>
          <ApplyBlock card={card} apply={apply} bankName={bankName} testId={`link-apply-card-${card.id}`} />
        </div>
      )}

      <OfferSheet
        offer={opener.offer}
        open={!!opener.offer}
        onOpenChange={(o) => { if (!o) opener.close(); }}
        onMyCard={owned}
        bankShort={bankShort}
        offers={sortedOffers}
      />

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: cardJsonLd(card) }} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

/** The bank's mark in a 48px tile; its first letter when no logo is saved. */
function BankLogo({ bank }: { bank: Bank }) {
  const logo = bank.logoUrl || getBrandLogo(bank.nameAr);
  const [failed, setFailed] = useState(false);
  const short = bank.shortNameAr || bank.nameAr;
  return (
    <span className="cp-logo" aria-hidden>
      {logo && !failed ? <img src={logo} alt="" onError={() => setFailed(true)} /> : <b>{brandInitial(short)}</b>}
    </span>
  );
}

/**
 * One line, every figure from the API: the catalogue standing and the fixed-profile net value when the
 * card has one; otherwise an honest «القيمة حسب توزيع إنفاقك» with the reason, never an invented number.
 */
function Verdict({ card, rank, total }: { card: CreditCard; rank: number | null; total: number }) {
  const net = card.catalogNetValue ?? null;
  if (net == null) {
    return (
      <p className="cp-verdict" data-testid="text-card-verdict">
        {card.milesProgram ? <><b>بطاقة أميال:</b> ما نحوّل الميل لريال، فما لها ترتيب بالصافي.</> : <><b>ما نقدر نحسب كم ترجع لك:</b> رسومها أو مكافآتها غير معلنة بالكامل.</>}
      </p>
    );
  }
  const lead = rank === 1 && total > 0 ? `الأولى من ${countAr(total, COUNT.card)}:` : rank != null && total > 0 ? `المرتبة ${rank} من ${countAr(total, COUNT.card)}:` : "ترجع لك:";
  return (
    <p className="cp-verdict" data-testid="text-card-verdict">
      <b>{lead}</b> {formatSAR(Math.round(net))} بالسنة بعد الرسوم، لصرف {TYPICAL_MONTHLY}.
    </p>
  );
}

/**
 * «قيمتها لك»: the visitor's own figure when spending is saved (useCardValues), else the catalogue's
 * typical-profile figure with «احسبها بمصاريفك». `side` is the one-cell desktop version with a ghost button.
 */
function ValueBlock({ card, layout }: { card: CreditCard; layout: "stack" | "side" }) {
  const { isSet, monthlyTotal } = useMySpending();
  const values = useCardValues();
  const feeNote = card.annualFee == null ? "الرسوم السنوية غير معلنة" : card.annualFee === 0 ? "بدون رسوم سنوية" : `بعد رسوم ${formatSAR(card.annualFee)}`;

  let figure: ReactNode;
  let note: string;
  let na = false;
  let negative = false;
  if (isSet) {
    const v = values.byId.get(card.id);
    if (values.isLoading) {
      figure = <span className="cp-skeleton" role="status" aria-label="جارٍ حساب كم ترجع لك" />;
      note = `لصرفك ${formatSAR(monthlyTotal)} بالشهر`;
    } else if (values.isError) {
      figure = <>تعذر الحساب <button type="button" className="cp-retry" onClick={() => void values.refetch()}>أعد المحاولة</button></>;
      note = "ما وصلتنا الأرقام الحين";
      na = true;
    } else if (card.milesProgram || v?.status === "miles") {
      figure = "خارج ترتيب الريالات";
      note = "بطاقة أميال: ما نحوّل الميل لريال";
      na = true;
    } else if (v?.status === "valued" && v.netValue != null) {
      figure = `${formatSAR(v.netValue)} بالسنة`;
      note = `لصرفك ${formatSAR(monthlyTotal)} بالشهر · صافي ${feeNote}`;
      negative = v.netValue < 0;
    } else {
      figure = NA;
      note = "رسوم أو مكافآت غير منشورة، فما نحسبها";
      na = true;
    }
  } else if (card.catalogNetValue != null) {
    figure = `${formatSAR(Math.round(card.catalogNetValue))} بالسنة`;
    note = `لصرف ${TYPICAL_MONTHLY} بتوزيع نموذجي · صافي ${feeNote}`;
  } else {
    figure = "حسب صرفك";
    note = card.milesProgram ? "أميال: ما نحوّلها لريال" : "ما نقدر نحسبها من أرقام منشورة";
    na = true;
  }
  const ddClass = na ? "is-na" : negative ? "is-neg" : undefined;
  const calcLabel = isSet ? "عدّل صرفك" : "احسبها بمصاريفك";

  if (layout === "side") {
    return (
      <>
        <dl className="cp-money cp-money--one">
          <div>
            <dt>ترجع لك بالسنة</dt>
            <dd className={ddClass} data-testid="text-card-value">{figure}<small>{note}</small></dd>
          </div>
        </dl>
        <button type="button" className="cp-cta cp-cta--ghost" onClick={openProfileSheet} data-testid="button-card-calc">{calcLabel}</button>
      </>
    );
  }
  return (
    <dl className="cp-money">
      <div>
        <dt>ترجع لك</dt>
        <dd className={ddClass} data-testid="text-card-value">{figure}<small>{note}</small></dd>
      </div>
      <div className="cp-calc">
        <dt className="sr-only">احسبها</dt>
        <dd><button type="button" className="cp-go" onClick={openProfileSheet} data-testid="button-card-calc">{calcLabel}</button></dd>
      </div>
    </dl>
  );
}

/** «قدّم الآن» and the honest line under it: the site it opens, and that no data is collected here. */
function ApplyBlock({ card, apply, bankName, testId }: { card: CreditCard; apply: ApplyTarget | null; bankName: string; testId: string }) {
  return (
    <>
      <a
        href={apply?.href}
        target="_blank"
        rel="noopener"
        aria-disabled={!apply}
        className={`cp-cta${apply ? "" : " is-off"}`}
        data-testid={testId}
        onClick={apply ? () => trackCardApplyClick(card, "card_page", "apply", apply.destination) : undefined}
      >
        قدّم الآن <ExternalLink size={18} aria-hidden />
      </a>
      <p className="cp-sub" data-testid={testId === "link-verdict-apply" ? "text-verdict-apply-site" : undefined}>
        {apply ? <>يفتح موقع <bdi>{apply.siteLabel}</bdi> · ما نطلب بياناتك</> : <>رابط <bdi>{bankName}</bdi> غير متاح الحين · تحقق لدى البنك</>}
      </p>
    </>
  );
}

function Tools({ card, compared, onCompare, owned, onAdd, pending }: { card: CreditCard; compared: boolean; onCompare: (id: number, checked: boolean) => void; owned: boolean; onAdd: () => void; pending: boolean }) {
  return (
    <div className="cp-tools">
      {/* The heart needs an account; where sign-in is closed, its label alone would be a button that does nothing. */}
      {ACCOUNTS_OPEN && (
        <span className="cp-tool cp-tool--fav">
          <FavoriteButton entityType="card" entityId={card.id} className="cp-fav" />
          حفظ
        </span>
      )}
      <label className={`cp-tool cp-compare${compared ? " is-on" : ""}`}>
        <input type="checkbox" data-testid={`button-compare-card-${card.id}`} checked={compared} onChange={(e: ChangeEvent<HTMLInputElement>) => onCompare(card.id, e.target.checked)} />
        {compared ? "مضافة للمقارنة" : "أضف للمقارنة"}
      </label>
      {!ACCOUNTS_OPEN ? (
        // No sign-in on this link: the card goes to «محفظتي», which lives in the browser and needs no account.
        <Link href={`/my-wallet?add=${card.id}`} className="cp-tool" data-testid={`link-wallet-add-${card.id}`}>معك هذي البطاقة؟ أضفها لبطاقاتي</Link>
      ) : owned ? (
        <Link href="/account/cards" className="cp-tool" data-testid={`link-owned-card-${card.id}`}>في بطاقاتي ✓</Link>
      ) : (
        <button type="button" className="cp-tool" data-testid={`button-add-card-${card.id}`} onClick={onAdd} disabled={pending}>أضف لبطاقاتي</button>
      )}
    </div>
  );
}

function SectionHead({
  id,
  tint,
  icon: Icon,
  title,
  sub,
  action,
  children,
}: {
  id: string;
  tint: "green" | "amber" | "indigo" | "sky" | "lime" | "grey";
  icon: LucideIcon;
  title: string;
  sub?: string;
  action?: { href: string; label: string; testId?: string };
  children: ReactNode;
}) {
  return (
    <section className="cp-sec" aria-labelledby={`${id}-h`} id={id}>
      <div className="cg-head">
        <h2 id={`${id}-h`} className={`cg-title cp-tint--${tint}`}>
          <span className="cg-tag"><Icon size={18} aria-hidden strokeWidth={2.25} />{title}</span>
          {sub && <small>{sub}</small>}
        </h2>
        {action && <Link href={action.href} className="cg-all" data-testid={action.testId}>{action.label}</Link>}
      </div>
      {children}
    </section>
  );
}

const isUnpublished = (value: string) => value === NA || value.includes("غير معلن");

function Row({ label, hint, value, sub, ltr, ink }: { label: string; hint?: string; value: string; sub?: string; ltr?: boolean; ink?: boolean }) {
  const na = value === NA || value.includes("غير معلن") || value === "غير متاح";
  return (
    <div>
      <dt>{label}{hint && <small>{hint}</small>}</dt>
      <dd className={na ? "is-na" : ink ? "is-ink" : undefined}>
        {ltr && !na ? <bdi dir="ltr">{value}</bdi> : value}
        {sub && <small>{sub}</small>}
      </dd>
    </div>
  );
}

/** Per-category earn rates as the bank publishes them (mirrors EarnDetails), then the monthly cap. */
function RewardRows({ card }: { card: CreditCard }) {
  const earn = (Object.entries(card.earnRates ?? {}) as [SpendCategory, number][])
    .filter(([, r]) => r > 0)
    .sort((a, b) => b[1] - a[1]);
  const text = (rate: number) => (card.cashbackRate !== null ? formatPercent(rate) : perRiyalText(rate, card.milesProgram ? "ميل" : "نقطة") ?? formatNumber(rate));
  const label = (cat: SpendCategory) => (cat === "other" ? "باقي المشتريات" : SPEND_CATEGORY_LABELS[cat]);
  const base = card.cashbackRate != null ? formatPercent(card.cashbackRate) : card.milesProgram ? perRiyalText(card.milesPerRiyal, "ميل") : card.pointsProgram ? perRiyalText(card.pointsPerRiyal, "نقطة") : null;
  const capLabel = card.cashbackRate != null ? "سقف الكاش باك بالشهر" : "السقف بالشهر";
  return (
    <dl className="cp-kvl" data-testid="card-reward-rows">
      {earn.length > 0 ? (
        earn.map(([cat, rate]) => <Row key={cat} label={label(cat)} value={text(rate)} ltr={card.cashbackRate !== null} />)
      ) : base ? (
        <Row label="كل المشتريات" value={base} ltr={card.cashbackRate != null} />
      ) : (
        <div><dt>معدل المكافآت</dt><dd className="is-na">{NA}</dd></div>
      )}
      <Row label={capLabel} value={card.cashbackMaxMonthly == null ? unstoredCapAr(card) : formatSAR(card.cashbackMaxMonthly)} />
      {card.pointValueSar != null && <Row label="قيمة النقطة" value={formatSAR(card.pointValueSar)} />}
      {liveWelcome(card.welcomeBonusAr) && <Row label="المكافأة الترحيبية" value={liveWelcome(card.welcomeBonusAr) as string} ink />}
    </dl>
  );
}

/** Published benefits as rows: lounges first (with the honest count), then the bank's own lines. */
function BenefitRows({ card }: { card: CreditCard }) {
  const lounge = loungeText(card);
  const lines: { key: string; label: string; hint?: string; value: string }[] = [
    { key: "lounge", label: "صالات المطارات", value: lounge },
    ...card.benefitsAr.map((b, i) => ({ key: `b${i}`, label: b, value: "متاح ✓" })),
    ...card.travelBenefitsAr.map((b, i) => ({ key: `t${i}`, label: b, hint: "سفر", value: "متاح ✓" })),
    ...card.insuranceBenefitsAr.map((b, i) => ({ key: `i${i}`, label: b, hint: "تأمين وحماية", value: "متاح ✓" })),
  ];
  if (card.applePay != null) lines.push({ key: "apple", label: "Apple Pay", value: card.applePay ? "متاح ✓" : "غير متاح" });
  if (card.samsungPay != null) lines.push({ key: "samsung", label: "Samsung Pay", value: card.samsungPay ? "متاح ✓" : "غير متاح" });
  if (card.installmentAr) lines.push({ key: "inst", label: "التقسيط", value: card.installmentAr });
  const none = lines.length === 1 && !card.loungeAccess;
  if (none) return <p className="cp-empty" data-testid="text-card-no-benefits">البنك ما ينشر مزايا إضافية بصفحة البطاقة.</p>;
  return (
    <dl className="cp-kvl" data-testid="card-benefit-rows">
      {lines.map((l) => (
        <Row key={l.key} label={l.label} hint={l.hint} value={l.value} ink={l.value !== "متاح ✓"} />
      ))}
    </dl>
  );
}

/** The source link, the record date and the honest line under them (phones under the sections; desktops in the side column). */
function SourceBox({ card, source, bankName }: { card: CreditCard; source: string | null; bankName: string }) {
  return (
    <>
      <div className="cp-id">
        <BankLogo bank={card.bank} />
        <div className="cp-nm cp-source-name">
          {source ? (
            <a href={source} target="_blank" rel="noopener" className="cp-nm-t" data-testid="link-card-source" onClick={() => trackCardApplyClick(card, "card_page", "source", "source_page")}>
              صفحة البطاقة عند {bankName} ↗
            </a>
          ) : (
            <b className="cp-nm-t">صفحة البطاقة عند {bankName} غير متاحة</b>
          )}
          <span>آخر تحديث {formatDate(card.updatedAt)} · كل رقم فوق من صفحة البنك</span>
        </div>
      </div>
      <p className="cp-fine" style={{ margin: 0 }}>
        لقيت رقم مختلف؟ <Link href="/contact">بلّغنا</Link> ونصحّحه. إذا قدّمت من هنا قد نأخذ عمولة من البنك، وما تغيّر الترتيب ولا الأرقام.
      </p>
    </>
  );
}

/** «أقل منها بـ285 ريال · نفس البنك»: the gap only when both fixed-profile values are known. */
function alternativeFacts(card: CreditCard, alt: CreditCard): [label: string, value: string][] {
  const mine = card.catalogNetValue ?? null;
  const theirs = alt.catalogNetValue ?? null;
  const facts: [string, string][] = [];
  if (mine != null && theirs != null) {
    const gap = Math.round(mine - theirs);
    facts.push(["مقارنة بهذي", gap > 0 ? `أقل بـ${formatSAR(gap)}` : gap < 0 ? `أعلى بـ${formatSAR(-gap)}` : "ترجع لك نفس الشي"]);
  } else {
    facts.push(["القيمة", "حسب توزيع صرفك"]);
  }
  facts.push(["الرسوم السنوية", alt.annualFee == null ? "غير معلنة" : alt.annualFee === 0 ? "0 ريال" : formatSAR(alt.annualFee)]);
  facts.push(["البنك", alt.bankId === card.bankId ? "نفس البنك" : alt.bank.shortNameAr || alt.bank.nameAr]);
  return facts;
}

/** schema.org CreditCard + BreadcrumbList from the record's published facts only. */
function cardJsonLd(card: CreditCard): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const fees = [
    card.annualFee == null ? null : card.annualFee === 0 ? "بدون رسوم سنوية" : `الرسوم السنوية ${formatSAR(card.annualFee)}`,
    card.foreignTxFee == null ? null : `رسوم العملة برا ${formatPercent(card.foreignTxFee)}`,
  ].filter((f): f is string => !!f);
  const graph: Record<string, unknown>[] = [
    {
      "@type": "CreditCard",
      name: card.nameAr,
      ...(card.summaryAr ? { description: card.summaryAr } : {}),
      ...(card.imageUrl ? { image: card.imageUrl } : {}),
      ...(fees.length ? { feesAndCommissionsSpecification: fees.join("، ") } : {}),
      ...(card.sourceUrl ? { url: card.sourceUrl } : {}),
      provider: { "@type": "BankOrCreditUnion", name: card.bank.nameAr, ...(card.bank.website ? { url: card.bank.website } : {}) },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "البطاقات", item: `${origin}/cards` },
        { "@type": "ListItem", position: 2, name: card.nameAr, item: `${origin}/cards/${card.slug}` },
      ],
    },
  ];
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
}
