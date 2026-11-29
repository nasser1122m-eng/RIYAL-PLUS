import { useEffect, useMemo, useRef, useState } from "react";

import { useCountUp, useHoldings } from "@/components/rp/wallet-phone";
import { trackEvent } from "@/lib/analytics";
import { moneyAr, riyadhNow, type DailyCat } from "@/lib/daily";
import { loadChoice } from "@/lib/my-wallet";
import { walletSpend } from "@/lib/statement-apply";
import { PLUS_PRICE, billsBack, cardsBack, worthOffering } from "@/lib/statement-pitch";
import type { Recurring } from "@/lib/statement";

/** The riyal that comes back to him: the coin with the logo's own plus, as beside «تقدر توفّر» in «التزاماتي». */
function BackCoin() {
  return (
    <svg className="st-pitch-coin" viewBox="0 0 28 28" aria-hidden>
      <circle cx="14" cy="14" r="12.5" fill="currentColor" />
      <circle cx="14" cy="14" r="9.4" fill="none" stroke="#0b3d2e" strokeOpacity=".28" strokeWidth="1" />
      <path d="M14 8.6v10.8M8.6 14h10.8" fill="none" stroke="#0b3d2e" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

const SPAN_AR = { 1: "آخر شهر", 2: "آخر شهرين", 3: "آخر 3 شهور" } as const;

/**
 * Right after his statement is read (the owner, 29 Nov 2026): what he spent, what the same spending would have
 * brought back each month and each year, and the subscription beside it. Every figure is the engine's own
 * (lib/statement-pitch.ts); where the engine has none, or what comes back would not cover the subscription twice
 * over, nothing is offered.
 *
 * What leaves the device for it is what «بطاقاتي» already sends when he answers its questions: his month's spending
 * on each kind (seven figures) and the cards he said he holds. No shop's name, no row, no balance.
 *
 * The subscription cannot be paid for yet: there is no payment provider behind the button. A tap says so in plain
 * words, counts that someone wanted it (no name, no figure), and opens his plan as it opens today.
 */
export function StatementPitch({ monthly, recurring, months, onCards }: { monthly: Record<DailyCat, number>; recurring: Recurring[]; months: 1 | 2 | 3; onCards: () => void }) {
  const held = useMemo(() => loadChoice().ids, []);
  const spend = useMemo(() => walletSpend(monthly), [monthly]);
  const enough = spend.total >= 500;
  // Money back only: miles and points are worth what he makes of them, and this is a figure he is asked to pay for.
  const { state, reply } = useHoldings(enough ? held : [], enough ? spend.total : 0, spend.amounts, "cash", false, enough);
  const cards = state === "done" ? cardsBack(reply, held.length) : null;
  const bills = useMemo(() => billsBack(recurring, riyadhNow().slice(0, 10)), [recurring]);
  const shown = useCountUp(cards?.monthly ?? 0);
  const offer = cards != null && worthOffering(cards.monthly);
  const [asked, setAsked] = useState(false);
  const told = useRef(false);
  useEffect(() => {
    if (!offer || told.current) return;
    told.current = true;
    // That the offer was seen, and nothing of what it said.
    trackEvent("plus_offer_seen", {});
  }, [offer]);
  if (!cards) return null;

  return (
    <section className="st-pitch" aria-label="كم كان يرجع لك" data-testid="statement-pitch">
      <p className="st-pitch-spent" data-testid="statement-pitch-spent">
        صرفت <b>{moneyAr(spend.total)}</b> ريال بالشهر على مشترياتك
      </p>
      <p className="st-pitch-lead">{cards.over ? "كان ممكن يرجع لك زيادة" : "كان ممكن يرجع لك"}</p>
      <p className="st-pitch-figure" data-testid="statement-pitch-monthly" data-value={cards.monthly}>
        <BackCoin />
        <b>{moneyAr(shown)}</b>
        <small>ريال كل شهر</small>
      </p>
      <p className="st-pitch-year" data-testid="statement-pitch-yearly" data-value={cards.yearly}>
        يعني <b>{moneyAr(cards.yearly)} ريال بالسنة</b>، {cards.over ? "فوق اللي ترجّعه بطاقاتك اليوم، " : ""}وبدون ما تغيّر صرفك: نفس مشترياتك، بالبطاقة الصح.
      </p>
      {bills.yearly > 0 ? (
        <p className="st-pitch-more" data-testid="statement-pitch-bills" data-value={bills.yearly}>
          وتقدر توفّر لغاية <b>{moneyAr(bills.yearly)} ريال بالسنة</b> من اشتراكاتك.
        </p>
      ) : null}
      {offer ? (
        asked ? (
          <div className="st-pitch-soon" role="status" data-testid="statement-pitch-soon">
            <p>الاشتراك ما فتح بعد، وبنفتحه قريب.</p>
            <p>والحين خطتك ببلاش:</p>
            <button type="button" className="st-pitch-cta" onClick={onCards} data-testid="button-statement-pitch-cards">
              ورّني البطاقات
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="st-pitch-cta"
              onClick={() => {
                setAsked(true);
                trackEvent("plus_offer_tap", {});
              }}
              data-testid="button-statement-pitch"
            >
              اشترك بـ {PLUS_PRICE} ريال بالشهر
            </button>
            <p className="st-pitch-deal" data-testid="statement-pitch-deal">
              تدفع {PLUS_PRICE} ريال، ويرجع لك {moneyAr(cards.monthly)} كل شهر.
            </p>
          </>
        )
      ) : (
        <button type="button" className="st-pitch-cta" onClick={onCards} data-testid="button-statement-pitch-cards">
          ورّني البطاقات
        </button>
      )}
      <p className="st-pitch-basis" data-testid="statement-pitch-basis">
        كاش باك بعد رسوم البطاقات، محسوب على صرف {SPAN_AR[months]} من كشفك. {reply?.disclaimerAr ?? ""}
      </p>
    </section>
  );
}
