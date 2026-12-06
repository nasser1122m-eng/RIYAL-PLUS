import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link } from "wouter";
import { ArrowLeft, CalendarPlus, Copy, CreditCard, Droplets, Dumbbell, HelpCircle, Home, Landmark, Pencil, Plus, Smartphone, Tv, Users, Wallet, Zap, type LucideIcon } from "lucide-react";
import { KButton, KSheet } from "@/components/kit";
import { V4App, V4_START } from "@/v4/chrome";
import { AddCommitSheet } from "@/v4/forms";
import { AltWindow, BrandSign, signOf } from "@/v4/alt";
import { TalkSheet } from "@/components/rp/commit-talk";
import { trackEvent } from "@/lib/analytics";
// The talk's window is the older page's own part: its parts are drawn by that page's style file.
import "@/components/rp/commitments.css";
import { activeFirst, advance, alternativesOf, amountOf, commitsIcs, everyLabel, isOver, loadCommit, monthlyOf, saveCommit, totals, type Alternative, type Commitment } from "@/lib/commitments";
import { riyadhNow } from "@/lib/daily";
import { backed, canSaveOf, operatorOf, talkKind, talkOf } from "@/lib/negotiate";
import { usePageMeta } from "@/lib/page-meta";
import { BILL_TYPES, wholeRiyals } from "@/lib/subs-catalog";
import "@/v4/v4.css";

/**
 * V4 «الاشتراكات» (5 Dec 2026, the owner: «redesign all the remaining pages please exactly same as figma»): the
 * subscriptions screen of the V4 page in Figma (frame 67:3992, phone 67:6107), block for block, on what the visitor
 * himself keeps in «التزاماتي» on this device (lib/commitments.ts). Nothing here is an example and nothing is worked
 * out anew: the month's sum, the cheaper alternative and what it keeps a year, and the message to send are the same
 * answers the older page gives (alternativesOf, talkOf, canSaveOf). Adding and changing a commitment stay on the older
 * page for now (SUBS); this page reads.
 *
 * What the drawing has and the site does not, said on the page and not made up:
 *  - a reminder when a cheaper price appears: drawn, marked «قريباً», not a switch yet. The reminder before a renewal
 *    is his own phone's calendar (6 Dec 2026, a team member: «خلي يربطه بالكالندر حق جواله»): a calendar file of his
 *    commitments, each repeating and alerting three days ahead; the site itself sends nothing;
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
type Kind = "home" | "mobile" | "subs" | "loan" | "card" | "other";
const KINDS: Record<Kind, { label: string; color: string; Icon: LucideIcon }> = {
  home: { label: "فواتير البيت", color: "var(--v4-sky)", Icon: Home },
  mobile: { label: "الجوال والإنترنت", color: "var(--v4-violet)", Icon: Smartphone },
  subs: { label: "الاشتراكات", color: "var(--v4-amber)", Icon: Tv },
  loan: { label: "أقساط وتأمين", color: "#6172F3", Icon: Landmark },
  card: { label: "رسوم البطاقات", color: "#98A1AE", Icon: CreditCard },
  other: { label: "أخرى", color: "var(--v4-inv-3)", Icon: Wallet },
};
/**
 * 6 Dec 2026 (the owner: «اشياء مجهوله»): a payment read from his statement carries no plan, so it was «أخرى» though
 * its name says what it is. By its plan when it has one, else by its name: a phone company, a bill of the house, an
 * instalment or insurance, a gym or a streaming service.
 */
