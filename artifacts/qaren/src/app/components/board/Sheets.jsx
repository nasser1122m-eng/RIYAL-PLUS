// ريال+: what «الرئيسية» opens over itself (1 Jan 2027): how the figure was counted, «وين أدفع؟» at the place he
// pressed, and his own figures with the way to change each. Every figure is read from the board (lib/board.js).
import { Link } from "@/app/shim/router";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import PayHere from "@/app/components/cards/PayHere";
import { ChevronIcon } from "@/app/components/board/icons";
import { perMonth, plain } from "@/app/lib/board";
import { cn } from "@/app/lib/utils";

const frame = "max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[460px]";
const countWord = (count, one, two, many) => (count === 1 ? one : count === 2 ? two : `${count} ${many}`);

/** «كيف حسبناها؟»: the parts the figure is made of, for the period he is reading. */
export function HowSheet({ open, onOpenChange, board, period, theme }) {
  const { totals, gains, steps } = board;
  const of = (year) => (period === "year" ? year : perMonth(year));
  const per = period === "year" ? "بالسنة" : "بالشهر";
  const cards = steps.find((step) => step.kind === "cards");
  const fig = (year) => (
    <span className="rph-mintfig">
      <bdi dir="ltr">{plain(of(year))}</bdi> ر.س
    </span>
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(frame, "rph-sheet", theme === "light" && "rp-light")} data-testid="how-sheet">
        <DialogHeader>
          <DialogTitle className="text-[20px] font-bold tracking-tight">كيف حسبنا توفيرك المتوقّع؟</DialogTitle>
          <DialogDescription className="rph-sheet-sub">اللي تقدر ترجّعه {per} من بطاقاتك والتزاماتك، ومعه اللي رجّعته بالخطوات اللي طبّقتها.</DialogDescription>
        </DialogHeader>
        <div>
          {totals.cardsYear > 0 && (
            <div className="rph-row" data-testid="how-cards" data-year={totals.cardsYear}>
              <span>
                <b>من البطاقات</b>
                <small>{cards?.mine > 0 ? `اقتراح ريال+ يرجّع ${plain(cards.net)} ر.س بالشهر بدل ${plain(cards.mine)} من بطاقاتك` : cards ? `اقتراح ريال+ يرجّع ${plain(cards.net)} ر.س بالشهر بعد الرسوم` : ""}</small>
              </span>
              {fig(totals.cardsYear)}
            </div>
          )}
          {totals.subsYear > 0 && (
            <div className="rph-row" data-testid="how-subs" data-year={totals.subsYear}>
              <span>
                <b>من الباقات والالتزامات</b>
                <small>{countWord(totals.subsCount, "بديل واحد أرخص", "بديلين أرخص", "بدائل أرخص")} لنفس الخدمة، وما يتغير عليك شي</small>
              </span>
              {fig(totals.subsYear)}
            </div>
          )}
          {/* 2 Jan 2027: what asks him to accept a difference is inside the figure now, on a row of its own. */}
          {totals.moreYear > 0 && (
            <div className="rph-row" data-testid="how-more" data-year={totals.moreYear}>
              <span>
                <b>ببدائل فيها فرق</b>
                <small>باقة أصغر أو مكان ثاني، والفرق مكتوب عند كل بديل</small>
              </span>
              {fig(totals.moreYear)}
            </div>
          )}
          {gains.year > 0 && (
            <div className="rph-row" data-testid="how-back" data-year={gains.year}>
              <span>
                <b>رجّعته بخطواتك</b>
                <small>{countWord(gains.rows.length, "خطوة وحدة طبّقتها", "خطوتين طبّقتهم", "خطوات طبّقتها")}</small>
              </span>
              {fig(gains.year)}
            </div>
          )}
          <div className="rph-row rph-total" data-testid="how-total" data-year={board.whole}>
            <span>{totals.moreYear > 0 ? `تقدر توفّر لغاية، ${per}` : `توفيرك المتوقّع ${per}`}</span>
            {fig(board.whole)}
          </div>
        </div>
        {totals.ownUncounted && <p className="rph-sheet-sub">بطاقاتك نقاط أو أميال والبنك ما ينشر قيمتها بالريال، فحسبنا الفرق كأنها ما ترجّع ريالات.</p>}
        <p className="rph-sheet-sub">أرقام تقديرية من النِّسب والأسعار المنشورة. العائد والسعر الفعلي حسب شروط البنوك والشركات.</p>
      </DialogContent>
    </Dialog>
  );
}

/** «تعديل أرقامي»: his three figures, each leading to where it is changed. */
export function NumbersSheet({ open, onOpenChange, board, page, theme }) {
  const cards = page.cards?.length ?? 0;
  const rows = [
    { key: "spend", to: "/cards", label: "صرفك بالشهر", value: page.hasSpend ? `${plain(page.spend.total)} ر.س` : null },
    { key: "cards", to: "/cards", label: "بطاقاتك", value: cards > 0 ? countWord(cards, "بطاقة وحدة", "بطاقتين", "بطاقات") : null },
    { key: "subs", to: "/subscriptions", label: "التزاماتك بالشهر", value: board.active.length > 0 ? `${plain(board.monthly)} ر.س` : null },
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(frame, "rph-sheet", theme === "light" && "rp-light")} data-testid="numbers-sheet">
        <DialogHeader>
          <DialogTitle className="text-[20px] font-bold tracking-tight">أرقامك</DialogTitle>
          <DialogDescription className="rph-sheet-sub">اضغط على الرقم اللي تبي تعدّله.</DialogDescription>
        </DialogHeader>
        <div>
          {rows.map((row) => (
            <Link key={row.key} to={row.to} className="rph-row focus-ring" data-testid={`numbers-${row.key}`}>
              <span>{row.label}</span>
              <span className="inline-flex items-center gap-1.5">
                {row.value ? <b><bdi>{row.value}</bdi></b> : <span className="rph-chip">أضف</span>}
                <ChevronIcon size={16} />
              </span>
            </Link>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * «وين أدفع؟» at the place he pressed: the same tool as before, with the amount and every other kind of place.
 * The free version answers from the cards he holds; with none added it asks for them.
 */
export function PaySheet({ place, onOpenChange, pay, hasSpend, full = true }) {
  const ready = hasSpend && (pay.hasMine || pay.ours.length > 0);
  const needCards = hasSpend && !ready && !full;
  return (
    <Dialog open={Boolean(place)} onOpenChange={onOpenChange}>
      <DialogContent className={frame} data-testid="pay-sheet" data-place={place || ""}>
        <DialogHeader>
          <DialogTitle className="text-[20px] font-extrabold tracking-tight">وين أدفع؟</DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed">
            {ready ? "اختر المكان واكتب المبلغ، ونقول لك أي بطاقة وكم يرجع لك." : needCards ? "أضف بطاقاتك اللي معك، ونقول لك أي وحدة تدفع فيها في كل مكان." : "اكتب صرفك بالشهر أول، ومنه نعرف أي بطاقة ترجّع لك أكثر في كل مكان."}
          </DialogDescription>
        </DialogHeader>
        {ready ? (
          <PayHere key={place} bare start={place} mine={pay.mine} ours={pay.ours} both={pay.both} custom={pay.custom} />
        ) : (
          <Link to="/cards" className="btn-coral focus-ring min-h-[48px] w-full" data-testid={needCards ? "pay-add-cards" : "pay-add-spend"}>
            {needCards ? "أضف بطاقاتي" : "اكتب صرفك"}
          </Link>
        )}
      </DialogContent>
    </Dialog>
  );
}
