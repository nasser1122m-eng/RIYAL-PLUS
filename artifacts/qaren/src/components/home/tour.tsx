import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { RayyanFace } from "@/components/rp/rayyan-face";
import { trackEvent } from "@/lib/analytics";

import "./tour.css";

/**
 * The walk through a page (28 Nov 2026, the owner: «البوب اب يسوي سهم يأشّر على كل جزء، وش ميزته ووش يورّينا… لما يخلص
 * تعبئة وتطلع النتيجة»). Ryal+ points at one part of the page at a time: the part is lit, the rest is dimmed, and a
 * bubble with an arrow says what the part is and what it shows. «التالي» moves to the next part.
 *
 * It opens by itself once per browser, the first time the page's result is on screen; after that the side button
 * «اسأل ريال+» (TourButton) opens it again whenever he wants. A part that is not on the page is skipped.
 */
export interface TourStep {
  /** A CSS selector for the part; the first match is the part. */
  target: string;
  title: string;
  text: string;
}

const key = (id: string) => `rp-tour-${id}`;
const EVENT = "rp-tour-start";

function seen(id: string): boolean {
  try {
    return window.localStorage.getItem(key(id)) === "1";
  } catch {
    return false;
  }
}
function markSeen(id: string): void {
  try {
    window.localStorage.setItem(key(id), "1");
  } catch {
    // Kept for this page only.
  }
}

/** Open the walk `id` now (the side button, or a link on the page). */
export function startTour(id: string): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: id }));
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 8;
const GAP = 14;

export function Tour({ id, steps, when }: { id: string; steps: TourStep[]; when: boolean }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [live, setLive] = useState<TourStep[]>([]);
  const [box, setBox] = useState<Box | null>(null);
  const [place, setPlace] = useState<{ top: number; arrowX: number; above: boolean } | null>(null);
  const bubble = useRef<HTMLDivElement | null>(null);
  const next = useRef<HTMLButtonElement | null>(null);

  const begin = useCallback((): boolean => {
    const there = steps.filter((s) => document.querySelector(s.target));
    if (there.length === 0) return false;
    setLive(there);
    setAt(0);
    setOpen(true);
    trackEvent("tour_open", { id });
    return true;
  }, [id, steps]);

  // Once per browser, a moment after the result is on screen (so its parts have their place).
  useEffect(() => {
    if (!when || seen(id)) return;
    // The page's parts may come a little later (its figures are being read): look again for a while.
    let tries = 0;
    const t = window.setInterval(() => {
      tries += 1;
      if (begin() || tries >= 12) window.clearInterval(t);
    }, 800);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [when, id]);

  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent<string>).detail === id) begin();
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, [id, begin]);

  const close = useCallback(
    (done: boolean) => {
      setOpen(false);
      setBox(null);
      setPlace(null);
      markSeen(id);
      trackEvent(done ? "tour_done" : "tour_skip", { id, at });
    },
    [id, at],
  );

  const step = open ? live[at] : undefined;

  // Bring the part into view, then measure it; measure again whenever the page moves or changes size.
  useLayoutEffect(() => {
    if (!step) return;
    const el = document.querySelector<HTMLElement>(step.target);
    if (!el) return;
    const head = document.querySelector<HTMLElement>(".rp-shell-header")?.getBoundingClientRect().bottom ?? 0;
    const r0 = el.getBoundingClientRect();
    const quiet = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: Math.max(0, window.scrollY + r0.top - Math.max(head, 0) - 20), behavior: quiet ? "auto" : "smooth" });
    const measure = () => {
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const vw = document.documentElement.clientWidth;
      const foot = document.querySelector<HTMLElement>(".rp-mobile-nav")?.getBoundingClientRect();
      const floor = foot && foot.height > 0 && foot.top < vh ? foot.top : vh;
      const top = Math.max(r.top - PAD, 4);
      const bottom = Math.min(r.bottom + PAD, floor - 4);
      const left = Math.max(r.left - PAD, 4);
      const right = Math.min(r.right + PAD, vw - 4);
      const b: Box = { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
      setBox(b);
      const h = bubble.current?.offsetHeight ?? 190;
      const w = bubble.current?.offsetWidth ?? Math.min(360, vw - 24);
      const bubbleLeft = Math.min(Math.max(12, b.left + b.width / 2 - w / 2), vw - w - 12);
      const below = b.top + b.height + GAP;
      const above = b.top - GAP - h;
      const fitsBelow = below + h <= floor - 8;
      const fitsAbove = above >= 8;
      const topAt = fitsBelow ? below : fitsAbove ? above : Math.max(8, floor - h - 12);
      const centre = b.left + b.width / 2 - bubbleLeft;
      setPlace({ top: topAt, arrowX: Math.min(Math.max(26, centre), w - 26), above: !fitsBelow && fitsAbove });
      if (bubble.current) bubble.current.style.left = `${bubbleLeft}px`;
    };
    measure();
    const timers = [120, 320, 620].map((ms) => window.setTimeout(measure, ms));
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [step]);

  useEffect(() => {
    if (!open) return;
    next.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, at, close]);

  if (!open || !step) return null;
  const last = at === live.length - 1;
  return createPortal(
    <div className="tr" dir="rtl" data-testid={`tour-${id}`}>
      <button type="button" className="tr-shade" aria-label="أغلق الشرح" tabIndex={-1} onClick={() => close(false)} />
      {box ? <div className="tr-light" style={{ top: box.top, left: box.left, width: box.width, height: box.height }} aria-hidden /> : null}
      <div ref={bubble} className={`tr-bubble${place?.above ? " is-above" : ""}`} role="dialog" aria-modal="true" aria-labelledby={`tr-t-${id}`} aria-describedby={`tr-d-${id}`} style={{ top: place?.top ?? -9999, visibility: place ? "visible" : "hidden" }}>
        <i className="tr-arrow" style={{ left: place?.arrowX ?? 40 }} aria-hidden />
        <div className="tr-head">
          <span className="tr-face" aria-hidden>
            <RayyanFace size={36} />
          </span>
          <b id={`tr-t-${id}`}>{step.title}</b>
          <small data-testid="tour-count">
            {at + 1} من {live.length}
          </small>
        </div>
        <p id={`tr-d-${id}`}>{step.text}</p>
        <div className="tr-foot">
          <button type="button" className="tr-skip" onClick={() => close(false)} data-testid="tour-skip">
            تخطّي
          </button>
          <span className="tr-move">
            {at > 0 ? (
              <button type="button" className="tr-back" onClick={() => setAt(at - 1)} data-testid="tour-back">
                السابق
              </button>
            ) : null}
            <button ref={next} type="button" className="tr-next" onClick={() => (last ? close(true) : setAt(at + 1))} data-testid="tour-next">
              {last ? "تمام" : "التالي"}
            </button>
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The side button on every service page: «اسأل ريال+» opens the page's walk again. */
export function TourButton({ id, label = "اسأل ريال+" }: { id: string; label?: string }) {
  return (
    <button type="button" className="tr-ask" onClick={() => startTour(id)} aria-label={`${label}: اشرح لي الصفحة`} data-testid={`button-tour-${id}`}>
      <RayyanFace size={28} /> <span>{label}</span>
    </button>
  );
}
