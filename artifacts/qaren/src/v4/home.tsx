import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Link } from "wouter";
import { ArrowLeft, Bell, Check, CheckCircle2, ChevronDown, Dumbbell, Fuel, Info, MapPin, Play, Plus, ShoppingBag, ShoppingCart, Smartphone, TrendingDown, Utensils, Wifi } from "lucide-react";
import { usePageMeta } from "@/lib/page-meta";
import { V4_HOME } from "@/lib/features";
import { trackEvent } from "@/lib/analytics";
import { V4Foot, V4Nav, V4Tabs, V4_START, startFromHome } from "./chrome";
import { Toast, useCount, useInView, useScene } from "./ds";
import "./v4.css";

/**
 * V4 home (5 Dec 2026): the home page the owner picked in Figma («الهجين»), built as a new page. It does not use the
 * older shell or the older home's parts. Every figure on it is one worked example, said so on the page («مثال»): the
 * same example the Figma page tells (a month of 8,000 riyals). The real figures are on the pages its buttons open.
 */

const css = (vars: Record<string, string | number>) => vars as CSSProperties;
const START = V4_START;

function Eyebrow({ num, label }: { num: string; label: string }) {
  return (
    <p className="v4-eyebrow v4-label">
      <span className="v4-num">{num}</span>
      <i aria-hidden />
      <span>{label}</span>
    </p>
  );
}

function Amount({ value, className = "v4-strong" }: { value: string; className?: string }) {
  return (
    <span className="v4-amount">
      <b className={`v4-num ${className}`}>{value}</b>
      <span className="v4-unit">ر.س</span>
    </span>
  );
}

const Example = () => <span className="v4-tag">مثال</span>;

const LEAKS = [
  { label: "اشتراكات فيها أرخص", value: "261", c: "var(--v4-amber)", h: 120, b: 0, wm: "42.7%", bm: "0%" },
  { label: "صرف فوق الميزانية", value: "200", c: "var(--v4-violet)", h: 92, b: 120, wm: "32.7%", bm: "42.7%" },
  { label: "كاش باك ما أخذته", value: "150", c: "var(--v4-sky)", h: 69, b: 212, wm: "24.6%", bm: "75.4%" },
];
const MONTHS: [string, number][] = [["يونيو", 170], ["يوليو", 166], ["أغسطس", 158], ["سبتمبر", 148], ["أكتوبر", 122], ["نوفمبر", 108]];
const BEST: { icon: ReactNode; cat: string; spend: string; w: string; bank: string; card: string; rate: string }[] = [
  { icon: <ShoppingCart />, cat: "البقالة", spend: "2,200 ر.س في الشهر", w: "76.3%", bank: "var(--v4-ink)", card: "كاش باك البقالة", rate: "5%" },
  { icon: <Utensils />, cat: "المطاعم", spend: "1,450 ر.س في الشهر", w: "50.3%", bank: "var(--v4-gain)", card: "كاش باك المطاعم", rate: "5%" },
  { icon: <ShoppingBag />, cat: "التسوق أونلاين", spend: "1,800 ر.س في الشهر", w: "62.5%", bank: "var(--v4-indigo)", card: "بطاقة التسوق", rate: "2%" },
  { icon: <Fuel />, cat: "الوقود", spend: "600 ر.س في الشهر", w: "20.8%", bank: "var(--v4-ink)", card: "كاش باك البقالة", rate: "1%" },
];
const WEEK: [string, string, string, boolean][] = [["السبت", "س", "5", false], ["الأحد", "ح", "6", false], ["الاثنين", "ن", "7", false], ["الثلاثاء", "ث", "8", true], ["الأربعاء", "ر", "9", false], ["الخميس", "خ", "10", true], ["الجمعة", "ج", "11", false]];
const DUES: { icon: ReactNode; name: string; when: string; tag?: [string, string]; amount: string; note?: boolean }[] = [
  { icon: <Dumbbell />, name: "النادي الرياضي", when: "يتجدد الثلاثاء 8 ديسمبر", tag: ["warn", "بعد 3 أيام"], amount: "350" },
  { icon: <Wifi />, name: "الإنترنت المنزلي", when: "يتجدد 10 ديسمبر", amount: "299" },
  { icon: <Smartphone />, name: "باقة الجوال", when: "يتجدد 14 ديسمبر", tag: ["gain", "بديل أرخص بـ 100"], amount: "240", note: true },
  { icon: <Play />, name: "البث الترفيهي", when: "يتجدد 21 ديسمبر", amount: "56" },
];
const CATS: [string, string, string, boolean][] = [["المطاعم", "285 من 1,200", "23.75%", true], ["البقالة", "450 من 2,200", "20.45%", false], ["التسوق أونلاين", "325 من 1,800", "18.06%", false], ["الوقود", "140 من 600", "23.33%", false]];
const OFFERS: [string, string, string, string][] = [["م", "مطعم الديوان", "مطاعم · حتى 31 ديسمبر", "10%"], ["س", "سوبرماركت الحي", "بقالة · كل جمعة", "6%"], ["ط", "محطة الطريق", "وقود · عرض دائم", "3%"], ["ق", "مقهى الزاوية", "مقاهي · نهاية الأسبوع", "8%"]];
const STEPS: [string, string, string][] = [["01", "جاوب عن صرفك", "أربع ضغطات، بدون تسجيل."], ["02", "شوف كم ضاع ووين", "رقم واحد، وتحته الأسباب."], ["03", "امشِ على الخطة", "كل خطوة صفحة وحدة وزر واحد."]];

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * The three panels tell a short story each, then a notice rises (the owner, 5 Dec 2026: «someone changing his phone
 * sub from 240 to 140 with same features and pop up that he saved 1200 a year, same for cards and daily spending»).
 * Nothing changes size while a story plays, so the page under it does not move. The figures are the page's one example.
 */

