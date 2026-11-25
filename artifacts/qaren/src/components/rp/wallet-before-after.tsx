import type { CreditCard } from "@workspace/api-client-react";

import { categoryIcon } from "@/components/rp/category-icon";
import { num, type Holdings } from "@/lib/my-wallet";
import { shortCardName } from "@/lib/offer-words";

/**
 * «قبل وبعد» on «محفظتي» (the owner, 25 Nov 2026: «نوريه كيف كانت استفادته من بطاقاته القديمة وكيف بتصير بعد
 * اقتراحنا»). Shown when he holds a card and the suggested wallet returns more: his cards' yearly figure beside the
 * suggested wallet's, the difference, and for each kind of spending the card and rate he pays with now against the
 * ones we suggest. Every figure is the same reply the page already holds (POST /api/advisor/holdings).
 */
const rate = (pct: number | null) => (pct == null ? "" : `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`);

export function BeforeAfter({ heldNet, sugNet, heldH, sugH, byId }: { heldNet: number; sugNet: number; heldH: Holdings | null; sugH: Holdings | null; byId: Map<number, CreditCard> }) {
  const gap = sugNet - heldNet;
  if (gap < 1) return null;
  const top = Math.max(sugNet, Math.abs(heldNet), 1);
  const before = new Map((heldH?.guide ?? []).map((g) => [g.category, g]));
  const rows = (sugH?.guide ?? [])
    .filter((g) => g.monthly > 0)
    .map((after) => ({ after, was: before.get(after.category) }))
    .filter(({ after, was }) => !was || was.cardId !== after.cardId || was.ratePct !== after.ratePct)
    .slice(0, 6);
  const name = (id: number) => {
    const c = byId.get(id);
    return c ? shortCardName(c.nameAr, c.bank.slug) : "";
  };
  return (
    <section className="wba" aria-labelledby="wba-t" data-testid="wallet-before-after">
      <h2 id="wba-t" className="k-section-title">
        قبل وبعد
      </h2>
      <div className="wba-bars">
        <div className="wba-bar wba-bar--was">
          <span>بطاقاتك الحين</span>
          <i style={{ inlineSize: `${Math.max(6, (Math.max(0, heldNet) / top) * 100)}%` }} aria-hidden />
          <b>{heldNet < 0 ? `تكلّفك ${num(-heldNet)}` : `ترجع لك ${num(heldNet)}`} <small>ريال بالسنة</small></b>
        </div>
        <div className="wba-bar wba-bar--new">
          <span>بعد اقتراحنا</span>
          <i style={{ inlineSize: `${Math.max(6, (sugNet / top) * 100)}%` }} aria-hidden />
          <b>ترجع لك {num(sugNet)} <small>ريال بالسنة</small></b>
        </div>
      </div>
      <p className="wba-gap" data-testid="text-wallet-before-after-gap">
        الفرق <b>+{num(gap)}</b> ريال بالسنة، على نفس صرفك، بعد الرسوم.
      </p>
      {rows.length > 0 ? (
        <div className="wba-table" role="table" aria-label="وش يتغيّر في كل نوع صرف">
          <div className="wba-row wba-row--head" role="row">
            <span role="columnheader">نوع الصرف</span>
            <span role="columnheader">الحين</span>
            <span role="columnheader">بعد اقتراحنا</span>
          </div>
          {rows.map(({ after, was }) => {
            const Icon = categoryIcon(after.category);
            return (
              <div className="wba-row" role="row" key={after.category}>
                <span role="cell" className="wba-cat">
                  {Icon ? <Icon aria-hidden /> : null}
                  {after.categoryAr}
                </span>
                <span role="cell" className="wba-was">
                  {was ? (
                    <>
                      {name(was.cardId)} <em dir="ltr">{rate(was.ratePct)}</em>
                    </>
                  ) : (
                    "ما لها بطاقة"
                  )}
                </span>
                <span role="cell" className="wba-new">
                  {name(after.cardId)} <em dir="ltr">{rate(after.ratePct)}</em>
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
