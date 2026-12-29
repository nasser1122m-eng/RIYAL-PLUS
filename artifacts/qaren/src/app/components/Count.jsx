// A figure that moves to its new value instead of jumping (29 Dec 2026, the owner chose the moments: the home
// figure, «رجع لك», and the suggestion when he changes what he asks of it). Short, and still under reduced motion.
// The sums are in lib/count.ts. A screen reader hears the final figure once, not every frame.
import { useEffect, useRef, useState } from "react";
import { countAt, progress } from "@/lib/count";

const plain = (value) => Number(value || 0).toLocaleString("en-US");

// What he last saw of a figure in this visit, so coming back to a page moves it from there, not from nothing.
const KEY = "rp5.seen.";
export function lastSeen(name) {
  if (!name) return null;
  try {
    const raw = window.sessionStorage.getItem(KEY + name);
    const value = raw === null ? Number.NaN : Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}
export function remember(name, value) {
  if (!name) return;
  try {
    window.sessionStorage.setItem(KEY + name, String(Math.round(Number(value) || 0)));
  } catch {
    // a browser that keeps nothing: the figure simply moves from its start every time
  }
}
const still = () => typeof window === "undefined" || typeof requestAnimationFrame === "undefined" || Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/**
 * `to` is the figure. `from` is where the first showing starts (leave it out and the first showing does not
 * move). After that every change of `to` moves from what is on the page now. With `seen`, the first showing
 * starts from what he last saw under that name in this visit.
 */
export default function Count({ to, from, seen, ms = 450, format = plain }) {
  const end = Math.round(Number(to) || 0);
  const [first] = useState(() => {
    // Under reduced motion the true figure is there from the first paint.
    if (still()) return end;
    const before = lastSeen(seen);
    if (before !== null) return before;
    return from === undefined || from === null ? end : Math.round(Number(from) || 0);
  });
  const [shown, setShown] = useState(first);
  const on = useRef(first);
  useEffect(() => remember(seen, end), [seen, end]);

  useEffect(() => {
    const start = on.current;
    if (start === end) return undefined;
    if (still()) {
      on.current = end;
      setShown(end);
      return undefined;
    }
    let frame = 0;
    let began = null;
    const step = (now) => {
      if (began === null) began = now;
      const t = progress(now, began, ms);
      const at = countAt(start, end, t);
      on.current = at;
      setShown(at);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [end, ms]);

  return (
    <>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(end)}</span>
    </>
  );
}