/** Each purchase finds its card (four rows), the month's cashback runs up, the notice. */
const CARDS_AT = [700, 1150, 1600, 2050, 2700, 3600] as const;
function CardsScene() {
  const ref = useRef<HTMLDivElement>(null);
  const step = useScene(CARDS_AT, 5200, useInView(ref));
  const done = step >= 5;
  const cash = useCount(done ? 224 : 74, 700, 74, step === 0);
  return (
    <div className="v4-scene" ref={ref}>
      <div className="v4-mod" data-testid="v4-cards-table" data-step={step}>
        <div className="v4-wallet" aria-hidden>
          <div className="v4-bank" data-in={step >= 1 ? "1" : "0"}>كاش باك البقالة</div>
          <div className="v4-bank" data-in={step >= 2 ? "1" : "0"} style={css({ "--bank": "var(--v4-gain)" })}>كاش باك المطاعم</div>
          <div className="v4-bank" data-in={step >= 3 ? "1" : "0"} style={css({ "--bank": "var(--v4-indigo)" })}>بطاقة التسوق</div>
        </div>
        <div className="v4-mod-head v4-mod-head--slim"><h3 className="v4-title">أفضل بطاقة لكل فئة</h3><span className="v4-tags"><Example /><span className="v4-tag v4-only-desk">حسب صرفك</span></span></div>
        {BEST.map((r, i) => {
          const picked = step > i;
          return (
            <div className={`v4-row v4-bestrow${step === i + 1 ? " is-lit" : ""}`} key={r.cat}>
              <span className="v4-icon" aria-hidden>{r.icon}</span>
              <span className="v4-row-main" style={{ flex: "0 0 170px" }}><b className="v4-strong">{r.cat}</b><span className="v4-small">{r.spend}</span></span>
              <span className="v4-spendbar" aria-hidden><i style={css({ "--w": r.w })} /></span>
              <span className="v4-cardname" data-picked={picked ? "1" : "0"}><i className="v4-chip" style={css({ "--bank": picked ? r.bank : "var(--v4-line-2)" })} aria-hidden />{picked ? r.card : "بطاقتك الحالية"}</span>
              <b className="v4-rate v4-num" data-in={picked ? "1" : "0"}>{r.rate}</b>
            </div>
          );
        })}
        <div className="v4-total">
          <b className="v4-strong">كاش باك في الشهر</b>
          <span className="v4-total-nums"><s className="v4-num" data-in={done ? "1" : "0"}>74</s><ArrowLeft aria-hidden data-in={done ? "1" : "0"} /><span className="v4-amount"><b className={`v4-num v4-stat${done ? " v4-gain" : ""}`}>{fmt(cash)}</b><span className="v4-unit">ر.س</span></span></span>
          <span className="v4-tag v4-tag--gain" data-in={done ? "1" : "0"}><span className="v4-num">+150</span>&nbsp;كل شهر</span>
        </div>
      </div>
      <Toast className="v4-toast--top" show={step >= 6} title={<><span className="v4-num">+1,800</span> ر.س كاش باك بالسنة</>} message="نفس الصرف، والبطاقة الصح لكل مشترى." />
    </div>
  );
}

