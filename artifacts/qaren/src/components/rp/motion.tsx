import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { motionTiming } from "@/lib/motion";
import "./paper.css";

/** Attach ref to the figure's element. Financial state never depends on this presentation value. */
export function useCountUp(target: number, { durationMs = 900 }: { durationMs?: number } = {}) {
  const ref = useRef<HTMLSpanElement>(null);
  const visible = useInView(ref, { once: true });
  const reduced = useReducedMotion();
  const [value, setValue] = useState(target);
  useEffect(() => {
    if (!visible || reduced || !Number.isFinite(target)) {
      setValue(target);
      return;
    }
    let frame = 0;
    let start: number | undefined;
    // The design system caps computed-number motion at 800ms.
    const duration = Math.min(800, Math.max(0, durationMs));
    if (!duration) { setValue(target); return; }
    const tick = (now: number) => {
      start ??= now;
      const t = Math.min(1, (now - start) / duration);
      setValue(target * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, visible, reduced, durationMs]);
  return { value: reduced ? target : value, ref };
}

export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const count = useCountUp(value);
  if (!Number.isFinite(value)) return <span>غير معلن</span>;
  return <span ref={count.ref} aria-label={format(value)}><bdi dir="ltr" aria-hidden>{format(count.value)}</bdi></span>;
}

/** Never wrap a fixed tray, its ancestor, or main: transforms change fixed positioning. */
export function FadeUp({ as = "div", delay = 0, children, className, id }: {
  as?: "div" | "section" | "article"; delay?: number; children: ReactNode; className?: string; id?: string;
}) {
  const reduced = useReducedMotion();
  const Element = motion[as];
  return <Element id={id} className={className} initial={reduced ? false : { opacity: 0, y: 12 }}
    whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }}
    transition={{ duration: reduced ? 0 : 0.45, delay: reduced ? 0 : delay, ease: motionTiming.easeOut }}>{children}</Element>;
}

export function TiltArt({ children, className = "" }: { children: ReactNode; className?: string }) {
  const reduced = useReducedMotion();
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  return <div className={`rp-tilt-art ${className}`}
    style={{ transform: reduced ? undefined : `perspective(800px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}
    onPointerMove={(event) => {
      if (reduced || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
      const box = event.currentTarget.getBoundingClientRect();
      setTilt({ x: Math.max(-4, Math.min(4, (0.5 - (event.clientY - box.top) / box.height) * 8)),
        y: Math.max(-4, Math.min(4, ((event.clientX - box.left) / box.width - 0.5) * 8)) });
    }} onPointerLeave={() => setTilt({ x: 0, y: 0 })}>{children}<span className="rp-tilt-glare" aria-hidden /></div>;
}
