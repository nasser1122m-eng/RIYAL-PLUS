import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

/**
 * Parts on the pattern of the fintech design system the owner named for V4 (5 Dec 2026):
 * github.com/maddoxk/frontend-fintech-design-system (MIT, © 2026 Maddox Krape). Nothing is copied from it and it is
 * not installed: these are the site's own parts, written the way that system builds its own, in the look the owner
 * picked in Figma. What is taken from it:
 *  - motion: three durations and two easings, in one place (v4.css: --v4-dur-*, --v4-ease*), and nothing moves for a
 *    visitor who asked his device for less motion;
 *  - the notice (its Toast): a tone, a title, a line under it; it rises 8px as it appears; the tone is said by an
 *    icon and the words, never by colour alone;
 *  - the amount (its MoneyAmount): figures of one width, the sign written out.
 */

/** True for a visitor whose device asks for less motion: every story then stands at its last step. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const m = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!m) return;
    const on = () => setReduced(m.matches);
    m.addEventListener?.("change", on);
    return () => m.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

/** Is this part on screen now? (Where the browser cannot tell, it is taken as on screen.) */
export function useInView<T extends Element>(ref: RefObject<T | null>, amount = 0.4): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: amount });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, amount]);
  return seen;
}

/**
 * A short story told in steps. `at` holds the moment (ms) each step begins; after the last one the story rests for
 * `hold`, then begins again. It runs only while on screen, and it begins from the start each time it comes back.
 * Returns the step reached: 0 before the first, `at.length` at the end. `at` must be a constant list.
 */
export function useScene(at: readonly number[], hold: number, playing: boolean): number {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (reduced || !playing) return;
    let timers: number[] = [];
    const run = () => {
      setStep(0);
      timers = at.map((t, i) => window.setTimeout(() => setStep(i + 1), t));
      timers.push(window.setTimeout(run, at[at.length - 1] + hold));
    };
    run();
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [at, hold, playing, reduced]);
  return reduced ? at.length : step;
}

/** A figure that runs to its new value. `jump` sets it at once (the story going back to its start). */
export function useCount(target: number, ms = 600, start = target, jump = false): number {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(start);
  const cur = useRef(start);
  useEffect(() => {
    if (reduced || jump || cur.current === target) { cur.current = target; setShown(target); return; }
    const from = cur.current, t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      cur.current = Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3)));
      setShown(cur.current);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, jump, reduced]);
  return reduced ? target : shown;
}

/** The notice that rises over a panel when its story ends. It is part of an example, so it is not read out as news. */
export function Toast({ tone = "success", title, message, show, className = "" }: { tone?: "success" | "warning"; title: ReactNode; message?: ReactNode; show: boolean; className?: string }) {
  const Icon = tone === "warning" ? AlertTriangle : CheckCircle2;
  return (
    <div className={`v4-toast v4-toast--${tone} ${className}`} data-show={show ? "1" : "0"} aria-hidden={!show}>
      <Icon aria-hidden />
      <div>
        <p className="v4-toast-title">{title}</p>
        {message && <p className="v4-toast-msg">{message}</p>}
      </div>
    </div>
  );
}
