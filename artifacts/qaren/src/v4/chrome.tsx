import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { CreditCard, LayoutGrid, PieChart, Plus, Repeat, SlidersHorizontal, User } from "lucide-react";
import { SAMPLE_OFFERED, V4_HOME, isClosed } from "@/lib/features";
import { SAMPLE_EVENT, clearSampleFill, guestStartsOver, sampleFilled } from "@/lib/guest";
import { trackEvent } from "@/lib/analytics";
import { loadCommit, saveCommit } from "@/lib/commitments";
import { serviceRefOf } from "@/lib/statement-commitments";
import { loadDaily } from "@/lib/daily";
import { loadAsked } from "@/lib/my-wallet";
import { AddSpendSheet } from "./forms";

/**
 * V4's own header and footer: the same on every V4 page. The older shell is not used on these pages.
 * The site's one start (his statement, then his cards): its own page in the new look since 5 Dec 2026 (v4/start.tsx).
 */
export const V4_START = "/v4/start";
/** Where the V4 home is: the site's own address once it is the home, /v4 while the owner is still looking at it. */
export const V4_ROOT = V4_HOME ? "/" : "/v4";
/**
 * A start from the home page: what the older home's start button did, kept. A visitor without an account starts from
 * the questions every time (the owner, 28 Nov 2026), and the visit counter hears of it under the same name.
 */
export const startFromHome = (from: string) => () => { guestStartsOver(); trackEvent("home_design_wallet", { from }); };
/** Where sign-in is not set up (lib/features.ts), no page offers it: the same rule the older menus follow. */
export const SIGN_IN_OPEN = !isClosed("/sign-in");

/**
 * 6 Dec 2026 (the owner: «ابي الخيارات الاساسي الي تحت ما تظهر الا بعد ما يضغط الزر الاساسي الي بالهوم بيج بالاسود و
 * يرفع كشف الحساب», and «شيل اي ارقام مالها داعي داخل الداشبورد اترك الي بالهوم بيج كمثال»): the app's pages and their
 * menus open once something of his is kept here: his statement read (or his answers), a commitment, a purchase. Before
 * that, a page shows only the way to start, and the home's example is the one place with figures.
 * The statement for trying is no longer offered (lib/features.ts SAMPLE_OFFERED): what it left in a browser goes.
 */
export function hasStarted(): boolean {
  try {
    if (!SAMPLE_OFFERED && sampleFilled()) clearSampleFill();
    yearlyKept();
    return loadAsked() || loadCommit().items.length > 0 || loadDaily().txs.length > 0;
  } catch {
    return false;
  }
}
/**
 * 6 Dec 2026 (the owner's phone: a year of Disney+, 449.90 paid once, followed as 449.90 a month, in «التزاماتك
 * الشهرية» and «يتجدد قريب … اليوم»). What an older reading of a statement kept that way is read again, once: a payment
 * with no plan that is no plan of the catalogue a month but is one a year (lib/statement-commitments.ts serviceRefOf)
 * is that year's plan. A statement read today is already kept so (yearPaidOnce).
 */
