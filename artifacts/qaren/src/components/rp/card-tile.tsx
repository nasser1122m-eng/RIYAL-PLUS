import type { MouseEvent } from "react";
import { Check, Plus } from "lucide-react";
import { Link } from "wouter";
import type { CreditCard } from "@workspace/api-client-react";
import { rewardSummary } from "@/lib/card-reward";
import { loungeText } from "@/lib/card-lounge";
import { cardApplyTarget, trackCardApplyClick, type ApplySource } from "@/lib/apply-link";
import { formatPercent, formatSAR } from "@/lib/format";
import { useCompare } from "@/hooks/use-compare";
import { opensInSheet } from "./card-sheet";
import { CardRender } from "./primitives";
import "./card-tile.css";

/**
 * The card box (cards page, 5 Nov 2026) — the anatomy Saudi aggregators use: a dark panel with the card art and
 * up to two tags, the name, the bank with its logo, a short fact list with the label and the value on one line,
 * the apply button, then «أضف للمقارنة» and «المزيد». Figures only from the bank's published numbers; a fact the
 * bank does not publish is left out rather than guessed.
 */
export function CardTile({
  card,
  figure,
  facts: factsOverride,
  onOpen,
  onLinkClick,
  applySource = "cards_list",
  compare = true,
  highlight,
  note,
}: {
  card: CreditCard;
  /** The group's figure, shown as the second tag on the art panel («1,935 ريال/سنة», «ميل لكل 3 ريال»). */
  figure?: string;
  /** Replaces the fact list, e.g. on a card page's alternatives: [["الفرق", "أقل بـ285 ريال"], …]. */
  facts?: [label: string, value: string][];
  /** Opens the bottom sheet on phones instead of navigating. */
  onOpen?: (card: CreditCard) => void;
  /** Alternative to `onOpen` for callers that already have a link-click handler. */
  onLinkClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
  applySource?: ApplySource;
  compare?: boolean;
  /** One prominent row above the facts, e.g. ["قيمتها لك بالسنة", "+1,240 ريال"] on the wallet result. */
  highlight?: [label: string, value: string, sub?: string];
  /** A short note under the facts (the wallet's «ليش هذي»). */
  note?: string;
}) {
  const href = `/cards/${card.slug}`;
  const apply = cardApplyTarget(card);
  const reward = rewardSummary(card);
  const { cardIds, toggleCard } = useCompare();
  const compared = cardIds.includes(card.id);

  const tags: string[] = [];
  if (card.firstYearFree) tags.push("مجانية للسنة الأولى");
  else if (card.annualFee === 0) tags.push("بدون رسوم سنوية");
  if (figure) tags.push(figure);
  else if (card.isIslamic) tags.push("متوافقة مع الشريعة");

  const facts: [string, string][] = factsOverride ?? (() => {
    const list: [string, string][] = [];
    list.push(["الرسوم السنوية", card.annualFee == null ? "غير معلنة" : card.annualFee === 0 ? "0 ريال" : formatSAR(card.annualFee)]);
    if (reward.kind === "cashback" && reward.value) list.push(["الاسترداد النقدي", reward.value]);
    else if (reward.kind === "points" && reward.value) list.push(["النقاط", reward.value]);
    else if (reward.kind === "miles" && reward.value) list.push(["الأميال", reward.value]);
    if (card.loungeAccess) list.push(["صالات المطارات", loungeText(card)]);
    else if (card.foreignTxFee != null) list.push(["رسوم العملات", card.foreignTxFee === 0 ? "بدون" : formatPercent(card.foreignTxFee)]);
    return list.slice(0, 3);
  })();

  const linkClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (onLinkClick) { onLinkClick(e); return; }
    if (!onOpen || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || !opensInSheet()) return;
    e.preventDefault();
    onOpen(card);
  };

  return (
    <article className="ct" data-testid={`card-tile-${card.id}`} aria-label={`${card.nameAr} — ${card.bank.nameAr}`}>
      <Link href={href} className="ct-art" aria-label={card.nameAr} tabIndex={-1} onClick={linkClick}>
        <CardRender color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} size="sm" className="rp-card-art" />
        {tags.length > 0 && <span className="ct-tags">{tags.map((t) => <em key={t} className={t === figure ? "is-money" : undefined}><bdi dir="auto">{t}</bdi></em>)}</span>}
      </Link>
      <h3 className="ct-name"><Link href={href} data-testid={`link-card-${card.id}`} onClick={linkClick}>{card.nameAr}</Link></h3>
      <p className="ct-bank">
        {card.bank.logoUrl && <img src={card.bank.logoUrl} alt="" loading="lazy" />}
        <span>{card.bank.nameAr}</span>
      </p>
      {highlight && (
        <div className="ct-value" data-testid={`text-card-value-${card.id}`}>
          <span>{highlight[0]}</span>
          <b><bdi dir="auto">{highlight[1]}</bdi></b>
          {highlight[2] && <small>{highlight[2]}</small>}
        </div>
      )}
      <dl className="ct-facts">
        {facts.map(([label, value]) => (
          <div key={label}><dt>{label}:</dt><dd><bdi dir="auto">{value}</bdi></dd></div>
        ))}
      </dl>
      {note && <p className="ct-note">{note}</p>}
      <a
        className={`ct-apply${apply ? "" : " is-off"}`}
        href={apply?.href}
        target="_blank"
        rel="noreferrer"
        aria-disabled={!apply}
        data-testid={`link-apply-card-${card.id}`}
        onClick={apply ? () => trackCardApplyClick(card, applySource, "apply", apply.destination) : undefined}
      >
        قدّم الآن
      </a>
      <div className="ct-row">
        {compare && (
          <button type="button" className={`ct-btn${compared ? " is-on" : ""}`} aria-pressed={compared} onClick={() => toggleCard(card.id, !compared)} data-testid={`button-compare-card-${card.id}`}>
            {compared ? <Check size={16} aria-hidden /> : <Plus size={16} aria-hidden />}{compared ? "في المقارنة" : "أضف للمقارنة"}
          </button>
        )}
        <Link href={href} className="ct-btn" data-testid={`link-card-details-${card.id}`} onClick={linkClick}>المزيد</Link>
      </div>
    </article>
  );
}
