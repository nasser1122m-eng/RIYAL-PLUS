import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { RayyanFace } from "./rayyan-face";
import { trackEvent } from "@/lib/analytics";
import "./rayyan-promo.css";

const STARTS = [5000, 8000, 12000];

/**
 * Rayyan on the cards pages: a chat-bubble band that opens the conversation, with the first answer
 * (monthly spend) one tap away. `compact` is the slim line used above a filtered list.
 */
export function RayyanPromo({ compact = false, where }: { compact?: boolean; where: string }) {
  const go = (total?: number) => trackEvent("rayyan_promo_click", { where, total: total ?? 0 });
  if (compact) {
    return (
      <Link href="/rayyan" className="ryp ryp-compact" data-testid="link-rayyan-compact" onClick={() => go()}>
        <RayyanFace size={32} />
        <span>
          <b>محتار؟</b> ريّان يرتّب لك هالبطاقات على صرفك، بدون راتب
        </span>
        <ArrowLeft size={18} aria-hidden />
      </Link>
    );
  }
  return (
    <section className="ryp" aria-label="اسأل ريّان" data-testid="rayyan-promo">
      <div className="ryp-face">
        <RayyanFace size={56} />
      </div>
      <div className="ryp-body">
        <p className="ryp-bubble">هلا، أنا ريّان. قل لي كم تصرف بالشهر، وأقول لك أي بطاقة ترجع لك أكثر بالريال، بدون ما أسألك عن راتبك.</p>
        <div className="ryp-starts">
          <span>كم تصرف بالشهر تقريباً؟</span>
          {STARTS.map((t) => (
            <Link key={t} href={`/rayyan?total=${t}`} className="ryp-chip" onClick={() => go(t)} data-testid={`link-rayyan-start-${t}`}>
              {t.toLocaleString("en-US")}
            </Link>
          ))}
          <Link href="/rayyan" className="ryp-go" onClick={() => go()} data-testid="link-rayyan-open">
            سولف مع ريّان <ArrowLeft size={16} aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

/** A floating «اسأل ريّان» bubble for the cards pages, above the phone tab bar. */
export function RayyanFab({ where }: { where: string }) {
  return (
    <Link href="/rayyan" className="ryp-fab" aria-label="اسأل ريّان عن أفضل بطاقة لك" data-testid="link-rayyan-fab" onClick={() => trackEvent("rayyan_fab_click", { where })}>
      <RayyanFace size={40} />
      <span>اسأل ريّان</span>
    </Link>
  );
}
