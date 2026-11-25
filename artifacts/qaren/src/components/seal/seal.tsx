import { createContext, useEffect, useRef, type ReactNode } from "react";

/**
 * «النقش» (The Seal), the redesign's one signature (Nasser's pick, 19 Nov 2026).
 *
 * A banknote is trusted because of the fine line work engraved on it. This draws that kind of line work (a
 * guilloché rosette) on a canvas, and the two numbers it is given cut the pattern: the monthly spend sets the
 * number and the reach of the petals, the yearly return sets the outer band and the inner ring. A different
 * spend is a different seal, so the picture is the visitor's own figure and never decoration alone.
 *
 * Everything is generated here; nothing is copied from a real note. With «less motion» on, the seal is drawn
 * once, finished, and stays still. Off screen it stops.
 */
export interface SealProps {
  /** Monthly spend, in riyals. */
  monthly: number;
  /** What comes back a year, in riyals. */
  back: number;
  /** The slider's ends, to place the spend between them. */
  min?: number;
  max?: number;
  /** Follows the finger or the pointer with a second layer (a moiré shimmer). */
  shimmer?: boolean;
  /** Drifts slowly while on screen. Off for a seal that sits inside a busy panel. */
  drift?: boolean;
  /** The colour under the lines, for the clear medallion in the middle. */
  ground?: string;
  className?: string;
  /** The words in the medallion. */
  children?: ReactNode;
}

/**
 * The monthly spend a result was worked out for. A total panel under it engraves the visitor's own seal behind its
 * figure (components/kit KTotal); outside a result there is no spend, and no seal.
 */
export const SealSpend = createContext<number | null>(null);

const GOLD = "230,198,110";
const MINT = "155,231,196";

interface Cut {
  p1: number;
  p2: number;
  p3: number;
  a: number;
  b: number;
  c: number;
}
/** The pattern a pair of numbers cuts. Whole numbers of petals, so the rosette always closes. */
export function sealCut(monthly: number, back: number, min: number, max: number): Cut {
  const f = Math.min(1, Math.max(0, (monthly - min) / Math.max(1, max - min)));
  const k = Math.round(monthly / 500);
  const r = Math.max(0, Math.round(back));
  return {
    p1: 5 + (k % 7),
    p2: 2 * (8 + (r % 9)),
    p3: 3 + (Math.floor(r / 100) % 5),
    a: 0.15 + 0.11 * f,
    b: 0.035 + 0.03 * ((r % 500) / 500),
    c: 0.25 + 0.5 * f,
  };
}

