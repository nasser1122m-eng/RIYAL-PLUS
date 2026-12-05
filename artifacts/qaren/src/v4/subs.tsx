import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useListCards } from "@workspace/api-client-react";
import { Link } from "wouter";
import { ArrowLeft, Copy, CreditCard, Droplets, Dumbbell, HelpCircle, Home, Pencil, Plus, Smartphone, Tv, Users, Wallet, Zap, type LucideIcon } from "lucide-react";
import { V4App } from "@/v4/chrome";
import { activeFirst, advance, alternativesOf, amountOf, everyLabel, isOver, loadCommit, monthlyOf, totals, type Alternative, type Commitment } from "@/lib/commitments";
import { riyadhNow } from "@/lib/daily";
import { backed, canSaveOf, talkOf } from "@/lib/negotiate";
import { usePageMeta } from "@/lib/page-meta";
import { Commitments, type CommitActions } from "@/components/rp/commitments";
import { loadChoice } from "@/lib/my-wallet";
import { useSaved } from "@/v4/host";
import { shortCardName } from "@/lib/offer-words";
import { BILL_TYPES, wholeRiyals } from "@/lib/subs-catalog";
import "@/v4/v4.css";

/**
 * V4 «الاشتراكات» (5 Dec 2026, the owner: «redesign all the remaining pages please exactly same as figma»): the
 * subscriptions screen of the V4 page in Figma (frame 67:3992, phone 67:6107), block for block, on what the visitor
 * himself keeps in «التزاماتي» on this device (lib/commitments.ts). Nothing here is an example and nothing is worked
 * out anew: the month's sum, the cheaper alternative and what it keeps a year, and the message to send are the same
 * answers the older page gives (alternativesOf, talkOf, canSaveOf). Adding and changing a commitment open over
 * this page (6 Dec 2026, Renad): the older page's own sheets, hosted here (components/rp/commitments.tsx CommitHost).
 *
 * What the drawing has and the site does not, said on the page and not made up:
 *  - reminders before a renewal and when a cheaper price appears: drawn, marked «قريباً», not switches yet;
 *  - «هل تستخدمها؟»: the site does not know what he uses, so no row carries it.
 * The older page's rules hold: for the rent, electricity, water, domestic help's pay, insurance and instalments the
 * amount and the date are followed and nothing is suggested («ثابت»); nothing is cancelled for him.
 */
const css = (vars: Record<string, string | number>) => vars as CSSProperties;
const num = (n: number): string => Math.round(n).toLocaleString("en-US");
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
/** The week as drawn: Sunday first. */
const WEEK = ["ح", "ن", "ث", "ر", "خ", "ج", "س"];
const dayAr = (iso: string): string => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

/** What a commitment is, as the older page groups them (components/rp/commitments.tsx); the colours are the new look's, none of them green. */
type Kind = "home" | "mobile" | "subs" | "card" | "other";
const KINDS: Record<Kind, { label: string; color: string; Icon: LucideIcon }> = {
  home: { label: "فواتير البيت", color: "var(--v4-sky)", Icon: Home },
  mobile: { label: "الجوال", color: "var(--v4-violet)", Icon: Smartphone },
  subs: { label: "الاشتراكات", color: "var(--v4-amber)", Icon: Tv },
  card: { label: "رسوم البطاقات", color: "#98A1AE", Icon: CreditCard },
  other: { label: "أخرى", color: "var(--v4-inv-3)", Icon: Wallet },
};
const kindOf = (c: Pick<Commitment, "ref">): Kind => (c.ref?.type === "mobile" ? "mobile" : c.ref?.type === "service" ? "subs" : c.ref?.type === "bill" ? "home" : c.ref?.type === "card" ? "card" : "other");
const BILL_ICON: Record<string, LucideIcon> = { rent: Home, power: Zap, water: Droplets, gym: Dumbbell, help: Users };
const billOf = (c: Commitment) => (c.ref?.type === "bill" ? (BILL_TYPES.find((b) => b.id === (c.ref as { bill: string }).bill) ?? null) : null);
const iconOf = (c: Commitment): LucideIcon => (c.ref?.type === "bill" ? (BILL_ICON[c.ref.bill] ?? Home) : c.ref ? KINDS[kindOf(c)].Icon : HelpCircle);
/** Insurance and instalments, by the words such a commitment is named with (lib/negotiate.ts keeps the same list): followed, nothing suggested. */
const NEVER = /تأمين|تامين|insurance|قسط|اقساط|أقساط|تقسيط|installment|instalment|تمويل|قرض|loan|tabby|tamara|تابي|تمارا/i;

