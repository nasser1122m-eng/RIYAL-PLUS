// ريال+: «خطتي» (1 Jan 2027, the owner's reference: the fourth place of the app, and where «كل الخطوات» leads).
// Every step that brings his figure back, the biggest first, each leading to its own page; then the ones he said
// he took, with what they brought back. «أخذتها» and «تراجع» for the suggested cards are here: they stood in
// «البطاقات» and «الرئيسية» until the two pages were made simpler the same day.
import { useState } from "react";
import { createFileRoute } from "@/app/shim/router";
import { Track } from "@/app/components/board/HomeBoard";
import StepRow, { stepView } from "@/app/components/board/StepRow";
import { base44 } from "@/app/api/base44Client";
import { boardOf, perMonth, useBoard } from "@/app/lib/board";
import { fmtDate, todayISO } from "@/app/lib/format";
import { BoardFailed, BoardWaiting } from "@/app/pages/home";

export const Route = createFileRoute("/_authed/plan")({
  ssr: false,
  head: () => ({ meta: [{ title: "خطتي · ريال+" }] }),
  component: PlanPage,
});

function PlanPage() {
  const read = useBoard();
  const [busy, setBusy] = useState(false);

  if (read.loading && !read.page) return <BoardWaiting label="نحسب خطتك" />;
  if (!read.page) return <BoardFailed onRetry={read.load} />;

  const { page } = read;
  const board = boardOf(read);
  const { steps, gains } = board;

  // «أخذتها» (29 Dec 2026, the owner): the suggested cards become his cards, and what they leave him over the ones
  // he held is kept as the day's estimate, with the cards he held so «تراجع» can put them back.
  const takeCards = async (step) => {
    setBusy(true);
    try {
      const to = step.cards.map((card) => card.slug);
      await base44.auth.updateMe({ card_wallet: to, card_switch: { on: todayISO(), year: step.year, from: page.walletSlugs ?? [], to } });
      await read.load();
    } finally {
      setBusy(false);
    }
  };
  const undoCards = async () => {
    if (!page.cardSwitch) return;
    setBusy(true);
    try {
      await base44.auth.updateMe({ card_wallet: page.cardSwitch.from, card_switch: null });
      await read.load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rph rph-narrow" data-testid="plan-board">
      <h1 className="rph-h1">خطتي</h1>
      <Track progress={board.progress} />

      <div className="rph-title">
        <h2>الخطوات الجاية</h2>
        <small>الأكبر توفيراً أول</small>
      </div>
      {steps.length === 0 ? (
        <p className="rph-quiet" data-testid="plan-none">
          {board.nothingYet ? "اكتب صرفك والتزاماتك، ونحسب لك خطواتك." : gains.rows.length > 0 ? "طبّقت كل خطواتك. ما بقي شي يضيع منك من الأسعار اللي عندنا." : "بطاقاتك والتزاماتك مناسبة لصرفك من الأسعار اللي عندنا."}
        </p>
      ) : (
        <div className="rph-stack">
          {steps.map((step) => (
            <div key={step.key} data-testid="plan-step" data-key={step.key}>
              <StepRow step={stepView(step)} testid="plan-row" />
              {step.kind === "cards" && (
                <p className="rph-under">
                  <span>أخذت البطاقات المقترحة؟</span>
                  <button type="button" disabled={busy} onClick={() => takeCards(step)} className="rph-link" data-testid="plan-take">
                    أخذتها
                  </button>
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {gains.rows.length > 0 && (
        <>
          <div className="rph-title">
            <h2>طبّقتها</h2>
            <small>
              <bdi dir="ltr">{new Intl.NumberFormat("en-US").format(perMonth(gains.year))}</bdi> ر.س بالشهر
            </small>
          </div>
          <div className="rph-stack" data-testid="plan-done">
            {gains.rows.map((gain) => (
              <div key={gain.key} data-testid="plan-gain" data-kind={gain.kind}>
                <StepRow
                  testid="plan-row-done"
                  step={{ key: gain.key, to: gain.kind === "cards" ? "/cards" : "/subscriptions", art: null, title: gain.titleAr, line: gain.on ? fmtDate(gain.on) : null, year: gain.year, month: perMonth(gain.year), done: true }}
                />
                {gain.kind === "cards" && (
                  <p className="rph-under">
                    <span>رجعت لبطاقاتك القديمة؟</span>
                    <button type="button" disabled={busy} onClick={undoCards} className="rph-link" data-testid="plan-undo">
                      تراجع
                    </button>
                  </p>
                )}
              </div>
            ))}
          </div>
          <p className="rph-quiet">تقدير من الأرقام يوم بدّلت. العائد والسعر الفعلي حسب شروط البنوك والشركات.</p>
        </>
      )}
    </div>
  );
}
