import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { useAuth } from "@clerk/react";
import {
  getListMyCardsQueryKey,
  useListCards,
  useListCompanies,
  useListMyCards,
  useRecommendPurchase,
  SpendCategory,
  type Company,
  type CreditCard,
  type PurchaseCardResult,
  type PurchaseRecommendation,
} from "@workspace/api-client-react";
import { ChevronLeft, Plus, Search, X } from "lucide-react";
import { PageBand } from "@/components/rp/shell";
import { BandArt } from "@/components/rp/band-art";
import { ToolLayout } from "@/components/rp/template";
import { AnswerCard, Details } from "@/components/rp/decision";
import { BrandMark, CardRender, NoticeBox } from "@/components/rp/primitives";
import "@/components/rp/tools.css";
import "@/components/rp/pay.css";
import { formatDate, formatNumber, formatPercent, formatSAR } from "@/lib/format";
import { OFFER_CATEGORY_LABELS, SPEND_CATEGORY_LABELS } from "@/lib/labels";
import { trackEvent } from "@/lib/analytics";
import { loadPayCards, parsePayLink, savePayCards, serializePayLink, PAY_AMOUNT_PRESETS, type PayTarget } from "@/lib/where-to-pay";
import { usePageMeta } from "@/lib/page-meta";

const CATEGORY_ORDER: SpendCategory[] = [
  SpendCategory.dining,
  SpendCategory.groceries,
  SpendCategory.fuel,
  SpendCategory.shopping,
  SpendCategory.online,
  SpendCategory.travel,
  SpendCategory.international,
  SpendCategory.other,
];

const Pct = ({ value }: { value: number }) => <bdi dir="ltr">{formatPercent(value)}</bdi>;

/** One line on why this card earns what it earns for this purchase. */
function rewardLine(r: PurchaseCardResult, categoryLabel: string): ReactNode {
  if (r.status === "miles") {
    return r.milesEarned != null
      ? <>تكسب نحو <bdi dir="ltr">{formatNumber(r.milesEarned)}</bdi> ميل؛ لا نحوّل الأميال إلى ريالات</>
      : "بطاقة أميال؛ معدل الكسب لهذه الفئة غير معلن";
  }
  if (r.status === "unknown") {
    return r.fxFeePercent == null && r.ratePercent != null ? "رسوم العملات الأجنبية غير معلنة" : "معدل المكافأة لهذه الفئة غير معلن";
  }
  const kind = r.rewardKind === "points" ? "بالنقاط" : "استرداد";
  return <><Pct value={r.ratePercent ?? 0} /> {kind} على {categoryLabel}</>;
}

function offerLine(r: PurchaseCardResult): ReactNode {
  if (!r.offer) return null;
  const until = r.offer.expiresAt ? ` حتى ${formatDate(r.offer.expiresAt)}` : "";
  if (r.offerMinSpendUnmet) return <>العرض «{r.offer.titleAr}» يحتاج إنفاقاً أدنى {formatSAR(r.offer.minSpend)}</>;
  if (r.offerSaving == null) return <>عرض: {r.offer.titleAr}{until} (قيمته حسب شروطه)</>;
  return <>+ {r.offer.titleAr}{until}</>;
}

