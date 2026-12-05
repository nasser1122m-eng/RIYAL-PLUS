import { useMemo, useState, type CSSProperties } from "react";
import { Link } from "wouter";
import { BarChart3, Fuel, Globe, ListFilter, Package, Plane, ShoppingBag, ShoppingCart, SlidersHorizontal, Utensils, type LucideIcon } from "lucide-react";
import { useListCards } from "@workspace/api-client-react";
import { lostOf, useValues } from "@/components/rp/purchase-values";
import { V4App, V4_START } from "@/v4/chrome";
import { BudgetSheet } from "@/v4/forms";
import { loadCommit } from "@/lib/commitments";
import { DAILY_CATS, MONTHS_AR, budgetOf, catLabel, cycleLabel, cycleOf, inCycle, loadDaily, moneyAr, monthPlan, opsAr, paceAr, planTxs, riyadhNow, spentByCat, spentIn, spentUntil, type DailyCat } from "@/lib/daily";
import { boardOf } from "@/lib/money-manager";
import { loadChoice } from "@/lib/my-wallet";
import { shortCardName } from "@/lib/offer-words";
import { usePageMeta } from "@/lib/page-meta";
import "@/v4/v4.css";

/**
 * V4 «التحليلات» (5 Dec 2026, the owner: «redesign all the remaining pages please exactly same as figma»): the
 * insights screen of the V4 page in Figma (frame 67:4468, phone 67:6493), block for block, on what the visitor keeps
 * in «صرفي» on this device (lib/daily.ts). Two readings, as the older page keeps them apart:
 *  - the month's plan (the line on top, the running sum, the budget by kind): his budget against what he records
 *    himself this month. A statement's purchases are a look back and are no part of it (lib/daily.ts planTxs);
 *  - the month read as a whole (the ring, the notes, the list of purchases): the month the older board opens on
 *    (lib/money-manager.ts boardOf), a statement's purchases included.
 * Every figure is one the older page gives: monthPlan, spentByCat, analyse, the board's notes, and «الريال الضائع»
 * from the engine (/api/purchase-values). The drawing's «المتوقع» line and its end-of-month figure are an estimate the
 * site does not make, so they are not drawn; «3 شهور» and «سنة» are drawn and not open yet.
 * Setting the budget and adding a purchase are windows on this page (v4/forms.tsx) since 5 Dec 2026: the older page is off the site.
 */
