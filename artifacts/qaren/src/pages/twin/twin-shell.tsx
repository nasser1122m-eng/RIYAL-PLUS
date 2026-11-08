import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Menu, Search, X } from "lucide-react";
import { isComingSoon } from "@/lib/features";
import "./twin.css";

/**
 * «التوأم» — a second look for Riyal+ (owner's request, 6 Nov 2026): indigo design from his reference images,
 * on /v2 only, sharing the same data and pages. The current site stays as it is until he picks one.
 */
const NAV: { href: string; label: string }[] = [
  { href: "/v2", label: "الرئيسية" },
  { href: "/v2/cards", label: "البطاقات الائتمانية" },
  { href: "/loans", label: "التمويل" },
  { href: "/insurance", label: "التأمين" },
  { href: "/offers", label: "العروض" },
  { href: "/investments", label: "الاستثمار" },
];

export function TwinLogo() {
  return (
    <span className="tw-logo" aria-label="ريال+">
      Riyal<b>+</b>
    </span>
  );
}

export function TwinShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [open, setOpen] = useState(false);
  return (
    <div className="tw" dir="rtl">
      <header className="tw-head">
        <div className="tw-wrap tw-head-in">
          <Link href="/v2" className="tw-brand" data-testid="twin-logo"><TwinLogo /></Link>
          <nav className={`tw-nav${open ? " is-open" : ""}`} aria-label="القائمة">
            {NAV.map((n) => {
              const soon = isComingSoon(n.href);
              const active = location === n.href;
              return soon ? (
                <span key={n.href} className="tw-nav-link is-soon">{n.label}<em>قريباً</em></span>
              ) : (
                <Link key={n.href} href={n.href} className={`tw-nav-link${active ? " is-active" : ""}`} onClick={() => setOpen(false)}>{n.label}</Link>
              );
            })}
          </nav>
          <div className="tw-head-actions">
            <Link href="/search" className="tw-icon-btn" aria-label="ابحث"><Search size={20} /></Link>
            <Link href="/sign-in" className="tw-btn tw-btn--ghost">تسجيل الدخول</Link>
            <Link href="/sign-up" className="tw-btn tw-btn--solid">إنشاء حساب</Link>
            <button type="button" className="tw-icon-btn tw-menu" aria-label="القائمة" onClick={() => setOpen((v) => !v)}>{open ? <X size={22} /> : <Menu size={22} />}</button>
          </div>
        </div>
      </header>
      <main>{children}</main>
      <footer className="tw-foot">
        <div className="tw-wrap tw-foot-in">
          <TwinLogo />
          <p>نقارن البطاقات والتمويل والاستثمار بالأرقام المنشورة من البنوك. القرار لك.</p>
          <Link href="/" className="tw-foot-link">التصميم الحالي ←</Link>
        </div>
      </footer>
    </div>
  );
}
