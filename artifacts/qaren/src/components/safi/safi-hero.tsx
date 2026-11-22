import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link } from "wouter";
import type { CreditCard } from "@workspace/api-client-react";

import { trackEvent } from "@/lib/analytics";
import { smallCardPicture } from "@/lib/card-assets";
import { HARVEST } from "@/lib/site-tabs";
import { CardRender } from "@/components/rp/primitives";
import { useEstimateCurve } from "@/components/seal/seal-hero";

/**
 * The home's hero in «صافي» (22 Nov 2026; Nasser through the Head of Design's prompt: white, and not boring).
 *
 * What stops the eye is real: the cards themselves, laid out like a hand of paper on white, and the figure they
 * return. The cards are not chosen here. They are the wallet the engine builds for the monthly spend he slides to
 * (GET /api/advisor/estimate-curve: each stop carries its figure and its cards), so the picture and the number always
 * say the same thing, and a card joins or leaves the hand as the spend changes.
 *
 * The approved words are unchanged: the hook, the figure's unit, the slider's question, «احسب حصادي», «مجاناً، بدون
 * تسجيل.», the title, the line under it and the fine line. The slider's event is unchanged too.
 *
 * No big figure without a line that says what it is: the fine line («الرقم تقدير، بالبطاقات اللي نقترحها لك…») sits
 * directly under the figure, between the cards it speaks of and the slider that moves it.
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

/**
 * One card of the hand: its real picture, from the smaller copy kept for the first screen (an eighth of the
 * original's weight); the original if the copy is not there; and the catalogue's drawn face for a card with no
 * picture at all.
 */
function HandFace({ card }: { card: CreditCard }) {
  const original = card.imageUrl?.trim() ?? "";
  const [src, setSrc] = useState(() => smallCardPicture(original) ?? original);
  const [drawn, setDrawn] = useState(original === "");
  if (drawn) return <CardRender size="sm" color={card.cardArtColor} bankName={card.bank.nameAr} bank={card.bank} cardName={card.nameAr} imageUrl={null} network={card.network} tier={card.tier} />;
  return <img className="sf-fan-img" src={src} alt="" decoding="async" draggable={false} onError={() => (src !== original ? setSrc(original) : setDrawn(true))} />;
}

/**
 * The hand of cards. Every card any stop of the slider names is drawn once and kept, so a slide only moves pictures:
 * a card that is in this stop's wallet takes its place in the hand, and one that is not steps back out of sight.
 * A card keeps its side as others join (the order is the one the cards first appear in, from the lowest spend up).
 * The cards that are not in the first hand are fetched only once `warm` (the first screen has settled, or he has
 * touched the slider), so they never slow the first paint. `spare` is shown only when there is no answer to draw
 * from (the estimate failed, or an older server).
 */
function Hand({ ids, all, byId, spare, waiting, warm }: { ids: number[]; all: number[]; byId: Map<number, CreditCard>; spare: CreditCard[]; waiting: boolean; warm: boolean }) {
  const known = all.filter((id) => byId.has(id));
  const now = known.filter((id) => ids.includes(id)).slice(0, 3);
  const face = (card: CreditCard) => <HandFace card={card} />;
  if (waiting) {
    return (
      <div className="sf-fan is-waiting" data-n={2} aria-hidden>
        <span className="sf-fan-card sf-fan-blank" data-slot={0} />
        <span className="sf-fan-card sf-fan-blank" data-slot={1} />
      </div>
    );
  }
  if (now.length === 0) {
    const three = spare.slice(0, 3);
    if (three.length === 0) return null;
    return (
      <div className="sf-fan" data-n={three.length} aria-hidden data-testid="home-hand">
        {three.map((card, i) => (
          <span key={card.id} className="sf-fan-card" data-slot={i}>
            {face(card)}
          </span>
        ))}
      </div>
    );
  }
  return (
    <div className="sf-fan" data-n={now.length} aria-hidden data-testid="home-hand">
      {known.map((id) => {
        const slot = now.indexOf(id);
        if (slot < 0 && !warm) return null;
        return (
          <span key={id} className="sf-fan-card" data-slot={slot < 0 ? "out" : slot} data-card={id}>
            {face(byId.get(id)!)}
          </span>
        );
      })}
    </div>
  );
}

export function SafiHero({ cards, spare }: { cards: CreditCard[]; spare: CreditCard[] }) {
  const { curve, cards: held, failed } = useEstimateCurve();
  const [monthly, setMonthly] = useState(START);
  const back = curve?.get(monthly) ?? null;
  const shown = useCountOnce(back);
  const told = useRef(false);
  // The rest of the hand's pictures are fetched once the first screen has settled, or at his first touch.
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    let timer = 0;
    const start = () => {
      timer = window.setTimeout(() => setWarm(true), 1500);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("load", start);
    };
  }, []);
  const slide = (value: number) => {
    setMonthly(value);
    setWarm(true);
    if (!told.current) {
      told.current = true;
      trackEvent("home_seal_slide", {});
    }
  };
  const ask = !failed;
  const valueText = useMemo(() => `${fmt(monthly)} ريال بالشهر`, [monthly]);
  const fill = { "--sf-fill": `${((monthly - MIN) / (MAX - MIN)) * 100}%` } as CSSProperties;
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  // Every card the slider can name, in the order they first appear going up the spend.
  const all = useMemo(() => {
    const seen: number[] = [];
    if (held) for (const m of [...held.keys()].sort((a, b) => a - b)) for (const id of held.get(m) ?? []) if (!seen.includes(id)) seen.push(id);
    return seen;
  }, [held]);
  const waiting = !failed && (curve == null || cards.length === 0);
  const text = shown == null ? "" : fmt(shown);

  return (
    <section className="hf-wrap sf-hero" data-testid="home-my-wallet" aria-labelledby="dh-hero-title">
      <div className="sf-hero-in">
        <p className="sf-hook">
          <span>يطلع منك ريال…</span> <span>يرجع لك ريال+</span>
        </p>
        <div className="sf-hero-card">
          <Hand ids={held?.get(monthly) ?? []} all={all} byId={byId} spare={spare} waiting={waiting} warm={warm} />
          {/* The figure's place is kept while it loads, so nothing under it jumps when it arrives. */}
          <div className={`sf-figure${text.replace(/\D/g, "").length >= 6 ? " is-long" : ""}`}>
            {back != null && shown != null ? (
              <p aria-live="polite" data-testid="text-home-seal-back">
                <b>≈ {text}</b> <span>ريال بالسنة</span>
              </p>
            ) : ask ? (
              <span className="sf-skel sf-figure-wait" aria-hidden />
            ) : null}
          </div>
          {/* What the figure is, right under it. Its place is kept while the figure loads. */}
          {ask ? (
            <p className={`sf-fine${back == null ? " is-waiting" : ""}`}>
              <span>الرقم تقدير، بالبطاقات اللي نقترحها لك، بعد الرسوم.</span> <span>حسب شروط البنك.</span>
            </p>
          ) : null}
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
      </div>
    </section>
  );
}
