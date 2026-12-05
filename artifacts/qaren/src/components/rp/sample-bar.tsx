import { useEffect, useState } from "react";
import { useLocation } from "wouter";

import { trackEvent } from "@/lib/analytics";
import { SAMPLE_EVENT, clearSampleFill, sampleFilled } from "@/lib/guest";
import { DAILY, SUBS, WALLET } from "@/lib/site-tabs";
import { V4_HOME } from "@/lib/features";
import "./sample-bar.css";

/** The three sections the statement for trying fills. */
const FILLED = [WALLET, SUBS, DAILY];

/**
 * 5 Dec 2026 (the owner, of the day's session with testers: the statement for trying «ما يعبي كل الفيتشرز»): the
 * statement for trying fills «بطاقاتي», «التزاماتي» and «صرفي» so he sees every section at work. While it does, each
 * of the three says at its top whose figures these are not, and carries the way to his own: what the try filled
 * leaves this browser, and «بطاقاتي» opens from the start (a full load, so no page still holds a made-up row).
 * Nothing is drawn where the mark is not set (lib/guest.ts).
 */
export function SampleBar() {
  const [loc] = useLocation();
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => setOn(sampleFilled());
    read();
    window.addEventListener(SAMPLE_EVENT, read);
    return () => window.removeEventListener(SAMPLE_EVENT, read);
  }, [loc]);
  if (!on || !FILLED.some((root) => loc === root || loc.startsWith(`${root}/`))) return null;
  return (
    <aside className="sb" role="note" data-testid="sample-bar">
      <p>
        <b>تجربة:</b> هذي أرقام الكشف التجريبي، مو أرقامك.
      </p>
      <button
        type="button"
        className="sb-own"
        onClick={() => {
          trackEvent("statement_sample_own", { from: "bar" });
          clearSampleFill();
          window.location.assign(V4_HOME ? "/v4/dashboard?start=1" : WALLET);
        }}
        data-testid="button-sample-bar-own"
      >
        ابدأ بكشفي أنا
      </button>
    </aside>
  );
}
