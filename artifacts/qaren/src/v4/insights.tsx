import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { BarChart3, ListFilter } from "lucide-react";
import { useListCards } from "@workspace/api-client-react";
import { lostOf, useValues } from "@/components/rp/purchase-values";
import { loadCommit } from "@/lib/commitments";
import { DAILY_CATS, MONTHS_AR, budgetOf, catLabel, cycleLabel, cycleOf, inCycle, loadDaily, moneyAr, monthPlan, opsAr, paceAr, planTxs, riyadhNow, spentByCat, spentIn, spentUntil } from "@/lib/daily";
import { SMALL_UNDER, boardOf } from "@/lib/money-manager";
import { loadChoice } from "@/lib/my-wallet";
import { shortCardName } from "@/lib/offer-words";
import { BudgetSheet } from "@/v4/forms";
import { CatTile, catLook } from "@/v4/look";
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
 * Setting the budget is a window on this page (v4/forms.tsx).
 */
const css = (vars: Record<string, string | number>) => vars as CSSProperties;
const num = (n: number): string => Math.round(n).toLocaleString("en-US");
const two = (n: number): string => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dayAr = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS_AR[Number(iso.slice(5, 7)) - 1]}`;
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

/**
 * 6 Dec 2026 (Renad: «ندمج لوحتي والتحليلات ونخليهم فيتشر وحدة اسمها لوحتي… باي شارت فوق يوضح الفئات وباقي الأشياء
 * تحت»): the board's analysis, drawn inside «لوحتي» (v4/dash.tsx). The ring of kinds is first; the board's own blocks
 * (`lead`: the lost riyal and its plan; `rail`: the next payments and the months) sit between the analysis blocks.
 * What the two pages both said is said once: the month's spend (kept in the running sum) and the list of purchases.
 */
export function Board({ lead, rail }: { lead: ReactNode; rail: ReactNode }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const state = useMemo(loadDaily, []);
  const wallet = useMemo(loadChoice, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const commitments = useMemo(() => loadCommit().items, []);
  const today = riyadhNow().slice(0, 10);
  const { data: catalogue = [] } = useListCards({ limit: 250 });

  // The month read as a whole: the one the older board opens on.
  const board = useMemo(() => boardOf({ txs: state.txs, startDay: state.startDay, today, commitments }), [state.txs, state.startDay, today, commitments]);
  // The plan: this month, his budget, what he records himself. 6 Dec 2026 (the owner, 12:30: «صفحة ادارة المصروفات
  // مره مو مرتبه»): with nothing recorded this month yet, the plan reads his statement's month whole, so the page
  // never opens on a month of zeros.
  const nowCycle = useMemo(() => cycleOf(today, state.startDay), [today, state.startDay]);
  const back = useMemo(() => board.month != null && !board.month.current && !planTxs(state.txs).some((t) => inCycle(t, nowCycle)), [board.month, state.txs, nowCycle]);
  const cycle = back && board.month ? { ...board.month.cycle, dayNo: board.month.cycle.days } : nowCycle;
  const own = useMemo(() => (back ? state.txs : planTxs(state.txs)), [state.txs, back]);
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
  const ring = useMemo(() => { let at = 0; return kinds.map((k, i) => { const from = at; at += k.share; return `${catLook(k.key).c} ${from}% ${at}%`; }).join(", "); }, [kinds]);
  const notes = [
    ...(lost.total > 0 ? [{ key: "lost", title: opsAr(lostCount), text: `دفعتها ببطاقة ترجع لك أقل من غيرها عندك، وضاع فيها ${moneyAr(lost.total)} ر.س.` }] : []),
    ...board.insights,
  ].slice(0, 3);
  const cardName = (id: number): string => { const c = catalogue.find((x) => x.id === id); return c ? shortCardName(c.nameAr, c.bank?.slug) : "بطاقة"; };
  const [budgeting, setBudgeting] = useState(false);
  // 6 Dec 2026 (the owner, on «115 عملية … ضاع فيها»: «ليش ما تطلع لي»): a note is a door to the purchases it speaks
  // of. Pressed, the list under it shows those purchases (all of them), and the page goes to it.
  type Focus = "lost" | "twice" | "small" | null;
  const [focus, setFocus] = useState<Focus>(null);
  const [all, setAll] = useState(false);
  const listedLost = listed.filter((t) => (values[t.id]?.lostSar ?? 0) > 0).length;
  const twiceKeys = useMemo(() => {
    const n = new Map<string, number>();
    for (const t of listed) { const k = `${t.at.slice(0, 10)}|${Math.round(t.amount * 100)}|${t.merchant.trim().toLowerCase()}`; n.set(k, (n.get(k) ?? 0) + 1); }
    return n;
  }, [listed]);
  const inFocus = (t: (typeof listed)[number]): boolean =>
    focus === "lost" ? (values[t.id]?.lostSar ?? 0) > 0
      : focus === "small" ? t.amount > 0 && t.amount < SMALL_UNDER
        : focus === "twice" ? (twiceKeys.get(`${t.at.slice(0, 10)}|${Math.round(t.amount * 100)}|${t.merchant.trim().toLowerCase()}`) ?? 0) >= 2
          : true;
  const ops = useMemo(() => [...listed].sort((a, b) => (a.at < b.at ? 1 : -1)).filter(inFocus), [listed, focus, values, twiceKeys]); // eslint-disable-line react-hooks/exhaustive-deps
  const FOCUS_AR: Record<Exclude<Focus, null>, string> = { lost: "اللي ضاع فيها", twice: "المكررة", small: `أقل من ${SMALL_UNDER} ر.س` };
  const open = (f: Focus) => { setFocus(f); setAll(true); window.setTimeout(() => document.getElementById("v4-ops-title")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };
  // «لوحتي» sends him here on «ادفع ببطاقتك الصح» with «?focus=lost»: the purchases where he lost, listed.
  useEffect(() => {
    try {
      if (new URLSearchParams(window.location.search).get("focus") !== "lost") return;
      window.history.replaceState(null, "", window.location.pathname);
      setFocus("lost"); setAll(true);
      window.setTimeout(() => document.querySelector('[data-testid="v4-insights-ops"]')?.scrollIntoView({ block: "start" }), 900);
    } catch { /* no address to read: the page as it is */ }
  }, []);
  const rows = all ? ops : ops.slice(0, SHOWN);

  const nothing = !state.set && board.month == null && own.length === 0;

  if (nothing) return <>{lead}{rail}</>;

  return (
    <>
      {/* The budget he sets is read when the page opens: it opens again. */}
      <BudgetSheet open={budgeting} onOpenChange={setBudgeting} onSaved={() => window.location.reload()} />
            <section className="v4-mod v4-ringbox" data-testid="v4-insights-ring" aria-labelledby="v4-ring-title">
              <h2 id="v4-ring-title" className="v4-h3">توزيع صرف {board.month?.short ?? monthName}</h2>
              {board.analysis && kinds.length > 0 ? (
                <>
                  <div className="v4-ring-body">
                    <div className="v4-ring" style={css({ "--ring": ring })} role="img" aria-label={`مجموع الصرف ${num(board.analysis.total)} ريال`}>
                      <span><b className="v4-num">{num(board.analysis.total)}</b><span className="v4-label">ر.س</span></span>
                    </div>
                    <ul className="v4-ring-keys">
                      {kinds.map((k) => <li key={k.key}><i className="v4-sq" style={css({ "--c": catLook(k.key).c })} aria-hidden /><span>{catLabel(k.key)}</span><b className="v4-num">{k.share}٪</b></li>)}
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

      {lead}
          <section className="v4-mod v4-fore" data-testid="v4-insights-forecast" aria-label="وضعك هذا الشهر">
            <span className="v4-icon v4-icon--tile" aria-hidden><BarChart3 /></span>
            <div className="v4-row-main">
              {plan ? (
                <>
                  <b>صرفت <span className="v4-num">{num(plan.spent)}</span> ر.س من ميزانية <span className="v4-num">{num(plan.budget)}</span>: {paceAr(plan)}</b>
                  <span className="v4-small">{fastest ? `${catLabel(fastest.key)}: زايد ${moneyAr(Math.round(fastest.gap))} ر.س عن خطته${back ? " في الشهر" : " حتى اليوم"}.` : back ? "كل البنود على خطتها في الشهر." : "كل البنود على خطتها حتى اليوم."}</span>
                </>
              ) : (
                <>
                  <b>ما حدّدت ميزانية لهذا الشهر</b>
                  <span className="v4-small">حدّدها ونقول لك كم باقي لك تصرف كل يوم.</span>
                </>
              )}
            </div>
            {fastest && <span className="v4-tag v4-tag--lost" data-testid="v4-insights-fast">{back ? `${catLabel(fastest.key)} فوق ميزانيتها` : `${catLabel(fastest.key)} أسرع من المعدل`}</span>}
            <button type="button" className="v4-btn v4-btn--second" data-testid="v4-insights-link-cap" onClick={() => setBudgeting(true)}>{fastest ? `اضبط سقف ${catLabel(fastest.key)}` : plan ? "تعديل الميزانية" : "حدّد ميزانيتك"}</button>
          </section>

          <div className="v4-charts">
            <section className="v4-mod v4-cum" data-testid="v4-insights-running" aria-labelledby="v4-cum-title">
              <div className="v4-cum-top">
                <div>
                  <h2 id="v4-cum-title" className="v4-h3">الصرف التراكمي في {monthName}</h2>
                  <p className="v4-amount"><b className="v4-num v4-figure">{num(spent)}</b><span className="v4-unit">ر.س</span></p>
                  <p className="v4-small">{back ? "الشهر كامل" : <>حتى اليوم <span className="v4-num">{cycle.dayNo}</span></>}{plan ? <> · {plan.left >= 0 ? "باقي لك" : "تجاوزت ميزانيتك بـ"} <span className="v4-num">{num(Math.abs(plan.left))}</span> من <span className="v4-num">{num(plan.budget)}</span></> : null}</p>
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
            <section className="v4-mod v4-bud" data-testid="v4-insights-budget" aria-labelledby="v4-bud-title">
              <div className="v4-bud-top"><h2 id="v4-bud-title" className="v4-h3">الميزانية حسب البند</h2>{state.set && !back && <span className="v4-small">المتوقع حتى اليوم <span className="v4-num">{Math.round((cycle.dayNo / cycle.days) * 100)}</span>٪</span>}</div>
              {!state.set ? (
                <p className="v4-small" data-testid="v4-insights-budget-none">ما حدّدت ميزانية لكل بند. <button type="button" className="v4-textbtn" onClick={() => setBudgeting(true)}>حدّد ميزانيتك</button></p>
              ) : (
                <ul className="v4-bud-list">
                  {lines.map((l) => {
                    return (
                      <li key={l.key} data-testid={`v4-insights-bud-${l.key}`} data-fast={l.fast ? "1" : undefined}>
                        <p>
                          <span className="v4-bud-name"><CatTile cat={l.key} size={32} /><b>{catLabel(l.key)}</b>{l.fast && <span className="v4-tag v4-tag--lost">{back ? "فوق ميزانيتها" : "أسرع من المعدل"}</span>}</span>
                          <span className="v4-small"><b className="v4-num">{num(l.spent)}</b> من <span className="v4-num">{num(l.limit)}</span></span>
                        </p>
                        <span className="v4-track" aria-hidden><i style={css({ "--w": `${l.limit > 0 ? Math.min(100, (l.spent / l.limit) * 100) : 100}%`, "--c": catLook(l.key).c })} /></span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

            <div className="v4-notes" data-testid="v4-insights-notes">
              {notes.length === 0
                ? <section className="v4-mod v4-note2"><h2>ما في ملاحظات على هذا الشهر</h2><p className="v4-small">تطلع هنا لو تكرر مبلغ، أو زاد عليك التزام، أو ضاع عليك عائد ببطاقة.</p></section>
                : notes.map((n) => {
                  const f: Focus = n.key === "lost" ? "lost" : n.key === "twice" ? "twice" : n.key === "small" ? "small" : null;
                  return (
                    <button type="button" className="v4-mod v4-note2 v4-note2--open" key={n.key} onClick={() => open(f)} data-testid={`v4-insights-note-${n.key}`}>
                      <h2>{n.title}</h2><p className="v4-small">{n.text}</p><span className="v4-note2-go">{f ? "ورّني إياها" : "ورّني عملياتي"}</span>
                    </button>
                  );
                })}
            </div>

      {rail}
          <section className="v4-mod v4-ops" data-testid="v4-insights-ops" aria-labelledby="v4-ops-title">
            <div className="v4-ops-top">
              <h2 id="v4-ops-title" className="v4-h3">عمليات {listedName}</h2>
              <div className="v4-acts">
                {(listedLost > 0 || focus) && <button type="button" className="v4-btn v4-btn--second" aria-pressed={focus != null} onClick={() => setFocus(focus ? null : "lost")} data-testid="v4-insights-button-filter"><ListFilter aria-hidden />{focus ? `تصفية: ${FOCUS_AR[focus]} (إلغاء)` : "تصفية"}</button>}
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
                        <CatTile cat={t.cat} size={36} />
                        <span className="v4-row-main"><b>{t.merchant || "عملية"}</b><span className="v4-small">{catLabel(t.cat)}<span className="v4-only-phone"> · {dayAr(t.at)}</span></span></span>
                      </span>
                      <span className="v4-oprow-day v4-small">{dayAr(t.at)}</span>
                      <span className="v4-oprow-card v4-small">{t.cardId != null ? cardName(t.cardId) : t.debit ? "بطاقة الحساب (مدى)" : "غير محددة"}</span>
                      <b className="v4-oprow-sum"><span className="v4-num">{two(t.amount)}</span> ر.س</b>
                      <span className="v4-oprow-fx">
                        {v?.lostSar != null && v.lostSar > 0
                          ? <span className="v4-tag v4-tag--lost">{`ضاع ${moneyAr(v.lostSar)} ر.س`}</span>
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
  );
}
