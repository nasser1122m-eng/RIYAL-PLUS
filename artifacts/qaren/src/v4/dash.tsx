import { useMemo, type CSSProperties } from "react";
import { Link } from "wouter";
import { ArrowLeft, Check } from "lucide-react";
import { useListCards } from "@workspace/api-client-react";
import { lostOf, useValues } from "@/components/rp/purchase-values";
import { useHoldings } from "@/components/rp/wallet-phone";
import { V4App, V4_START } from "@/v4/chrome";
import { activeFirst, alternativesOf, amountOf, daysAr, loadCommit, upcoming } from "@/lib/commitments";
import { MONTHS_AR, budgetOf, catLabel, cycleOf, inCycle, loadDaily, moneyAr, monthPlan, planTxs, riyadhNow, spentIn } from "@/lib/daily";
import { managerMonths } from "@/lib/money-manager";
import { effectiveTotal, loadAsked, loadChoice } from "@/lib/my-wallet";
import { talkOf } from "@/lib/negotiate";
import { shortCardName } from "@/lib/offer-words";
import { usePageMeta } from "@/lib/page-meta";
import { useSaved, v4Do } from "@/v4/host";
import { cardsBack, pitchOf } from "@/lib/statement-pitch";
import { wholeRiyals } from "@/lib/subs-catalog";
import "@/v4/v4.css";

/**
 * V4 «لوحتي» (5 Dec 2026, the owner: «redesign all the remaining pages please exactly same as figma»): the dashboard
 * of the V4 page in Figma (frame 67:2857, phone 67:5190), block for block, gathered from what the other pages hold on
 * this device. Nothing is worked out anew:
 *  - «ريالك الضائع» is the site's own total of what he could keep (lib/statement-pitch.ts pitchOf): what the wallet we
 *    suggest returns over his own (the engine, /api/advisor/holdings) and what published prices would keep him on
 *    his commitments (canSaveOf's own parts). The month is the year over twelve, never rounded up, as the site says it;
 *  - «خطة الاسترجاع» lists those same parts, one row each, so the rows add up to the figure; a commitment he already
 *    moved to a cheaper price is the row that is done;
 *  - «آخر الحركات» are his latest purchases with the engine's «ضاع» / «رجع» for each (/api/purchase-values);
 *  - the rail: this month against his budget (monthPlan), the next payments (upcoming), and what was lost on his
 *    purchases month by month (the same engine figures, summed by his months).
 * Not drawn, because the site does not have them: «أقل بـ… عن الشهر الماضي» (no month-by-month record of the total),
 * «صرف فوق الميزانية» as a part of the total, and the «المتوقع» end-of-month figure.
 */
const css = (vars: Record<string, string | number>) => vars as CSSProperties;
const num = (n: number): string => Math.round(n).toLocaleString("en-US");
const two = (n: number): string => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const dayAr = (iso: string): string => `${DAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]} ${Number(iso.slice(8, 10))} ${MONTHS_AR[Number(iso.slice(5, 7)) - 1]}`;
const RECENT = 5;
const MONTHS = 6;

type Step = { key: string; title: string; line: string; yearly: number; done?: boolean; to?: { href: string; label: string } };