/** The cheaper plan lights up, the phone's price runs down from 240 to 140, the notice. */
const SUBS_AT = [900, 1800, 3000] as const;
function SubsScene() {
  const ref = useRef<HTMLDivElement>(null);
  const step = useScene(SUBS_AT, 5200, useInView(ref));
  const switched = step >= 2;
  const phone = useCount(switched ? 140 : 240, 700, 240, step === 0);
  const total = useCount(switched ? 2723 : 2823, 700, 2823, step === 0);
  return (
    <div className="v4-scene" ref={ref}>
      <div className="v4-mod" data-testid="v4-subs-table" data-step={step}>
        <div className="v4-mod-head"><div><p className="v4-small">التزاماتك الشهرية</p><Amount value={fmt(total)} className="v4-stat" /></div><span className="v4-tags"><Example /><span className="v4-tag">7 التزامات</span></span></div>
        <ul className="v4-week">{WEEK.map(([day, short, d, due]) => <li key={day} className={due ? "is-due" : undefined}><span><b>{day}</b><i>{short}</i></span><span className="v4-num" style={{ color: "inherit", fontSize: "inherit" }}>{d}</span></li>)}</ul>
        {DUES.map((r) => {
          const tag = r.tag ? (r.note && switched ? "نفس المزايا" : r.tag[1]) : null;
          return (
            <div key={r.name}>
              <div className={`v4-row${r.note && step >= 1 ? " is-lit" : ""}`}>
                <span className="v4-icon" aria-hidden>{r.icon}</span>
                <span className="v4-row-main"><b className="v4-strong">{r.name}</b>{r.tag && <span className={`v4-tag v4-tag--${r.tag[0]} v4-only-phone`}>{tag}</span>}<span className={r.tag ? "v4-small v4-only-desk" : "v4-small"}>{r.when}</span></span>
                {r.tag && <span className={`v4-tag v4-tag--${r.tag[0]} v4-only-desk`}>{tag}</span>}
                {r.note && <s className="v4-num v4-was" data-in={switched ? "1" : "0"}>240</s>}
                <Amount value={r.note ? fmt(phone) : r.amount} className={`v4-strong v4-amt${r.note && switched ? " v4-gain" : ""}`} />
              </div>
              {r.note && <p className="v4-note" data-in={step >= 1 ? "1" : "0"}><TrendingDown aria-hidden /><b className="v4-strong v4-gain">نفس الباقة بسعر أقل</b><span className="v4-small" style={{ color: "var(--v4-ink)" }}>توفّر 100 ر.س كل شهر</span></p>}
            </div>
          );
        })}
      </div>
      <Toast show={step >= 3} title={<>وفّرت <span className="v4-num">1,200</span> ر.س بالسنة</>} message="باقة الجوال من 240 إلى 140، بنفس المزايا." />
    </div>
  );
}

