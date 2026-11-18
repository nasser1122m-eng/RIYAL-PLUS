import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { RayyanFace } from "./rayyan-face";
import { trackEvent } from "@/lib/analytics";
import "./rayyan-promo.css";
import { ASK_PUBLIC } from "@/lib/features";

/**
 * Rayyan on the cards pages, just chatting: his face and a speech bubble that opens the conversation.
 * `compact` is the one-line version above a filtered list.
 */
export function RayyanPromo({ compact = false, where }: { compact?: boolean; where: string }) {
  if (!ASK_PUBLIC) return null;
  const go = () => trackEvent("rayyan_promo_click", { where });
  if (compact) {
    return (
      <Link href="/rayyan" className="ryp ryp-compact" data-testid="link-rayyan-compact" onClick={go}>
        <RayyanFace size={36} />
        <span className="ryp-bubble">
          محتار بينها؟ اسأل ريال+ عن أي بطاقة <ArrowLeft size={16} aria-hidden />
        </span>
      </Link>
    );
  }
  return (
    <Link href="/rayyan" className="ryp" aria-label="سولف مع ريال+" data-testid="rayyan-promo" onClick={go}>
      <RayyanFace size={52} />
      <span className="ryp-bubble">
        <b>هلا والله، أنا ريال+!</b>
        اسألني عن أي بطاقة أو بنك. ولو جاوبت أسئلة «صمّم محفظتي» أحسبها لك على صرفك.
        <span className="ryp-go">
          يلا نسولف <ArrowLeft size={16} aria-hidden />
        </span>
      </span>
    </Link>
  );
}

/** A floating «اسأل ريال+» bubble for the cards pages, above the phone tab bar. */
export function RayyanFab({ where }: { where: string }) {
  if (!ASK_PUBLIC) return null;
  return (
    <Link href="/rayyan" className="ryp-fab" aria-label="سولف مع ريال+ عن أفضل بطاقة لك" data-testid="link-rayyan-fab" onClick={() => trackEvent("rayyan_fab_click", { where })}>
      <RayyanFace size={40} />
      <span>اسأل ريال+</span>
    </Link>
  );
}