export function Seal({ monthly, back, min = 1000, max = 30000, shimmer = true, drift = true, ground = "#0B3D2E", className, children }: SealProps) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ monthly, back, min, max });
  const poke = useRef<(recut: boolean) => void>(() => {});

  useEffect(() => {
    const before = sealCut(live.current.monthly, live.current.back, live.current.min, live.current.max);
    live.current = { monthly, back, min, max };
    const after = sealCut(monthly, back, min, max);
    poke.current(before.p1 !== after.p1 || before.p2 !== after.p2 || before.p3 !== after.p3);
  }, [monthly, back, min, max]);

  useEffect(() => {
    const cv = canvas.current;
    const holder = box.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !holder || !ctx) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0;
    let dpr = 1;
    let raf = 0;
    let last = 0;
    let lastDraw = 0;
    let grow = calm ? 1 : 0;
    let phase = 0;
    let flash = 0;
    let px = 0;
    let py = 0;
    let tx = 0;
    let ty = 0;
    let seen = true;
    let dead = false;
    const first = sealCut(live.current.monthly, live.current.back, live.current.min, live.current.max);
    const cur = { a: first.a, b: first.b, c: first.c };

    const size = () => {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(160, Math.round(r.width * dpr));
      cv.width = W;
      cv.height = W;
    };
    const ring = (R: number, fn: (t: number) => number, steps: number, upto: number) => {
      ctx.beginPath();
      const n = Math.max(2, Math.round(steps * upto));
      for (let i = 0; i <= n; i++) {
        const th = (i / steps) * Math.PI * 2;
        const r = fn(th) * R;
        const x = Math.cos(th) * r;
        const y = Math.sin(th) * r;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.stroke();
    };
    const draw = () => {
      const { p1, p2, p3 } = sealCut(live.current.monthly, live.current.back, live.current.min, live.current.max);
      const { a, b, c: cc } = cur;
      const c = W / 2;
      const R = W * 0.47;
      const g = grow < 1 ? 1 - Math.pow(1 - grow, 3) : 1;
      const glow = 1 + flash * 0.9;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, W);
      ctx.translate(c, c);
      ctx.rotate(-Math.PI / 2);
      ctx.lineWidth = Math.max(0.6, 0.55 * dpr);
      ctx.lineJoin = "round";
      // The outer band: sixteen waves a little apart, the note's border.
      ctx.strokeStyle = `rgba(${GOLD},${0.5 * glow})`;
      for (let j = 0; j < 16; j++) ring(R, (t) => 0.905 + b * Math.sin(p2 * t + (j / 16) * Math.PI * 2 + phase * 2), 420, g);
      ctx.strokeStyle = `rgba(${GOLD},${0.85 * glow})`;
      ring(R, () => 0.985, 180, g);
      ring(R, () => 0.825, 180, g);
      // The rosette, twice: the second copy is a hair off and follows the pointer, so the two shimmer.
      for (let layer = 0; layer < 2; layer++) {
        ctx.save();
        if (layer) {
          ctx.translate(py * R * 0.022, -px * R * 0.022);
          ctx.rotate(0.012 + px * 0.02);
        }
        ctx.strokeStyle = layer ? `rgba(${GOLD},${0.34 * glow})` : `rgba(${MINT},${0.5 * glow})`;
        const J = 22;
        for (let j = 0; j < J; j++) {
          const off = (j / J) * ((Math.PI * 2) / p1) + phase;
          ring(R, (t) => 0.535 + a * Math.cos(p1 * (t + off)) * (0.72 + 0.28 * Math.cos(2 * p1 * t - phase * 3)) + 0.05 * Math.sin(p1 * 2 * (t - off)), 360, g);
        }
        ctx.restore();
      }
      // A clear medallion for the figure, with its own small ring.
      ctx.fillStyle = ground;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(${MINT},${0.55 * glow})`;
      for (let j = 0; j < 9; j++) ring(R, (t) => 0.5 + 0.024 * Math.cos(p3 * t + j * 0.7 - phase * 4) + 0.01 * Math.sin(p3 * 3 * t + cc * 6 + j), 300, g);
      ctx.strokeStyle = `rgba(${GOLD},${0.9 * glow})`;
      ring(R, () => 0.455, 160, g);
      // The tick ring, like a dial's.
      for (let i = 0; i < 60; i++) {
        if (i / 60 > g) break;
        const th = (i / 60) * Math.PI * 2;
        const r0 = R * 0.985;
        const r1 = R * (i % 5 ? 1.0 : 1.02);
        ctx.beginPath();
        ctx.moveTo(Math.cos(th) * r0, Math.sin(th) * r0);
        ctx.lineTo(Math.cos(th) * r1, Math.sin(th) * r1);
        ctx.stroke();
      }
    };
    const frame = (t: number) => {
      raf = 0;
      if (dead) return;
      const dt = Math.min(50, t - (last || t));
      last = t;
      const target = sealCut(live.current.monthly, live.current.back, live.current.min, live.current.max);
      let moving = false;
      if (grow < 1) {
        grow = Math.min(1, grow + dt / 1100);
        moving = true;
      }
      for (const key of ["a", "b", "c"] as const) {
        const d = target[key] - cur[key];
        if (Math.abs(d) > 0.0004) {
          cur[key] += d * Math.min(1, dt / 140);
          moving = true;
        } else cur[key] = target[key];
      }
      const dx = tx - px;
      const dy = ty - py;
      if (Math.abs(dx) + Math.abs(dy) > 0.002) {
        px += dx * Math.min(1, dt / 160);
        py += dy * Math.min(1, dt / 160);
        moving = true;
      }
      if (flash > 0) {
        flash = Math.max(0, flash - dt / 420);
        moving = true;
      }
      const drifting = drift && !calm;
      if (drifting) phase += dt * 0.00009;
      // While only drifting, about fifteen frames a second are plenty and leave a mid-range phone cool.
      if (moving || t - lastDraw > 66) {
        draw();
        lastDraw = t;
      }
      if (seen && !document.hidden && (moving || drifting)) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf && !dead) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    };
    poke.current = (recut) => {
      if (recut && !calm) flash = 1;
      if (calm) {
        const target = sealCut(live.current.monthly, live.current.back, live.current.min, live.current.max);
        Object.assign(cur, { a: target.a, b: target.b, c: target.c });
        draw();
      } else kick();
    };
    const point = (e: PointerEvent) => {
      const r = holder.getBoundingClientRect();
      tx = Math.min(1.4, Math.max(-1.4, ((e.clientX - r.left) / r.width) * 2 - 1));
      ty = Math.min(1.4, Math.max(-1.4, ((e.clientY - r.top) / r.height) * 2 - 1));
      kick();
    };
    const area = shimmer && !calm ? (holder.closest("[data-seal-area]") as HTMLElement | null) ?? holder : null;
    area?.addEventListener("pointermove", point, { passive: true });
    area?.addEventListener("pointerdown", point, { passive: true });
    const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => { seen = es[0].isIntersecting; if (seen) kick(); }) : null;
    io?.observe(holder);
    const onResize = () => { size(); draw(); kick(); };
    const ro = "ResizeObserver" in window ? new ResizeObserver(onResize) : null;
    ro?.observe(holder);
    const onVisible = () => { if (!document.hidden) kick(); };
    document.addEventListener("visibilitychange", onVisible);
    size();
    draw();
    kick();
    // A page opened in a background tab gets no animation frames, and the seal would wait there unfinished.
    // After a moment the draw-in is completed by a plain timer, so the seal is never left blank.
    const finish = window.setTimeout(() => {
      if (!dead && grow < 1) {
        grow = 1;
        draw();
      }
    }, 2200);
    return () => {
      dead = true;
      window.clearTimeout(finish);
      if (raf) cancelAnimationFrame(raf);
      area?.removeEventListener("pointermove", point);
      area?.removeEventListener("pointerdown", point);
      io?.disconnect();
      ro?.disconnect();
      document.removeEventListener("visibilitychange", onVisible);
      poke.current = () => {};
    };
  }, [shimmer, drift, ground]);

  return (
    <div ref={box} className={`seal${className ? ` ${className}` : ""}`}>
      <canvas ref={canvas} aria-hidden />
      {children ? <div className="seal-words">{children}</div> : null}
    </div>
  );
}