/**
 * This month, Sunday first: each day with how many payments fall on it from today on. A commitment's payments are
 * laid out as they repeat from its next day; a day that has passed carries nothing (the site keeps no past payments).
 */
function monthOf(items: Commitment[], today: string): { month: number; weeks: ({ day: number; date: string; count: number } | null)[][]; coming: number } {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1;
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const iso = (d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const last = iso(days);
  const count: Record<string, number> = {};
  for (const c of items) {
    if (c.status !== "active" || !c.next || isOver(c)) continue;
    let from = c.next;
    for (let i = 0; i < 60 && (c.left == null || i < c.left); i += 1) {
      const d = from < today ? today : from;
      if (d > last) break;
      count[d] = (count[d] ?? 0) + 1;
      from = advance(from, c.every);
    }
  }
  const cells: ({ day: number; date: string; count: number } | null)[] = Array.from({ length: new Date(Date.UTC(y, m, 1)).getUTCDay() }, () => null);
  for (let d = 1; d <= days; d += 1) cells.push({ day: d, date: iso(d), count: count[iso(d)] ?? 0 });
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  return { month: m, weeks, coming: Object.values(count).reduce((t, n) => t + n, 0) };
}

const comingAr = (n: number): string => (n === 0 ? "ما فيه تجديد قادم" : n === 1 ? "تجديد واحد قادم" : n === 2 ? "تجديدان قادمان" : n <= 10 ? `${n} تجديدات قادمة` : `${n} تجديداً قادماً`);
const countAr = (n: number): string => (n === 1 ? "التزام واحد" : n === 2 ? "التزامان" : n <= 10 ? `${n} التزامات` : `${n} التزاماً`);

type Row = { c: Commitment; best: Alternative | null; talk: boolean; fixed: boolean };

export default function V4Subs() {
  usePageMeta({ title: "الاشتراكات والالتزامات", description: "كل ما يُخصم منك شهرياً في مكان واحد، ومعه البديل الأرخص إن وُجد.", noindex: true });
  const [state, setState] = useState(loadCommit);
  // A statement read from the window under every new page (v4/host.tsx) adds commitments too: read them again then.
  const ver = useSaved();
  useEffect(() => { if (ver > 0) setState(loadCommit()); }, [ver]);
  // The older page's sheets (add, edit, the row's menu, the cheaper alternative, the talk, the statement), hosted here.
  const api = useRef<CommitActions | null>(null);
  const wallet = useMemo(loadChoice, []);
  const { data: catalog = [] } = useListCards({ limit: 250 });
  const cards = useMemo(() => wallet.ids.flatMap((id) => { const c = catalog.find((x) => x.id === id); return c ? [{ id: c.id, name: shortCardName(c.nameAr, c.bank?.slug), annualFee: c.annualFee ?? null }] : []; }), [wallet.ids, catalog]);
  const today = riyadhNow().slice(0, 10);
  const active = useMemo(() => activeFirst(state.items), [state.items]);
  // The same reading the older page makes of each commitment: its cheaper alternative (a published price), or a talk
  // that has something to stand on. A bill that is only followed, an insurance and an instalment get neither.
  const rows = useMemo<Row[]>(() => active.map((c) => {
    const fixed = !!billOf(c)?.followOnly || NEVER.test(c.name) || c.left != null || c.ref?.type === "card";
    const best = fixed ? null : (alternativesOf(c, state.items, today).find((a) => a.yearly != null && a.yearly >= 1) ?? null);
    const plan = fixed || best ? null : talkOf(c, state.items, today);
    return { c, best, talk: !!plan && backed(plan), fixed };
  }), [active, state.items, today]);
  const sum = useMemo(() => totals(state.items), [state.items]);
  const canSave = useMemo(() => canSaveOf(state.items, today), [state.items, today]);
  const parts = useMemo(() => {
    const by = new Map<Kind, number>();
    for (const c of active) by.set(kindOf(c), (by.get(kindOf(c)) ?? 0) + monthlyOf(c));
    return [...by].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, label: KINDS[k].label, value: v, color: KINDS[k].color }));
  }, [active]);
  const cal = useMemo(() => monthOf(state.items, today), [state.items, today]);
  // The cheaper alternatives, the one that keeps most a year first; «مو مناسب لي» moves to the next for this visit.
  const offers = useMemo(() => rows.filter((r) => r.best).sort((a, b) => (b.best!.yearly ?? 0) - (a.best!.yearly ?? 0)), [rows]);
  const [skip, setSkip] = useState(0);
  const offer = offers[skip] ?? null;
  // The message to send: the first commitment a talk can stand on (lib/negotiate.ts), its opening message.
  const talk = useMemo(() => {
    for (const c of active) {
      const plan = talkOf(c, state.items, today);
      if (plan && backed(plan) && plan.messages[0]) return { c, plan, text: plan.messages[0].textAr };
    }
    return null;
  }, [active, state.items, today]);
  const [copied, setCopied] = useState(false);
  const copy = () => {
    if (!talk) return;
    const done = () => { setCopied(true); window.setTimeout(() => setCopied(false), 2400); };
    try { void navigator.clipboard.writeText(talk.text).then(done, () => undefined); } catch { /* the message stays on the page to be picked by hand */ }
  };

  const status = (r: Row) => {
    if (r.best) return <span className="v4-tag v4-tag--gain">{`فيه أرخص · ${num(wholeRiyals(r.best.yearly ?? 0))} بالسنة`}</span>;
    if (r.fixed) return <span className="v4-tag">ثابت</span>;
    if (r.talk) return <span className="v4-tag v4-tag--warn">فيه مجال تفاوض</span>;
    if (!r.c.ref) return <button type="button" className="v4-tag v4-tag--lost" onClick={(e) => { e.stopPropagation(); api.current?.edit(r.c); }} data-testid={`v4-subs-pick-${r.c.id}`}>حدّد الاشتراك</button>;
    return <span className="v4-tag v4-tag--line">سعر مناسب</span>;
  };

  return (
    <V4App current="subs" title="الاشتراكات" testId="v4-subs">
      <header className="v4-page-head">
        <div>
          <h1 className="v4-h1">الاشتراكات والالتزامات</h1>
          <p className="v4-dek">كل ما يُخصم منك شهرياً في مكان واحد، ومعه البديل الأرخص إن وُجد.</p>
        </div>
        <button type="button" className="v4-btn v4-btn--second" onClick={() => api.current?.add()} data-testid="v4-subs-link-add"><Plus aria-hidden />أضف اشتراك</button>
      </header>

      {active.length === 0 ? (
        <div className="v4-mod v4-empty" data-testid="v4-subs-empty">
          <h2 className="v4-title">ما أضفت التزاماتك بعد</h2>
          <p className="v4-dek">ابدأ بكشف حسابك ونلقاها لك، أو أضفها وحدة وحدة.</p>
          <div className="v4-acts">
            <button type="button" className="v4-btn" onClick={() => api.current?.statement()} data-testid="v4-subs-link-start">ابدأ بكشف حسابك</button>
            <button type="button" className="v4-btn v4-btn--second" onClick={() => api.current?.add()} data-testid="v4-subs-link-add-first"><Plus aria-hidden />أضف اشتراك</button>
          </div>
        </div>
      ) : (
        <>
          <div className="v4-over">
            <section className="v4-month v4-on-ink v4-plus" data-testid="v4-subs-month" aria-label="التزاماتك الشهرية">
              <div>
                <p className="v4-label">التزاماتك الشهرية</p>
                <p className="v4-amount v4-month-sum"><b className="v4-num">{num(sum.month)}</b><span className="v4-unit">ر.س</span></p>
                <p className="v4-month-line">
                  {canSave > 0 && <span className="v4-tag v4-tag--gain-ink" data-testid="v4-subs-cansave">{`ممكن توفّر ${num(canSave)} ر.س بالسنة`}</span>}
                  <span className="v4-small">≈ <span className="v4-num">{num(sum.year)}</span> بالسنة</span>
                </p>
              </div>
              <div className="v4-split" aria-hidden>{parts.map((p) => <i key={p.key} style={css({ "--c": p.color, "--f": p.value })} />)}</div>
              <ul className="v4-month-keys">{parts.map((p) => <li key={p.key}><i className="v4-sq" style={css({ "--c": p.color })} aria-hidden /><span>{p.label}</span><b className="v4-num">{num(p.value)}</b></li>)}</ul>
            </section>

            <section className="v4-mod v4-cal" data-testid="v4-subs-calendar" aria-label={`تقويم ${MONTHS[cal.month]}`}>
              <div className="v4-cal-top"><h2 className="v4-h3">تقويم {MONTHS[cal.month]}</h2><span className="v4-small">{comingAr(cal.coming)}</span></div>
              <div className="v4-cal-grid v4-cal-week" aria-hidden>{WEEK.map((d) => <span key={d}>{d}</span>)}</div>
              {cal.weeks.map((week, i) => (
                <div className="v4-cal-grid" key={i}>
                  {week.map((d, j) => d
                    ? <span key={d.day} className="v4-num" data-due={d.count > 0 ? "1" : undefined} data-today={d.date === today ? "1" : undefined} data-past={d.date < today ? "1" : undefined} aria-label={d.count > 0 ? `${d.day}: ${comingAr(d.count)}` : undefined}>{d.day}</span>
                    : <span key={`e${j}`} aria-hidden />)}
                </div>
              ))}
              <p className="v4-cal-keys"><span><i data-due="1" aria-hidden />تجديد قادم</span><span><i data-today="1" aria-hidden />اليوم</span></p>
            </section>
          </div>

          <section className="v4-mod v4-alt" data-testid="v4-subs-alt" aria-labelledby="v4-alt-title">
            <div className="v4-alt-top">
              <span className="v4-icon v4-icon--tile" aria-hidden>{offer ? (() => { const I = iconOf(offer.c); return <I />; })() : <Wallet />}</span>
              <div className="v4-row-main">
                <h2 id="v4-alt-title" className="v4-h3">بديل أرخص</h2>
                <p className="v4-small">{offer ? `قارنّا «${offer.c.name}» بالأسعار المنشورة عند الشركات نفسها.` : "قارنّا التزاماتك بالأسعار المنشورة عند الشركات نفسها."}</p>
              </div>
              {offer?.best?.yearly != null && <span className="v4-tag v4-tag--gain" data-testid="v4-subs-alt-save">{`توفّر ${num(wholeRiyals(offer.best.yearly))} ر.س بالسنة`}</span>}
            </div>
            {offer?.best ? (
              <>
                <div className="v4-alt-pair">
                  <div className="v4-alt-box v4-alt-box--now" data-testid="v4-subs-alt-now">
                    <p className="v4-alt-head"><span className="v4-label">{offer.c.name}</span><span className="v4-tag">الحالي</span></p>
                    <p className="v4-amount"><b className="v4-num v4-figure">{num(amountOf(offer.c))}</b><span className="v4-unit">ر.س {everyLabel(offer.c.every)}</span></p>
                  </div>
                  <span className="v4-alt-arrow" aria-hidden><ArrowLeft /></span>
                  <div className="v4-alt-box" data-testid="v4-subs-alt-new">
                    <p className="v4-alt-head"><span className="v4-label">{offer.best.titleAr}</span><span className="v4-tag v4-tag--gain">أرخص</span></p>
                    {offer.best.apply?.amount != null && <p className="v4-amount"><b className="v4-num v4-figure v4-gain">{num(offer.best.apply.amount)}</b><span className="v4-unit">ر.س {everyLabel(offer.best.apply.every ?? offer.c.every)}</span></p>}
                    <p className="v4-small">{offer.best.lineAr}</p>
                  </div>
                </div>
                <div className="v4-acts">
                  <button type="button" className="v4-btn" onClick={() => api.current?.alt(offer.c)} data-testid="v4-subs-alt-see">شوف البديل</button>
                  {offers.length > 1 && <button type="button" className="v4-btn v4-btn--ghost" onClick={() => setSkip((skip + 1) % offers.length)} data-testid="v4-subs-alt-skip">مو مناسب لي</button>}
                </div>
              </>
            ) : (
              <p className="v4-small" data-testid="v4-subs-alt-none">ما لقينا لالتزاماتك سعراً منشوراً أرخص من اللي تدفعه الحين.</p>
            )}
          </section>

          <div className="v4-obl">
            <section className="v4-mod v4-oblist" data-testid="v4-subs-list" aria-labelledby="v4-oblist-title">
              <div className="v4-oblist-top"><h2 id="v4-oblist-title" className="v4-h3">كل الالتزامات</h2><span className="v4-small"><span className="v4-only-desk">مرتّبة من الأعلى مبلغاً</span><span className="v4-only-phone">{countAr(rows.length)}</span></span></div>
              <div className="v4-obrow v4-obrow-head v4-label" aria-hidden><span>الخدمة</span><span>التجديد القادم</span><span>شهرياً (ر.س)</span><span>الحالة</span></div>
              <ul>
                {rows.map((r) => {
                  const I = iconOf(r.c);
                  return (
                    <li className="v4-obrow v4-obrow--tap" key={r.c.id} role="button" tabIndex={0} onClick={() => api.current?.menu(r.c)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); api.current?.menu(r.c); } }} data-testid={`v4-subs-row-${r.c.id}`}>
                      <span className="v4-obrow-what">
                        <span className="v4-icon v4-icon--tile" aria-hidden><I /></span>
                        <span className="v4-row-main"><b>{r.c.name}</b><span className="v4-small">{everyLabel(r.c.every)} · {billOf(r.c)?.nameAr ?? KINDS[kindOf(r.c)].label}</span></span>
                      </span>
                      <span className="v4-obrow-next v4-small">{r.c.next ? dayAr(r.c.next < today ? today : r.c.next) : "بدون موعد"}</span>
                      <b className="v4-obrow-sum v4-num">{num(monthlyOf(r.c))}</b>
                      <span className="v4-obrow-state">{status(r)}</span>
                    </li>
                  );
                })}
              </ul>
              <p className="v4-obtotal"><span>الإجمالي الشهري</span><b><span className="v4-num">{num(sum.month)}</span> ر.س</b></p>
            </section>

            <div className="v4-obside">
              <section className="v4-mod v4-talk" data-testid="v4-subs-talk" aria-labelledby="v4-talk-title">
                <h2 id="v4-talk-title" className="v4-h3"><Pencil aria-hidden />فاوض بنفسك</h2>
                {talk ? (
                  <>
                    <p className="v4-small">رسالة جاهزة ترسلها لـ{talk.plan.whoAr} عن «{talk.c.name}»{talk.c.next ? ` قبل التجديد يوم ${dayAr(talk.c.next < today ? today : talk.c.next)}` : ""}:</p>
                    <p className="v4-talk-text" data-testid="v4-subs-talk-text">{talk.text}</p>
                    <button type="button" className="v4-btn v4-btn--second v4-btn--block" onClick={copy} data-testid="v4-subs-talk-copy"><Copy aria-hidden />{copied ? "انتسخت" : "انسخ الرسالة"}</button>
                  </>
                ) : (
                  <p className="v4-small" data-testid="v4-subs-talk-none">ما في التزام عندك نقدر نجهّز له رسالة الحين. الرسالة تجهز لباقة جوال أو إنترنت أو نادي أو رسوم بطاقة.</p>
                )}
              </section>

              <section className="v4-mod v4-remind2" data-testid="v4-subs-reminders" aria-label="التنبيهات">
                <div className="v4-remind2-row">
                  <span className="v4-row-main"><b>ذكّرني قبل التجديد</b><span className="v4-small">قبل كل تجديد بثلاث أيام</span></span>
                  <span className="v4-tag">قريباً</span>
                </div>
                <div className="v4-remind2-row">
                  <span className="v4-row-main"><b>نبّهني لو طلع أرخص</b><span className="v4-small">بنفس مستوى الخدمة</span></span>
                  <span className="v4-tag">قريباً</span>
                </div>
              </section>
            </div>
          </div>

          <p className="v4-small v4-disclaimer" data-testid="v4-subs-note">الأسعار المقارَن بها منشورة عند الشركات نفسها. ما نلغي ولا نغيّر عنك شي.</p>
        </>
      )}
      <Commitments key={ver} pay={null} cards={cards} host={{ api, onChange: setState }} />
    </V4App>
  );
}
