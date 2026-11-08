import { useEffect, useState, type ReactNode } from "react";
import { ArrowDown } from "lucide-react";
import "./insurance-box.css";

/**
 * «إجاباتك»: the few questions that move the insurance estimate, compact and at the top.
 * Keeps the `estimate-panel` test id of the shared `EstimatePanel` it replaces on this page.
 */
export function InsuranceAnswers({ title = "إجاباتك", note, children }: { title?: string; note?: string; children: ReactNode }) {
  return (
    <section className="ia" aria-labelledby="ia-title" data-testid="estimate-panel">
      <div className="ia-head">
        <h2 id="ia-title">{title}</h2>
        {note && <p>{note}</p>}
      </div>
      <div className="ia-fields">{children}</div>
    </section>
  );
}

/**
 * Phone only: while the winner box is still below the screen, a small bar shows the current answer
 * and jumps to it. It disappears as soon as the box is on screen or above it. No animation.
 */
export function InsuranceJumpBar({ targetId, name, value, hidden = false }: { targetId: string; name: string; value: string | null; hidden?: boolean }) {
  const [below, setBelow] = useState(false);
  useEffect(() => {
    const el = document.getElementById(targetId);
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      setBelow(!entry.isIntersecting && entry.boundingClientRect.top > 0);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [targetId]);
  if (hidden || !below) return null;
  const jump = () => {
    const el = document.getElementById(targetId);
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    el.focus({ preventScroll: true });
  };
  return (
    <div className="ib-jump" data-testid="bar-insurance-jump">
      <span className="ib-jump-txt">
        <small>الأنسب لإجاباتك</small>
        <b><bdi>{name}</bdi>{value ? <> · {value}</> : null}</b>
      </span>
      <button type="button" className="ib-jump-btn" onClick={jump} data-testid="button-insurance-jump">
        شوف النتيجة <ArrowDown size={16} aria-hidden />
      </button>
    </div>
  );
}
