import { useMemo, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Check, ChevronDown, Copy, ExternalLink } from "lucide-react";
import { getListCardsQueryKey, useListCards, type CreditCard, type ListCardsParams, type Offer } from "@workspace/api-client-react";
import { FavoriteButton } from "@/components/shared/favorite-button";
import { useToast } from "@/hooks/use-toast";
import { copyText } from "@/lib/clipboard";
import { trackEvent } from "@/lib/analytics";
import { formatDate, formatPercent, formatSAR } from "@/lib/format";
import { offerBankId, offerIsBound } from "@/lib/my-bank";
import { offerUrgency } from "./offer-box";
import { OfferLogo, discountWord, offerOutboundHref, offerPercent, trackOfferOutbound, type OfferOutboundSource } from "./offer-line";
import { CardTile } from "./card-tile";
import "./offer-detail.css";

const NA = "غير معلن";

/**
 * The offer, opened (page and phone sheet, Nov 2026): the merchant's logo and name, the figure, two facts
 * (minimum spend, discount cap), «كيف تستخدم العرض؟» as simple steps with the code, «استفد», then the
 * cards it works with as the card page's own boxes. Nothing else. Every line comes from the offer record;
 * a figure the announcement does not give reads «غير معلن».
 */
export function OfferDetailBody({
  offer,
  onMyCard,
  source,
  title,
  onNavigate,
}: {
  offer: Offer;
  onMyCard: boolean;
  source: OfferOutboundSource;
  /** The sheet passes its accessible title element; the page passes an h1. */
  title: (text: string) => ReactNode;
  /** Called before an in-app navigation (the sheet closes itself). */
  onNavigate?: () => void;
}) {
  const company = offer.company;
  const pct = offerPercent(offer);
  const out = offerOutboundHref(offer);
  const urgency = offerUrgency(offer);
  const bound = offerIsBound(offer);
  const bankId = offerBankId(offer);
  const named = offer.eligibleCards;
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const copyCode = async () => {
    if (!offer.promoCode) return;
    const ok = await copyText(offer.promoCode);
    setCopied(ok);
    toast({ description: ok ? "تم نسخ الكود" : "ما قدرنا ننسخ الكود؛ انسخه يدوياً" });
    trackEvent("offer_code_copied", { category: offer.category });
    window.setTimeout(() => setCopied(false), 2000);
  };

  // The cards the offer works with: the named ones, else every active card of the bank it is bound to.
  const cardsParams: ListCardsParams = { bankId: bankId ?? undefined, limit: 250 };
  const cardsQuery = useListCards(cardsParams, { query: { enabled: bankId != null, queryKey: getListCardsQueryKey(cardsParams), staleTime: 5 * 60 * 1000 } });
  const cards = useMemo<CreditCard[]>(() => {
    const all = (cardsQuery.data ?? []).filter((c) => c.status === "active");
    if (named.length > 0) {
      const ids = new Set(named.map((c) => c.id));
      return all.filter((c) => ids.has(c.id));
    }
    return offer.bankId != null ? all : [];
  }, [cardsQuery.data, named, offer.bankId]);

  // «كيف تستخدم العرض؟» — simple steps, each from a field of the record.
  const bankName = offer.bankNameAr || named[0]?.bankNameAr || null;
  const steps: ReactNode[] = [];
  steps.push(
    named.length === 1
      ? <>ادفع بـ<b>{named[0].nameAr}</b>{bankName ? ` من ${bankName}` : ""}.</>
      : named.length > 1
        ? <>ادفع بوحدة من البطاقات اللي تحت{bankName ? ` (${bankName})` : ""}.</>
        : offer.bankId != null
          ? <>ادفع بأي بطاقة من <b>{bankName ?? "البنك المحدد"}</b>.</>
          : <>ادفع بأي بطاقة بنكية.</>,
  );
  if (offer.promoCode) {
    steps.push(
      <>
        اكتب الكود عند الدفع:
        <span className="od-code">
          <code dir="ltr">{offer.promoCode}</code>
          <button type="button" className={`od-copy${copied ? " is-done" : ""}`} onClick={copyCode} data-testid="button-copy-promo" aria-label={`انسخ الكود ${offer.promoCode}`}>
            {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
            {copied ? "نُسخ" : "نسخ"}
          </button>
        </span>
      </>,
    );
  } else {
    steps.push(<>ما يحتاج كود — الخصم مربوط بالبطاقة حسب إعلان العرض.</>);
  }
  if (offer.minSpend != null) steps.push(<>خلّ الفاتورة <b>{formatSAR(offer.minSpend)}</b> أو أكثر.</>);
  if (offer.maxDiscount != null) steps.push(<>أقصى خصم تحصله بالعملية الوحدة <b>{formatSAR(offer.maxDiscount)}</b>.</>);
  if (offer.maxUses != null) steps.push(<>العرض يستخدم <b>{offer.maxUses}</b> {offer.maxUses === 1 ? "مرة" : offer.maxUses === 2 ? "مرتين" : "مرات"} لكل عميل.</>);
  if (offer.expiresAt) steps.push(<>استخدمه قبل <b>{formatDate(offer.expiresAt)}</b>{urgency ? ` (${urgency})` : ""}.</>);
  if (offer.regionsAr) steps.push(<>ينطبق في: {offer.regionsAr}.</>);

  return (
    <div className="od" data-testid={`offer-detail-${offer.id}`}>
      {/* the merchant and the offer */}
      <div className="od-hd">
        <OfferLogo company={company} size="lg" />
        <div className="od-hd-t">
          {title(company.nameAr)}
          <p className="od-line">{offer.titleAr}</p>
        </div>
        <span className="od-fav"><FavoriteButton entityType="offer" entityId={offer.id} /></span>
      </div>

      <div className="od-fig">
        {pct != null ? <><b dir="ltr">{formatPercent(pct)}</b><span>{discountWord(offer.discountType)}</span></> : <b className="is-words">{offer.discountValueAr || discountWord(offer.discountType)}</b>}
        {onMyCard && <em className="od-mine">على بطاقتك ✓</em>}
      </div>

      {/* the two figures */}
      <dl className="od-facts">
        <div><dt>الحد الأدنى للإنفاق</dt><dd>{offer.minSpend != null ? formatSAR(offer.minSpend) : NA}</dd></div>
        <div><dt>أقصى خصم</dt><dd>{offer.maxDiscount != null ? formatSAR(offer.maxDiscount) : NA}</dd></div>
      </dl>

      {/* how to use it */}
      <details className="od-how" data-testid="offer-how">
        <summary>كيف تستخدم العرض؟ <ChevronDown size={18} aria-hidden /></summary>
        <ol className="od-steps">
          {steps.map((s, i) => <li key={i}>{s}</li>)}
        </ol>
        {offer.termsAr && <p className="od-terms"><b>شروط العرض كما نُشرت:</b> {offer.termsAr}</p>}
        {offer.sourceUrl && (
          <a href={offer.sourceUrl} target="_blank" rel="noreferrer" className="od-src" data-testid="link-offer-source">
            إعلان العرض عند {company.nameAr} <ExternalLink size={14} aria-hidden />
          </a>
        )}
      </details>

      {/* the action */}
      <a
        href={out ?? undefined}
        target="_blank"
        rel="noreferrer"
        aria-disabled={!out}
        className={`od-cta${out ? "" : " is-off"}`}
        onClick={out ? () => trackOfferOutbound(source, onMyCard) : undefined}
        data-testid="link-offer-site"
      >
        استفد من العرض <ExternalLink size={17} aria-hidden />
      </a>

      {/* the cards it works with */}
      {bound ? (
        <section className="od-cards" aria-labelledby={`od-cards-${offer.id}`} data-testid="offer-cards">
          <h2 id={`od-cards-${offer.id}`}>{named.length > 0 ? "البطاقات اللي تستفيد فيها" : `بطاقات ${bankName ?? "البنك"} اللي تستفيد فيها`}</h2>
          {cardsQuery.isLoading ? (
            <div className="ct-grid od-cards-skeleton" role="status" aria-label="جارٍ تحميل البطاقات"><div /><div /></div>
          ) : cards.length > 0 ? (
            <div className="ct-grid rp-swipe od-cards-row" onClick={onNavigate ? (e) => { if ((e.target as HTMLElement).closest("a")) onNavigate(); } : undefined}>
              {cards.map((card) => <CardTile key={card.id} card={card} applySource="offers_list" compare={false} />)}
            </div>
          ) : named.length > 0 ? (
            <ul className="od-named">
              {named.map((c) => <li key={c.id}><Link href={`/cards/${c.slug}`} onClick={onNavigate}>{c.nameAr}</Link> — {c.bankNameAr}</li>)}
            </ul>
          ) : (
            <p className="od-none">{cardsQuery.error ? "تعذر تحميل بطاقات البنك مؤقتاً." : `ما عندنا بطاقات ${bankName ?? "هذا البنك"} بالاسم بعد.`}</p>
          )}
        </section>
      ) : (
        <p className="od-any" data-testid="text-offer-any-card">العرض لأي بطاقة بنكية — ما يحتاج بنك محدد.</p>
      )}
    </div>
  );
}
