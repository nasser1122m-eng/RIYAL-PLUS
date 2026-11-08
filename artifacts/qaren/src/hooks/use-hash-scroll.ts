import { useEffect } from "react";

/**
 * In-app navigation goes through history.pushState, which never scrolls:
 * - a link with a hash (`/how-we-compare#revenue`) brings that section into view,
 *   retrying briefly while the new route renders (also on a direct visit);
 * - a link to another page starts at its top instead of keeping the old
 *   scroll position (e.g. footer links landing at the bottom of the next page).
 * Back/forward (popstate) and replaceState (filters, share links) are left to the browser.
 */
export function useHashScroll() {
  useEffect(() => {
    let frame = 0;
    let lastPath = window.location.pathname;
    const scrollToHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return false;
      let tries = 0;
      const attempt = () => {
        const target = document.getElementById(id);
        if (target) target.scrollIntoView({ block: "start" });
        else if (++tries < 30) frame = requestAnimationFrame(attempt);
      };
      frame = requestAnimationFrame(attempt);
      return true;
    };
    const onPush = () => {
      cancelAnimationFrame(frame);
      const pathChanged = window.location.pathname !== lastPath;
      lastPath = window.location.pathname;
      if (!scrollToHash() && pathChanged) window.scrollTo(0, 0);
    };
    const onPop = () => {
      lastPath = window.location.pathname;
    };
    scrollToHash();
    window.addEventListener("pushState", onPush);
    window.addEventListener("popstate", onPop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pushState", onPush);
      window.removeEventListener("popstate", onPop);
    };
  }, []);
}
