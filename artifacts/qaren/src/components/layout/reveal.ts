import { useEffect } from "react";

/**
 * «اللمسة» touch 3 (Head of Design, 18 Nov 2026): each section below the first screen fades in and rises 12 px once,
 * as it scrolls into view (components/kit/touch.css, `.k-rv`). Nothing on the first screen moves, sections that arrive
 * with their data are caught as they appear, and nothing is hidden when the device asks for less motion or the browser
 * can't watch the scroll.
 */
const TARGETS = "section";

export function useScrollReveal(key: string): void {
  useEffect(() => {
    if (typeof window === "undefined" || typeof IntersectionObserver === "undefined" || typeof MutationObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const main = document.querySelector(".rp-public main");
    if (!main) return;
    const seen = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("k-rv-in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.01 },
    );
    const consider = (el: Element) => {
      if (seen.has(el)) return;
      seen.add(el);
      // Only the outermost section moves; the hero and anything on the first screen stay still.
      if (el.parentElement?.closest(".k-rv")) return;
      const box = el.getBoundingClientRect();
      if (box.height === 0 || box.top < window.innerHeight) return;
      el.classList.add("k-rv");
      io.observe(el);
    };
    const scan = () => main.querySelectorAll(TARGETS).forEach(consider);
    let frame = 0;
    scan();
    const mo = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(scan);
    });
    mo.observe(main, { childList: true, subtree: true });
    // Only while the page builds itself; later changes (a filter, «شوف زيادة») just show.
    const stop = window.setTimeout(() => mo.disconnect(), 6000);
    return () => {
      io.disconnect();
      mo.disconnect();
      cancelAnimationFrame(frame);
      window.clearTimeout(stop);
      // A section that was waiting shows at once if the page changes before it scrolled into view.
      main.querySelectorAll(".k-rv:not(.k-rv-in)").forEach((el) => el.classList.add("k-rv-in"));
    };
  }, [key]);
}
