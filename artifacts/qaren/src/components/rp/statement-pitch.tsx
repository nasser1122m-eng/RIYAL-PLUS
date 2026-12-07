import { useEffect, useMemo, useRef, useState } from "react";
import { SaudiRiyal, ShieldCheck } from "lucide-react";

import { useCountUp, useHoldings } from "@/components/rp/wallet-phone";
import { trackEvent } from "@/lib/analytics";
import { moneyAr, riyadhNow, type DailyCat } from "@/lib/daily";
import { loadChoice } from "@/lib/my-wallet";
import { PLUS_PRICE, cardsBack, cardsMonthly, commitsBack, keptBack, needAr, noPitchWhy, pitchOf, spendForCards, subsBack, worthOffering, type LineBack } from "@/lib/statement-pitch";
import type { Recurring } from "@/lib/statement";
import { TYPICAL_NEED, TYPICAL_USE } from "@/lib/subs-catalog";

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
 * year, with no change in your life style»): the figure, that one sentence, and the subscription. The working is one
 * tap away, under «ورّني كيف»: each way with its riyals a year, adding up to the figure. Every figure is the site's
 * own (lib/statement-pitch.ts), and where what he could keep would not cover the subscription twice over, nothing is
 * offered.
 *
 * 30 Nov 2026 (the owner, after his own statement: «تقدر توفّر كذا بالسنة، وتحتها كذا بالشهر، ثم بالكبير بدون ما
 * تغيّر نمط حياتك… وان الاشتراك 15 ريال بس، ثم تكتب ضمان ذهبي تحتها: اذا ما وفرنا عليك ترجع لك فلوسك»): the year
 * is the big figure and the month stands under it, his sentence is large, and the subscription carries his
 * guarantee under its button. And the block no longer goes missing: while the engine is asked it says so, and when
 * there is no figure it says that in plain words (his own account statement came to under a riyal a month, and to
 * him the sentence had simply not come out). No figure is made up to fill the place.
 *
 * What leaves the device for it is what «بطاقاتي» already sends when he answers its questions: what he spends a
 * month on each kind (seven figures) and the cards he said he holds. No shop's name, no row, no balance.
 *
 * The subscription cannot be paid for yet: there is no payment provider behind the button. A tap says so in plain
 * words and promises no date, counts that someone wanted it (no name, no figure), and leaves him the way to see how.
 * The guarantee is the owner's promise for when it opens; its terms are his to set, with a professional.
 *
 * 30 Nov 2026 (the owner: the figure was «تقريباً على البطاقات بس… لازم يحط القدرة على التوفير بالالتزامات»): the
 * commitments' part now carries his phone lines (`lines`, worked out by the sheet on
 * the rows he left ticked: lib/statement-pitch.ts, `lineBack`). A line's saving stands on the internet it needs, and
 * while he has not said his own that is a typical use, not his: so the figure's own line says which internet the
 * lines were worked out on, and the working names where the typical use is published. Nothing leaves the device for
 * it: the plans are the catalogue's own.
 */
