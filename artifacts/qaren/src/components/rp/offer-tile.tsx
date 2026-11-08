import { useState, type CSSProperties, type MouseEvent, type SyntheticEvent } from "react";
import { Link } from "wouter";
import type { Bank, Offer } from "@workspace/api-client-react";
import { formatPercent, formatSAR } from "@/lib/format";
import { getBrandLogo } from "@/lib/brand-assets";
import { offerIsBound } from "@/lib/my-bank";
import { brandIsLight, eligibleCardsCount, offerUrgency } from "./offer-box";
import { discountWord, offerOutboundHref, offerPercent, trackOfferOutbound, type OfferOutboundSource } from "./offer-line";
import "./offer-tile.css";

/**
 * A logo that is mostly light (a yellow wordmark, white lettering) vanishes on the light panel, so the panel
 * goes dark for it. Read once from the loaded image; a cross-origin image that taints the canvas is left alone.
 */
function logoIsLight(e: SyntheticEvent<HTMLImageElement>): boolean {
  const img = e.currentTarget;
  try {
    const w = 24, h = 24;
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext("2d", { willReadFrequently: true });
    if (!g) return false;
    g.drawImage(img, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data;
    let lum = 0, n = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 96) continue; // transparent background
      lum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      n++;
    }
    return n > 0 && lum / n > 190;
  } catch {
    return false;
  }
}

/**
 * The offer tile (offers page, Nov 2026): the merchant's logo big, the figure on a dark pill, one line of what
 * the offer is, the bank it needs, and «استفد». Two per row on phones, four on desktops, or a horizontal row.
 * Nothing small or grey: the «ينتهي» line shows only inside the last week, and the condition is in the one line.
 */
export function OfferTile({
  offer,
  onMyCard,
  bank,
  onOpen,
  linkClick,
  source = "offers_list",
}: {
  offer: Offer;
  onMyCard: boolean;
  /** The offer's bank (for its logo and short name); undefined when the offer is open to every card. */
  bank?: Bank | null;
  onOpen: (offer: Offer) => void;
  linkClick: (offer: Offer) => (e: MouseEvent<HTMLAnchorElement>) => void;
  source?: OfferOutboundSource;
}) {
  const href = `/offers/${offer.id}`;
  const company = offer.company;
  const pct = offerPercent(offer);
  const urgency = offerUrgency(offer);
  const out = offerOutboundHref(offer);
  const logo = company.logoUrl || getBrandLogo(company.nameAr);
  const [failed, setFailed] = useState(false);
  const [lightLogo, setLightLogo] = useState(false);
  const letter = !logo || failed;
  const brand = company.brandColor || "var(--rp-green-900)";
  const style = { ["--ot-brand" as string]: brand } as CSSProperties;

  // The one line: the offer's own words, then the cap or the minimum when published.
  const line = [offer.titleAr, offer.maxDiscount != null ? `سقف ${formatSAR(offer.maxDiscount)}` : offer.minSpend != null ? `حد أدنى ${formatSAR(offer.minSpend)}` : null].filter(Boolean).join(" · ");

  // Who can use it: «على بطاقتك ✓», the bank's logo and name, «واحدة من 3 بطاقات», or «لأي بطاقة».
  const cards = offer.eligibleCards;
  const bankName = bank?.shortNameAr || bank?.nameAr || offer.bankNameAr || null;
  const who = onMyCard
    ? { text: "على بطاقتك ✓", ok: true }
    : cards.length === 1
      ? { text: cards[0].nameAr }
      : cards.length > 1
        ? { text: `واحدة من ${eligibleCardsCount(cards.length)}` }
        : offer.bankId != null
          ? { text: bankName ?? "بطاقة بنك محدد", logo: bank?.logoUrl ?? null }
          : offerIsBound(offer)
            ? { text: "بطاقة محددة" }
            : { text: "لأي بطاقة" };

  const openFromTile = (e: MouseEvent<HTMLElement>) => {
    if (e.defaultPrevented) return;
    if ((e.target as HTMLElement).closest("a, button")) return;
    onOpen(offer);
  };

  return (
    <article
      className={`otl${onMyCard ? " is-mine" : ""}`}
      style={style}
      data-testid={`offer-tile-${offer.id}`}
      data-on-my-card={onMyCard ? "true" : "false"}
      aria-label={`${company.nameAr} — ${offer.titleAr}`}
      onClick={openFromTile}
    >
      <Link href={href} className={`otl-lg${letter ? " is-letter" : ""}${letter && brandIsLight(company.brandColor) ? " is-light" : ""}${lightLogo ? " is-dark-panel" : ""}`} tabIndex={-1} aria-hidden onClick={linkClick(offer)}>
        {letter ? <b>{Array.from(company.nameAr.trim().replace(/^ال(?=.{2,})/, ""))[0] ?? "؟"}</b> : <img src={logo} alt="" loading="lazy" onError={() => setFailed(true)} onLoad={(e) => { if (logoIsLight(e)) setLightLogo(true); }} />}
        <span className="otl-val">
          {pct != null ? <><bdi dir="ltr">{formatPercent(pct)}</bdi><small>{discountWord(offer.discountType)}</small></> : <small className="is-words">{offer.discountValueAr || discountWord(offer.discountType)}</small>}
        </span>
      </Link>
      <h3 className="otl-name"><Link href={href} onClick={linkClick(offer)} data-testid={`link-offer-${offer.id}`}>{company.nameAr}</Link></h3>
      <p className="otl-wh">{line}</p>
      <p className={`otl-who${who.ok ? " is-ok" : ""}`}>
        {who.logo && <img src={who.logo} alt="" loading="lazy" />}
        <span>{who.text}</span>
      </p>
      {urgency && <p className="otl-soon">{urgency}</p>}
      {out ? (
        <a href={out} target="_blank" rel="noreferrer" className="otl-cta" onClick={() => trackOfferOutbound(source, onMyCard)} data-testid={`link-offer-site-${offer.id}`} aria-label={`استفد من عرض ${company.nameAr} — يفتح موقعاً خارجياً`}>
          استفد
        </a>
      ) : (
        <Link href={href} className="otl-cta" onClick={linkClick(offer)} data-testid={`link-offer-details-${offer.id}`}>التفاصيل</Link>
      )}
    </article>
  );
}