function yearlyKept(): void {
  const st = loadCommit();
  let changed = false;
  const items = st.items.map((c) => {
    if (c.ref || c.every !== "month" || c.status !== "active") return c;
    if (serviceRefOf(c.name, c.amount, "month") != null) return c;
    const ref = serviceRefOf(c.name, c.amount, "year");
    if (!ref) return c;
    changed = true;
    // Its next payment was a month after the one paid; a year's plan comes back eleven months after that.
    const next = c.next ? (() => { const [y, m, d] = c.next!.split("-").map(Number); const t = new Date(Date.UTC(y!, m! - 1 + 11, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(Math.min(d!, last)).padStart(2, "0")}`; })() : c.next;
    return { ...c, every: "year" as const, ref, next };
  });
  if (changed) saveCommit({ ...st, items });
}

export function useStarted(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(hasStarted()); }, []);
  return on;
}

export function V4Logo() {
  return (
    <Link href={V4_ROOT} className="v4-logo" aria-label="ريال+" data-testid="v4-logo">
      <span>ريال</span>
      <b aria-hidden>+</b>
    </Link>
  );
}

export function V4Nav({ current }: { current?: "cards" }) {
  const started = useStarted();
  // On the start itself the bar offers no second way to the start (7 Dec 2026: a button that opens the page he is on).
  const [here] = useLocation();
  const onStart = here === V4_START;
  return (
    <header className="v4-nav">
      <div className="v4-wrap">
        <V4Logo />
        <nav className="v4-nav-links" aria-label="أقسام الموقع">
          {started && <>
            <Link href="/v4/dashboard">لوحتي</Link>
            <Link href="/v4/cards" aria-current={current === "cards" ? "page" : undefined}>البطاقات</Link>
            <Link href="/v4/subscriptions">الاشتراكات</Link>
            <Link href="/v4/spending">المصروفات</Link>
          </>}
          <Link href="/how-we-compare">كيف نحسب؟</Link>
        </nav>
        <div className="v4-nav-acts">
          {SIGN_IN_OPEN && <Link href="/sign-in" data-testid="v4-link-sign-in">دخول</Link>}
          {onStart ? <Link href="/" className="v4-btn v4-btn--second" data-testid="v4-link-home">الرئيسية</Link> : <Link href={V4_START} className="v4-btn" onClick={startFromHome("nav")} data-testid="v4-link-start">ابدأ مجاناً</Link>}
        </div>
      </div>
    </header>
  );
}

export function V4Foot() {
  return (
    <footer className="v4-foot v4-on-ink">
      <div className="v4-wrap">
        <div className="v4-foot-top">
          <div className="v4-foot-brand"><V4Logo /><p className="v4-small">ريال+ منصة معلومات ومقارنة، وليست بنكاً أو مستشاراً مالياً.</p></div>
          <ul><li>المنتج</li><li><Link href="/v4/cards">البطاقات</Link></li><li><Link href="/v4/subscriptions">الاشتراكات</Link></li><li><Link href="/v4/dashboard">لوحتي</Link></li><li><Link href="/v4/spending">المصروفات</Link></li></ul>
          <ul><li>ريال+</li><li><Link href="/about">من نحن</Link></li><li><Link href="/how-we-compare">كيف نحسب؟</Link></li><li><Link href="/contact">تواصل معنا</Link></li></ul>
          <ul><li>قانوني</li><li><Link href="/privacy">سياسة الخصوصية</Link></li><li><Link href="/terms">شروط الاستخدام</Link></li></ul>
        </div>
        <div className="v4-foot-bot"><span>© 2026 ريال+</span><span>الأرقام تقديرية حسب ما أدخلته وحسب الأسعار والشروط المنشورة.</span></div>
      </div>
    </footer>
  );
}

/**
 * The app pages' frame, as drawn in Figma (V4 page, «05 Final»): the menu down the side (the right side, in Arabic),
 * a bar on top with the search, the alerts and «أضف مصروف», and the page on the canvas. On a phone the side menu is
 * the bar along the bottom and the top bar carries the page's name.
 *
 * Two things the drawing has and the site does not: «ارفع فاتورة» (no such service yet: drawn, marked «قريباً», and
 * it does nothing) and a name with a city under it (the site asks for neither: it reads «حسابي», or «دخول»).
 */
export type V4Page = "dashboard" | "cards" | "shops" | "subs" | "insights" | "spending" | "profile";
const MENU: { key: V4Page; label: string; href: string; Icon: typeof LayoutGrid }[] = [
  { key: "dashboard", label: "لوحتي", href: "/v4/dashboard", Icon: LayoutGrid },
  { key: "cards", label: "البطاقات", href: "/v4/cards", Icon: CreditCard },
  { key: "subs", label: "الاشتراكات", href: "/v4/subscriptions", Icon: Repeat },
  // 6 Dec 2026, the owner: «ضيف قسم اضافي خليه ادارة المصروفات».
  { key: "spending", label: "المصروفات", href: "/v4/spending", Icon: PieChart },
];

/**
 * The phone's menu at the foot of the screen, for a page that is not one of the app's pages (the home). The owner,
 * 5 Dec 2026: «بالجوال ما عندي قائمه». The drawing's phone home has a logo and a button only, so a phone visitor had
 * no way to the pages but the buttons far down the home. Same five items, same marks as the app pages' own bar.
 */
export function V4Tabs() {
  const started = useStarted();
  if (!started) return null;
  return (
    <nav className="v4-tabbar" aria-label="القائمة" data-testid="v4-home-tabs">
      {MENU.map(({ key, label, href, Icon }) => <Link key={key} href={href} data-testid={`v4-tabs-${key}`}><Icon aria-hidden /><span>{label}</span></Link>)}
    </nav>
  );
}

/**
 * While the statement for trying fills the site, every app page says so at its top, in the words the older pages
 * used (components/rp/sample-bar.tsx), with the way to his own figures: what it filled leaves, and the start opens.
 */
function SampleNote() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const read = () => setOn(sampleFilled());
    read();
    window.addEventListener(SAMPLE_EVENT, read);
    return () => window.removeEventListener(SAMPLE_EVENT, read);
  }, []);
  if (!on) return null;
  return (
    <aside className="v4-mod v4-samplenote" role="note" data-testid="v4-sample-note">
      <p><b className="v4-strong">تجربة:</b> هذي أرقام الكشف التجريبي، مو أرقامك.</p>
      <button type="button" className="v4-btn v4-btn--second" onClick={() => { trackEvent("statement_sample_own", { from: "bar" }); clearSampleFill(); window.location.assign(V4_START); }} data-testid="v4-button-sample-own">ابدأ بكشفي أنا</button>
    </aside>
  );
}

export function V4App({ current, title, testId, children }: { current: V4Page; title: string; testId: string; children: ReactNode }) {
  const [adding, setAdding] = useState(false);
  // null while this browser's keeping is read; «حسابي» stays open (what is kept, and its clearing).
  const [started, setStarted] = useState<boolean | null>(null);
  useEffect(() => { setStarted(current === "profile" || hasStarted()); }, [current]);
  const shut = started === false;
  // Windows that open over the page (the statement, his cards) are drawn outside it: this mark lets them take the page's look.
  useEffect(() => { const root = document.documentElement; root.classList.add("v4-on"); return () => root.classList.remove("v4-on"); }, []);
  const menu = (where: "side" | "tabs") => MENU.map(({ key, label, href, Icon }) => (
    <Link key={key} href={href} aria-current={key === current ? "page" : undefined} data-testid={`v4-${where}-${key}`}><Icon aria-hidden /><span>{label}</span></Link>
  ));
  return (
    <div className={`v4 v4-app${shut ? " v4-app--shut" : ""}`} dir="rtl" data-testid={testId}>
      <aside className="v4-side">
       <div className="v4-side-in">
        <div className="v4-side-brand"><V4Logo /></div>
        <nav className="v4-side-nav" aria-label="القائمة">
          <p className="v4-label">القائمة</p>
          {!shut && menu("side")}
        </nav>
        <div className="v4-side-foot">
          {/* «حسابي» is the V4 page of what this browser keeps for him: it is open to a visitor too, so it shows where sign-in is closed. */}
          <Link href="/v4/profile" className="v4-side-user" aria-current={current === "profile" ? "page" : undefined} data-testid="v4-side-account">
            <span className="v4-avatar" aria-hidden><User /></span>
            <b className="v4-strong">حسابي</b>
            <SlidersHorizontal aria-hidden />
          </Link>
        </div>
       </div>
      </aside>
      <div className="v4-main">
        <header className="v4-topbar">
          <b className="v4-topbar-title">{title}</b>
          <div className="v4-topbar-acts">
            {/* On a phone the menu at the side is not shown: «حسابي» is reached from here (the drawing keeps it at the top of the phone's dashboard). */}
            <Link href="/v4/profile" className="v4-iconbtn v4-only-phone" aria-label="حسابي" aria-current={current === "profile" ? "page" : undefined} data-testid="v4-link-profile"><User aria-hidden /></Link>
            {/* A purchase by his hand: a window on this page (v4/forms.tsx). On a phone, where the drawing has no such button, it is the one way to add one. */}
            {!shut && <button type="button" className="v4-btn v4-only-desk" onClick={() => setAdding(true)} data-testid="v4-link-add-spend"><Plus aria-hidden />أضف مصروف</button>}
          </div>
        </header>
        <main className="v4-content">
          {shut ? (
            <div className="v4-mod v4-empty v4-gate" data-testid="v4-gate">
              <h1 className="v4-title">ارفع كشف حسابك أول</h1>
              <p className="v4-dek">نقرأه على جهازك، وتطلع لك هنا أرقامك أنت: كم ترجّع، وبطاقاتك، واشتراكاتك، ومصروفاتك.</p>
              <Link href={V4_START} className="v4-btn" onClick={startFromHome("app-gate")} data-testid="v4-gate-start">احسب ريالك الضائع</Link>
            </div>
          ) : started ? <><SampleNote />{children}</> : null}
        </main>
      </div>
      {!shut && <nav className="v4-tabbar" aria-label="القائمة">{menu("tabs")}</nav>}
      {/* What he adds is read by the page under it when it opens: it opens again. */}
      <AddSpendSheet open={adding} onOpenChange={setAdding} onSaved={() => window.location.reload()} />
    </div>
  );
}
