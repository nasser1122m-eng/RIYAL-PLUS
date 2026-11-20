import { useMemo } from "react";
import { Link } from "wouter";
import { SHARE_LINE, useStores } from "@/components/rp/wallet-hub";
import { formatPercent } from "@/lib/format";
import { PointsCoin } from "@/components/rp/points-coin";
import "./card-shop-points.css";

/** The most any store gives in Riyal+ points, as a share of the purchase, and whether that is an example rate. */
export function useTopShopPoints(): { rate: number; example: boolean } | null {
  const stores = useStores();
  return useMemo(() => {
    let best: { rate: number; example: boolean } | null = null;
    for (const s of stores ?? []) if (s.points && (!best || s.points.rate > best.rate)) best = { rate: s.points.rate, example: s.points.example };
    // Hidden until the points are real (POINTS_SHOWN): the stores arrive here with no points, so nothing is drawn.
    return best;
  }, [stores]);
}

/**
 * 18 Nov 2026 (Nasser, 21:05: «حتى على البطاقات حط أن فيه نقاط ترجع لك»): on a card's row, a gold line saying Riyal+
 * points come on top of the card's own reward, up to the best store's rate. «اللمسة» (Design board 14): the coin and
 * plain words, no box; the list says «مثال» once, above the rows (`useTopShopPoints().example`).
 * Nothing shows when no store has points.
 */
export function CardShopPointsPill() {
  const top = useTopShopPoints();
  if (!top) return null;
  return (
    <span className="csp-pill" data-testid="card-shop-points-pill">
      <PointsCoin size={16} />
      <span>+ نقاط ريال+ حتى {formatPercent(top.rate)}</span>
    </span>
  );
}

/** The same on the card's own page, with how it works, Nasser's line, and where to go next. */
export function CardShopPointsBox() {
  const top = useTopShopPoints();
  if (!top) return null;
  return (
    <div className="csp-box" data-testid="card-shop-points">
      <b className="csp-title">
        <span className="k-points-coin" aria-hidden />
        وفوق مكافأتها: نقاط ريال+
      </b>
      <p>
        تسوّق من المتاجر عن طريق ريال+ بهالبطاقة، ونعطيك نقاط فوق مكافأة البطاقة وخصم البنك: حتى {formatPercent(top.rate)} من مشترياتك
        {top.example ? " (مثال، قريباً)" : ""}. كل 100 نقطة = 1 ريال.
      </p>
      <p className="csp-line">{SHARE_LINE}</p>
      <div className="csp-links">
        <Link href="/shops" data-testid="link-card-shop-points-shops">
          شوف المتاجر
        </Link>
        <Link href="/rewards" data-testid="link-card-shop-points-rewards">
          شوف المكافآت
        </Link>
      </div>
    </div>
  );
}

/**
 * «مثال» once above a list of cards (Design board 14): «ونقاط ريال+ تحت كل بطاقة مثال، قريباً.» while the stores'
 * rates are examples; nothing once they're real, or when no store has points.
 */
export function CardPointsNote() {
  const top = useTopShopPoints();
  if (!top || !top.example) return null;
  return <span className="csp-note"> ونقاط ريال+ تحت كل بطاقة مثال، قريباً.</span>;
}
