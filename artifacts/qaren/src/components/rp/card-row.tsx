import type { MouseEvent } from "react";
import { Check, Plus } from "lucide-react";
import { Link } from "wouter";
import type { CreditCard } from "@workspace/api-client-react";
import { rewardSummary } from "@/lib/card-reward";
import { formatSAR } from "@/lib/format";
import { useCompare } from "@/hooks/use-compare";
import { trackEvent } from "@/lib/analytics";
import { CardRender } from "./primitives";
import "./card-row.css";
import { CardShopPointsPill } from "@/components/rp/card-shop-points";

/**
 * One card as a row of the cards list (15 Nov 2026): the picture, the name, the bank, its net value a year for the
 * reference spend (or its reward when it has no riyal value), the annual fee, «التفاصيل» and «أضف للمقارنة».
 */
export function CardRow({ card, rank, figure, onLinkClick }: { card: CreditCard; rank: number; figure: { label: string; value: string; money?: boolean }; onLinkClick?: (e: MouseEvent<HTMLAnchorElement>) => void }) {
  const href = `/cards/${card.slug}`;
  const { cardIds, toggleCard } = useCompare();
  const compared = cardIds.includes(card.id);
  const fee = card.annualFee == null ? "غير معلنة" : card.annualFee === 0 ? "بدون رسوم" : formatSAR(card.annualFee);
  return (
    <article className="crow" data-testid={`card-row-${card.id}`} aria-label={`${card.nameAr}، ${card.bank.nameAr}`}>
      <span className="crow-rank" aria-hidden>
        {rank}
      </span>
      <Link href={href} className="crow-art" tabIndex={-1} aria-hidden onClick={onLinkClick}>
        <CardRender color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} size="sm" className="rp-card-art" />
      </Link>
      <div className="crow-id">
        <h3>
          <Link href={href} onClick={onLinkClick}>
            {card.nameAr}
          </Link>
        </h3>
        <span>{card.bank.shortNameAr || card.bank.nameAr}</span>
        {/* 18 Nov 2026 (Nasser): Riyal+ points come on top of every card's own reward. */}
        <CardShopPointsPill />
      </div>
      <dl className="crow-facts">
        <div>
          <dt>{figure.label}</dt>
          <dd className={figure.money ? "is-main is-money" : "is-main"}>{figure.value}</dd>
        </div>
        <div>
          <dt>الرسوم السنوية</dt>
          <dd>{card.firstYearFree && card.annualFee ? `${fee} (الأولى مجاناً)` : fee}</dd>
        </div>
      </dl>
      <div className="crow-acts">
        <Link href={href} className="btn-outline crow-go" onClick={onLinkClick} data-testid={`link-card-row-${card.id}`}>
          التفاصيل
        </Link>
        <button
          type="button"
          className={`crow-compare${compared ? " is-on" : ""}`}
          aria-pressed={compared}
          onClick={() => {
            toggleCard(card.id, !compared);
            trackEvent("compare_toggle", { card: card.id, on: !compared, where: "cards_list" });
          }}
          data-testid={`button-compare-card-${card.id}`}
        >
          {compared ? <Check size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
          {compared ? "مضافة للمقارنة" : "أضف للمقارنة"}
        </button>
      </div>
    </article>
  );
}

/** What a row shows as its main figure: the net value a year when there is one, else the card's reward. */
export function rowFigure(card: CreditCard): { label: string; value: string; money?: true } {
  if (card.catalogNetValue != null) return { label: "ترجّع لك بالسنة", value: `${formatSAR(card.catalogNetValue)}`, money: true };
  const r = rewardSummary(card);
  if (r.kind === "miles" && r.value) return { label: "الأميال", value: r.value };
  if (r.kind === "points" && r.value) return { label: "النقاط", value: r.value };
  if (r.kind === "cashback" && r.value) return { label: "الكاش باك", value: r.value };
  return { label: "المكافآت", value: "بدون مكافآت" };
}
