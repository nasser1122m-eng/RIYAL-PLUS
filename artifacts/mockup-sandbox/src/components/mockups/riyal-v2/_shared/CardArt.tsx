import { useState, type CSSProperties } from "react";
import { NETWORK_LABELS, TIER_LABELS, shortCardName, type Card } from "./data";
import "./card-art.css";

/**
 * Card art with an honest fallback (owner-approved 2026-10-20).
 * - A saved catalogue photo always wins.
 * - Otherwise a neutral card-shaped face: our own dark surface lightly tinted
 *   with the bank's saved brand colour, the bank's saved logo (or its short
 *   name when no logo is uploaded yet), the card name and the network.
 *   It never reproduces a bank's real card design and says so to assistive tech
 *   and, at the large size, on the face itself.
 * Sizes: sm (≤120px: lists on phones, compare headers), md (140–240px: product
 * rows), lg (≥260px: answer cards, detail pages). Width comes from the parent.
 */
export function CardArt({
  card,
  size = "md",
  className = "",
  style,
}: {
  card: Card;
  size?: "sm" | "md" | "lg";
  className?: string;
  style?: CSSProperties;
}) {
  const [failed, setFailed] = useState(false);
  if (card.imageUrl && !failed) {
    return (
      <div className={`v2-art v2-art--${size} v2-art--photo ${className}`} style={style}>
        <img
          src={card.imageUrl}
          alt={`بطاقة ${card.nameAr} — ${card.bank.nameAr}`}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      </div>
    );
  }
  const tint = card.bank.brandColor ?? card.cardArtColor;
  const network = card.network ? NETWORK_LABELS[card.network] : null;
  const tier = card.tier ? TIER_LABELS[card.tier] : null;
  return (
    <div
      role="img"
      aria-label={`${card.nameAr} من ${card.bank.nameAr}${network ? ` — ${network}` : ""}. تصميم توضيحي وليس صورة البطاقة الرسمية.`}
      title="تصميم توضيحي — ليست صورة البطاقة الرسمية"
      className={`v2-art v2-art--${size} v2-art--plain ${className}`}
      style={{ ...style, ["--bank" as string]: tint }}
    >
      <div className="v2-art-face">
      <svg className="v2-art-lines" viewBox="0 0 320 202" aria-hidden preserveAspectRatio="none">
        <circle cx="0" cy="202" r="120" />
        <circle cx="0" cy="202" r="160" />
        <circle cx="0" cy="202" r="200" />
      </svg>
      <div className="v2-art-top">
        {card.bank.logoUrl ? (
          <span className="v2-art-logo"><img src={card.bank.logoUrl} alt="" /></span>
        ) : (
          <span className="v2-art-bank">{card.bank.shortNameAr ?? card.bank.nameAr}</span>
        )}
        {size === "lg" && <span className="v2-art-tag">تصميم توضيحي</span>}
      </div>
      <svg className="v2-art-chip" viewBox="0 0 40 30" aria-hidden>
        <rect x="0.5" y="0.5" width="39" height="29" rx="5" />
        <path d="M0 10h12M0 20h12M28 10h12M28 20h12M12 0v30M28 0v30M12 15h16" />
      </svg>
      <div className="v2-art-bottom">
        <span className="v2-art-name">
          {size !== "sm" && <b>{shortCardName(card)}</b>}
          {size === "lg" && tier && <small>{tier}</small>}
        </span>
        {network && <span className="v2-art-network" dir="ltr">{network}</span>}
      </div>
      </div>
    </div>
  );
}
