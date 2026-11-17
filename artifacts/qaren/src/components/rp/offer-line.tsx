import { useId, useState, type CSSProperties, type MouseEvent } from "react";
import { Link } from "wouter";
import type { Company, DiscountType, Offer } from "@workspace/api-client-react";
import { formatDate, formatDayMonth, formatPercent, formatSAR } from "@/lib/format";
import { getBrandLogo } from "@/lib/brand-assets";
import { trackEvent } from "@/lib/analytics";
import { offerIsBound } from "@/lib/my-bank";
import { brandIsLight, eligibleCardsCount, offerUrgency } from "./offer-box";
import "./offer-line.css";

/** Where an outbound click to the merchant started. */
export type OfferOutboundSource = "offers_list" | "offers_sheet" | "offer_page";

/** The small word under the percent, by the published type: «خصم» / «كاش باك» / «نقاط». */
export function discountWord(type: DiscountType): string {
  if (type === "cashback") return "كاش باك";
  if (type === "points") return "نقاط";
  return "خصم";
}

/** The published percent, if any (discount or cashback). */
export function offerPercent(offer: Pick<Offer, "discountPercent" | "cashbackPercent">): number | null {
  return offer.discountPercent ?? offer.cashbackPercent ?? null;
}

/** Where «استفد» goes: the offer's own announcement page first, else the merchant's site. */
export function offerOutboundHref(offer: Pick<Offer, "sourceUrl" | "company">): string | null {
  return offer.sourceUrl || offer.company.website || null;
}

/** Same payload the offer box sends, plus whether the row was on the visitor's card. */
export function trackOfferOutbound(source: OfferOutboundSource, onMyCard: boolean): void {
  trackEvent("outbound_partner_click", { entity: "offer", destination: "company", source, on_my_card: onMyCard });
}

/**
 * «يحتاج بطاقة الأهلي» (bank-wide) · «يحتاج الرياض للتسوق الإلكتروني» (one named card) ·
 * «يحتاج واحدة من 3 بطاقات» (several). Null when the offer is open to every customer.
 * `bankShort` resolves a bank id to its short name; the offer's own bank name is the fallback.
 */
export function needLabel(offer: Pick<Offer, "bankId" | "bankNameAr" | "eligibleCards">, bankShort: (bankId: number | null, fallback: string | null) => string | null): string | null {
  const cards = offer.eligibleCards;
  if (cards.length === 1) return `يحتاج ${cards[0].nameAr}`;
  if (cards.length > 1) return `يحتاج واحدة من ${eligibleCardsCount(cards.length)}`;
  if (offer.bankId != null) {
    const bank = bankShort(offer.bankId, offer.bankNameAr);
    return bank ? `يحتاج بطاقة ${bank}` : "يحتاج بطاقة بنك محدد";
  }
  return null;
}

/** The first letter of the merchant's name for the logo fallback, skipping a leading «ال». */
function initial(name: string): string {
  const trimmed = name.trim();
  const base = trimmed.length > 3 && trimmed.startsWith("ال") ? trimmed.slice(2) : trimmed;
  return Array.from(base)[0] ?? "؟";
}

/**
 * The merchant's logo in a tinted pill. The only place a merchant colour is used on the page:
 * `--ob-brand` tints the pill (12% fill, 25% border); without a logo the letter sits on the colour itself.
 */
export function OfferLogo({ company, size = "md" }: { company: Company; size?: "md" | "lg" }) {
  const logo = company.logoUrl || getBrandLogo(company.nameAr);
  const [failed, setFailed] = useState(false);
  const letter = !logo || failed;
  const light = letter && brandIsLight(company.brandColor);
  const style = { ["--ob-brand" as string]: company.brandColor || "var(--rp-green-900)" } as CSSProperties;
  return (
    <span className={`ol-logo ol-logo--${size}${letter ? " is-letter" : ""}${light ? " is-light" : ""}`} style={style} aria-hidden>
      {letter ? <b>{initial(company.nameAr)}</b> : <img src={logo} alt="" onError={() => setFailed(true)} />}
    </span>
  );
}