/** The month so far, last month's pace crossing the budget (a warning), the forecast bent back under it, the notice. */
const SPEND_AT = [300, 1500, 3400, 4400] as const;
function SpendScene() {
  const ref = useRef<HTMLDivElement>(null);
  const step = useScene(SPEND_AT, 5600, useInView(ref));
  const spent = useCount(step >= 1 ? 1300 : 0, 800, 0, step === 0);
  const layer = (shown: boolean, children: ReactNode, dim = false) => (
    <svg className="v4-plot-layer" data-in={shown ? "1" : "0"} data-dim={dim ? "1" : "0"} viewBox="0 0 792 300" preserveAspectRatio="none" aria-hidden>{children}</svg>
  );
  // The two notices sit in the chart's empty corner on a computer, and under the panel on a phone (the chart is small there).
  const notices = (where: string) => (
    <>
      <Toast className={where} tone="warning" show={step === 2} title="على معدل نوفمبر تتجاوز الميزانية" message="نهاية الشهر 8,300 من 8,100." />
      <Toast className={where} show={step >= 4} title="رجعت تحت الميزانية" message={<>المتوقع 8,060 بدل 8,300: أقل بـ <span className="v4-num">240</span> ر.س.</>} />
    </>
  );
  return (
    <div className="v4-scene" ref={ref}>
      <div className="v4-mod" data-testid="v4-spend-chart" data-step={step}>
        <div className="v4-mod-head"><div><p className="v4-small">صرف ديسمبر <span className="v4-only-phone"><Example /></span></p><span className="v4-amount"><b className="v4-num v4-stat">{fmt(spent)}</b><span className="v4-unit">من 8,100 ر.س</span></span></div><span className="v4-tags"><span className="v4-only-desk"><Example /></span><span className="v4-tag v4-tag--gain">اليوم 5 من 31</span></span></div>
        <div className="v4-spend-body">
          <div className="v4-chart">
            <div className="v4-plot">
              <svg viewBox="0 0 792 300" preserveAspectRatio="none" role="img" aria-label="الصرف الفعلي 1,300 حتى اليوم 5، والمتوقع 8,060 بنهاية الشهر، والميزانية 8,100، ونوفمبر انتهى على 8,300">
                {[75, 150, 225, 299.5].map((y) => <path key={y} d={`M0 ${y}H792`} stroke="rgb(255 255 255 / .16)" vectorEffect="non-scaling-stroke" />)}
                <path d="M686.4 0V300" stroke="rgb(255 255 255 / .16)" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
                <path d="M0 17.4H792" stroke="#FDB022" strokeWidth="1.5" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
              </svg>
              {layer(step >= 2, <path d="M792 300Q380 235 0 10.5" stroke="rgb(255 255 255 / .6)" strokeWidth="1.5" fill="none" vectorEffect="non-scaling-stroke" />, step >= 3)}
              {layer(step >= 3, <path d="M686.4 254.7L0 18.8" stroke="rgb(255 255 255 / .72)" strokeWidth="1.5" strokeDasharray="5 6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />)}
              {layer(step >= 1, <><path d="M792 300L686.4 254.7V300Z" fill="rgb(255 255 255 / .12)" /><path d="M792 300L686.4 254.7" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></>)}
              <i className="v4-plot-dot" data-in={step >= 1 ? "1" : "0"} style={{ left: "86.667%", top: "84.9%" }} aria-hidden />
              {notices("v4-toast--plot v4-only-desk")}
            </div>
            <div className="v4-axis v4-label v4-num" aria-hidden>{["31", "24", "16", "8", "1"].map((d) => <span key={d}>{d}</span>)}</div>
            <ul className="v4-keys v4-label">
              <li><i aria-hidden /><span><span className="v4-only-desk">الصرف </span>الفعلي</span></li>
              <li><i style={css({ "--s": "dashed", "--c": "rgb(255 255 255 / .72)" })} aria-hidden /><span>المتوقع<span className="v4-only-desk"> 8,060</span></span></li>
              <li><i style={css({ "--s": "dashed", "--c": "#FDB022" })} aria-hidden /><span>الميزانية<span className="v4-only-desk"> 8,100</span></span></li>
              <li><i style={css({ "--c": "rgb(255 255 255 / .6)" })} aria-hidden />نوفمبر<span className="v4-only-desk">&nbsp;8,300</span></li>
            </ul>
          </div>
          <ul className="v4-cats">
            <li><h3 className="v4-title">ميزانية الفئات</h3></li>
            {CATS.map(([n, v, w, hot]) => <li key={n}><span><b className="v4-strong">{n}</b><span className="v4-small">{v}</span></span><span className="v4-track" data-in={step >= 1 ? "1" : "0"} aria-hidden><i style={css({ "--w": w, ...(hot ? { "--c": "var(--v4-amber)" } : {}) })} /></span></li>)}
          </ul>
        </div>
        <p className="v4-insight"><Info aria-hidden /><b className="v4-strong">على هذا المعدل</b><span className="v4-small">تنتهي ميزانية المطاعم يوم 21، قبل نهاية الشهر بعشرة أيام.</span></p>
      </div>
      {notices("v4-only-phone")}
    </div>
  );
}


export default function V4Home() {
  // «ريالك الضائع» runs up once when the page opens.
  const lost = useCount(611, 900, 0);
  // As the site's home it takes the site's own title and description, as the older home did. While it is only at /v4
  // for the owner to look at, search engines leave it.
  usePageMeta(V4_HOME ? {} : { title: "ريال+", noindex: true });
  // The funnel's first step, under the name the older home gave it: one per visit to the home page.
  useEffect(() => trackEvent("home_view", {}), []);
  return (
    <div className="v4 v4-site" dir="rtl" data-testid="v4-home">
      <V4Nav />

      <main>
        <section className="v4-hero" aria-labelledby="v4-hero-title">
          <div className="v4-wrap">
            <div className="v4-hero-top">
              <h1 id="v4-hero-title" className="v4-display"><span className="v4-tone">وين يضيع</span><br />ريالك؟</h1>
              <div className="v4-hero-side">
                <p className="v4-lead">ريال+ يجمع بطاقاتك واشتراكاتك وصرفك اليومي في مكان واحد، ويحسب لك كم يرجع لك كل شهر.</p>
                <div className="v4-hero-acts">
                  <Link href={START} className="v4-btn" onClick={startFromHome("hero")} data-testid="v4-button-hero-start"><Plus aria-hidden />احسب ريالك الضائع</Link>
                  <a href="#v4-how" className="v4-btn v4-btn--second v4-only-desk">شوف كيف يعمل</a>
                </div>
                <ul className="v4-trust">
                  {["بدون تسجيل", "بدون أرقام بطاقات", "ترتيب غير مدفوع"].map((t, i) => <li key={t} className={i === 2 ? "v4-only-desk" : undefined}><Check aria-hidden />{t}</li>)}
                </ul>
              </div>
            </div>
            <div className="v4-stage">
              <div className="v4-window" data-testid="v4-hero-window">
                <div className="v4-window-head">
                  <b className="v4-strong">لوحتي</b>
                  <span className="v4-tags"><Example /><span className="v4-pill">نوفمبر 2026<ChevronDown aria-hidden /></span></span>
                </div>
                <div className="v4-window-body">
                  <div className="v4-pane">
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <span className="v4-small">ريالك الضائع هذا الشهر</span>
                      <span className="v4-tag v4-tag--gain">أقل بـ 44 عن أكتوبر</span>
                    </div>
                    <span className="v4-amount v4-hero-num"><b className="v4-num v4-stat-l">{lost}</b><span className="v4-title v4-tone">ر.س</span></span>
                    <div className="v4-split" aria-hidden>{LEAKS.map((l) => <i key={l.label} style={css({ "--c": l.c, "--f": l.value })} />)}</div>
                    <ul className="v4-legend">
                      {LEAKS.map((l) => <li key={l.label}><i className="v4-dot" style={css({ "--c": l.c })} aria-hidden /><span className="v4-small">{l.label}</span><b className="v4-num v4-strong">{l.value}</b></li>)}
                    </ul>
                  </div>
                  <div className="v4-pane">
                    <ul className="v4-bars" aria-hidden>{MONTHS.map(([m, h]) => <li key={m}><i style={css({ "--h": h })} /><span className="v4-label">{m}</span></li>)}</ul>
                    <div className="v4-plan">
                      <span className="v4-label"><CheckCircle2 aria-hidden /><span>خطة الاسترجاع<span className="v4-only-desk"> · 4 خطوات</span></span></span>
                      <span className="v4-amount v4-gain"><b className="v4-num v4-strong" style={{ fontSize: 20, lineHeight: 1.2 }}>+519</b><span className="v4-label v4-gain">ر.س</span></span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="v4-floats" aria-hidden>
                <div className="v4-bank">كاش باك المطاعم</div>
                <div className="v4-remind">
                  <span className="v4-label"><Bell />تذكير تجديد</span>
                  <b className="v4-strong">النادي يتجدد بعد 3 أيام</b>
                  <span className="v4-small v4-num">350 ر.س</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="v4-on-ink" aria-labelledby="v4-eq-title">
          <div className="v4-wrap">
            <p className="v4-label" style={{ marginBottom: 12 }}>مثال على صرف 8,000 ر.س في الشهر</p>
            <h2 id="v4-eq-title" className="v4-section" style={{ marginBottom: "clamp(24px, 3.9vw, 56px)" }}>ثلاث تسريبات. <span className="v4-tone v4-break-phone">رقم واحد.</span></h2>
            <div className="v4-mod v4-eq" data-testid="v4-equation">
              <div className="v4-fall">
                {LEAKS.map((l, i) => (
                  <div key={l.label} style={{ display: "contents" }}>
                    {i > 0 && <span className="v4-fall-op v4-num" aria-hidden>+</span>}
                    <div className="v4-fall-col">
                      <div className="v4-fall-plot"><b className="v4-fall-val v4-num v4-stat">{l.value}</b><i className="v4-fall-bar" style={css({ "--h": `${l.h}px`, "--c": l.c, "--wm": l.wm })} />{l.b > 0 && <i className="v4-fall-base" style={css({ "--b": `${l.b}px`, "--bm": l.bm })} />}</div>
                      <span className="v4-small"><i className="v4-dot" style={css({ "--c": l.c })} aria-hidden />{l.label}</span>
                      <b className="v4-fall-mval v4-num v4-stat">{l.value}</b>
                    </div>
                  </div>
                ))}
                <span className="v4-fall-op v4-num" aria-hidden>=</span>
                <div className="v4-fall-col">
                  <div className="v4-fall-plot"><span className="v4-fall-val"><b className="v4-num v4-stat">611</b><span className="v4-unit">ر.س</span></span><i className="v4-fall-bar" style={css({ "--h": "281px", "--c": "#fff", "--wm": "100%" })} /></div>
                  <span className="v4-small v4-strong" style={{ color: "#fff" }}><i className="v4-dot" style={css({ "--c": "#fff" })} aria-hidden />ضائع كل شهر</span>
                  <span className="v4-fall-mval v4-amount"><b className="v4-num v4-stat-l">611</b><span className="v4-unit">ر.س</span></span>
                </div>
              </div>
              <div className="v4-out">
                <p><b className="v4-num v4-stat">≈ 7,332</b><span className="v4-small">ر.س في السنة</span></p>
                <p className="v4-strong"><CheckCircle2 aria-hidden /><span>ترجّع منها <span className="v4-gain v4-num" style={{ unicodeBidi: "normal", direction: "rtl" }}>519 ر.س</span> كل شهر بخطة من 4 خطوات</span></p>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="v4-cards-title">
          <div className="v4-wrap">
            <div className="v4-intro">
              <div><Eyebrow num="01" label="البطاقات" /><h2 id="v4-cards-title" className="v4-section">البطاقة الصح<br /><span className="v4-tone">لكل مشترى.</span></h2></div>
              <div className="v4-intro-side"><p className="v4-lead">نرتّب محفظتك حسب صرفك، ونقول لك أي بطاقة تطلّع عند كل متجر.</p><Link href="/v4/cards" className="v4-btn v4-btn--second" data-testid="v4-link-cards"><Plus aria-hidden />قارن البطاقات</Link></div>
            </div>
            <CardsScene />
          </div>
        </section>

        <section className="v4-on-canvas" aria-labelledby="v4-subs-title">
          <div className="v4-wrap">
            <div className="v4-intro">
              <div><Eyebrow num="02" label="الاشتراكات والالتزامات" /><h2 id="v4-subs-title" className="v4-section">كل التزاماتك<br /><span className="v4-tone">في صفحة واحدة.</span></h2></div>
              <div className="v4-intro-side"><p className="v4-lead">نذكّرك قبل كل تجديد، ونوريك البديل الأرخص لنفس الخدمة.</p><Link href="/v4/subscriptions" className="v4-btn v4-btn--second" data-testid="v4-link-subs"><Plus aria-hidden />تابع اشتراكاتك</Link></div>
            </div>
            <SubsScene />
          </div>
        </section>

        <section className="v4-on-ink" aria-labelledby="v4-spend-title">
          <div className="v4-wrap">
            <div className="v4-intro">
              <div><Eyebrow num="03" label="الصرف اليومي" /><h2 id="v4-spend-title" className="v4-section">تعرف نهاية الشهر<br /><span className="v4-tone">قبل ما تجي.</span></h2></div>
              <div className="v4-intro-side"><p className="v4-lead">نتابع صرفك يوم بيوم، وننبّهك قبل ما تتجاوز الميزانية.</p><Link href="/v4/insights" className="v4-btn v4-btn--inverse" data-testid="v4-link-daily"><Plus aria-hidden />تابع صرفك</Link></div>
            </div>
            <SpendScene />
          </div>
        </section>

        <section aria-labelledby="v4-cash-title">
          <div className="v4-wrap">
            <Eyebrow num="04" label="المتاجر والعروض" />
            <h2 id="v4-cash-title" className="v4-section" style={{ marginBottom: "clamp(24px, 4.4vw, 64px)" }}>كاش باك من فاتورتك.</h2>
            <div className="v4-cash">
              <div className="v4-receipt-panel v4-on-ink" data-testid="v4-receipt">
                <div className="v4-receipt-copy">
                  <span className="v4-tags"><span className="v4-tag v4-tag--gain">كاش باك</span><span className="v4-tag">قريباً</span><Example /></span>
                  <h3 className="v4-stat">ارفع الفاتورة.<br /><span className="v4-tone">الكاش باك يوصلك.</span></h3>
                  <p className="v4-small">اشترِ من متجر شريك، صوّر الفاتورة، ويوصلك الكاش باك خلال ثلاثة أيام.</p>
                  {/* The drawing's button. The service does not exist yet, so it is drawn and does nothing. */}
                  <span className="v4-btn v4-btn--inverse" aria-disabled="true" data-testid="v4-receipt-soon"><Plus aria-hidden />ارفع فاتورة</span>
                </div>
                <div className="v4-receipt" aria-label="مثال فاتورة">
                  <div><b className="v4-strong">مقهى الزاوية</b><span className="v4-label">5 ديسمبر</span></div>
                  <hr />
                  <ul style={{ display: "grid", gap: 14 }}>
                    {[["قهوة مختصة ×2", "", "46.00"], ["كرواسون", "", "18.00"], ["ضريبة", "15%", "9.60"]].map(([a, pct, b]) => <li key={a}><span className="v4-small">{a}{pct && <> <span className="v4-num">{pct}</span></>}</span><b className="v4-num v4-strong">{b}</b></li>)}
                  </ul>
                  <hr />
                  <div><b className="v4-strong">الإجمالي</b><b className="v4-num v4-strong" style={{ fontSize: 20 }}>73.60</b></div>
                  <div className="v4-back"><span>كاش باك <span className="v4-num" style={{ fontSize: "inherit" }}>8%</span></span><span className="v4-num">+5.89</span></div>
                </div>
              </div>
              <div className="v4-offers" data-testid="v4-offers">
                <div className="v4-offers-head"><div><h3 className="v4-title">عروض المتاجر <span className="v4-only-phone"><Example /></span></h3><p className="v4-small">ادفع بالبطاقة الصح وخذ أعلى خصم</p></div><span className="v4-tags"><span className="v4-only-desk"><Example /></span><span className="v4-pill"><MapPin aria-hidden />الرياض</span></span></div>
                {OFFERS.map(([ini, name, sub, pct]) => (
                  <div className="v4-offer" key={name}>
                    <span className="v4-avatar" aria-hidden>{ini}</span>
                    <span className="v4-row-main"><b className="v4-strong">{name}</b><span className="v4-small">{sub}</span></span>
                    <span className="v4-offer-rate"><b className="v4-num v4-title v4-gain">{pct}</b><span className="v4-label">كاش باك</span></span>
                  </div>
                ))}
                <div className="v4-offers-more"><Link href="/v4/shops" className="v4-btn v4-btn--second" data-testid="v4-link-deals"><Plus aria-hidden />تصفّح كل المتاجر</Link></div>
              </div>
            </div>
          </div>
        </section>

        <section id="v4-how" aria-labelledby="v4-how-title">
          <div className="v4-wrap">
            <Eyebrow num="05" label="كيف يعمل" />
            <h2 id="v4-how-title" className="v4-section" style={{ marginBottom: "clamp(24px, 5vw, 72px)" }}>ثلاث خطوات.</h2>
            <ol className="v4-steps">{STEPS.map(([n, t, s]) => <li key={n}><b className="v4-num v4-stat-l">{n}</b><span style={{ display: "grid", gap: 8 }}><b className="v4-title">{t}</b><span className="v4-small" style={{ fontSize: 16 }}>{s}</span></span></li>)}</ol>
          </div>
        </section>

        <section className="v4-on-ink v4-cta" aria-labelledby="v4-cta-title">
          <div className="v4-wrap">
            <h2 id="v4-cta-title" className="v4-display">كم ضاع عليك<br />هذا الشهر؟</h2>
            <div className="v4-cta-row">
              <p className="v4-title">يطلع منك ريال… يرجع لك ريال+</p>
              <div><span className="v4-small">مجاناً · بدون تسجيل</span><Link href={START} className="v4-btn v4-btn--accent" onClick={startFromHome("last")} data-testid="v4-button-cta-start"><Plus aria-hidden />احسب ريالك الضائع</Link></div>
            </div>
          </div>
        </section>
      </main>

      <V4Foot />
      <V4Tabs />
    </div>
  );
}
