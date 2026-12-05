import type { CSSProperties, ReactNode } from "react";
import { Link } from "wouter";
import { ArrowLeft, Bell, Check, CheckCircle2, ChevronDown, Dumbbell, Fuel, Info, MapPin, Play, Plus, ShoppingBag, ShoppingCart, Smartphone, TrendingDown, Upload, Utensils, Wifi } from "lucide-react";
import "./v4.css";

/**
 * V4 home (5 Dec 2026): the home page the owner picked in Figma («الهجين»), built as a new page. It does not use the
 * older shell or the older home's parts. Every figure on it is one worked example, said so on the page («مثال»): the
 * same example the Figma page tells (a month of 8,000 riyals). The real figures are on the pages its buttons open.
 */

const css = (vars: Record<string, string | number>) => vars as CSSProperties;
const START = "/my-wallet";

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

function Logo() {
  return (
    <Link href="/" className="v4-logo" aria-label="ريال+" data-testid="v4-logo">
      <span>ريال</span>
      <b aria-hidden>+</b>
    </Link>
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
  { icon: <ShoppingCart />, cat: "البقالة", spend: "2,200 ر.س في الشهر", w: "100%", bank: "var(--v4-ink)", card: "كاش باك البقالة", rate: "5%" },
  { icon: <Utensils />, cat: "المطاعم", spend: "1,450 ر.س في الشهر", w: "66%", bank: "var(--v4-gain)", card: "كاش باك المطاعم", rate: "5%" },
  { icon: <ShoppingBag />, cat: "التسوق أونلاين", spend: "1,800 ر.س في الشهر", w: "82%", bank: "var(--v4-indigo)", card: "بطاقة التسوق", rate: "2%" },
  { icon: <Fuel />, cat: "الوقود", spend: "600 ر.س في الشهر", w: "27%", bank: "var(--v4-ink)", card: "كاش باك البقالة", rate: "1%" },
];
const WEEK: [string, string, string, boolean][] = [["السبت", "س", "5", false], ["الأحد", "ح", "6", false], ["الاثنين", "ن", "7", false], ["الثلاثاء", "ث", "8", true], ["الأربعاء", "ر", "9", false], ["الخميس", "خ", "10", true], ["الجمعة", "ج", "11", false]];
const DUES: { icon: ReactNode; name: string; when: string; tag?: [string, string]; amount: string; note?: boolean }[] = [
  { icon: <Dumbbell />, name: "النادي الرياضي", when: "يتجدد الثلاثاء 8 ديسمبر", tag: ["warn", "بعد 3 أيام"], amount: "350" },
  { icon: <Wifi />, name: "الإنترنت المنزلي", when: "يتجدد 10 ديسمبر", amount: "299" },
  { icon: <Smartphone />, name: "باقة الجوال", when: "يتجدد 14 ديسمبر", tag: ["gain", "بديل أرخص بـ 111"], amount: "225", note: true },
  { icon: <Play />, name: "البث الترفيهي", when: "يتجدد 21 ديسمبر", amount: "56" },
];
const CATS: [string, string, string, boolean][] = [["المطاعم", "285 من 1,200", "23.75%", true], ["البقالة", "450 من 2,200", "20.45%", false], ["التسوق أونلاين", "325 من 1,800", "18.06%", false], ["الوقود", "140 من 600", "23.33%", false]];
const OFFERS: [string, string, string, string][] = [["م", "مطعم الديوان", "مطاعم · حتى 31 ديسمبر", "10%"], ["س", "سوبرماركت الحي", "بقالة · كل جمعة", "6%"], ["ط", "محطة الطريق", "وقود · عرض دائم", "3%"], ["ق", "مقهى الزاوية", "مقاهي · نهاية الأسبوع", "8%"]];
const STEPS: [string, string, string][] = [["01", "جاوب عن صرفك", "أربع ضغطات، بدون تسجيل."], ["02", "شوف كم ضاع ووين", "رقم واحد، وتحته الأسباب."], ["03", "امشِ على الخطة", "كل خطوة صفحة وحدة وزر واحد."]];

export default function V4Home() {
  return (
    <div className="v4" dir="rtl" data-testid="v4-home">
      <header className="v4-nav">
        <div className="v4-wrap">
          <Logo />
          <nav className="v4-nav-links" aria-label="أقسام الموقع">
            <Link href="/my-wallet">البطاقات</Link>
            <Link href="/commitments">الاشتراكات</Link>
            <Link href="/daily">الصرف اليومي</Link>
            <Link href="/deals">المتاجر</Link>
            <Link href="/how-we-compare">كيف نحسب؟</Link>
          </nav>
          <div className="v4-nav-acts">
            <Link href="/sign-in" data-testid="v4-link-sign-in">دخول</Link>
            <Link href={START} className="v4-btn" data-testid="v4-link-start">ابدأ مجاناً</Link>
          </div>
        </div>
      </header>

      <main>
        <section className="v4-hero" aria-labelledby="v4-hero-title">
          <div className="v4-wrap">
            <div className="v4-hero-top">
              <h1 id="v4-hero-title" className="v4-display"><span className="v4-tone">وين يضيع</span><br />ريالك؟</h1>
              <div className="v4-hero-side">
                <p className="v4-lead">ريال+ يجمع بطاقاتك واشتراكاتك وصرفك اليومي في مكان واحد، ويحسب لك كم يرجع لك كل شهر.</p>
                <div className="v4-hero-acts">
                  <Link href={START} className="v4-btn" data-testid="v4-button-hero-start"><Plus aria-hidden />احسب ريالك الضائع</Link>
                  <a href="#v4-how" className="v4-btn v4-btn--second">شوف كيف يعمل</a>
                </div>
                <ul className="v4-trust">
                  {["بدون تسجيل", "بدون أرقام بطاقات", "ترتيب غير مدفوع"].map((t) => <li key={t}><Check aria-hidden />{t}</li>)}
                </ul>
              </div>
            </div>
            <div className="v4-stage">
              <div className="v4-window" data-testid="v4-hero-window">
                <div className="v4-window-head">
                  <b className="v4-strong">لوحتي</b>
                  <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}><Example /><span className="v4-tag">نوفمبر 2026 <ChevronDown aria-hidden width={14} height={14} /></span></span>
                </div>
                <div className="v4-window-body">
                  <div className="v4-pane">
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <span className="v4-small">ريالك الضائع هذا الشهر</span>
                      <span className="v4-tag v4-tag--gain">أقل بـ 44 عن أكتوبر</span>
                    </div>
                    <span className="v4-amount"><b className="v4-num v4-stat-l">611</b><span className="v4-title v4-tone">ر.س</span></span>
                    <div className="v4-split" aria-hidden>{LEAKS.map((l) => <i key={l.label} style={css({ "--c": l.c, "--f": l.value })} />)}</div>
                    <ul className="v4-legend">
                      {LEAKS.map((l) => <li key={l.label}><i className="v4-dot" style={css({ "--c": l.c })} aria-hidden /><span className="v4-small">{l.label}</span><b className="v4-num v4-strong">{l.value}</b></li>)}
                    </ul>
                  </div>
                  <div className="v4-pane">
                    <ul className="v4-bars" aria-hidden>{MONTHS.map(([m, h]) => <li key={m}><i style={css({ "--h": h })} /><span className="v4-label">{m}</span></li>)}</ul>
                    <div className="v4-plan">
                      <span className="v4-label"><CheckCircle2 aria-hidden />خطة الاسترجاع · 4 خطوات</span>
                      <span className="v4-amount"><b className="v4-num v4-strong v4-gain" style={{ fontSize: 20 }}>+519</b><span className="v4-unit">ر.س</span></span>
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
            <h2 id="v4-eq-title" className="v4-section" style={{ marginBottom: "clamp(24px, 3.9vw, 56px)" }}>ثلاث تسريبات. <span className="v4-tone">رقم واحد.</span></h2>
            <div className="v4-mod" data-testid="v4-equation">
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
              <div className="v4-intro-side"><p className="v4-lead">نرتّب محفظتك حسب صرفك، ونقول لك أي بطاقة تطلّع عند كل متجر.</p><Link href="/my-wallet" className="v4-btn v4-btn--second" data-testid="v4-link-cards"><Plus aria-hidden />قارن البطاقات</Link></div>
            </div>
            <div className="v4-mod" data-testid="v4-cards-table">
              <div className="v4-wallet" aria-hidden>
                <div className="v4-bank">كاش باك البقالة</div>
                <div className="v4-bank" style={css({ "--bank": "var(--v4-gain)" })}>كاش باك المطاعم</div>
                <div className="v4-bank" style={css({ "--bank": "var(--v4-indigo)" })}>بطاقة التسوق</div>
              </div>
              <div className="v4-mod-head"><h3 className="v4-title">أفضل بطاقة لكل فئة</h3><span style={{ display: "inline-flex", gap: 8 }}><Example /><span className="v4-tag">حسب صرفك</span></span></div>
              {BEST.map((r) => (
                <div className="v4-row" key={r.cat}>
                  <span className="v4-icon" aria-hidden>{r.icon}</span>
                  <span className="v4-row-main" style={{ flex: "0 0 170px" }}><b className="v4-strong">{r.cat}</b><span className="v4-small">{r.spend}</span></span>
                  <span className="v4-spendbar" aria-hidden><i style={css({ "--w": r.w })} /></span>
                  <span className="v4-cardname"><i className="v4-chip" style={css({ "--bank": r.bank })} aria-hidden />{r.card}</span>
                  <b className="v4-rate v4-num">{r.rate}</b>
                </div>
              ))}
              <div className="v4-total">
                <b className="v4-strong">كاش باك في الشهر</b>
                <s className="v4-num">74</s><ArrowLeft aria-hidden />
                <span className="v4-amount"><b className="v4-num v4-stat v4-gain">224</b><span className="v4-unit">ر.س</span></span>
                <span className="v4-tag v4-tag--gain"><span className="v4-num">+150</span>&nbsp;كل شهر</span>
              </div>
            </div>
          </div>
        </section>

        <section className="v4-on-canvas" aria-labelledby="v4-subs-title">
          <div className="v4-wrap">
            <div className="v4-intro">
              <div><Eyebrow num="02" label="الاشتراكات والالتزامات" /><h2 id="v4-subs-title" className="v4-section">كل التزاماتك<br /><span className="v4-tone">في صفحة واحدة.</span></h2></div>
              <div className="v4-intro-side"><p className="v4-lead">نذكّرك قبل كل تجديد، ونوريك البديل الأرخص لنفس الخدمة.</p><Link href="/commitments" className="v4-btn v4-btn--second" data-testid="v4-link-subs"><Plus aria-hidden />تابع اشتراكاتك</Link></div>
            </div>
            <div className="v4-mod" data-testid="v4-subs-table">
              <div className="v4-mod-head"><div><p className="v4-small">التزاماتك الشهرية</p><Amount value="2,808" className="v4-stat" /></div><span style={{ display: "inline-flex", gap: 8 }}><Example /><span className="v4-tag">7 التزامات</span></span></div>
              <ul className="v4-week">{WEEK.map(([day, short, d, due]) => <li key={day} className={due ? "is-due" : undefined}><span><b>{day}</b><i>{short}</i></span><span className="v4-num" style={{ color: "inherit", fontSize: "inherit" }}>{d}</span></li>)}</ul>
              {DUES.map((r) => (
                <div key={r.name}>
                  <div className="v4-row">
                    <span className="v4-icon" aria-hidden>{r.icon}</span>
                    <span className="v4-row-main"><b className="v4-strong">{r.name}</b><span className="v4-small">{r.when}</span></span>
                    {r.tag && <span className={`v4-tag v4-tag--${r.tag[0]}`}>{r.tag[1]}</span>}
                    <Amount value={r.amount} />
                  </div>
                  {r.note && <p className="v4-note"><TrendingDown aria-hidden /><b className="v4-strong v4-gain">نفس الباقة بسعر أقل</b><span className="v4-small" style={{ color: "var(--v4-ink)" }}>توفّر 111 ر.س كل شهر</span></p>}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="v4-on-ink" aria-labelledby="v4-spend-title">
          <div className="v4-wrap">
            <div className="v4-intro">
              <div><Eyebrow num="03" label="الصرف اليومي" /><h2 id="v4-spend-title" className="v4-section">تعرف نهاية الشهر<br /><span className="v4-tone">قبل ما تجي.</span></h2></div>
              <div className="v4-intro-side"><p className="v4-lead">نتابع صرفك يوم بيوم، وننبّهك قبل ما تتجاوز الميزانية.</p><Link href="/daily" className="v4-btn v4-btn--inverse" data-testid="v4-link-daily"><Plus aria-hidden />تابع صرفك</Link></div>
            </div>
            <div className="v4-mod" data-testid="v4-spend-chart">
              <div className="v4-mod-head"><div><p className="v4-small">صرف ديسمبر</p><span className="v4-amount"><b className="v4-num v4-stat">1,300</b><span className="v4-unit">من 8,100 ر.س</span></span></div><span style={{ display: "inline-flex", gap: 8 }}><Example /><span className="v4-tag v4-tag--gain">اليوم 5 من 31</span></span></div>
              <div className="v4-spend-body">
                <div className="v4-chart">
                  <svg viewBox="0 0 792 300" role="img" aria-label="الصرف الفعلي 1,300 حتى اليوم 5، والمتوقع 8,060 بنهاية الشهر، والميزانية 8,100">
                    {[75, 150, 225, 299.5].map((y) => <path key={y} d={`M0 ${y}H792`} stroke="rgb(255 255 255 / .16)" />)}
                    <path d="M686.4 0V300" stroke="rgb(255 255 255 / .16)" strokeDasharray="3 5" />
                    <path d="M0 17.4H792" stroke="#FDB022" strokeWidth="1.5" strokeDasharray="2 6" strokeLinecap="round" />
                    <path d="M792 300Q380 235 0 10.5" stroke="rgb(255 255 255 / .6)" strokeWidth="1.5" fill="none" />
                    <path d="M686.4 254.7L0 18.8" stroke="rgb(255 255 255 / .72)" strokeWidth="1.5" strokeDasharray="5 6" strokeLinecap="round" />
                    <path d="M792 300L686.4 254.7V300Z" fill="rgb(255 255 255 / .12)" />
                    <path d="M792 300L686.4 254.7" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
                    <circle cx="686.4" cy="254.7" r="6" fill="#fff" stroke="#0B0F14" strokeWidth="2.5" />
                  </svg>
                  <div className="v4-axis v4-label v4-num" aria-hidden>{["31", "24", "16", "8", "1"].map((d) => <span key={d}>{d}</span>)}</div>
                  <ul className="v4-keys v4-label">
                    <li><i aria-hidden />الصرف الفعلي</li>
                    <li><i style={css({ "--s": "dashed", "--c": "rgb(255 255 255 / .72)" })} aria-hidden />المتوقع 8,060</li>
                    <li><i style={css({ "--s": "dashed", "--c": "#FDB022" })} aria-hidden />الميزانية 8,100</li>
                    <li><i style={css({ "--c": "rgb(255 255 255 / .6)" })} aria-hidden />نوفمبر 8,300</li>
                  </ul>
                </div>
                <ul className="v4-cats">
                  <li><h3 className="v4-title">ميزانية الفئات</h3></li>
                  {CATS.map(([n, v, w, hot]) => <li key={n}><span><b className="v4-strong">{n}</b><span className="v4-small">{v}</span></span><span className="v4-track" aria-hidden><i style={css({ "--w": w, ...(hot ? { "--c": "var(--v4-amber)" } : {}) })} /></span></li>)}
                </ul>
              </div>
              <p className="v4-insight"><Info aria-hidden /><b className="v4-strong">على هذا المعدل</b><span className="v4-small">تنتهي ميزانية المطاعم يوم 21، قبل نهاية الشهر بعشرة أيام.</span></p>
            </div>
          </div>
        </section>

        <section aria-labelledby="v4-cash-title">
          <div className="v4-wrap">
            <Eyebrow num="04" label="المتاجر والعروض" />
            <h2 id="v4-cash-title" className="v4-section" style={{ marginBottom: "clamp(24px, 4.4vw, 64px)" }}>كاش باك من فاتورتك.</h2>
            <div className="v4-cash">
              <div className="v4-receipt-panel v4-on-ink" data-testid="v4-receipt">
                <div className="v4-receipt-copy">
                  <span className="v4-tag v4-tag--gain">كاش باك</span>
                  <h3 className="v4-stat">ارفع الفاتورة.<br /><span className="v4-tone">الكاش باك يوصلك.</span></h3>
                  <p className="v4-small">اشترِ من متجر شريك، صوّر الفاتورة، ويوصلك الكاش باك خلال ثلاثة أيام.</p>
                  <Link href="/deals" className="v4-btn v4-btn--inverse" data-testid="v4-link-receipt"><Upload aria-hidden />ارفع فاتورة</Link>
                </div>
                <div className="v4-receipt" aria-label="مثال فاتورة">
                  <div><b className="v4-strong">مقهى الزاوية</b><span className="v4-label">5 ديسمبر</span></div>
                  <hr />
                  <ul style={{ display: "grid", gap: 14 }}>
                    {[["قهوة مختصة ×2", "46.00"], ["كرواسون", "18.00"], ["ضريبة 15%", "9.60"]].map(([a, b]) => <li key={a}><span className="v4-small">{a}</span><b className="v4-num v4-strong">{b}</b></li>)}
                  </ul>
                  <hr />
                  <div><b className="v4-strong">الإجمالي</b><b className="v4-num v4-strong" style={{ fontSize: 20 }}>73.60</b></div>
                  <div className="v4-back"><span>كاش باك 8%</span><span className="v4-num">+5.89</span></div>
                </div>
              </div>
              <div className="v4-mod" data-testid="v4-offers">
                <div className="v4-mod-head" style={{ alignItems: "flex-start" }}><div><h3 className="v4-title">عروض المتاجر</h3><p className="v4-small">ادفع بالبطاقة الصح وخذ أعلى خصم</p></div><span className="v4-tag"><MapPin aria-hidden width={14} height={14} />&nbsp;الرياض</span></div>
                {OFFERS.map(([ini, name, sub, pct]) => (
                  <div className="v4-row" key={name}>
                    <span className="v4-avatar" aria-hidden>{ini}</span>
                    <span className="v4-row-main"><b className="v4-strong">{name}</b><span className="v4-small">{sub}</span></span>
                    <span className="v4-offer-rate"><b className="v4-num v4-title v4-gain">{pct}</b><span className="v4-label">كاش باك</span></span>
                  </div>
                ))}
                <div className="v4-row"><Link href="/deals" className="v4-btn v4-btn--second" data-testid="v4-link-deals"><Plus aria-hidden />تصفّح كل المتاجر</Link><Example /></div>
              </div>
            </div>
          </div>
        </section>

        <section id="v4-how" aria-labelledby="v4-how-title" style={{ paddingTop: 0 }}>
          <div className="v4-wrap">
            <Eyebrow num="05" label="كيف يعمل" />
            <h2 id="v4-how-title" className="v4-section" style={{ marginBottom: "clamp(24px, 5vw, 72px)" }}>ثلاث خطوات.</h2>
            <ol className="v4-steps">{STEPS.map(([n, t, s]) => <li key={n}><b className="v4-num v4-stat-l">{n}</b><span style={{ display: "grid", gap: 8 }}><b className="v4-title">{t}</b><span className="v4-small" style={{ fontSize: 16 }}>{s}</span></span></li>)}</ol>
          </div>
        </section>

        <section className="v4-on-ink" aria-labelledby="v4-cta-title">
          <div className="v4-wrap">
            <h2 id="v4-cta-title" className="v4-display">كم ضاع عليك<br />هذا الشهر؟</h2>
            <div className="v4-cta-row">
              <p className="v4-title">يطلع منك ريال… يرجع لك ريال+</p>
              <div><span className="v4-small">مجاناً · بدون تسجيل</span><Link href={START} className="v4-btn v4-btn--accent" data-testid="v4-button-cta-start"><Plus aria-hidden />احسب ريالك الضائع</Link></div>
            </div>
          </div>
        </section>
      </main>

      <footer className="v4-foot v4-on-ink">
        <div className="v4-wrap">
          <div className="v4-foot-top">
            <div className="v4-foot-brand"><Logo /><p className="v4-small">ريال+ منصة معلومات ومقارنة، وليست بنكاً أو مستشاراً مالياً.</p></div>
            <ul><li>المنتج</li><li><Link href="/my-wallet">البطاقات</Link></li><li><Link href="/commitments">الاشتراكات</Link></li><li><Link href="/daily">الصرف اليومي</Link></li><li><Link href="/deals">المتاجر</Link></li></ul>
            <ul><li>ريال+</li><li><Link href="/about">من نحن</Link></li><li><Link href="/how-we-compare">كيف نحسب؟</Link></li><li><Link href="/contact">تواصل معنا</Link></li></ul>
            <ul><li>قانوني</li><li><Link href="/privacy">سياسة الخصوصية</Link></li><li><Link href="/terms">شروط الاستخدام</Link></li></ul>
          </div>
          <div className="v4-foot-bot"><span>© 2026 ريال+</span><span>الأرقام تقديرية حسب ما أدخلته وحسب الأسعار والشروط المنشورة.</span></div>
        </div>
      </footer>
    </div>
  );
}