/**
 * One offer as a 104px row: logo pill · merchant, title, chips · the discount and «استفد».
 * A tap on the row (anything that is not a link or button) opens the offer — the sheet on phones,
 * the page on desktops — through `onOpen`; the title is a real link to the offer page.
 */
export function OfferLine({
  offer,
  onMyCard,
  bankShort,
  onOpen,
  linkClick,
  source = "offers_list",
  headingLevel = 3,
}: {
  offer: Offer;
  onMyCard: boolean;
  bankShort: (bankId: number | null, fallback: string | null) => string | null;
  onOpen: (offer: Offer) => void;
  /** Click handler for the title link: intercepts only when the sheet should open. */
  linkClick: (offer: Offer) => (e: MouseEvent<HTMLAnchorElement>) => void;
  source?: OfferOutboundSource;
  headingLevel?: 2 | 3;
}) {
  const uid = useId().replace(/:/g, "");
  const titleId = `ol-title-${offer.id}${uid}`;
  const href = `/offers/${offer.id}`;
  const company = offer.company;
  const pct = offerPercent(offer);
  const urgency = offerUrgency(offer);
  const bound = offerIsBound(offer);
  const need = onMyCard ? null : needLabel(offer, bankShort);
  const out = offerOutboundHref(offer);
  const Heading = headingLevel === 2 ? "h2" : "h3";

  const openFromRow = (e: MouseEvent<HTMLElement>) => {
    if (e.defaultPrevented) return;
    if ((e.target as HTMLElement).closest("a, button")) return;
    onOpen(offer);
  };

  return (
    <article
      className={`ol${onMyCard ? " is-mine" : ""}`}
      data-testid={`offer-row-${offer.id}`}
      data-on-my-card={onMyCard ? "true" : "false"}
      aria-labelledby={titleId}
      onClick={openFromRow}
    >
      <OfferLogo company={company} />

      <div className="ol-mid">
        <p className="ol-merchant">{company.nameAr}</p>
        <Heading id={titleId} className="ol-title">
          <Link href={href} onClick={linkClick(offer)} data-testid={`link-offer-${offer.id}`}>{offer.titleAr}</Link>
        </Heading>
        <div className="ol-chips">
          {onMyCard && <span className="ol-chip ol-chip--ok" data-testid={`chip-on-my-card-${offer.id}`}>على بطاقتك ✓</span>}
          {need && (
            <button type="button" className="ol-chip ol-chip--btn" onClick={() => onOpen(offer)} data-testid={`chip-needs-${offer.id}`}>{need}</button>
          )}
          {!bound && !onMyCard && <span className="ol-chip">لأي بطاقة</span>}
          {urgency && <span className="ol-chip ol-chip--soon">{urgency}</span>}
          {offer.minSpend != null && <span className="ol-chip ol-chip--min">حد أدنى {formatSAR(offer.minSpend)}</span>}
        </div>
      </div>

      <div className="ol-end">
        <div className={`ol-disc${pct == null ? " is-words" : ""}`}>
          {pct != null ? (
            <>
              <b dir="ltr">{formatPercent(pct)}</b>
              <small>{discountWord(offer.discountType)}</small>
            </>
          ) : (
            <b>{offer.discountValueAr || offer.titleAr}</b>
          )}
        </div>
        {offer.maxDiscount != null ? (
          <span className="ol-cap">سقف {formatSAR(offer.maxDiscount)}</span>
        ) : offer.expiresAt ? (
          <span className="ol-cap ol-cap--exp">ينتهي {formatDayMonth(offer.expiresAt)}</span>
        ) : null}
        {out ? (
          <a
            href={out}
            target="_blank"
            rel="noreferrer"
            className="ol-go"
            onClick={() => trackOfferOutbound(source, onMyCard)}
            data-testid={`link-offer-site-${offer.id}`}
            aria-label={`استفد من عرض ${company.nameAr} — يفتح موقعاً خارجياً`}
          >
            استفد ←
          </a>
        ) : (
          <Link href={href} className="ol-go" data-testid={`link-offer-details-${offer.id}`}>التفاصيل</Link>
        )}
        <span className="ol-exp">{offer.expiresAt ? `ينتهي ${formatDate(offer.expiresAt)}، ` : ""}حسب شروط البنك</span>
      </div>
    </article>
  );
}
