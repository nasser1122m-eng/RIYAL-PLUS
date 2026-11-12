import { useState, type CSSProperties, type MouseEvent } from "react";
import { Link } from "wouter";
import { Check, Clock } from "lucide-react";
import type { Bank, Offer } from "@workspace/api-client-react";
import { formatPercent, formatSAR } from "@/lib/format";
import { getBrandLogo } from "@/lib/brand-assets";
import { offerIsBound } from "@/lib/my-bank";
import { brandIsLight, eligibleCardsCount, offerUrgency } from "./offer-box";
import { discountWord, offerPercent } from "./offer-line";

/**
 * One offer as a coupon ticket: the merchant and what the offer is on the body, the figure on the torn-off
 * stub. The whole ticket opens the offer's sheet; the merchant's name is the link for keyboards and readers.
 */
export function OfferTicket({
  offer,
  onMyCard,
  bank,
  onOpen,
  linkClick,
}: {
  offer: Offer;
  onMyCard: boolean;
  bank?: Bank | null;
  onOpen: (offer: Offer) => void;
  linkClick: (offer: Offer) => (e: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const company = offer.company;
  const pct = offerPercent(offer);
  const urgency = offerUrgency(offer);
  const logo = company.logoUrl || getBrandLogo(company.nameAr);
  const [failed, setFailed] = useState(false);
  const letter = !logo || failed;
  const style = { ["--tk-brand" as string]: company.brandColor || "var(--rp-green-900)" } as CSSProperties;

  const cards = offer.eligibleCards;
  const bankName = bank?.shortNameAr || bank?.nameAr || offer.bankNameAr || null;
  const who = onMyCard
    ? null
    : cards.length === 1
      ? { text: cards[0].nameAr }
      : cards.length > 1
        ? { text: `واحدة من ${eligibleCardsCount(cards.length)}` }
        : offer.bankId != null
          ? { text: bankName ?? "بطاقة بنك محدد", logo: bank?.logoUrl ?? null }
          : offerIsBound(offer)
            ? { text: offer.eligibilityAr || "بطاقة محددة" }
            : { text: "لأي بطاقة" };

  const open = (e: MouseEvent<HTMLElement>) => {
    if (e.defaultPrevented || (e.target as HTMLElement).closest("a, button")) return;
    onOpen(offer);
  };

  return (
    <li className={`tk${onMyCard ? " is-mine" : ""}`} style={style} onClick={open} data-testid={`offer-tile-${offer.id}`} data-on-my-card={onMyCard ? "true" : "false"}>
      <div className="tk-b">
        <div className="tk-top">
          <span className={`tk-mark${letter && brandIsLight(company.brandColor) ? " is-light" : ""}`} aria-hidden>
            {letter ? Array.from(company.nameAr.trim().replace(/^ال(?=.{2,})/, ""))[0] ?? "؟" : <img src={logo} alt="" loading="lazy" onError={() => setFailed(true)} />}
          </span>
          <h3 className="tk-name"><Link href={`/offers/${offer.id}`} onClick={linkClick(offer)} data-testid={`link-offer-${offer.id}`}>{company.nameAr}</Link></h3>
        </div>
        <p className="tk-line">{offer.titleAr}</p>
        <div className="tk-tags">
          {onMyCard && <span className="tk-tag tk-tag--ok"><Check size={14} aria-hidden />على بطاقتك</span>}
          {who && <span className="tk-tag">{who.logo && <img src={who.logo} alt="" loading="lazy" />}{who.text}</span>}
          {urgency && <span className="tk-tag tk-tag--soon"><Clock size={14} aria-hidden />{urgency}</span>}
          {offer.maxDiscount != null ? <span className="tk-tag">سقف {formatSAR(offer.maxDiscount)}</span> : offer.minSpend != null ? <span className="tk-tag">من {formatSAR(offer.minSpend)}</span> : null}
          {offer.promoCode && <span className="tk-tag tk-tag--code"><bdi dir="ltr">{offer.promoCode}</bdi></span>}
        </div>
      </div>
      <div className="tk-s">
        {pct != null ? <><b><bdi dir="ltr">{formatPercent(pct)}</bdi></b><span>{discountWord(offer.discountType)}</span></> : <span className="tk-s-words">{offer.discountValueAr || discountWord(offer.discountType)}</span>}
      </div>
    </li>
  );
}