export default function V4Dash() {
  usePageMeta({ title: "لوحتي", description: "ريالك الضائع، وخطة استرجاعه، وصرفك هذا الشهر في مكان واحد.", noindex: true });
  const wallet = useMemo(loadChoice, []);
  const asked = useMemo(loadAsked, []);
  const ver = useSaved();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const commits = useMemo(() => loadCommit().items, [ver]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const daily = useMemo(loadDaily, [ver]);
  const today = riyadhNow().slice(0, 10);
  const { data: catalogue = [] } = useListCards({ limit: 250 });
  const cardName = (id: number): string => { const c = catalogue.find((x) => x.id === id); return c ? shortCardName(c.nameAr, c.bank?.slug) : "بطاقة"; };
  const { reply } = useHoldings(asked ? wallet.ids : [], effectiveTotal(wallet), wallet.amounts, wallet.pref, false, asked, wallet.compare === "islamic", wallet.cards === "own");

  // What he could keep: the cards' part (the engine) and each commitment's (a published price), as the site sums them.
  const cards = cardsBack(reply, wallet.ids.length);
  const subSteps = useMemo<Step[]>(() => activeFirst(commits).flatMap((c): Step[] => {
    const best = alternativesOf(c, commits, today).find((a) => a.yearly != null && a.yearly >= 1);
    const sure = best ? null : (talkOf(c, commits, today)?.sure ?? null);
    const yearly = wholeRiyals(best?.yearly ?? sure ?? 0);
    if (yearly < 1) return [];
    return [{ key: c.id, title: best ? `انقل «${c.name}» إلى ${best.titleAr}` : `فاوض على «${c.name}»`, line: best ? best.lineAr : "رسالة جاهزة ترسلها، ولو رفضوا تنقل لسعر منشور أرخص.", yearly, to: { href: "/v4/subscriptions", label: best ? "شوف البديل" : "شوف الرسالة" } }];
  }), [commits, today]);
  const subsYearly = subSteps.reduce((t, s) => t + s.yearly, 0);
  const pitch = pitchOf(cards, { yearly: subsYearly, ways: [] });
  const added = (reply?.suggested?.added ?? []).map((a) => cardName(a.cardId));
  const steps: Step[] = [
    ...commits.filter((c) => c.switched > 0).map((c): Step => ({ key: `done-${c.id}`, title: `نقلت «${c.name}» لسعر أرخص`, line: "محسوبة لك من يوم نقلتها.", yearly: wholeRiyals(c.switched), done: true })),
    ...(cards ? [{ key: "cards", title: cards.over ? "رتّب محفظتك على المحفظة المقترحة" : "خذ البطاقات اللي نقترحها لصرفك", line: added.length ? `نقترح تضيف: ${added.slice(0, 2).join("، ")}${added.length > 2 ? " وغيرها" : ""}.` : "شوف وين تدفع بكل بطاقة.", yearly: cards.yearly, to: { href: "/v4/cards", label: "رتّب المحفظة" } }] : []),
    ...[...subSteps].sort((a, b) => b.yearly - a.yearly),
  ];

  // His purchases, the latest first, each with the engine's word on it; and what was lost on them month by month.
  const values = useValues(daily.txs, wallet.ids, daily.startDay);
  const recent = useMemo(() => [...daily.txs].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, RECENT), [daily.txs]);
  const trend = useMemo(() => managerMonths({ txs: daily.txs, startDay: daily.startDay, today }).slice(0, MONTHS).reverse().map((m) => ({ key: m.cycle.start, month: Number(m.cycle.start.slice(5, 7)), lost: lostOf(daily.txs.filter((t) => inCycle(t, m.cycle)), values).total })), [daily, today, values]);
  const trendTop = Math.max(1, ...trend.map((t) => t.lost));

  // This month against his budget.
  const cycle = useMemo(() => cycleOf(today, daily.startDay), [today, daily.startDay]);
  const spent = useMemo(() => spentIn(planTxs(daily.txs), cycle), [daily.txs, cycle]);
  const plan = daily.set ? monthPlan(budgetOf(daily.limits), spent, cycle.days, cycle.dayNo) : null;
  const next = useMemo(() => upcoming(commits, today, 30).filter((r) => r.kind === "payment").slice(0, 3), [commits, today]);

  const nothing = !asked && commits.length === 0 && daily.txs.length === 0 && !daily.set;

  return (
    <V4App current="dashboard" title="لوحتي" testId="v4-dash">
      {nothing ? (
        <div className="v4-mod v4-empty" data-testid="v4-dash-empty">
          <h1 className="v4-title">لوحتك فاضية للحين</h1>
          <p className="v4-dek">ابدأ بكشف حسابك: نقرأ صرفك والتزاماتك، ونحسب لك ريالك الضائع وكيف ترجّعه.</p>
          <Link href={V4_START} className="v4-btn" data-testid="v4-dash-link-start">ابدأ بكشف حسابك</Link>
        </div>
      ) : (
        <div className="v4-mod v4-dash">
          <div className="v4-dash-main">
            <section className="v4-lost" data-testid="v4-dash-lost" aria-labelledby="v4-lost-title">
              <div className="v4-lost-top">
                <div>
                  <h1 id="v4-lost-title" className="v4-label">ريالك الضائع</h1>
                  <p className="v4-amount v4-lost-sum"><b className="v4-num">{num(pitch?.monthly ?? 0)}</b><span className="v4-unit">ر.س في الشهر</span></p>
                </div>
                <div className="v4-acts">
                  {pitch && <span className="v4-tag" data-testid="v4-dash-lost-year">{`${num(pitch.yearly)} ر.س بالسنة`}</span>}
                  <Link href="/how-we-compare" className="v4-btn v4-btn--second" data-testid="v4-dash-link-method">كيف حسبناها؟</Link>
                </div>
              </div>
              {pitch ? (
                <>
                  <div className="v4-split" aria-hidden>{pitch.subs > 0 && <i style={css({ "--c": "var(--v4-amber)", "--f": pitch.subs })} />}{pitch.cards > 0 && <i style={css({ "--c": "var(--v4-violet)", "--f": pitch.cards })} />}</div>
                  <ul className="v4-lost-keys">
                    {pitch.subs > 0 && <li><i className="v4-sq" style={css({ "--c": "var(--v4-amber)" })} aria-hidden /><span>التزامات فيها أرخص</span><b className="v4-num">{num(pitch.subs)}</b><span className="v4-small">بالسنة</span></li>}
                    {pitch.cards > 0 && <li><i className="v4-sq" style={css({ "--c": "var(--v4-violet)" })} aria-hidden /><span>{pitch.over ? "بطاقات ترجع لك أكثر من بطاقاتك" : "بطاقات نقترحها لصرفك"}</span><b className="v4-num">{num(pitch.cards)}</b><span className="v4-small">بالسنة</span></li>}
                  </ul>
                </>
              ) : (
                <p className="v4-small" data-testid="v4-dash-lost-none">{asked || commits.length > 0 ? "ما لقينا لك ريالاً ضائعاً على صرفك والتزاماتك الحين." : "جاوب عن صرفك أو أضف التزاماتك ونحسبه لك."}</p>
              )}
            </section>

            <section className="v4-plan2" data-testid="v4-dash-plan" aria-labelledby="v4-plan-title">
              <div className="v4-plan2-top"><h2 id="v4-plan-title" className="v4-h2">خطة الاسترجاع</h2>{pitch && <p className="v4-amount"><b className="v4-num v4-gain">+{num(pitch.yearly)}</b><span className="v4-unit">ر.س بالسنة</span></p>}</div>
              {steps.length === 0 ? (
                <p className="v4-rank-note" data-testid="v4-dash-plan-none">ما في خطوة ترجّع لك ريالاً الحين.</p>
              ) : (
                <ul>
                  {steps.map((s) => (
                    <li key={s.key} data-done={s.done ? "1" : undefined} data-testid={`v4-dash-step-${s.key}`}>
                      <i className="v4-box" aria-hidden>{s.done && <Check />}</i>
                      <span className="v4-row-main"><b>{s.title}</b><span className="v4-small">{s.line}</span></span>
                      <b className={`v4-num v4-plan2-sum ${s.done ? "" : "v4-gain"}`}>+{num(s.yearly)}</b>
                      <span className="v4-plan2-act">{s.done ? <span className="v4-tag">تم</span> : s.to ? <Link href={s.to.href} className="v4-btn v4-btn--second">{s.to.label}</Link> : null}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="v4-recent" data-testid="v4-dash-recent" aria-labelledby="v4-recent-title">
              <div className="v4-plan2-top"><h2 id="v4-recent-title" className="v4-h2">آخر الحركات</h2><Link href="/v4/insights" className="v4-btn v4-btn--ghost" data-testid="v4-dash-link-ops">كل الحركات<ArrowLeft aria-hidden /></Link></div>
              {recent.length === 0 ? (
                <p className="v4-rank-note" data-testid="v4-dash-recent-none">ما سجّلت مشتريات بعد.</p>
              ) : (
                <>
                  <div className="v4-rcrow v4-rcrow-head v4-label" aria-hidden><span>المتجر</span><span>الفئة</span><span>البطاقة</span><span>المبلغ</span><span>العائد</span></div>
                  <ul>
                    {recent.map((t) => {
                      const v = values[t.id];
                      return (
                        <li className="v4-rcrow" key={t.id} data-testid={`v4-dash-op-${t.id}`}>
                          <span className="v4-oprow-what"><span className="v4-mark v4-mark--ink" aria-hidden>{(t.merchant.trim()[0] ?? "؟").toUpperCase()}</span><span className="v4-row-main"><b>{t.merchant || "عملية"}</b><span className="v4-small v4-only-phone">{catLabel(t.cat)}</span></span></span>
                          <span className="v4-small v4-rc-cat">{catLabel(t.cat)}</span>
                          <span className="v4-small v4-rc-card">{t.cardId != null ? cardName(t.cardId) : t.debit ? "بطاقة الحساب (مدى)" : "غير محددة"}</span>
                          <b className="v4-num v4-rc-sum">{two(t.amount)}</b>
                          <span className="v4-rc-fx">
                            {v?.lostSar != null && v.lostSar > 0
                              ? <span className="v4-tag v4-tag--lost">{`ضاع ${moneyAr(v.lostSar)}`}</span>
                              : v?.paid?.sar != null && v.paid.sar > 0 ? <b className="v4-num v4-gain">+{moneyAr(v.paid.sar)}</b> : null}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </section>
          </div>

          <aside className="v4-rail" aria-label="هذا الشهر">
            <section className="v4-railspend v4-on-ink" data-testid="v4-dash-month">
              <p className="v4-label">صرف {MONTHS_AR[Number(cycle.start.slice(5, 7)) - 1]}</p>
              <p className="v4-amount"><b className="v4-num v4-figure">{num(spent)}</b>{plan && <span className="v4-unit">من <span className="v4-num">{num(plan.budget)}</span> ر.س</span>}</p>
              {plan && <span className="v4-track" aria-hidden><i style={css({ "--w": `${Math.min(100, plan.budget > 0 ? (plan.spent / plan.budget) * 100 : 0)}%`, "--c": "var(--v4-brand)" })} /></span>}
              <p className="v4-railspend-foot"><span>اليوم <span className="v4-num">{cycle.dayNo}</span> من <span className="v4-num">{cycle.days}</span></span>{plan ? <span>{plan.left >= 0 ? "باقي" : "فوق الميزانية"} <span className="v4-num">{num(Math.abs(plan.left))}</span></span> : <button type="button" className="v4-textbtn" onClick={v4Do("budget")} data-testid="v4-dash-link-budget">حدّد ميزانيتك</button>}</p>
            </section>

            <section data-testid="v4-dash-next" aria-labelledby="v4-next-title">
              <h2 id="v4-next-title" className="v4-h3">تجديدات قريبة</h2>
              {next.length === 0 ? (
                <p className="v4-small">ما عليك دفعات في الثلاثين يوم الجاية.</p>
              ) : (
                <ul className="v4-nextlist">
                  {next.map((r) => (
                    <li key={r.key}>
                      <span className="v4-row-main"><b>{r.item.name}</b><span className="v4-small" data-soon={r.daysLeft <= 3 ? "1" : undefined}>{dayAr(r.markOn)}{r.daysLeft <= 3 ? ` · ${daysAr(r.daysLeft)}` : ""}</span></span>
                      <span className="v4-amount"><b className="v4-num">{num(amountOf(r.item))}</b><span className="v4-unit">ر.س</span></span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section data-testid="v4-dash-trend" aria-labelledby="v4-trend-title">
              <div className="v4-trend-top"><h2 id="v4-trend-title" className="v4-h3">ضاع في مشترياتك</h2>{trend.length > 1 && <span className="v4-small">من <span className="v4-num">{moneyAr(trend[0]!.lost)}</span> إلى <span className="v4-num">{moneyAr(trend[trend.length - 1]!.lost)}</span></span>}</div>
              {trend.length === 0 ? (
                <p className="v4-small">يطلع هنا شهر بشهر لما تسجّل مشترياتك وبطاقاتك.</p>
              ) : (
                <ul className="v4-trend" aria-label="الريال الضائع في مشترياتك شهراً بشهر">
                  {trend.map((m, i) => <li key={m.key} data-now={i === trend.length - 1 ? "1" : undefined} aria-label={`${MONTHS_AR[m.month - 1]}: ${moneyAr(m.lost)} ريال`}><i style={css({ "--h": `${Math.max(6, (m.lost / trendTop) * 72)}px` })} aria-hidden /><span className="v4-num" aria-hidden>{m.month}</span></li>)}
                </ul>
              )}
            </section>
          </aside>
        </div>
      )}
    </V4App>
  );
}
