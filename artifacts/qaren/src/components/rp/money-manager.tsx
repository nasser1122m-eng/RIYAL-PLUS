import { useMemo } from "react";
import { AlertTriangle, CalendarClock, ChevronLeft, Coins, CreditCard, FileUp, PieChart, Repeat, TrendingDown, TrendingUp, Wallet, type LucideIcon } from "lucide-react";

import { KChip } from "@/components/kit";
import { categoryIcon } from "@/components/rp/category-icon";
import { lostOf, useValues } from "@/components/rp/purchase-values";
import { KIND_MAIN, SpendDonut, kindTone, type DonutPart } from "@/components/rp/spend-donut";
import { dateAr, daysAr } from "@/lib/commitments";
import { catLabel, moneyAr, opsAr, type DailyCat } from "@/lib/daily";
import { DUE_DAYS, INSIGHTS_MAX, type Board, type Insight } from "@/lib/money-manager";
import { SUBS } from "@/lib/site-tabs";
import "@/components/rp/money-manager.css";

/**
 * «مديري المالي», the first of the three boxes of «صرفي» (2 Dec 2026). The owner, of the personal-finance board he saw
 * on his phone: «he is not asking anything, please use it as source to design it», then «خذ الأشياء الأساسية… اللي
 * تجذب العميل، ورتّبها بشكل مرة أنيق». So: a board he opens and reads, a few parts and no more, each a picture with
 * one number. It asks him nothing; lib/money-manager.ts has its rules and its arithmetic.
 *
 * What is on it, in the order he reads it: what the month came to, and against the one before; the notes worth acting
 * on; where it went (the page's own ring); the month week by week; what is due and what his commitments take; and
 * which card paid, when more than one did. Drawn from the site's own parts and colours.
 */

const NOTE_ICON: Record<Insight["key"] | "lost", LucideIcon> = { lost: Coins, twice: AlertTriangle, rise: TrendingUp, more: TrendingUp, less: TrendingDown, top: PieChart, small: Coins };
const whole = (n: number): string => moneyAr(Math.round(n));

interface Note {
  key: Insight["key"] | "lost";
  title: string;
  text: string;
}

