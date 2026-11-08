import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import type { CreditCard } from "@workspace/api-client-react";
import { formatSAR } from "@/lib/format";
import { cardApplyTarget, trackCardApplyClick } from "@/lib/apply-link";
import "./box.css";

/**
 * Sticky «قدّم الآن» on the card page (business brief B5, 2026-11-04). Phones only (hidden ≥768px in CSS):
 * appears once the verdict box's own primary link has scrolled above the viewport, carries the card's short
 * name, the published annual fee and the honest «على موقع …» line, and goes to the same tagged apply target.
 * Never rendered without an apply target, and it yields to the compare tray so only one fixed bar shows.
 */
export function StickyApplyBar({ card, anchor = '[data-testid="link-verdict-apply"]', hidden = false }: { card: CreditCard; anchor?: string; hidden?: boolean }) {
  const apply = cardApplyTarget(card);
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const el = document.querySelector(anchor);
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setPassed(!entry.isIntersecting && entry.boundingClientRect.top < 0), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [anchor, card.id]);
  if (!apply || hidden || !passed) return null;
  const fee = card.annualFee == null ? "غير معلن" : card.annualFee === 0 ? "بدون رسوم" : formatSAR(card.annualFee);
  return (
    <div className="rp-apply-bar" data-testid="card-apply-bar" role="region" aria-label={`قدّم الآن على ${card.nameAr}`}>
      <div className="rp-apply-bar-text">
        <b>{card.nameAr}</b>
        <span>الرسوم السنوية: {fee}</span>
        <small>على موقع <bdi>{apply.siteLabel}</bdi></small>
      </div>
      <a
        href={apply.href}
        target="_blank"
        rel="noopener"
        className="rp-box-apply"
        data-testid="link-apply-card-sticky"
        onClick={() => trackCardApplyClick(card, "card_page", "apply", apply.destination)}
      >
        قدّم الآن <ExternalLink size={16} aria-hidden />
      </a>
    </div>
  );
}
