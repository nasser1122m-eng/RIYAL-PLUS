import { KButton, KLabel } from "@/components/kit";
import { trackEvent } from "@/lib/analytics";

import "./demo.css";

/**
 * The home page's door to the money agent's demo (20 Nov 2026). Nasser built the demo for investors and then asked
 * to see it on the site itself. It says plainly what it is: a demo, on a sample customer, with real card figures.
 */
export function AgentTeaser() {
  return (
    <section className="hf-wrap demo-teaser" aria-labelledby="demo-teaser-title" data-testid="home-agent">
      <div className="k k-card k-card--framed">
        <p className="k-row">
          <KLabel>جديد</KLabel>
          <KLabel>عرض تجريبي</KLabel>
        </p>
        <h2 id="demo-teaser-title" className="demo-teaser-title">
          كم ريال ضاع عليك هالسنة؟
        </h2>
        <p className="k-text">وكيل ريالاتك يقرأ كشف حسابك لآخر 3 شهور، ويقول لك كم ضاع عليك وكيف يرجع، ويراجع اشتراكاتك ويقترح بدائل أرخص. جرّبه الحين بعميل نموذجي وأرقام بطاقات حقيقية.</p>
        <KButton href="/demo" onClick={() => trackEvent("agent_demo_open", { from: "home" })} testId="link-home-agent">
          جرّب وكيلك
        </KButton>
      </div>
    </section>
  );
}
