import type { MouseEvent } from "react";
import { Check, Columns2 } from "lucide-react";
import { Link } from "wouter";
import type { CreditCard } from "@workspace/api-client-react";
import { rewardSummary } from "@/lib/card-reward";
import { formatSAR } from "@/lib/format";
import { useCompare } from "@/hooks/use-compare";
import { trackEvent } from "@/lib/analytics";
import { CardRender } from "./primitives";
import "./card-row.css";
import { CardShopPointsPill } from "@/components/rp/card-shop-points";
import { shortCardName } from "@/lib/offer-words";

/**
 * One card as a row of the cards list (15 Nov 2026): the picture, the name, the bank, its net value a year for the
 * reference spend (or its reward when it has no riyal value), the annual fee, «التفاصيل» and «أضف للمقارنة».
 */
export function CardRow({ card, rank, figure, onLinkClick }: { card: CreditCard; rank: number; figure: { label: string; value: string; money?: boolean }; onLinkClick?: (e: MouseEvent<HTMLAnchorElement>) => void }) {
  const href = `/cards/${card.slug}`;
  const { cardIds, toggleCard } = useCompare();
  const compared = cardIds.includes(card.id);
  // «اللمسة» (Design board 14, 18 Nov 2026): the fee under the figure, in words.
  const fee =
    card.annualFee == null
      ? "رسومها غير معلنة"
      : card.annualFee === 0
        ? "بدون رسوم"
        : card.firstYearFree
          ? `رسومها ${formatSAR(card.annualFee)} (الأولى مجاناً)`
          : `رسومها ${formatSAR(card.annualFee)}`;
  // Loop 1.2: the bank's short name first («الراجحي بلاتينيوم»), so the row needs no bank line of its own.
  const name = shortCardName(card.nameAr, card.bank.slug);
  return (
    <article className="crow" data-testid={`card-row-${card.id}`} aria-label={`${name}، ${card.bank.nameAr}`}>
      <span className="crow-rank" aria-hidden>
        {rank}
      </span>
      <Link href={href} className="crow-art" tabIndex={-1} aria-hidden onClick={onLinkClick}>
        <CardRender color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={card.imageUrl} network={card.network} tier={card.tier} size="sm" className="rp-card-art" />
      </Link>
      <div className="crow-id">
        <h3>
          <Link href={href} onClick={onLinkClick}>
            {name}
          </Link>
        </h3>
        {/* 18 Nov 2026 (Nasser): Riyal+ points come on top of every card's own reward. */}
        <CardShopPointsPill />
      </div>
      <div className="crow-figure">
        <span className="crow-figure-k">{figure.label}</span>
        <b className={figure.money ? "crow-figure-v is-money" : "crow-figure-v"}>{figure.value}</b>
        <span className="crow-figure-fee">{fee}</span>
      </div>
      <div className="crow-acts">
        <Link href={href} className="crow-go" onClick={onLinkClick} data-testid={`link-card-row-${card.id}`}>
          التفاصيل
        </Link>
        <button
          type="button"
          className={`crow-compare${compared ? " is-on" : ""}`}
          aria-pressed={compared}
          aria-label={compared ? "مضافة للمقارنة، شيلها" : "أضف للمقارنة"}
          title={compared ? "مضافة للمقارنة" : "أضف للمقارنة"}
          onClick={() => {
            toggleCard(card.id, !compared);
            trackEvent("compare_toggle", { card: card.id, on: !compared, where: "cards_list" });
          }}
          data-testid={`button-compare-card-${card.id}`}
        >
          {compared ? <Check size={18} aria-hidden /> : <Columns2 size={18} aria-hidden />}
        </button>
      </div>
    </article>
  );
}

/** What a row shows as its main figure: the net value a year when there is one, else the card's reward. */
export function rowFigure(card: CreditCard): { label: string; value: string; money?: true } {
  if (card.catalogNetValue != null) {
    // Whole riyals, as on the card's own page and its group. A card whose fee is above its reward costs him:
    // it says so in words, with no minus sign and no green.
    const net = Math.round(card.catalogNetValue);
    return net < 0 ? { label: "تكلّفك بالسنة", value: formatSAR(-net) } : { label: "ترجع لك بالسنة", value: formatSAR(net), money: true };
  }
  const r = rewardSummary(card);
  if (r.kind === "miles" && r.value) return { label: "الأميال", value: r.value };
  if (r.kind === "points" && r.value) return { label: "النقاط", value: r.value };
  if (r.kind === "cashback" && r.value) return { label: "الكاش باك", value: r.value };
  return { label: "المكافآت", value: "بدون مكافآت" };
}
