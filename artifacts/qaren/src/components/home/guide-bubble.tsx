import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { RayyanFace } from "@/components/rp/rayyan-face";
import { trackEvent } from "@/lib/analytics";

import "./guide-bubble.css";

/**
 * The guide's speech bubble (25 Nov 2026): one short message at the start of a step of the path, from the home
 * page's «ابدأ تصميم محفظتي» to the wallet and then the subscriptions. It says what the step is for and what comes
 * next, and one button closes it. Each bubble shows once per browser; `resetGuide` lets a step show it again (a new
 * wallet is a new result to explain).
 */
const key = (id: string) => `rp-guide-${id}`;

function seen(id: string): boolean {
  try {
    return window.localStorage.getItem(key(id)) === "1";
  } catch {
    return false;
  }
}

export function resetGuide(id: string): void {
  try {
    window.localStorage.removeItem(key(id));
  } catch {
    // No storage here: the bubble shows again anyway.
  }
}

/** Whether the bubble `id` is due while `when` holds, and the way to close it for good. */
export function useGuide(id: string, when: boolean): [boolean, () => void] {
  const [closed, setClosed] = useState(() => seen(id));
  // A reset (resetGuide) happens while the page is open: read again whenever the step becomes due.
  useEffect(() => {
    if (when) setClosed(seen(id));
  }, [id, when]);
  const close = useCallback(() => {
    setClosed(true);
    try {
      window.localStorage.setItem(key(id), "1");
    } catch {
      // Kept for this page only.
    }
    trackEvent("guide_bubble_ok", { id });
  }, [id]);
  return [when && !closed, close];
}

export function GuideBubble({ id, when, title, children, ok = "موافق" }: { id: string; when: boolean; title: string; children: ReactNode; ok?: string }) {
  const [open, close] = useGuide(id, when);
  const button = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!open) return;
    button.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);
  if (!open) return null;
  return (
    <div className="gb" dir="rtl" data-testid={`guide-${id}`}>
      <button type="button" className="gb-shade" aria-label="إغلاق" tabIndex={-1} onClick={close} />
      <div className="gb-box" role="dialog" aria-modal="true" aria-labelledby={`gb-t-${id}`} aria-describedby={`gb-d-${id}`}>
        <span className="gb-face" aria-hidden>
          <RayyanFace size={52} />
        </span>
        <div className="gb-bubble">
          <h2 id={`gb-t-${id}`}>{title}</h2>
          <div id={`gb-d-${id}`} className="gb-words">
            {children}
          </div>
          <button ref={button} type="button" className="gb-ok" onClick={close} data-testid={`button-guide-${id}-ok`}>
            {ok}
          </button>
        </div>
      </div>
    </div>
  );
}