export function MoneyManager({
  board,
  startDay,
  walletIds,
  cardName,
  canSave,
  details,
  onMonth,
  onStatement,
  onPlan,
  onBills,
  onDetails,
}: {
  board: Board;
  startDay: number;
  /** His cards in «بطاقاتي»: the lost riyal is read against them. */
  walletIds: number[];
  cardName: (id: number | null) => string | null;
  /** Riyals a year «التزاماتي» can still keep him, or 0. */
  canSave: number;
  /** The months whose every purchase the page can list (by first day). */
  details: Set<string>;
  onMonth: (start: string) => void;
  onStatement: () => void;
  onPlan: () => void;
  onBills: () => void;
  onDetails: (start: string) => void;
}) {
  const { month, analysis } = board;
  // «الريال الضائع» of the month on the board: the engine's answer for each purchase. It is sent each purchase's amount
  // and kind and the cards he holds, as the plan's own figure is; with no card held, nothing is sent.
  const values = useValues(board.txs, walletIds, startDay);
  const lost = lostOf(board.txs, values);

  // The page's own ring and its six colours: the five main kinds, and travel, abroad and the rest as one. Each part's
  // riyals and share are the analysis' own whole numbers (they add up to the month and to 100), so the ring, the notes
  // and the month's list of kinds never say two numbers for one thing.
  const parts = useMemo<DonutPart[]>(() => {
    if (!analysis) return [];
    const of = (...keys: DailyCat[]) => analysis.kinds.filter((k) => keys.includes(k.key)).reduce((t, k) => ({ value: t.value + k.whole, share: t.share + k.share }), { value: 0, share: 0 });
    return [
      ...KIND_MAIN.map((key) => ({ key, label: catLabel(key), ...of(key), color: kindTone(key), Icon: categoryIcon(key) ?? undefined })),
      { key: "rest", label: "سفر وأخرى", ...of("travel", "international", "other"), color: kindTone("other"), Icon: Wallet },
    ].filter((p) => p.value > 0);
  }, [analysis]);

  const notes: Note[] = useMemo(() => {
    const first: Note[] = month && lost.total >= 1 ? [{ key: "lost", title: `ضاع عليك ${whole(lost.total)} ريال`, text: "دفعت عمليات ببطاقة، وعندك بطاقة ثانية كانت ترجع لك أكثر عليها." }] : [];
    return [...first, ...board.insights].slice(0, INSIGHTS_MAX);
  }, [month, lost.total, board.insights]);

  // What he pays again and again: with none recorded, one way in; with some, what is due and what they take a month.
  const dueBlock =
    board.subs.count === 0 ? (
      <div className="mm-pair is-one">
        <button type="button" className="mm-tile is-wide" onClick={onBills} data-testid="manager-due">
          <span className="mm-tile-icon" aria-hidden>
            <CalendarClock />
          </span>
          <span className="mm-tile-words">
            <b className="is-words">دفعاتك الجاية</b>
            <small>أضف اشتراكاتك وفواتيرك، ونتابع مواعيدها.</small>
          </span>
          <ChevronLeft aria-hidden />
        </button>
      </div>
    ) : (
      <div className="mm-pair">
        <button type="button" className="mm-tile" onClick={onBills} data-testid="manager-due">
          <span className="mm-tile-icon" aria-hidden>
            <CalendarClock />
          </span>
          <small>دفعاتك في {DUE_DAYS} يوم</small>
          {board.due.rows.length > 0 ? (
            <>
              <b data-value={board.due.sum}>
                {whole(board.due.sum)} <i>ريال</i>
              </b>
              {/* Two lines, so a long name never pushes the day off the tile. */}
              <small className="mm-tile-line">أقربها: {board.due.rows[0]!.item.name}</small>
              <small className="mm-tile-line">{daysAr(board.due.rows[0]!.daysLeft)}</small>
            </>
          ) : (
            <>
              <b className="is-words">ما فيه دفعة</b>
              <small className="mm-tile-line">حدّد مواعيدها في دفعاتي</small>
            </>
          )}
        </button>
        <a className="mm-tile" href={SUBS} data-testid="manager-subs">
          <span className="mm-tile-icon" aria-hidden>
            <Repeat />
          </span>
          <small>التزاماتك بالشهر</small>
          <b data-value={board.subs.month}>
            {whole(board.subs.month)} <i>ريال</i>
          </b>
          <small className={`mm-tile-line${canSave >= 1 ? " is-save" : ""}`}>{canSave >= 1 ? `تقدر توفّر لغاية ${whole(canSave)} ريال بالسنة` : `${board.subs.count === 1 ? "التزام واحد" : board.subs.count === 2 ? "التزامين" : `${board.subs.count} التزامات`}`}</small>
        </a>
      </div>
    );

  if (!month || !analysis) {
    return (
      <section className="mm" aria-labelledby="mm-title" data-testid="daily-manager">
        <div className="mm-empty" data-testid="manager-empty">
          <span className="mm-empty-icon" aria-hidden>
            <FileUp />
          </span>
          <h2 id="mm-title">ارفع كشف حسابك، والباقي علينا</h2>
          <p>نرتّب لك صرفك ووين راح، وننبّهك للمبلغ المكرر واللي زاد عليك. بدون ما تعبّي شي.</p>
          <div className="mm-empty-go">
            <span className="mm-tag">تجريبي</span>
            <button type="button" className="mm-go" onClick={onStatement} data-testid="button-manager-statement">
              <FileUp aria-hidden />
              ارفع كشف حسابك
            </button>
          </div>
          <button type="button" className="k k-link mm-other" onClick={onPlan} data-testid="button-manager-plan">
            أو سجّل عملياتك بيدك في ميزانيتي
          </button>
        </div>
        {board.subs.count > 0 ? dueBlock : null}
      </section>
    );
  }

  const top = Math.max(1, ...board.weeks.map((w) => w.sum));
  const biggest = parts.reduce<DonutPart | null>((a, p) => (a == null || p.value > a.value ? p : a), null);
  const largest = biggest ? { label: biggest.label, share: biggest.share ?? 0 } : null;
  const compare = board.compare;
  // A month his purchases do not cover says so beside its name: the figure under it is of those days only.
  const span = month.current ? "، لين اليوم" : month.whole ? "" : !month.fromStart && !month.toEnd ? `، من ${dateAr(month.first)} لين ${dateAr(month.last)}` : !month.fromStart ? `، من ${dateAr(month.first)}` : `، لين ${dateAr(month.last)}`;
  // Which card paid is worth a place only when more than one thing did.
  const paid = board.cards.length > 1;
  const canOpen = details.has(month.cycle.start);

  return (
    <section className="mm" aria-labelledby="mm-title" data-testid="daily-manager">
      {board.months.length > 1 ? (
        <div className="k k-chips mm-months" role="radiogroup" aria-label="الشهر" data-testid="manager-months">
          {board.months.map((m) => (
            <KChip key={m.cycle.start} as="radio" chosen={m.cycle.start === month.cycle.start} onClick={() => (m.cycle.start === month.cycle.start ? undefined : onMonth(m.cycle.start))} testId={`chip-manager-month-${m.cycle.start}`}>
              {m.short}
            </KChip>
          ))}
        </div>
      ) : null}

      <div className="dy-plate mm-plate" data-testid="manager-spent">
        <h2 id="mm-title" className="dy-plate-label">
          صرفك في {month.label}
          {span}
        </h2>
        <p className="dy-plate-figure">
          <span data-testid="manager-spent-figure" data-value={analysis.total}>
            {whole(analysis.total)}
          </span>
          <small>ريال</small>
        </p>
        <p className="dy-plate-sub" data-testid="manager-spent-count">
          {opsAr(analysis.count)}
          {analysis.count > 1 ? `، متوسط العملية ${moneyAr(analysis.average)} ريال` : ""}
        </p>
        {compare && Math.round(Math.abs(compare.by)) >= 1 ? (
          <p className={`mm-compare ${compare.by > 0 ? "is-more" : "is-less"}`} data-testid="manager-compare" data-value={compare.by}>
            {compare.by > 0 ? <TrendingUp aria-hidden /> : <TrendingDown aria-hidden />}
            <span>
              {compare.by > 0 ? "أكثر" : "أقل"} من {compare.sameDay ? `نفس الأيام من ${compare.before}` : compare.before} بـ{whole(Math.abs(compare.by))} ريال
            </span>
          </p>
        ) : null}
      </div>

      {notes.length > 0 ? (
        <div className="mm-card" data-testid="manager-notes">
          <h3>ملاحظات مديرك</h3>
          <ul className="mm-notes">
            {notes.map((n) => {
              const Icon = NOTE_ICON[n.key];
              return (
                <li key={n.key} className={`is-${n.key}`} data-testid={`manager-note-${n.key}`}>
                  <span className="mm-note-icon" aria-hidden>
                    <Icon />
                  </span>
                  <span>
                    <b>{n.title}</b>
                    <span>{n.text}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {parts.length > 0 || canOpen ? (
        <div className="mm-card mm-where" data-testid="manager-where">
          <h3>وين راح صرفك</h3>
          {/* The plate above has the month's total, so the ring's middle says what took most of it until he taps a colour. */}
          {parts.length > 0 ? <SpendDonut parts={parts} totalLabel="صرفت" idle={largest ? { label: "أكبر بند", value: `${largest.share}%`, note: largest.label } : undefined} /> : null}
          {canOpen ? (
            <button type="button" className="mm-details" onClick={() => onDetails(month.cycle.start)} data-testid="button-manager-details">
              {month.calendar ? `كل عمليات ${month.short}` : "كل عمليات الشهر"}
              <ChevronLeft aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="mm-card mm-weekly" data-testid="manager-weeks">
        <h3>أسبوع بأسبوع</h3>
        <ol className="mm-weeks" style={{ gridTemplateColumns: `repeat(${board.weeks.length}, minmax(0, 1fr))` }}>
          {board.weeks.map((w) => (
            <li key={w.from} className={w.ahead || w.outside ? "is-ahead" : w.sum === top && top > 1 ? "is-top" : undefined} data-value={w.sum} data-known={w.ahead || w.outside ? "0" : "1"}>
              {/* Read aloud as one sentence; the eye gets the sum, the bar and the week's first day. A week that has not
                  begun, or that his purchases do not reach, has no number: nothing is known of it. */}
              <span className="k-sr">{w.ahead ? `الأسبوع من ${dateAr(w.from)} ما بدأ.` : w.outside ? `الأسبوع من ${dateAr(w.from)}: ما عندنا عملياته.` : `الأسبوع من ${dateAr(w.from)} إلى ${dateAr(w.to)}: ${whole(w.sum)} ريال.`}</span>
              <b aria-hidden>{w.ahead || w.outside ? "" : whole(w.sum)}</b>
              <span className="mm-bar" aria-hidden>
                <i style={{ height: `${w.ahead || w.outside || w.sum <= 0 ? 0 : Math.max(3, (w.sum / top) * 100)}%` }} />
              </span>
              <small aria-hidden>{w.label}</small>
            </li>
          ))}
        </ol>
      </div>

      {dueBlock}

      {paid ? (
        <div className="mm-card" data-testid="manager-cards">
          <h3>بأي بطاقة دفعت</h3>
          <ul className="mm-cards">
            {board.cards.map((c) => (
              <li key={c.key} data-testid={`manager-card-${c.key}`} data-value={c.sum}>
                <span className="mm-card-icon" aria-hidden>
                  {c.debit ? <Wallet /> : <CreditCard />}
                </span>
                <span className="mm-card-name">{c.debit ? "مدى أو من الحساب" : c.cardId != null ? (cardName(c.cardId) ?? "بطاقة ثانية") : "ما حدّدت البطاقة"}</span>
                <span className="mm-card-sum">
                  <b>{whole(c.sum)}</b> ريال
                  <i dir="ltr">{c.share}%</i>
                </span>
                <span className="mm-card-bar" aria-hidden>
                  <i style={{ width: `${Math.max(2, c.share)}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
