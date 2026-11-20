import { KButton, KLabel } from "@/components/kit";
import { trackEvent } from "@/lib/analytics";

import "./demo.css";

/**
 * The home page's door to the wallet's two new parts (20 Nov 2026). It first led to the investors' demo; since
 * Nasser's word at 18:12 («integrate my wallet with your spending and your subscriptions») it leads to «صرفي» and
 * «اشتراكاتي», which run on the visitor's own answers and on the companies' published prices.
 */
export function AgentTeaser() {
  return (
    <section className="hf-wrap demo-teaser" aria-labelledby="demo-teaser-title" data-testid="home-agent">
      <div className="k k-card k-card--framed">
        <p className="k-row">
          <KLabel>جديد</KLabel>
        </p>
        <h2 id="demo-teaser-title" className="demo-teaser-title">
          كم ريال يضيع عليك كل سنة؟
        </h2>
        <p className="k-text">محفظتك صارت تقرأ صرفك: كل نوع صرف كم يرجع لك وكم يضيع، وأي بطاقة تسدّه. وتراجع اشتراكاتك وتوريك عروض منشورة تكلّفك أقل.</p>
        <div className="k-row">
          <KButton href="/my-wallet/spending" onClick={() => trackEvent("agent_demo_open", { from: "home", to: "spend" })} testId="link-home-agent">
            شوف صرفي
          </KButton>
          <KButton variant="link" onPanel href="/my-wallet/subscriptions" onClick={() => trackEvent("agent_demo_open", { from: "home", to: "subs" })} testId="link-home-subs">
            اشتراكاتي
          </KButton>
        </div>
      </div>
    </section>
  );
}