export default function WhereToPay() {
  usePageMeta({ title: "وين أدفع اليوم؟ أفضل بطاقة لكل متجر", description: "اختر المتجر وبطاقاتك، ونقول لك أي بطاقة تعطيك أعلى مكافأة على هذه العملية ولماذا." });
  const [restored] = useState(() => parsePayLink(window.location.search));
  const { isLoaded, isSignedIn, userId } = useAuth();
  // The whole catalogue and directory: a saved card or a store must never fall outside a page limit.
  const catalogue = useListCards();
  const companies = useListCompanies();
  const mine = useListMyCards({ query: { enabled: !!isSignedIn && !!userId, queryKey: [...getListMyCardsQueryKey(), userId] } });

  const withAdded = (ids: number[]) => (restored.addCard && !ids.includes(restored.addCard) ? [...ids, restored.addCard] : ids);
  const [cardIds, setCardIds] = useState<number[]>(() => withAdded(loadPayCards()));
  const [fromWallet, setFromWallet] = useState(false);
  const [target, setTarget] = useState<PayTarget>(restored.target);
  const [online, setOnline] = useState(restored.online);
  const [amountText, setAmountText] = useState(String(restored.amount));
  const [cardQuery, setCardQuery] = useState("");
  const [storeQuery, setStoreQuery] = useState("");
  const [mode, setMode] = useState<"store" | "category">(restored.target?.kind === "category" ? "category" : "store");

  // Whose cards the selection holds: undefined until sign-in state (and the wallet) is known,
  // null for this device's signed-out picks, or the signed-in account's id. Nothing is ranked
  // until it matches the current visitor, so a signed-in visitor never sees device picks.
  const [owner, setOwner] = useState<string | null | undefined>(undefined);
  const [walletFailed, setWalletFailed] = useState(false);
  const currentOwner = !isLoaded ? undefined : isSignedIn ? userId ?? undefined : null;
  useEffect(() => {
    if (currentOwner === undefined || owner === currentOwner) return;
    if (currentOwner === null) {
      setCardIds(withAdded(loadPayCards()));
      setFromWallet(false);
      setWalletFailed(false);
      setOwner(null);
      return;
    }
    if (mine.isError) {
      setCardIds(withAdded([]));
      setFromWallet(false);
      setWalletFailed(true);
      setOwner(currentOwner);
      return;
    }
    if (!mine.data) return;
    // The saved wallet replaces the selection even when it is empty.
    setCardIds(withAdded(mine.data.map((m) => m.cardId)));
    setFromWallet(mine.data.length > 0);
    setWalletFailed(false);
    setOwner(currentOwner);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentOwner, owner, mine.data, mine.isError]);
  // Only signed-out picks are remembered on the device. Before sign-in state is known the
  // selection is still the device's own, so it is saved then too; a signed-in selection never is.
  useEffect(() => { if (owner === null || (owner === undefined && !isSignedIn)) savePayCards(cardIds); }, [cardIds, owner, isSignedIn]);
  const selectionReady = owner !== undefined && owner === currentOwner;

  useEffect(() => { trackEvent("tool_opened", { tool: "where_to_pay", deep_link: restored.target ? restored.target.kind : "none" }); }, [restored]);

  const cardById = useMemo(() => new Map((catalogue.data ?? []).map((c) => [c.id, c])), [catalogue.data]);
  const chosenCards = cardIds.map((id) => cardById.get(id)).filter((c): c is CreditCard => Boolean(c));
  const company = target?.kind === "store" ? (companies.data ?? []).find((c) => c.slug === target.slug) ?? null : null;
  const amount = Number(amountText);
  const amountValid = Number.isFinite(amount) && amount >= 1 && amount <= 1_000_000;

  const recommend = useRecommendPurchase();
  const mutate = recommend.mutate;
  const timer = useRef<number | undefined>(undefined);
  // Only cards the visitor can see (and remove) are ranked.
  const rankIds = useMemo(() => cardIds.filter((id) => cardById.has(id)), [cardIds, cardById]);
  const request = useMemo(() => {
    if (!selectionReady || !target || rankIds.length === 0 || !amountValid) return null;
    if (target.kind === "store") return { cardIds: rankIds, amount, companySlug: target.slug, ...(online ? { category: SpendCategory.online } : {}) };
    return { cardIds: rankIds, amount, category: target.category };
  }, [selectionReady, target, rankIds, amount, amountValid, online]);
  const requestKey = JSON.stringify(request);
  useEffect(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (request) mutate({ data: request });
      const query = serializePayLink({ target, amount: amountValid ? amount : restored.amount, online });
      const next = query ? `/where-to-pay?${query}` : "/where-to-pay";
      if (`${window.location.pathname}${window.location.search}` !== next) window.history.replaceState(null, "", next);
    }, 300);
    return () => window.clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  const tracked = useRef<unknown>(undefined);
  // An answer is shown only for exactly the inputs on screen; editing hides it until the new one arrives.
  const answered = request != null && recommend.variables != null && JSON.stringify(recommend.variables.data) === requestKey;
  const result = answered && recommend.isSuccess ? recommend.data : undefined;
  useEffect(() => {
    if (!result || tracked.current === result) return;
    tracked.current = result;
    trackEvent("calculator_result_shown", {
      calculator: "where_to_pay",
      target: result.company ? "store" : "category",
      category: result.category,
      ranked: result.results.filter((r) => r.status === "valued").length,
      has_offer: result.results.some((r) => r.offer != null),
    });
  }, [result]);

  const chooseStore = (c: Company) => {
    setTarget({ kind: "store", slug: c.slug });
    setStoreQuery("");
    setOnline(false);
    trackEvent("where_to_pay_target", { kind: "store", store: c.slug, category: c.category });
  };
  const chooseCategory = (category: SpendCategory) => {
    setTarget({ kind: "category", category });
    trackEvent("where_to_pay_target", { kind: "category", category });
  };
  const toggleCard = (id: number) => setCardIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(0, 30)));

  const cardMatches = cardQuery.trim()
    ? (catalogue.data ?? []).filter((c) => !cardIds.includes(c.id) && `${c.nameAr} ${c.nameEn ?? ""} ${c.bank.nameAr}`.toLowerCase().includes(cardQuery.trim().toLowerCase())).slice(0, 6)
    : [];
  const storeMatches = (companies.data ?? [])
    .filter((c) => !storeQuery.trim() || `${c.nameAr} ${c.nameEn}`.toLowerCase().includes(storeQuery.trim().toLowerCase()))
    .slice(0, storeQuery.trim() ? 8 : 8);

  const inputs = (
    <div className="rp-pay-inputs">
      <fieldset className="rp-pay-step">
        <legend><span className="rp-pay-num">1</span> بطاقاتك</legend>
        {walletFailed && <p className="rp-pay-error">تعذر تحميل بطاقاتك المحفوظة؛ أضفها هنا يدوياً.</p>}
        {fromWallet && (
          <p className="rp-pay-hint" data-testid="text-pay-from-wallet">
            من بطاقاتك المحفوظة. <Link href="/account/cards">عدّل محفظتي</Link>
          </p>
        )}
        {chosenCards.length > 0 ? (
          <ul className="rp-pay-chosen" data-testid="list-pay-cards">
            {chosenCards.map((c) => (
              <li key={c.id}>
                <span>{c.nameAr}</span>
                <button type="button" aria-label={`أزل ${c.nameAr}`} onClick={() => toggleCard(c.id)} data-testid={`button-pay-remove-${c.id}`}><X size={16} aria-hidden /></button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rp-pay-hint">أضف البطاقات التي في محفظتك فعلاً.{isLoaded && !isSignedIn && " نحفظ اختيارك على هذا الجهاز فقط."}</p>
        )}
        <label className="rp-pay-search">
          <Plus size={18} aria-hidden />
          <span className="sr-only">أضف بطاقة</span>
          <input
            type="search"
            value={cardQuery}
            onChange={(e) => setCardQuery(e.target.value)}
            placeholder="أضف بطاقة: اكتب اسمها أو البنك"
            data-testid="input-pay-card-search"
          />
        </label>
        {cardMatches.length > 0 && (
          <ul className="rp-pay-options" aria-label="بطاقات مطابقة">
            {cardMatches.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => { toggleCard(c.id); setCardQuery(""); }} data-testid={`button-pay-add-${c.id}`}>
                  <span>{c.nameAr}</span><small>{c.bank.nameAr}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
        {cardQuery.trim() && cardMatches.length === 0 && catalogue.data && <p className="rp-pay-hint">لا توجد بطاقة بهذا الاسم.</p>}
      </fieldset>

      <fieldset className="rp-pay-step">
        <legend><span className="rp-pay-num">2</span> أين ستدفع؟</legend>
        <div className="rp-pay-tabs" role="tablist" aria-label="المتجر أو الفئة">
          <button type="button" role="tab" aria-selected={mode === "store"} onClick={() => setMode("store")} data-testid="tab-pay-store">متجر</button>
          <button type="button" role="tab" aria-selected={mode === "category"} onClick={() => setMode("category")} data-testid="tab-pay-category">نوع المشتريات</button>
        </div>
        {mode === "store" ? (
          <>
            {company && (
              <div className="rp-pay-picked" data-testid="pay-picked-store">
                <BrandMark name={company.nameAr} color={company.brandColor} src={company.logoUrl} size={40} />
                <div className="rp-pay-picked-text"><b>{company.nameAr}</b><small>{OFFER_CATEGORY_LABELS[company.category]}</small></div>
                <button type="button" aria-label="غيّر المتجر" onClick={() => setTarget(null)}><X size={16} aria-hidden /></button>
              </div>
            )}
            {company && company.category !== "delivery" && (
              <label className="rp-pay-check">
                <input type="checkbox" checked={online} onChange={(e) => setOnline(e.target.checked)} data-testid="checkbox-pay-online" />
                أدفع عبر موقعه أو تطبيقه
              </label>
            )}
            {!company && (
              <>
                <label className="rp-pay-search">
                  <Search size={18} aria-hidden />
                  <span className="sr-only">ابحث عن متجر</span>
                  <input type="search" value={storeQuery} onChange={(e) => setStoreQuery(e.target.value)} placeholder="ابحث عن متجر" data-testid="input-pay-store-search" />
                </label>
                <ul className="rp-pay-stores" aria-label="متاجر">
                  {storeMatches.map((c) => (
                    <li key={c.slug}>
                      <button type="button" onClick={() => chooseStore(c)} data-testid={`button-pay-store-${c.slug}`}>
                        <BrandMark name={c.nameAr} color={c.brandColor} src={c.logoUrl} size={32} />
                        <span>{c.nameAr}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {storeQuery.trim() && storeMatches.length === 0 && companies.data && (
                  <p className="rp-pay-hint">المتجر غير موجود في دليلنا؛ اختر نوع المشتريات بدلاً منه.</p>
                )}
              </>
            )}
          </>
        ) : (
          <div className="rp-pay-cats">
            {CATEGORY_ORDER.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={target?.kind === "category" && target.category === cat}
                onClick={() => chooseCategory(cat)}
                data-testid={`button-pay-category-${cat}`}
              >
                {SPEND_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset className="rp-pay-step">
        <legend><span className="rp-pay-num">3</span> المبلغ</legend>
        <label className="rp-pay-amount">
          <span className="sr-only">مبلغ العملية بالريال</span>
          <input type="number" inputMode="decimal" min={1} max={1000000} value={amountText} onChange={(e) => setAmountText(e.target.value)} data-testid="input-pay-amount" />
          <span aria-hidden>ريال</span>
        </label>
        <div className="rp-pay-presets">
          {PAY_AMOUNT_PRESETS.map((v) => (
            <button key={v} type="button" aria-pressed={amount === v} onClick={() => setAmountText(String(v))}>{formatNumber(v)}</button>
          ))}
        </div>
        {!amountValid && <p className="rp-pay-error">أدخل مبلغاً بين 1 و1,000,000 ريال.</p>}
      </fieldset>
    </div>
  );

  let body: ReactNode;
  if (!selectionReady || !catalogue.data) {
    body = <p className="rp-pay-hint" aria-busy="true">جارٍ تحميل بطاقاتك…</p>;
  } else if (chosenCards.length === 0) {
    body = <NoticeBox>أضف بطاقة واحدة على الأقل من بطاقاتك لنقول لك بأيها تدفع.</NoticeBox>;
  } else if (!target) {
    body = <NoticeBox>اختر المتجر أو نوع المشتريات.</NoticeBox>;
  } else if (target.kind === "store" && companies.data && !company) {
    body = <NoticeBox>هذا المتجر غير موجود في دليلنا الآن؛ اختر متجراً آخر أو نوع المشتريات.</NoticeBox>;
  } else if (answered && recommend.isError) {
    body = <NoticeBox tone="error">تعذر الحساب الآن. حاول مرة أخرى بعد قليل.</NoticeBox>;
  } else if (!result) {
    body = <p className="rp-pay-hint" aria-busy="true">جارٍ الحساب…</p>;
  } else {
    body = <PayResult result={result} />;
  }

  return (
    <div className="rp-tool rp-pay">
      <PageBand
        art={<BandArt illus="wallet" />}
        title="وين أدفع اليوم؟"
        dek="اختر بطاقاتك والمتجر والمبلغ، ونقول لك أي بطاقة تستخدم لهذه العملية ولماذا."
        crumbs={[{ label: "الأدوات", href: "/calculators" }, { label: "وين أدفع اليوم؟" }]}
      />
      <div className="rp-container py-8">
        <ToolLayout inputsTitle="بطاقاتك وعمليتك" resultTitle="ادفع بهذه البطاقة" inputs={inputs} result={body} resultId="pay-result" />
      </div>
    </div>
  );
}

function PayResult({ result }: { result: PurchaseRecommendation }) {
  const label = result.categoryLabelAr;
  const where = result.company ? `في ${result.company.nameAr}` : `على ${label}`;
  const valued = result.results.filter((r) => r.status === "valued");
  const best = valued[0];
  const tiedNames = best ? valued.filter((r) => r.totalValue === best.totalValue).map((r) => r.card.nameAr) : [];
  return (
    <div className="rp-pay-result" data-testid="pay-result">
      {best ? (
        <AnswerCard
          question={`بأي بطاقة أدفع ${formatSAR(result.amount)} ${where}؟`}
          title={best.card.nameAr}
          reason={<span data-testid="text-pay-reason">{rewardLine(best, label)}{best.offer && best.offerSaving != null && <> {offerLine(best)}</>}</span>}
          facts={[
            { label: "قيمة تقديرية لهذه العملية", value: <span data-testid="text-pay-total">{formatSAR(best.totalValue)}</span> },
            ...(best.offerSaving != null ? [{ label: "منها خصم العرض", value: formatSAR(best.offerSaving) }] : []),
            ...(best.pointsEarned != null ? [{ label: "النقاط", value: <bdi dir="ltr">{formatNumber(best.pointsEarned)}</bdi> }] : []),
          ]}
          media={<CardRender size="sm" color={best.card.cardArtColor} bankName={best.card.bank.nameAr} bank={best.card.bank} cardName={best.card.nameAr} imageUrl={best.card.imageUrl} network={best.card.network} tier={best.card.tier} />}
          primary={{ label: "تفاصيل البطاقة", href: `/cards/${best.card.slug}`, testId: "link-pay-best-card" }}
          secondary={best.offer ? { label: "شروط العرض", href: `/offers/${best.offer.id}`, testId: "link-pay-offer" } : undefined}
          testId="pay-answer"
        />
      ) : (
        <NoticeBox>
          لا نستطيع تقدير قيمة هذه العملية بالريال لأي من بطاقاتك: {result.results.some((r) => r.status === "miles") ? "بطاقات الأميال لا نحوّلها إلى ريالات، و" : ""}البقية لم تُعلن معدلها لهذه الفئة.
        </NoticeBox>
      )}
      <p className="rp-pay-criterion">
        الترتيب: أعلى قيمة تقديرية لهذه العملية = المكافأة + خصم العرض{result.category === "international" ? " − رسوم العملات الأجنبية" : ""}.
        {result.company && result.categorySource === "company" && <> احتسبنا {result.company.nameAr} ضمن فئة «{label}».</>}
        {tiedNames.length > 1 && <> تتساوى {tiedNames.length} بطاقات في القيمة؛ أي منها مناسبة.</>}
      </p>

      <ol className="rp-pay-list" data-testid="list-pay-results">
        {result.results.map((r) => (
          <li key={r.card.id} className={`rp-pay-row is-${r.status}`} data-testid={`pay-row-${r.card.id}`}>
            <span className="rp-pay-rank" aria-label={r.rank ? `المرتبة ${r.rank}` : undefined}>{r.rank ?? "–"}</span>
            <div className="rp-pay-row-main">
              <Link href={`/cards/${r.card.slug}`} className="rp-pay-row-name">{r.card.nameAr}</Link>
              <p>{rewardLine(r, label)}</p>
              {r.offer && <p className="rp-pay-row-offer">{offerLine(r)}</p>}
              {r.capApplied && r.monthlyCap != null && <p className="rp-pay-note">بلغت السقف الشهري للاسترداد ({formatSAR(r.monthlyCap)}).</p>}
              {r.fxCost != null && r.fxCost > 0 && <p className="rp-pay-note">رسوم عملات أجنبية <Pct value={r.fxFeePercent ?? 0} />: −{formatSAR(r.fxCost)}</p>}
            </div>
            <div className="rp-pay-row-value">
              {r.status === "valued" ? <b>{formatSAR(r.totalValue)}</b> : r.status === "miles" ? <span>أميال</span> : <span>غير معلن</span>}
            </div>
          </li>
        ))}
      </ol>

      <Details summary="كيف حسبنا؟">
        <p>نضرب المبلغ في معدل المكافأة المنشور للبطاقة على فئة «{label}»، والنقاط بقيمة الاستبدال المنشورة للنقطة. نضيف خصم العرض إن كان نسبة محددة وتنطبق على البطاقة، ولا نعرض العروض المنتهية. الرسوم السنوية لا تدخل في حساب عملية واحدة.</p>
        <p>{result.disclaimerAr}</p>
        {result.company && <p><Link href={`/companies/${result.company.slug}`}>كل عروض {result.company.nameAr} <ChevronLeft className="inline h-4 w-4" aria-hidden /></Link></p>}
      </Details>
    </div>
  );
}

