// ريال+: «الرئيسية» (29 Dec 2026, the owner's word after the trial model: «1 2 3 4 all of them»). The app's front
// door: the one figure the start journey ends on, kept in the app, and the step that brings the most of it back.
//
// 1 Jan 2027, the owner: «implement the attached Riyal+ Home screen EXACTLY as shown in the reference image ...
// Connect every component to real application data. Never hardcode the example financial figures». The page is
// drawn as his reference draws it (components/board/HomeBoard.jsx) and every figure is read from his own
// (lib/board.js): the full figure is what his cards and commitments still leave him with what the steps he took
// already bring back; «تقدّمك» counts those steps; «وين أدفع؟» opens the tool at the place he pressed; the next
// step is the biggest still to take; «تعديل أرقامي» lists his figures with the way to change each.
// 21:12, on seeing it built with a fourth page of every step («خطتي»): «نزل بس شيل خطتي ما يحتاجها». That page is
// gone; each step is found in its own section.
import { useState } from "react";
import { createFileRoute } from "@/app/shim/router";
import HomeBoard from "@/app/components/board/HomeBoard";
import { HowSheet, NumbersSheet, PaySheet } from "@/app/components/board/Sheets";
import { SETUP, lockedView, stepView } from "@/app/components/board/StepRow";
import { boardOf, useBoard } from "@/app/lib/board";
import { useTheme } from "@/app/lib/theme";
import { askUpgrade, useTier } from "@/app/lib/tier";

export const Route = createFileRoute("/_authed/home")({
  ssr: false,
  head: () => ({ meta: [{ title: "الرئيسية · ريال+" }] }),
  component: HomePage,
});

/** While his figures are read, and when they could not be. */
export function BoardWaiting({ label }) {
  return (
    <div className="rph" role="status" aria-label={label} data-testid="board-waiting">
      <div className="rph-skeleton animate-pulse motion-reduce:animate-none" style={{ height: 196 }} />
      <div className="rph-skeleton animate-pulse motion-reduce:animate-none" style={{ height: 108, marginTop: 15, borderRadius: 19 }} />
    </div>
  );
}
export function BoardFailed({ onRetry }) {
  return (
    <div className="rph" data-testid="board-failed">
      <div className="rph-track">
        <strong>ما قدرنا نحسب خطتك الحين</strong>
        <small>تأكد من النت وجرّب مرة ثانية. أرقامك اللي كتبتها محفوظة في جهازك وما راح منها شي.</small>
        <button type="button" onClick={onRetry} className="rph-link" data-testid="home-retry">
          جرّب مرة ثانية
        </button>
      </div>
    </div>
  );
}

function HomePage() {
  const read = useBoard();
  const theme = useTheme();
  const { full } = useTier();
  // 2 Jan 2027, the owner: «make yearly and monthly an option, i want it bigger number». The figure opens on the
  // year, and the month is the other side of the switch.
  const [period, setPeriod] = useState("year");
  const [sheet, setSheet] = useState(null); // "how" | "numbers"
  const [place, setPlace] = useState(null);

  if (read.loading && !read.page) return <BoardWaiting label="نحسب خطتك" />;
  if (!read.page) return <BoardFailed onRetry={read.load} />;

  const { page } = read;
  const board = boardOf(read);
  // The step to take next: the biggest still to take; with none, what is still to type.
  // 21:44, the owner: the free version sees how much, not what. Its step says the figure and opens the offer of the
  // full version; «وين أدفع؟» answers from the cards he holds, never from the suggested ones.
  const top = board.steps[0];
  const next = top ? (full ? stepView(top) : lockedView(top, () => askUpgrade("home"))) : !page.hasSpend ? SETUP.spend : board.active.length === 0 ? SETUP.subs : null;
  const pay = full ? board.pay : { ...board.pay, ours: [], both: false };
  const nextNote = board.gains.rows.length > 0 ? "طبّقت كل خطواتك. ما بقي شي يضيع منك من الأسعار اللي عندنا." : "بطاقاتك والتزاماتك مناسبة لصرفك من الأسعار اللي عندنا.";

  return (
    <>
      <HomeBoard
        amount={board.amount}
        progress={board.progress}
        period={period}
        onPeriod={setPeriod}
        // Whose cards the answer is from: his own when he has added them, the suggested ones until then.
        payFrom={pay.hasMine ? "من بطاقاتي" : pay.ours.length > 0 ? "من المقترحة" : ""}
        next={next}
        nextNote={nextNote}
        onHow={() => setSheet("how")}
        onPlace={setPlace}
        onEdit={() => setSheet("numbers")}
      />
      <HowSheet open={sheet === "how"} onOpenChange={(open) => setSheet(open ? "how" : null)} board={board} period={period} theme={theme} />
      <NumbersSheet open={sheet === "numbers"} onOpenChange={(open) => setSheet(open ? "numbers" : null)} board={board} page={page} theme={theme} />
      <PaySheet place={place} onOpenChange={(open) => !open && setPlace(null)} pay={pay} hasSpend={page.hasSpend} full={full} />
    </>
  );
}
