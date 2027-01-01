// ريال+: one step of his plan, in a row: the picture of what it is about, what to do, and what it brings back.
// The figures are the ones the step's own page shows (lib/board.js); the row leads to that page.
import { Link } from "@/app/shim/router";
import Pic from "@/app/components/cards/Pic";
import Mark from "@/app/components/subscriptions/Mark";
import { BillsIcon, CheckIcon, ChevronIcon, LockIcon, WalletIcon } from "@/app/components/board/icons";
import { perMonth, plain } from "@/app/lib/board";
import { cn } from "@/app/lib/utils";

export function StepArt({ art }) {
  if (!art) return null;
  if (art.kind === "card") return <span className="rph-art" aria-hidden="true"><Pic card={art.card} /></span>;
  if (art.kind === "sub") return <span className="rph-art" aria-hidden="true"><Mark sub={art.sub} className="h-10 w-10" /></span>;
  // A suggested card the free version keeps locked: a dark card with no name on it.
  if (art.kind === "shadow") return <span className="rph-art" aria-hidden="true"><span className="rp-shadow-card rp-shadow-card-sm"><LockIcon size={15} /></span></span>;
  // The reference's own sample card, drawn: the visual check only. A real step shows the card's picture.
  if (art.kind === "mini") return <span className={`rph-mini rph-${art.tone}`} aria-hidden="true"><b>{art.name}</b><i /></span>;
  const Icon = art.Icon;
  return <span className="rph-art rph-art-tile" aria-hidden="true"><Icon size={22} /></span>;
}

/** A step as the two sections offer it, said for the row. */
export function stepView(step) {
  if (step.kind === "cards") {
    return {
      key: step.key,
      to: step.to,
      art: { kind: "card", card: step.cards[0] },
      title: step.title,
      line:
        step.mine > 0 ? (
          <>
            <bdi>{plain(step.net)}</bdi> بدل <bdi>{plain(step.mine)}</bdi> · بطاقاتك
          </>
        ) : (
          // The month's figure stands beside it in the row; the line says what it is after.
          "بعد رسوم البطاقات"
        ),
      year: step.year,
      month: perMonth(step.year),
      sure: true,
    };
  }
  return { key: step.key, to: step.to, art: { kind: "sub", sub: step.sub }, title: step.title, line: <>بدل {step.instead}{step.sure ? "" : " · فيها فرق"}</>, year: step.year, month: perMonth(step.year), sure: step.sure };
}

/**
 * The same step as the free version says it: what it brings back, and nothing of what it is. A press on it opens
 * the offer of the full version (`onPress`), not the step's page.
 */
export function lockedView(step, onPress) {
  const cards = step.kind === "cards";
  return {
    key: step.key,
    locked: true,
    onPress,
    art: cards ? { kind: "shadow" } : { kind: "sub", sub: step.sub },
    title: cards ? (step.cards.length === 1 ? "بطاقة مقترحة" : "بطاقتين مقترحة") : `بديل أرخص لـ${step.instead}`,
    line: "في النسخة الكاملة",
    year: step.year,
    month: perMonth(step.year),
    sure: step.sure,
  };
}

/** What is still to type, said as a row: the words «الرئيسية» always used for them. */
export const SETUP = {
  spend: { key: "add-spend", to: "/cards", art: { kind: "icon", Icon: WalletIcon }, title: "اكتب صرفك بالشهر", line: "منه نعرف أفضل بطاقة لك", year: 0, month: 0 },
  subs: { key: "add-subs", to: "/subscriptions", art: { kind: "icon", Icon: BillsIcon }, title: "أضف التزاماتك", line: "جوال، نت، اشتراكات، نادي", year: 0, month: 0 },
};

export default function StepRow({ step, period = "month", testid = "step" }) {
  const gain = period === "year" ? step.year : step.month;
  const inside = (
    <>
      <StepArt art={step.art} />
      <span className="rph-grow">
        <strong>{step.title}</strong>
        {step.line ? <small>{step.line}</small> : null}
      </span>
      {gain > 0 ? (
        <b className="rph-gain">
          <bdi dir="ltr">{plain(gain)}</bdi> ر.س<small>{period === "year" ? "بالسنة" : "بالشهر"}</small>
        </b>
      ) : null}
      {step.locked ? <LockIcon size={17} /> : step.done ? <CheckIcon size={17} /> : <ChevronIcon size={17} />}
    </>
  );
  const shared = { className: cn("rph-job", step.done && "rph-done", step.locked && "rph-locked"), "data-testid": testid, "data-key": step.key, "data-month": step.month, "data-year": step.year, "data-locked": step.locked ? "1" : undefined };
  if (step.onPress) {
    return (
      <button type="button" onClick={step.onPress} {...shared}>
        {inside}
      </button>
    );
  }
  return (
    <Link to={step.to} {...shared}>
      {inside}
    </Link>
  );
}
