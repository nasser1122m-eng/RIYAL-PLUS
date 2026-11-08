import type { ReactNode } from "react";
import { ChevronDown, Menu, Search } from "lucide-react";
import "./shell.css";

const NAV = ["البطاقات", "العروض", "الاستثمار", "السفر", "الأدوات", "المعرفة", "البنوك والشركات"];

/** Static preview of the shared public header (DESIGN §4.1). Identical on every page. */
export function Header({ current }: { current?: string }) {
  return (
    <header className="v2-header">
      <div className="v2-header-in">
        <button type="button" className="v2-icon-btn v2-only-phone" aria-label="القائمة">
          <Menu size={24} aria-hidden />
        </button>
        <a href="#" className="v2-wordmark" aria-label="ريال+">ريال<span>+</span></a>
        <nav aria-label="التنقل الرئيسي" className="v2-nav">
          {NAV.map((n) => (
            <a key={n} href="#" className="v2-nav-item" aria-current={n === current ? "page" : undefined}>
              {n}
              <ChevronDown size={16} aria-hidden />
            </a>
          ))}
        </nav>
        <div className="v2-header-actions">
          <button type="button" className="v2-icon-btn" aria-label="ابحث">
            <Search size={22} aria-hidden />
          </button>
          <a href="#" className="v2-btn v2-btn-secondary v2-btn-sm v2-only-desk">تسجيل الدخول</a>
          <a href="#" className="v2-btn v2-btn-primary v2-btn-sm">أنشئ حساباً</a>
        </div>
      </div>
    </header>
  );
}

const FOOTER_COLS: [string, string[]][] = [
  ["البطاقات", ["كل البطاقات", "كاش باك", "سفر وأميال", "بدون رسوم سنوية", "قارن البطاقات"]],
  ["العروض والاستثمار", ["كل العروض", "الشركات", "منصات الاستثمار", "قارن المنصات"]],
  ["الأدوات", ["أفضل بطاقة لك", "صمّم محفظتك", "الحاسبات", "جاهز للسفر"]],
  ["المعرفة والحساب", ["المقالات", "منهجية المقارنة", "المفضلة", "حسابي"]],
];

/** Static preview of the shared public footer (DESIGN §4.3). */
export function Footer() {
  return (
    <footer className="v2-footer on-dark">
      <div className="v2-container">
        <div className="v2-footer-top">
          <div className="v2-footer-brand">
            <span className="v2-wordmark v2-wordmark--dark">ريال<span>+</span></span>
            <p>مقارنة بطاقات وعروض ومنصات استثمار سعودية بأرقام منشورة، وحساب قيمتها على إنفاقك.</p>
            <a href="#" className="v2-footer-link">منهجية المقارنة</a>
          </div>
          {FOOTER_COLS.map(([title, links]) => (
            <div key={title} className="v2-footer-col">
              <h2>{title}</h2>
              <ul>
                {links.map((l) => <li key={l}><a href="#" className="v2-footer-link">{l}</a></li>)}
              </ul>
            </div>
          ))}
        </div>
        <p className="v2-footer-disclaimer">
          تحقق من أحدث التفاصيل لدى الجهة المصدرة. المعلومات المعروضة مأخوذة من مصادر البنوك والشركات المنشورة وقد تتغير دون إشعار. الاستثمار ينطوي على مخاطر وقد تخسر جزءاً من رأس المال.
        </p>
        <div className="v2-footer-legal">
          <span>© 2026 ريال+</span>
          <span>المعلومات تتغير، راجع المصادر الرسمية دائماً</span>
        </div>
      </div>
    </footer>
  );
}

export function Page({ children, current }: { children: ReactNode; current?: string }) {
  return (
    <div className="rp-v2" dir="rtl" lang="ar">
      <Header current={current} />
      <main>{children}</main>
      <Footer />
    </div>
  );
}