const HOME_WORDS = /إيجار|ايجار|rent|كهرباء|electric|مياه|water|غاز|gas/i;
const POWER = /كهرباء|electric/i, WATER = /مياه|water/i, RENT = /إيجار|ايجار|rent/i, GYM = /fitness|gym|نادي|جيم|نادى/i;
const SUBS_WORDS = /netflix|shahid|شاهد|osn|disney|spotify|anghami|أنغامي|youtube|apple|آبل|قوقل|icloud|chatgpt|openai|amazon prime|prime video|starzplay|tod\b|gym|fitness|نادي|اشتراك/i;
const kindOf = (c: Pick<Commitment, "ref" | "name">): Kind => {
  if (c.ref?.type === "mobile") return "mobile";
  if (c.ref?.type === "service") return "subs";
  if (c.ref?.type === "bill") return "home";
  if (c.ref?.type === "card") return "card";
  if (NEVER.test(c.name)) return "loan";
  if (operatorOf({ ref: c.ref, name: c.name }) != null) return "mobile";
  if (HOME_WORDS.test(c.name)) return "home";
  if (SUBS_WORDS.test(c.name)) return "subs";
  return "other";
};
const BILL_ICON: Record<string, LucideIcon> = { rent: Home, power: Zap, water: Droplets, gym: Dumbbell, help: Users };
const billOf = (c: Commitment) => (c.ref?.type === "bill" ? (BILL_TYPES.find((b) => b.id === (c.ref as { bill: string }).bill) ?? null) : null);
const iconOf = (c: Commitment): LucideIcon => {
  if (c.ref?.type === "bill") return BILL_ICON[c.ref.bill] ?? Home;
  if (POWER.test(c.name)) return Zap;
  if (WATER.test(c.name)) return Droplets;
  if (RENT.test(c.name)) return Home;
  if (GYM.test(c.name)) return Dumbbell;
  const k = kindOf(c);
  return k === "other" ? HelpCircle : KINDS[k].Icon;
};
/** A bill of the house (by its plan or its name): drawn by its own icon, never by a letter. */
const houseBill = (c: Commitment): boolean => !!billOf(c) || POWER.test(c.name) || WATER.test(c.name) || RENT.test(c.name);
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
  // One commitment changed (he moved to a cheaper plan, a talk ended, he said what his line needs): kept on his
  // device at once, and every figure on the page follows.
  const change = (id: string, to: (c: Commitment) => Commitment) => {
    const next = { ...state, items: state.items.map((c) => (c.id === id ? to(c) : c)) };
    saveCommit(next);
    setState(next);
  };
  const [altId, setAltId] = useState<string | null>(null);
  const [seenId, setSeenId] = useState<string | null>(null);
  // 6 Dec 2026 (the owner: «ما يمدي الغي اشتراكتي من التطبيق»): the site cancels nothing for him (his rule since
  // 29 Nov); the window says where he cancels it, and «ألغيته» takes it out of what he pays each month.
  const [cancelId, setCancelId] = useState<string | null>(null);
  const cancelling = cancelId ? (state.items.find((c) => c.id === cancelId) ?? null) : null;
  const [talkId, setTalkId] = useState<string | null>(null);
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
  // Where «ممكن توفّر» comes from, one line each (the same parts canSaveOf adds up), so the figure is never a mystery.
  const saveParts = useMemo(() => activeFirst(state.items).flatMap((c) => {
    const best = alternativesOf(c, state.items, today).find((a) => a.yearly != null && a.yearly >= 1);
    const y = wholeRiyals(best?.yearly ?? talkOf(c, state.items, today)?.sure ?? 0);
    return y >= 1 ? [{ id: c.id, name: c.name, yearly: y, how: best ? "بديل أرخص" : "لو رفضوا التفاوض" }] : [];
  }).sort((a, b) => b.yearly - a.yearly), [state.items, today]);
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
  const openTalk = (c: Commitment, from: string) => { setAltId(null); setTalkId(c.id); trackEvent("talk_open", { kind: talkKind(c) ?? "", from }); };
  // 6 Dec 2026 (the critic of «لوحتي»: every «شوف البديل» landed at the top of this page, on another subscription's
  // alternative): «لوحتي» links here with «?alt=<id>» or «?talk=<id>», and that commitment's own window opens.
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const alt = q.get("alt"), talk = q.get("talk"), open = q.get("open"), edit = q.get("edit");
      if (open && state.items.some((x) => x.id === open)) setSeenId(open);
      const named = edit ? state.items.find((x) => x.id === edit) : undefined;
      if (named) { setEditing(named); setAdding(true); }
      const c = state.items.find((x) => x.id === (alt ?? talk));
      if (c && alt) setAltId(c.id);
      else if (c && talk) openTalk(c, "dashboard");
      if (alt || talk || open || edit) window.history.replaceState(null, "", window.location.pathname);
    } catch { /* no address to read: the page as it is */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // «?open=<id>» (a renewal on «لوحتي» with no step to take): that commitment's row, in view and marked a moment.
  useEffect(() => {
    if (!seenId) return;
    document.querySelector(`[data-testid="v4-subs-row-${seenId}"]`)?.scrollIntoView({ block: "center" });
    const t = window.setTimeout(() => setSeenId(null), 2500);
    return () => window.clearTimeout(t);
  }, [seenId]);
  const alting = state.items.find((c) => c.id === altId) ?? null;
  const talking = state.items.find((c) => c.id === talkId) ?? null;
  const [copied, setCopied] = useState(false);
  // «ذكّرني قبل التجديد»: his own phone's calendar. The file is made on his device and goes nowhere else.
  const calendarFile = useMemo(() => commitsIcs(state.items, today), [state.items, today]);
  const [inCalendar, setInCalendar] = useState(false);
  const toCalendar = () => {
    if (!calendarFile) return;
    const url = URL.createObjectURL(new Blob([calendarFile], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "riyalplus.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setInCalendar(true);
  };
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Commitment | null>(null);
  const copy = () => {
    if (!talk) return;
    const done = () => { setCopied(true); window.setTimeout(() => setCopied(false), 2400); };
    try { void navigator.clipboard.writeText(talk.text).then(done, () => undefined); } catch { /* the message stays on the page to be picked by hand */ }
  };

  const status = (r: Row) => {
    if (r.best) return <button type="button" className="v4-tag v4-tag--gain v4-tag--press" onClick={() => setAltId(r.c.id)} data-testid={`v4-subs-open-alt-${r.c.id}`}>{`فيه أرخص · ${num(wholeRiyals(r.best.yearly ?? 0))} ر.س بالسنة`}</button>;
    if (r.fixed) return <span className="v4-tag v4-tag--quiet">ثابت</span>;
    if (r.talk) return <button type="button" className="v4-tag v4-tag--warn v4-tag--press" onClick={() => openTalk(r.c, "row")} data-testid={`v4-subs-open-talk-${r.c.id}`}>فيه مجال تفاوض</button>;
    // Its kind is not known (a name from his statement, or one he typed): there is no published price to set it against.
    if (!r.c.ref) return <span className="v4-tag v4-tag--quiet" data-testid={`v4-subs-pick-${r.c.id}`}>ما قارنّاه</span>;
    return <span className="v4-tag v4-tag--quiet">سعر مناسب</span>;
  };

  return (
    <V4App current="subs" title="الاشتراكات" testId="v4-subs">
      <header className="v4-page-head">
        <div>
          <h1 className="v4-h1">الاشتراكات والالتزامات</h1>
          <p className="v4-dek">كل ما يُخصم منك شهرياً في مكان واحد، ومعه البديل الأرخص إن وُجد.</p>
        </div>
        <button type="button" className="v4-btn v4-btn--second v4-keep-phone" onClick={() => { setEditing(null); setAdding(true); }} data-testid="v4-subs-link-add"><Plus aria-hidden />أضف اشتراك</button>
      </header>
      {/* What he adds is read when the page opens: it opens again. */}
      <AddCommitSheet open={adding} onOpenChange={setAdding} onSaved={() => window.location.reload()} item={editing} />
      <KSheet open={cancelling != null} onOpenChange={(v) => !v && setCancelId(null)} title={cancelling ? `إلغاء ${cancelling.name}` : "إلغاء"}>
        <div className="v4-cancel" data-testid="v4-subs-cancel-sheet">
          <p>ريال+ ما يلغي عنك ولا يدخل حساباتك. ألغه بنفسك من تطبيق الشركة أو موقعها، ولو اشتركت من متجر التطبيقات فمن إعدادات الاشتراكات في جوالك.</p>
          <p>بعد ما تلغيه اضغط «ألغيته»: ينشال من التزاماتك ومن مجموع الشهر.</p>
          <KButton block onClick={() => { if (cancelling) change(cancelling.id, (x) => ({ ...x, status: "cancelled" })); setCancelId(null); }} testId="v4-subs-cancel-done">ألغيته</KButton>
          <KButton variant="secondary" block onClick={() => setCancelId(null)} testId="v4-subs-cancel-back">لسا</KButton>
        </div>
      </KSheet>
      <AltWindow
        item={alting}
        all={state.items}
        today={today}
        onClose={() => setAltId(null)}
        onTalk={(c) => openTalk(c, "cheaper")}
        onMove={(c, a) => { if (!a.apply) return; change(c.id, (x) => ({ ...x, ...a.apply, switched: x.switched + Math.max(0, a.yearly ?? 0) })); trackEvent("commit_switch"); }}
      />
      <TalkSheet
        item={talking}
        all={state.items}
        today={today}
        cheaper={talking ? rows.some((r) => r.c.id === talking.id && r.best != null) : false}
        onClose={() => setTalkId(null)}
        onNeed={(c, needGb) => change(c.id, (x) => ({ ...x, needGb }))}
        onSpeed={(c, needMbps) => change(c.id, (x) => ({ ...x, needMbps }))}
        onChange={(c, next) => change(c.id, () => next)}
        onWaived={(c) => change(c.id, (x) => ({ ...x, status: "cancelled" }))}
        onCheaper={(c) => { setTalkId(null); setAltId(c.id); }}
      />

      {active.length === 0 ? (
        <div className="v4-mod v4-empty" data-testid="v4-subs-empty">
          <h2 className="v4-title">ما أضفت التزاماتك بعد</h2>
          <p className="v4-dek">ابدأ بكشف حسابك ونلقاها لك، أو أضفها وحدة وحدة.</p>
          <div className="v4-acts">
            <Link href={V4_START} className="v4-btn" data-testid="v4-subs-link-start">ابدأ بكشف حسابك</Link>
            <button type="button" className="v4-btn v4-btn--second" onClick={() => { setEditing(null); setAdding(true); }} data-testid="v4-subs-link-add-first"><Plus aria-hidden />أضف اشتراك</button>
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
                  <span className="v4-small">≈ <span className="v4-num">{num(sum.year)}</span> ر.س بالسنة</span>
                </p>
              </div>
              <div className="v4-split" aria-hidden>{parts.map((p) => <i key={p.key} style={css({ "--c": p.color, "--f": p.value })} />)}</div>
              <ul className="v4-month-keys">{parts.map((p) => <li key={p.key}><i className="v4-sq" style={css({ "--c": p.color })} aria-hidden /><span>{p.label}</span><b><span className="v4-num">{num(p.value)}</span> ر.س</b></li>)}</ul>
              {saveParts.length > 0 && (
                <details className="v4-saveparts" data-testid="v4-subs-saveparts">
                  <summary>من وين {`${num(canSave)}`} ر.س بالسنة؟</summary>
                  <ul>{saveParts.map((x) => <li key={x.id}><span>{x.name} <span className="v4-small">· {x.how}</span></span><b><span className="v4-num">{num(x.yearly)}</span> ر.س</b></li>)}</ul>
                </details>
              )}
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
                    <p className="v4-alt-head"><BrandSign sign={signOf(offer.c.ref, undefined, offer.c.name)} name={offer.c.name} size={36} /><span className="v4-label">{offer.c.name}</span><span className="v4-tag">الحالي</span></p>
                    <p className="v4-amount"><b className="v4-num v4-figure">{num(amountOf(offer.c))}</b><span className="v4-unit">ر.س {everyLabel(offer.c.every)}</span></p>
                  </div>
                  <span className="v4-alt-arrow" aria-hidden><ArrowLeft /></span>
                  <div className="v4-alt-box" data-testid="v4-subs-alt-new">
                    <p className="v4-alt-head"><BrandSign sign={signOf(offer.best.apply?.ref, offer.best.source)} name={offer.best.titleAr} size={36} /><span className="v4-label">{offer.best.titleAr}</span><span className="v4-tag v4-tag--gain">أرخص</span></p>
                    {offer.best.apply?.amount != null && <p className="v4-amount"><b className="v4-num v4-figure v4-gain">{num(offer.best.apply.amount)}</b><span className="v4-unit">ر.س {everyLabel(offer.best.apply.every ?? offer.c.every)}</span></p>}
                    <p className="v4-small">{offer.best.lineAr}</p>
                  </div>
                </div>
                <div className="v4-acts">
                  {/* Every cheaper alternative of this commitment, each with its company's page and «بدّلت لها». */}
                  <button type="button" className="v4-btn" onClick={() => setAltId(offer.c.id)} data-testid="v4-subs-alt-see">شوف البديل</button>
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
                    <li className={`v4-obrow${seenId === r.c.id ? " v4-obrow--seen" : ""}`} key={r.c.id} data-testid={`v4-subs-row-${r.c.id}`}>
                      <span className="v4-obrow-what">
                        {signOf(r.c.ref, undefined, r.c.name) || !houseBill(r.c) ? <BrandSign sign={signOf(r.c.ref, undefined, r.c.name)} name={r.c.name} size={40} /> : <span className="v4-icon v4-icon--tile v4-icon--bill" aria-hidden><I /></span>}
                        <span className="v4-row-main"><b>{r.c.name}</b><span className="v4-small">{everyLabel(r.c.every)} · {billOf(r.c)?.nameAr ?? KINDS[kindOf(r.c)].label}{r.c.next && <span className="v4-only-phone"> · {dayAr(r.c.next < today ? today : r.c.next)}</span>}</span></span>
                      </span>
                      <span className="v4-obrow-next v4-small">{r.c.next ? dayAr(r.c.next < today ? today : r.c.next) : "بدون موعد"}</span>
                      <b className="v4-obrow-sum"><span className="v4-num">{num(monthlyOf(r.c))}</span> ر.س{r.c.variable && <span className="v4-small"> تقريباً</span>}</b>
                      <span className="v4-obrow-state">{status(r)}<span className="v4-obrow-acts">{!r.fixed && <button type="button" className="v4-textbtn v4-obrow-cancel" onClick={() => setCancelId(r.c.id)} data-testid={`v4-subs-cancel-${r.c.id}`}>إلغاء</button>}<button type="button" className="v4-iconbtn v4-iconbtn--quiet" aria-label={`عدّل ${r.c.name}`} onClick={() => { setEditing(r.c); setAdding(true); }} data-testid={`v4-subs-edit-${r.c.id}`}><Pencil aria-hidden /></button></span></span>
                    </li>
                  );
                })}
              </ul>
              <p className="v4-obtotal"><span>الإجمالي الشهري</span><b><span className="v4-num">{num(sum.month)}</span> ر.س</b></p>
              {/* On a phone the page's head has no room for the button: it stands under the list. */}
              <button type="button" className="v4-btn v4-btn--second v4-btn--block v4-only-phone" onClick={() => { setEditing(null); setAdding(true); }} data-testid="v4-subs-button-add-phone"><Plus aria-hidden />أضف اشتراك</button>
            </section>

            <div className="v4-obside">
              <section className="v4-mod v4-talk" data-testid="v4-subs-talk" aria-labelledby="v4-talk-title">
                <h2 id="v4-talk-title" className="v4-h3"><Pencil aria-hidden />فاوض بنفسك</h2>
                {talk ? (
                  <>
                    <p className="v4-small">رسالة جاهزة ترسلها لـ{talk.plan.whoAr} عن «{talk.c.name}»{talk.c.next ? ` قبل التجديد يوم ${dayAr(talk.c.next < today ? today : talk.c.next)}` : ""}:</p>
                    <p className="v4-talk-text" data-testid="v4-subs-talk-text">{talk.text}</p>
                    <button type="button" className="v4-btn v4-btn--second v4-btn--block" onClick={copy} data-testid="v4-subs-talk-copy"><Copy aria-hidden />{copied ? "انتسخت" : "انسخ الرسالة"}</button>
                    {/* The whole talk: what he can lean on, the messages in their order, and what came of it. */}
                    <button type="button" className="v4-btn v4-btn--block" onClick={() => openTalk(talk.c, "side")} data-testid="v4-subs-talk-open">فاوضهم خطوة خطوة</button>
                  </>
                ) : (
                  <p className="v4-small" data-testid="v4-subs-talk-none">ما في التزام عندك نقدر نجهّز له رسالة الحين. الرسالة تجهز لباقة جوال أو إنترنت أو نادي أو رسوم بطاقة.</p>
                )}
              </section>

              <section className="v4-mod v4-remind2" data-testid="v4-subs-reminders" aria-label="التنبيهات">
                <div className="v4-remind2-row">
                  <span className="v4-row-main"><b>ذكّرني قبل التجديد</b><span className="v4-small">{inCalendar ? "نزل ملف التقويم: افتحه واضغط «إضافة الكل»" : "تنبيه من تقويم جوالك قبل كل تجديد بثلاث أيام"}</span></span>
                  <button type="button" className="v4-btn v4-btn--second v4-remind2-add" onClick={toCalendar} disabled={!calendarFile} data-testid="v4-subs-remind-calendar"><CalendarPlus aria-hidden />أضف للتقويم</button>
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
    </V4App>
  );
}