const css = (vars: Record<string, string | number>) => vars as CSSProperties;
const num = (n: number): string => Math.round(n).toLocaleString("en-US");
const two = (n: number): string => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dayAr = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS_AR[Number(iso.slice(5, 7)) - 1]}`;
const CAT_ICON: Record<DailyCat, LucideIcon> = { dining: Utensils, groceries: ShoppingCart, shopping: ShoppingBag, fuel: Fuel, online: Globe, travel: Plane, international: Plane, other: Package };
/** The ring's colours, largest part first. No green: green is for riyals that come back. */
const RING = ["var(--v4-ink)", "var(--v4-line-2)", "var(--v4-violet)", "var(--v4-amber)", "var(--v4-sky)", "var(--v4-ink-2)", "var(--v4-indigo)", "#98A1AE"];
const SHOWN = 5;

/** The running sum of the month, day 1 on the right as the page reads, with the budget's own pace beside it. */
function Running({ days, dayNo, sums, budget }: { days: number; dayNo: number; sums: number[]; budget: number | null }) {
  const W = 648, H = 200;
  const top = Math.max(budget ?? 0, sums[sums.length - 1] ?? 0, 1) * 1.06;
  const x = (d: number) => W - ((d - 1) / Math.max(1, days - 1)) * W;
  const y = (v: number) => H - (v / top) * H;
  const pts = sums.map((v, i) => `${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`);
  const last = { x: x(dayNo), y: y(sums[sums.length - 1] ?? 0) };
  return (
    <svg className="v4-run" viewBox={`-10 -10 ${W + 20} ${H + 20}`} role="img" aria-label={`صرفك حتى اليوم ${dayNo}: ${num(sums[sums.length - 1] ?? 0)} ريال${budget != null ? ` من ميزانية ${num(budget)}` : ""}`} preserveAspectRatio="none">
      {[0, 1, 2, 3].map((i) => <line key={i} x1="0" x2={W} y1={(H / 3) * i} y2={(H / 3) * i} className="v4-run-grid" />)}
      {budget != null && <line x1={x(1)} y1={y(budget / days)} x2={x(days)} y2={y(budget)} className="v4-run-pace" />}
      {pts.length > 1 && <polygon points={`${x(1)},${H} ${pts.join(" ")} ${last.x.toFixed(1)},${H}`} className="v4-run-area" />}
      {pts.length > 1 && <polyline points={pts.join(" ")} className="v4-run-line" />}
      <circle cx={last.x} cy={last.y} r="5" className="v4-run-dot" />
    </svg>
  );
}

export default function V4Insights() {
  usePageMeta({ title: "تحليلات صرفك", description: "صرفك هذا الشهر مقابل ميزانيتك، وين راح، وكم ضاع عليك بالبطاقة الغلط.", noindex: true });
  const state = useMemo(loadDaily, []);
  const wallet = useMemo(loadChoice, []);
  const commitments = useMemo(() => loadCommit().items, []);
  const today = riyadhNow().slice(0, 10);
  const { data: catalogue = [] } = useListCards({ limit: 250 });

  // The plan: this month, his budget, what he records himself.
  const cycle = useMemo(() => cycleOf(today, state.startDay), [today, state.startDay]);
  const own = useMemo(() => planTxs(state.txs), [state.txs]);
  const budget = state.set ? budgetOf(state.limits) : null;
  const spent = useMemo(() => spentIn(own, cycle), [own, cycle]);
  const plan = budget != null ? monthPlan(budget, spent, cycle.days, cycle.dayNo) : null;
  const byCat = useMemo(() => spentByCat(own, cycle), [own, cycle]);
  const lines = useMemo(() => DAILY_CATS.map(({ key }) => {
    const limit = state.set ? (state.limits[key] ?? 0) : 0;
    const p = limit > 0 ? monthPlan(limit, byCat[key] ?? 0, cycle.days, cycle.dayNo) : null;
    return { key, limit, spent: byCat[key] ?? 0, fast: !!p && p.pace !== "ok", gap: p?.gap ?? 0 };
  }).filter((l) => l.limit > 0 || l.spent > 0).sort((a, b) => b.limit - a.limit || b.spent - a.spent), [state, byCat, cycle]);
  const fastest = useMemo(() => [...lines].filter((l) => l.fast).sort((a, b) => b.gap - a.gap)[0] ?? null, [lines]);
  const sums = useMemo(() => Array.from({ length: cycle.dayNo }, (_, i) => spentUntil(own, cycle, i + 1)), [own, cycle]);
  const monthName = MONTHS_AR[Number(cycle.start.slice(5, 7)) - 1];

  // The month read as a whole: the one the older board opens on.
  const board = useMemo(() => boardOf({ txs: state.txs, startDay: state.startDay, today, commitments }), [state.txs, state.startDay, today, commitments]);
  // The list of purchases is this month's when he has any in it (as drawn), else the month the board reads.
  const monthTxs = useMemo(() => state.txs.filter((t) => inCycle(t, cycle)), [state.txs, cycle]);
  const listed = monthTxs.length > 0 ? monthTxs : board.txs;
  const listedName = monthTxs.length > 0 ? monthName : (board.month?.short ?? monthName);
  const asked = useMemo(() => [...new Map([...board.txs, ...listed].map((t) => [t.id, t])).values()], [board.txs, listed]);
  const values = useValues(asked, wallet.ids, state.startDay);
  const lost = lostOf(board.txs, values);
  const lostCount = board.txs.filter((t) => (values[t.id]?.lostSar ?? 0) > 0).length;
  const kinds = board.analysis?.kinds ?? [];
  const over = useMemo(() => (state.set ? kinds.map((k) => ({ key: k.key, by: k.sum - (state.limits[k.key] ?? 0), limit: state.limits[k.key] ?? 0 })).filter((k) => k.limit > 0 && k.by >= 1).sort((a, b) => b.by - a.by)[0] ?? null : null), [state, kinds]);
  const ring = useMemo(() => { let at = 0; return kinds.map((k, i) => { const from = at; at += k.share; return `${RING[i % RING.length]} ${from}% ${at}%`; }).join(", "); }, [kinds]);
  const notes = [
    ...(lost.total > 0 ? [{ key: "lost", title: opsAr(lostCount), text: `دفعتها ببطاقة ترجع لك أقل من غيرها عندك، وضاع فيها ${moneyAr(lost.total)} ر.س.` }] : []),
    ...board.insights,
  ].slice(0, 3);
  const cardName = (id: number): string => { const c = catalogue.find((x) => x.id === id); return c ? shortCardName(c.nameAr, c.bank?.slug) : "بطاقة"; };
  const [onlyLost, setOnlyLost] = useState(false);
  const [all, setAll] = useState(false);
  const [budgeting, setBudgeting] = useState(false);
  const listedLost = listed.filter((t) => (values[t.id]?.lostSar ?? 0) > 0).length;
  const ops = useMemo(() => [...listed].sort((a, b) => (a.at < b.at ? 1 : -1)).filter((t) => !onlyLost || (values[t.id]?.lostSar ?? 0) > 0), [listed, onlyLost, values]);
  const rows = all ? ops : ops.slice(0, SHOWN);

  const nothing = !state.set && board.month == null && own.length === 0;

  return (
    <V4App current="insights" title="التحليلات" testId="v4-insights">
      <header className="v4-page-head">
        <div>
          <h1 className="v4-h1">تحليلات صرفك</h1>
          <p className="v4-dek" data-testid="v4-insights-when">{cycleLabel(cycle)} · اليوم <span className="v4-num">{cycle.dayNo}</span> من <span className="v4-num">{cycle.days}</span></p>
        </div>
        <div className="v4-acts">
          <div className="v4-seg" role="group" aria-label="المدة">
            <button type="button" aria-pressed="true">شهر</button>
            <button type="button" aria-pressed="false" disabled title="قريباً">3 شهور</button>
            <button type="button" aria-pressed="false" disabled title="قريباً">سنة</button>
          </div>
          <button type="button" className="v4-btn v4-btn--second" onClick={() => setBudgeting(true)} data-testid="v4-insights-link-budget"><SlidersHorizontal aria-hidden />تعديل الميزانية</button>
        </div>
      </header>
      {/* The budget he sets is read when the page opens: it opens again. */}
      <BudgetSheet open={budgeting} onOpenChange={setBudgeting} onSaved={() => window.location.reload()} />

      {nothing ? (
        <div className="v4-mod v4-empty" data-testid="v4-insights-empty">
          <h2 className="v4-title">ما عندنا صرف نحلّله بعد</h2>
          <p className="v4-dek">ابدأ بكشف حسابك ونقرأ صرفك منه، أو حدّد ميزانيتك وسجّل مصاريفك.</p>
          <div className="v4-acts">
            <Link href={V4_START} className="v4-btn" data-testid="v4-insights-link-start">ابدأ بكشف حسابك</Link>
            <button type="button" className="v4-btn v4-btn--second" onClick={() => setBudgeting(true)} data-testid="v4-insights-link-budget-first">حدّد ميزانيتك</button>
          </div>
        </div>
      ) : (
        <>
          <section className="v4-mod v4-fore" data-testid="v4-insights-forecast" aria-label="وضعك هذا الشهر">
            <span className="v4-icon v4-icon--tile" aria-hidden><BarChart3 /></span>
            <div className="v4-row-main">
              {plan ? (
                <>
                  <b>صرفت <span className="v4-num">{num(plan.spent)}</span> ر.س من ميزانية <span className="v4-num">{num(plan.budget)}</span>: {paceAr(plan)}</b>
                  <span className="v4-small">{fastest ? `${catLabel(fastest.key)}: زايد ${moneyAr(fastest.gap)} ريال عن خطته حتى اليوم.` : "كل البنود على خطتها حتى اليوم."}</span>
                </>
              ) : (
                <>
                  <b>ما حدّدت ميزانية لهذا الشهر</b>
                  <span className="v4-small">حدّدها ونقول لك كم باقي لك تصرف كل يوم.</span>
                </>
              )}
            </div>
            {fastest && <span className="v4-tag v4-tag--lost" data-testid="v4-insights-fast">{`${catLabel(fastest.key)} أسرع من المعدل`}</span>}
            <button type="button" className="v4-btn v4-btn--second" onClick={() => setBudgeting(true)} data-testid="v4-insights-link-cap">{fastest ? `اضبط سقف ${catLabel(fastest.key)}` : plan ? "تعديل الميزانية" : "حدّد ميزانيتك"}</button>
          </section>

          <div className="v4-charts">
            <section className="v4-mod v4-cum" data-testid="v4-insights-running" aria-labelledby="v4-cum-title">
              <div className="v4-cum-top">
                <div>
                  <h2 id="v4-cum-title" className="v4-h3">الصرف التراكمي في {monthName}</h2>
                  <p className="v4-amount"><b className="v4-num v4-figure">{num(spent)}</b><span className="v4-unit">ر.س</span></p>
                  <p className="v4-small">حتى اليوم <span className="v4-num">{cycle.dayNo}</span>{plan ? <> · {plan.left >= 0 ? "باقي لك" : "تجاوزت ميزانيتك بـ"} <span className="v4-num">{num(Math.abs(plan.left))}</span> من <span className="v4-num">{num(plan.budget)}</span></> : null}</p>
                </div>
                <p className="v4-cum-keys" aria-hidden><span><i data-k="line" />فعلي</span>{budget != null && <span><i data-k="pace" />وتيرة الميزانية</span>}</p>
              </div>
              <Running days={cycle.days} dayNo={cycle.dayNo} sums={sums} budget={budget} />
              <p className="v4-cum-axis v4-label" aria-hidden>{[1, 8, 15, 22, cycle.days].map((d) => <span key={d} className="v4-num">{d}</span>)}</p>
              {plan && (
                <dl className="v4-cum-stats">
                  <div><dt>{plan.left >= 0 ? "باقي من الميزانية" : "فوق الميزانية"}</dt><dd><span className="v4-num">{num(Math.abs(plan.left))}</span> ر.س</dd></div>
                  <div><dt>السقف اليومي للباقي</dt><dd><span className="v4-num">{num(plan.perDay)}</span> ر.س</dd></div>
                  <div><dt>الأيام الباقية</dt><dd><span className="v4-num">{plan.daysLeft}</span> يوم</dd></div>
                </dl>
              )}
            </section>

            <section className="v4-mod v4-ringbox" data-testid="v4-insights-ring" aria-labelledby="v4-ring-title">
              <h2 id="v4-ring-title" className="v4-h3">توزيع صرف {board.month?.short ?? monthName}</h2>
              {board.analysis && kinds.length > 0 ? (
                <>
                  <div className="v4-ring-body">
                    <div className="v4-ring" style={css({ "--ring": ring })} role="img" aria-label={`مجموع الصرف ${num(board.analysis.total)} ريال`}>
                      <span><b className="v4-num">{num(board.analysis.total)}</b><span className="v4-label">ر.س</span></span>
                    </div>
                    <ul className="v4-ring-keys">
                      {kinds.map((k, i) => <li key={k.key}><i className="v4-sq" style={css({ "--c": RING[i % RING.length] })} aria-hidden /><span>{catLabel(k.key)}</span><b className="v4-num">{k.share}٪</b></li>)}
                    </ul>
                  </div>
                  <p className="v4-ring-foot">
                    {over
                      ? <><span className="v4-small">{catLabel(over.key)} فوق ميزانيتها</span><span className="v4-tag v4-tag--lost">{`تجاوز ${num(over.by)} ر.س`}</span></>
                      : <span className="v4-small">{opsAr(board.analysis.count)} · متوسط العملية <span className="v4-num">{num(board.analysis.average)}</span> ر.س</span>}
                  </p>
                </>
              ) : (
                <p className="v4-small" data-testid="v4-insights-ring-none">ما في عمليات نوزّعها بعد.</p>
              )}
            </section>
          </div>

          <div className="v4-budnotes">
            <section className="v4-mod v4-bud" data-testid="v4-insights-budget" aria-labelledby="v4-bud-title">
              <div className="v4-bud-top"><h2 id="v4-bud-title" className="v4-h3">الميزانية حسب البند</h2>{state.set && <span className="v4-small">المتوقع حتى اليوم <span className="v4-num">{Math.round((cycle.dayNo / cycle.days) * 100)}</span>٪</span>}</div>
              {!state.set ? (
                <p className="v4-small" data-testid="v4-insights-budget-none">ما حدّدت ميزانية لكل بند. <button type="button" className="v4-textbtn" onClick={() => setBudgeting(true)}>حدّد ميزانيتك</button></p>
              ) : (
                <ul className="v4-bud-list">
                  {lines.map((l) => {
                    const I = CAT_ICON[l.key];
                    return (
                      <li key={l.key} data-testid={`v4-insights-bud-${l.key}`} data-fast={l.fast ? "1" : undefined}>
                        <p>
                          <span className="v4-bud-name"><I aria-hidden /><b>{catLabel(l.key)}</b>{l.fast && <span className="v4-tag v4-tag--lost">أسرع من المعدل</span>}</span>
                          <span className="v4-small"><b className="v4-num">{num(l.spent)}</b> من <span className="v4-num">{num(l.limit)}</span></span>
                        </p>
                        <span className="v4-track" aria-hidden><i style={css({ "--w": `${l.limit > 0 ? Math.min(100, (l.spent / l.limit) * 100) : 100}%` })} /></span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <div className="v4-notes" data-testid="v4-insights-notes">
              {notes.length === 0
                ? <section className="v4-mod v4-note2"><h2>ما في ملاحظات على هذا الشهر</h2><p className="v4-small">تطلع هنا لو تكرر مبلغ، أو زاد عليك التزام، أو ضاع عليك عائد ببطاقة.</p></section>
                : notes.map((n) => <section className="v4-mod v4-note2" key={n.key} data-testid={`v4-insights-note-${n.key}`}><h2>{n.title}</h2><p className="v4-small">{n.text}</p></section>)}
            </div>
          </div>

          <section className="v4-mod v4-ops" data-testid="v4-insights-ops" aria-labelledby="v4-ops-title">
            <div className="v4-ops-top">
              <h2 id="v4-ops-title" className="v4-h3">عمليات {listedName}</h2>
              <div className="v4-acts">
                {listedLost > 0 && <button type="button" className="v4-btn v4-btn--second" aria-pressed={onlyLost} onClick={() => setOnlyLost(!onlyLost)} data-testid="v4-insights-button-filter"><ListFilter aria-hidden />{onlyLost ? "تصفية: اللي ضاع فيها" : "تصفية"}</button>}
                {!all && ops.length > SHOWN && <button type="button" className="v4-btn v4-btn--ghost" onClick={() => setAll(true)} data-testid="v4-insights-button-all">عرض الكل</button>}
              </div>
            </div>
            <div className="v4-oprow v4-oprow-head v4-label" aria-hidden><span>العملية</span><span>التاريخ</span><span>البطاقة</span><span>المبلغ (ر.س)</span><span>الأثر</span></div>
            {rows.length === 0 ? (
              <p className="v4-rank-note" data-testid="v4-insights-ops-none">ما في عمليات هنا.</p>
            ) : (
              <ul>
                {rows.map((t) => {
                  const v = values[t.id];
                  return (
                    <li className="v4-oprow" key={t.id} data-testid={`v4-insights-op-${t.id}`}>
                      <span className="v4-oprow-what">
                        <span className="v4-mark" aria-hidden>{(t.merchant.trim()[0] ?? "؟").toUpperCase()}</span>
                        <span className="v4-row-main"><b>{t.merchant || "عملية"}</b><span className="v4-small">{catLabel(t.cat)}<span className="v4-only-phone"> · {dayAr(t.at)}</span></span></span>
                      </span>
                      <span className="v4-oprow-day v4-small">{dayAr(t.at)}</span>
                      <span className="v4-oprow-card v4-small">{t.cardId != null ? cardName(t.cardId) : t.debit ? "بطاقة الحساب (مدى)" : "غير محددة"}</span>
                      <b className="v4-oprow-sum v4-num">{two(t.amount)}</b>
                      <span className="v4-oprow-fx">
                        {v?.lostSar != null && v.lostSar > 0
                          ? <span className="v4-tag v4-tag--lost">{`ضاع ${moneyAr(v.lostSar)}`}</span>
                          : v?.paid?.sar != null && v.paid.sar > 0
                            ? <span className="v4-tag v4-tag--gain">{`رجع ${moneyAr(v.paid.sar)}`}</span>
                            : t.cardId == null && !t.debit && t.amount > 0
                              ? <span className="v4-tag v4-tag--line">بدون بطاقة</span>
                              : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </V4App>
  );
}
