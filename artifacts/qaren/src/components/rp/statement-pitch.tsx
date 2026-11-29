import { useEffect, useMemo, useRef, useState } from "react";

import { useCountUp, useHoldings } from "@/components/rp/wallet-phone";
import { trackEvent } from "@/lib/analytics";
import { moneyAr, riyadhNow, type DailyCat } from "@/lib/daily";
import { loadChoice } from "@/lib/my-wallet";
import { PLUS_PRICE, cardsBack, cardsMonthly, pitchOf, spendForCards, subsBack, worthOffering } from "@/lib/statement-pitch";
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

/**
 * Right after his statement is read (the owner, 29 Nov 2026: «very clear, with not much talking: 300 a month, 3600 a
 * year, with no change in your life style»): one figure a month, the same a year, that one sentence, and the
 * subscription. The working is one tap away, under «ورّني كيف»: each way with its riyals a year, adding up to the
 * figure. Every figure is the site's own (lib/statement-pitch.ts); where there is none, nothing is shown, and where
 * what he could keep would not cover the subscription twice over, nothing is offered.
 *
 * What leaves the device for it is what «بطاقاتي» already sends when he answers its questions: what he spends a
 * month on each kind (seven figures) and the cards he said he holds. No shop's name, no row, no balance.
 *
 * The subscription cannot be paid for yet: there is no payment provider behind the button. A tap says so in plain
 * words and promises no date, counts that someone wanted it (no name, no figure), and leaves him the way to see how.
 */
export function StatementPitch({ monthly, recurring, onCards }: { monthly: Record<DailyCat, number>; recurring: Recurring[]; onCards: (monthly: Record<DailyCat, number>) => void }) {
  const held = useMemo(() => loadChoice().ids, []);
  const spend = useMemo(() => spendForCards(monthly, recurring), [monthly, recurring]);
  const enough = spend.total >= 500;
  // «اللي يرجع لي أكثر بالريال»: the engine's own most, and the figure «بطاقاتي» shows him when he goes on.
  const { state, reply } = useHoldings(enough ? held : [], enough ? spend.total : 0, spend.amounts, "best", false, enough);
  const settled = !enough || state === "done" || state === "error";
  const subs = useMemo(() => subsBack(recurring, riyadhNow().slice(0, 10)), [recurring]);
  const pitch = settled ? pitchOf(state === "done" ? cardsBack(reply, held.length) : null, subs) : null;
  const shown = useCountUp(pitch?.monthly ?? 0);
  const offer = pitch != null && worthOffering(pitch.monthly);
  const [asked, setAsked] = useState(false);
  const [how, setHow] = useState(false);
  const told = useRef(false);
  useEffect(() => {
    if (!offer || told.current) return;
    told.current = true;
    // That the offer was seen, and nothing of what it said.
    trackEvent("plus_offer_seen", {});
  }, [offer]);
  if (!pitch) return null;
  // «بطاقاتي» opens on the very sums the figure was worked out on, so it shows him the same figure.
  const toCards = () => onCards(cardsMonthly(monthly, recurring));

  return (
    <section className="st-pitch" aria-label="كم تقدر توفّر" data-testid="statement-pitch">
      <p className="st-pitch-lead">تقدر توفّر لغاية</p>
      <p className="st-pitch-figure" data-testid="statement-pitch-monthly" data-value={pitch.monthly}>
        <BackCoin />
        <b>{moneyAr(shown)}</b>
        <small>ريال بالشهر</small>
      </p>
      <p className="st-pitch-year" data-testid="statement-pitch-yearly" data-value={pitch.yearly}>
        <b>{moneyAr(pitch.yearly)}</b> ريال بالسنة
      </p>
      <p className="st-pitch-how">بدون ما تغيّر أسلوب حياتك</p>
      {!how && pitch.cards > 0 && pitch.subs > 0 ? (
        <ul className="st-pitch-parts" data-testid="statement-pitch-parts">
          <li data-value={pitch.cards}>
            من البطاقات <b>{moneyAr(pitch.cards)}</b>
          </li>
          <li data-value={pitch.subs}>
            من الاشتراكات <b>{moneyAr(pitch.subs)}</b>
          </li>
        </ul>
      ) : null}
      {offer && !asked ? (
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
      ) : null}
      {asked ? (
        <p className="st-pitch-soon" role="status" data-testid="statement-pitch-soon">
          الاشتراك ما فتح بعد.
        </p>
      ) : null}
      {how ? (
        <div className="st-pitch-ways" data-testid="statement-pitch-ways">
          <p>توفيرك بالسنة</p>
          <ul>
            {pitch.ways.map((w) => (
              <li key={w.key} data-value={w.yearly}>
                <span>{w.titleAr}</span>
                <b>{moneyAr(w.yearly)} ريال</b>
              </li>
            ))}
          </ul>
          {pitch.cards > 0 ? (
            <button type="button" className="st-pitch-cta" onClick={toCards} data-testid="button-statement-pitch-cards">
              افتح بطاقاتي
            </button>
          ) : null}
        </div>
      ) : !offer || asked ? (
        // The cards alone: «بطاقاتي» is the how. With subscriptions beside them, the ways are listed here first.
        <button type="button" className="st-pitch-cta" onClick={() => (pitch.subs > 0 ? setHow(true) : toCards())} data-testid="button-statement-pitch-how">
          ورّني كيف
        </button>
      ) : null}
      <p className="st-pitch-basis" data-testid="statement-pitch-basis">
        تقدير من كشفك{pitch.over ? "، فوق اللي ترجّعه بطاقاتك اليوم" : ""}، حسب شروط البنوك والشركات.
      </p>
    </section>
  );
}