export function StatementPitch({
  monthly,
  recurring,
  lines = [],
  onCards,
  onAgain,
  nobody = false,
  kept,
}: {
  monthly: Record<DailyCat, number>;
  recurring: Recurring[];
  /** His phone lines among the repeating payments, each with the internet its saving is worked out on. */
  lines?: LineBack[];
  onCards: (monthly: Record<DailyCat, number>) => void;
  onAgain: () => void;
  /** The statement for trying is nobody's: the figure is worked out as for a person who holds no card. */
  nobody?: boolean;
  /** The rows that go on with him to «الاشتراكات»: with them the commitments' part is counted as that page counts it. */
  kept?: Recurring[];
}) {
  const held = useMemo(() => (nobody ? [] : loadChoice().ids), [nobody]);
  const spend = useMemo(() => spendForCards(monthly, recurring), [monthly, recurring]);
  const enough = spend.total >= 500;
  // «اللي يرجع لي أكثر بالريال»: the engine's own most, and the figure «بطاقاتي» shows him when he goes on.
  const { state, reply } = useHoldings(enough ? held : [], enough ? spend.total : 0, spend.amounts, "best", false, enough);
  const settled = !enough || state === "done" || state === "error";
  // The commitments' part: the subscriptions and the gym, and each phone line that has a published plan under it.
  // 7 Dec 2026: a phone line counts only at the internet he chose himself. A need we supposed is not his, and
  // «الاشتراكات» counts nothing for it (6 Dec, the owner), so the figure here must not either: the first screen
  // promised more than «لوحتي» then showed.
  const subs = useMemo(() => (kept ? keptBack(kept, riyadhNow().slice(0, 10)) : commitsBack(subsBack(recurring, riyadhNow().slice(0, 10)), lines.filter((l) => l.his))), [recurring, lines, kept]);
  // The lines the figure counts, and the internet they were worked out on: said on the figure's own line.
  const counted = lines.filter((l) => l.to && l.his);
  const oneNeed = counted.length > 0 && counted.every((l) => l.needGb === counted[0]!.needGb);
  const linesAr = counted.length === 0 ? "" : oneNeed ? `، و${counted.length === 1 ? "خط الجوال" : "خطوط الجوال"} على ${needAr(counted[0]!.needGb)} بالشهر` : "، وكل خط جوال على الإنترنت المكتوب عند فاتورته";
  // A line still on the typical use: the working says whose figure that is.
  const typical = counted.some((l) => !l.his && l.needGb === TYPICAL_NEED);
  const pitch = settled ? pitchOf(state === "done" ? cardsBack(reply, held.length) : null, subs) : null;
  // The month first (6 Dec 2026, a team member: «ابدأ بالتوفير الشهري»): the big figure is the month, the year under it.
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

  if (!settled)
    return (
      <section className="st-pitch is-wait" role="status" data-testid="statement-pitch-wait">
        <p>نحسب كم تقدر توفّر…</p>
      </section>
    );
  if (!pitch) {
    const why = noPitchWhy(enough, state);
    return (
      <section className="st-none" data-testid="statement-pitch-none" data-why={why}>
        <p className="st-none-t">{why === "error" ? "ما قدرنا نحسب توفيرك الحين" : "ما لقينا لك توفير في هالكشف"}</p>
        <p className="st-none-l">{why === "error" ? "جرّب بعد شوي." : "جرّب كشف البطاقة أو الحساب اللي تدفع منه مشترياتك."}</p>
        {why === "none" ? (
          <button type="button" className="k k-link" onClick={onAgain} data-testid="button-statement-pitch-again">
            اقرأ كشف ثاني
          </button>
        ) : null}
      </section>
    );
  }
  // «بطاقاتي» opens on the very sums the figure was worked out on, so it shows him the same figure.
  const toCards = () => onCards(cardsMonthly(monthly, recurring));

  return (
    <section className="st-pitch" aria-label="كم تقدر توفّر" data-testid="statement-pitch">
      <p className="st-pitch-lead">تقدر توفّر بالشهر لغاية</p>
      {/* 6 Dec 2026 (a team member: «حط علامة الريال السعودي الجديد… وعلى يمين الرقم علامة زائد من ريال بلس»): the
          site's plus, the figure, and the riyal's sign in place of the word. */}
      <p className="st-pitch-figure" data-testid="statement-pitch-monthly" data-value={pitch.monthly}>
        <BackCoin />
        <span className="st-pitch-plus" aria-hidden>+</span>
        <b>{moneyAr(shown)}</b>
        <small><SaudiRiyal role="img" aria-label="ريال" /></small>
      </p>
      <p className="st-pitch-month" data-testid="statement-pitch-yearly" data-value={pitch.yearly}>
        <b>{moneyAr(pitch.yearly)}</b> <SaudiRiyal role="img" aria-label="ريال" /> بالسنة
      </p>
      {!how && pitch.cards > 0 && pitch.subs > 0 ? (
        <ul className="st-pitch-parts" data-testid="statement-pitch-parts">
          <li data-value={pitch.cards}>
            من البطاقات <b>{moneyAr(pitch.cards)}</b>
          </li>
          <li data-value={pitch.subs}>
            من الالتزامات <b>{moneyAr(pitch.subs)}</b>
          </li>
        </ul>
      ) : null}
      {offer && !asked ? (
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
            اشترك بـ {PLUS_PRICE} ريال بالشهر بس
          </button>
          <p className="st-pitch-guard" data-testid="statement-pitch-guarantee">
            <ShieldCheck aria-hidden />
            <span>
              <b>ضمان ذهبي</b>{" "}
              إذا ما وفّرنا عليك، ترجع لك فلوسك.
            </span>
          </p>
        </>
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
          {typical ? (
            <p className="st-pitch-src" data-testid="statement-pitch-typical">
              {needAr(TYPICAL_NEED)}: أقرب خيار لمتوسط استهلاك الفرد في المملكة، {TYPICAL_USE.gb} جيجا بالشهر (
              <a href={TYPICAL_USE.url} target="_blank" rel="noreferrer">
                هيئة الاتصالات
              </a>
              ). غيّرها من سطر الفاتورة.
            </p>
          ) : null}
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
        تقدير من {nobody ? "الكشف الوهمي" : "كشفك"}{pitch.over ? "، فوق اللي ترجّعه بطاقاتك اليوم" : ""}
        {linesAr}، حسب شروط البنوك والشركات.
      </p>
    </section>
  );
}
