import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link } from "wouter";

import { trackEvent } from "@/lib/analytics";
import { HARVEST } from "@/lib/site-tabs";
import { useEstimateCurve } from "@/components/seal/seal-hero";

/**
 * The home's hero in «صافي» (22 Nov 2026, Nasser through the architect's builder prompt: "the figure is the hero").
 *
 * The same hero as «النقش»'s in everything but its drawing: the approved words (the hook, the title, the line under
 * it, «مجاناً، بدون تسجيل.», the fine line), the one button «احسب حصادي», the slider and its event, and the engine's
 * own yearly figure (GET /api/advisor/estimate-curve), never a number written here. What is gone is the seal; what
 * is new is the order: the figure first and largest, the slider under it, then the button, so the three are on the
 * first screen of a phone, and the title reads under them.
 */
const MIN = 1000;
const MAX = 30000;
const STEP = 500;
const START = 8000;
const COUNT_MS = 700;
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * The figure counts up once, the first time it has a value; after that it follows the slider at once. It never
 * waits on motion to show: a visitor who asks for less motion, a page that is not on screen, and a browser that
 * draws no frames all get the figure itself.
 */
function useCountOnce(target: number | null): number | null {
  const [shown, setShown] = useState<number | null>(null);
  const counted = useRef(false);
  useEffect(() => {
    if (target == null) {
      setShown(null);
      return;
    }
    const still = typeof window === "undefined" || document.visibilityState !== "visible" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (counted.current || still) {
      counted.current = true;
      setShown(target);
      return;
    }
    counted.current = true;
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / COUNT_MS);
      // Ease out: quick at first, settling on the figure.
      setShown(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // No frames drawn (a page kept in the background): the figure still arrives.
    const cap = window.setTimeout(() => setShown(target), COUNT_MS + 400);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(cap);
    };
  }, [target]);
  return shown;
}

export function SafiHero() {
  const { curve, failed } = useEstimateCurve();
  const [monthly, setMonthly] = useState(START);
  const back = curve?.get(monthly) ?? null;
  const shown = useCountOnce(back);
  const told = useRef(false);
  const slide = (value: number) => {
    setMonthly(value);
    if (!told.current) {
      told.current = true;
      trackEvent("home_seal_slide", {});
    }
  };
  const ask = !failed;
  const valueText = useMemo(() => `${fmt(monthly)} ريال بالشهر`, [monthly]);
  const fill = { "--sf-fill": `${((monthly - MIN) / (MAX - MIN)) * 100}%` } as CSSProperties;

  return (
    <section className="hf-wrap sf-hero" data-testid="home-my-wallet" aria-labelledby="dh-hero-title">
      <div className="sf-hero-in">
        <p className="sf-hook">
          <span>يطلع منك ريال…</span> <span>يرجع لك ريال+</span>
        </p>
        <div className="sf-hero-card">
          {/* The figure's place is kept while it loads, so nothing under it jumps when it arrives. */}
          <div className="sf-figure">
            {back != null && shown != null ? (
              <p aria-live="polite" data-testid="text-home-seal-back" style={{ display: "contents" }}>
                <b>≈ {fmt(shown)}</b>
                <span>ريال بالسنة</span>
              </p>
            ) : null}
          </div>
          {ask ? (
            <div className="sf-ask">
              <label htmlFor="sl-range">
                <span>كم تصرف بالبطاقة بالشهر تقريباً؟</span>
                <b data-testid="text-home-seal-monthly">{fmt(monthly)} ريال</b>
              </label>
              <input
                id="sl-range"
                type="range"
                min={MIN}
                max={MAX}
                step={STEP}
                value={monthly}
                style={fill}
                aria-valuetext={valueText}
                onChange={(e) => slide(Number(e.currentTarget.value))}
                data-testid="range-home-seal"
              />
            </div>
          ) : null}
          <div className="sf-act">
            <Link href={HARVEST} className="sf-cta" data-testid="link-home-my-wallet">
              احسب حصادي
            </Link>
            <p className="sf-free">مجاناً، بدون تسجيل.</p>
          </div>
        </div>
        <h1 id="dh-hero-title" className="sf-title">
          بطاقتين أو ثلاث، كل وحدة لها دور، وكلها على صرفك.
        </h1>
        <p className="sf-body">ونقول لك وين تطلّع كل وحدة، وكم ترجع لك بالسنة بعد الرسوم.</p>
        {back != null ? <p className="sf-fine">الرقم تقدير، بالبطاقات اللي نقترحها لك، بعد الرسوم. حسب شروط البنك.</p> : null}
      </div>
    </section>
  );
}
