import { useMemo, useState } from "react";
import { KButton, KLabel, KPic } from "@/components/kit";
import { PageBand } from "@/components/rp/shell";
import { PointsStores, SHARE_LINE, useStores } from "@/components/rp/wallet-hub";
import { trackEvent } from "@/lib/analytics";
import { usePageMeta } from "@/lib/page-meta";
import { REWARD_EXAMPLES, REWARD_KIND_AR, rewardPoints, type RewardKind } from "@/lib/reward-examples";
import "@/components/rp/my-wallet.css";
import "@/components/rp/rewards-shop.css";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const KINDS: RewardKind[] = ["shop", "travel", "ride"];

/**
 * «بدّل نقاطك» (/rewards), 18 Nov 2026 (Nasser, 21:05: «حط لنا صفحة لاستبدال النقاط، حط جوائز مرة قيمة»).
 *
 * Nobody can earn or spend points yet: no store and no rewards supplier has signed, and accounts are closed. So the
 * balance is 0, every reward is «مثال», and the page says «قريباً» instead of offering a button. The rewards are worth
 * exactly their points at 100 to the riyal. No welcome bonus, levels or draws (Architect, 18 Nov 2026). The 80% share
 * is Nasser's (21:05); the share published on the site: verify with a professional.
 */
export function RewardsShopPage() {
  usePageMeta({
    title: "بدّل نقاط ريال+",
    description: "مكافآت تبدّلها بنقاط ريال+: بطاقات هدايا ورصيد سفر. كل 100 نقطة = 1 ريال، وتجمعها لما تتسوّق عن طريق ريال+ بأي بطاقة.",
  });
  const stores = useStores();
  const bySlug = useMemo(() => new Map((stores ?? []).map((s) => [s.slug, s])), [stores]);
  const [kind, setKind] = useState<RewardKind | null>(null);
  const list = REWARD_EXAMPLES.filter((r) => kind == null || r.kind === kind);

  return (
    <div className="rws-page" dir="rtl">
      <PageBand tone="band" title="بدّل نقاطك" dek="مكافآت تبدّلها بنقاط ريال+. كل 100 نقطة = 1 ريال." crumbs={[{ label: "المكافآت" }]} disclosure={false} />
      <div className="rp-container rws-wrap">
        <section className="k k-points rws-hero" aria-labelledby="rws-hero-t" data-testid="rewards-hero">
          <div className="k-points-head">
            <h2 id="rws-hero-t" className="k-section-title">
              نقاطك
            </h2>
            <KLabel>قريباً</KLabel>
          </div>
          <p className="k-points-balance">
            <span className="k-points-coin" aria-hidden />
            <b>0</b> نقطة ريال+
          </p>
          <p className="k-points-line rws-share">{SHARE_LINE}</p>
          <p className="k-text">
            تسوّق من المتاجر عن طريق ريال+ بأي بطاقة، والمتجر يعطينا عمولة. نعطيك 80% منها نقاط ريال+، فوق خصم البنك ومكافأة بطاقتك، وسعرك ما
            يتغيّر.
          </p>
          <p className="k-text">لين الحين ما وقّعنا مع أي متجر، فالنقاط ما تنكسب للحين. المكافآت تحت أمثلة على اللي بتقدر تبدّله.</p>
          <div className="k-row">
            <KButton href="/shops" testId="link-rewards-shops">
              اختر متجر
            </KButton>
          </div>
        </section>

        <section className="rws-section" aria-labelledby="rws-list-t">
          {/* «اللمسة»: «مثال» once, in the heading (Design, 18 Nov 2026). */}
          <div className="rws-head">
            <h2 id="rws-list-t" className="k-section-title">
              المكافآت
            </h2>
            <KLabel>كلها مثال، قريباً</KLabel>
          </div>
          <div className="rws-chips" role="group" aria-label="نوع المكافأة">
            <button type="button" className={`mw-chip${kind == null ? " is-on" : ""}`} aria-pressed={kind == null} onClick={() => setKind(null)} data-testid="button-rewards-kind-all">
              كل المكافآت
            </button>
            {KINDS.map((k) => (
              <button
                type="button"
                key={k}
                className={`mw-chip${kind === k ? " is-on" : ""}`}
                aria-pressed={kind === k}
                onClick={() => {
                  setKind(kind === k ? null : k);
                  trackEvent("rewards_kind", { kind: k });
                }}
                data-testid={`button-rewards-kind-${k}`}
              >
                {REWARD_KIND_AR[k]}
              </button>
            ))}
          </div>
          <ul className="rws-grid" data-testid="list-rewards">
            {list.map((r) => {
              const store = bySlug.get(r.storeSlug);
              return (
                <li key={r.id} className="rws-item" data-testid={`reward-${r.id}`}>
                  <span className="rws-logo">
                    <KPic src={store?.imageUrl ?? null} name={store?.nameAr ?? r.nameAr} />
                  </span>
                  <span className="rws-name">{r.nameAr}</span>
                  <b className="rws-value">{fmt(r.valueSar)} ريال</b>
                  <span className="rws-cost">
                    <span className="k-points-coin" aria-hidden />
                    <b>{fmt(rewardPoints(r))} نقطة</b>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rws-section" aria-labelledby="rws-how-t">
          <h2 id="rws-how-t" className="k-section-title">
            كيف تجمع النقاط؟
          </h2>
          <ol className="rws-steps">
            <li>
              <b>اختر المتجر من ريال+</b>
              <span>من صفحة المتاجر أو صفحة العروض، واضغط «روح ل…».</span>
            </li>
            <li>
              <b>اشترِ بأي بطاقة</b>
              <span>خصم البنك ومكافأة بطاقتك تبقى لك كاملة.</span>
            </li>
            <li>
              <b>تنزل نقاطك</b>
              <span>تظهر معلّقة أول، وتتأكد لما يعتمد المتجر طلبك.</span>
            </li>
            <li>
              <b>بدّلها هنا</b>
              <span>كل 100 نقطة = 1 ريال.</span>
            </li>
          </ol>
        </section>

        <PointsStores from="rewards" />
      </div>
    </div>
  );
}
