import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";

import { trackEvent } from "@/lib/analytics";
import { HARVEST } from "@/lib/site-tabs";

import { Seal } from "./seal";

/**
 * The home's hero in «النقش» (the redesign, 19 Nov 2026).
 *
 * The approved words are unchanged: the hook, the title, the line under it and «مجاناً، بدون تسجيل.». Since 20 Nov
 * 2026 (Nasser's builder prompt) the one button reads «احسب حصادي», the name of the page it opens, and the offers box
 * moved to the library. What is new is the seal with a slider: the visitor says about how much he spends a month and
 * the seal shows what a wallet built from nothing returns a year, after fees. The figure is the engine's own answer
 * (GET /api/advisor/estimate-curve), never a number written here; while it loads, or if it fails, no figure shows.
 */
const MIN = 1000;
const MAX = 30000;
const STEP = 500;
const START = 8000;
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

export type Curve = Map<number, number>;
/** The cards of the wallet behind each stop's figure (22 Nov 2026): the engine's own choice, as ids of the catalogue. */
export type CurveCards = Map<number, number[]>;
export function useEstimateCurve(): { curve: Curve | null; cards: CurveCards | null; failed: boolean } {
  const [curve, setCurve] = useState<Curve | null>(null);
  const [cards, setCards] = useState<CurveCards | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/advisor/estimate-curve")
      .then((r) => (r.ok ? (r.json() as Promise<{ points?: unknown }>) : Promise.reject(new Error("bad reply"))))
      .then((d) => {
        if (!alive) return;
        const map: Curve = new Map();
        const held: CurveCards = new Map();
        if (Array.isArray(d.points)) {
          for (const p of d.points as { monthly?: unknown; net?: unknown; cardIds?: unknown }[]) {
            if (typeof p.monthly === "number" && typeof p.net === "number" && p.net > 0) {
              map.set(p.monthly, p.net);
              if (Array.isArray(p.cardIds)) held.set(p.monthly, p.cardIds.filter((id): id is number => typeof id === "number"));
            }
          }
        }
        if (map.size > 0) {
          setCurve(map);
          setCards(held);
        } else setFailed(true);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  return { curve, cards, failed };
}

export function SealHero() {
  const { curve, failed } = useEstimateCurve();
  const [monthly, setMonthly] = useState(START);
  const back = curve?.get(monthly) ?? null;
  const told = useRef(false);
  const slide = (value: number) => {
    setMonthly(value);
    if (!told.current) {
      told.current = true;
      trackEvent("home_seal_slide", {});
    }
  };
  // Stops of the slider the engine gave no figure for (it found no wallet worth holding) show no number.
  const ask = !failed;
  const valueText = useMemo(() => `${fmt(monthly)} ريال بالشهر`, [monthly]);

  return (
    <section className="hf-wrap sl-hero" data-testid="home-my-wallet" aria-labelledby="dh-hero-title">
      <div className="sl-plate" data-seal-area>
        <p className="sl-hook">
          <span>يطلع منك ريال…</span> <span>يرجع لك ريال+</span>
        </p>
        <div className="sl-seal-cell">
          <Seal monthly={monthly} back={back ?? 0} min={MIN} max={MAX}>
            {back != null ? (
              <p className="sl-figure" aria-live="polite" data-testid="text-home-seal-back">
                <b>≈ {fmt(back)}</b>
                <span>ريال بالسنة</span>
              </p>
            ) : null}
          </Seal>
        </div>
        {ask ? (
          <div className="sl-ask">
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
              aria-valuetext={valueText}
              onChange={(e) => slide(Number(e.currentTarget.value))}
              data-testid="range-home-seal"
            />
          </div>
        ) : null}
        <h1 id="dh-hero-title" className="sl-title">
          بطاقتين أو ثلاث، كل وحدة لها دور، وكلها على صرفك.
        </h1>
        <p className="sl-body">ونقول لك وين تطلّع كل وحدة، وكم ترجع لك بالسنة بعد الرسوم.</p>
        <div className="sl-act">
          <Link href={HARVEST} className="sl-cta" data-testid="link-home-my-wallet">
            احسب حصادي
          </Link>
          <p className="sl-free">مجاناً، بدون تسجيل.</p>
        </div>
        {back != null ? <p className="sl-fine">الرقم تقدير، بالبطاقات اللي نقترحها لك، بعد الرسوم. حسب شروط البنك.</p> : null}
      </div>
    </section>
  );
}
