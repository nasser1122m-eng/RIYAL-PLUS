import { Link } from "wouter";

/** V4's own header and footer: the same on every V4 page. The older shell is not used on these pages. */
export const V4_START = "/my-wallet";

export function V4Logo() {
  return (
    <Link href="/" className="v4-logo" aria-label="ريال+" data-testid="v4-logo">
      <span>ريال</span>
      <b aria-hidden>+</b>
    </Link>
  );
}

export function V4Nav({ current }: { current?: "cards" }) {
  return (
    <header className="v4-nav">
      <div className="v4-wrap">
        <V4Logo />
        <nav className="v4-nav-links" aria-label="أقسام الموقع">
          <Link href="/v4/cards" aria-current={current === "cards" ? "page" : undefined}>البطاقات</Link>
          <Link href="/commitments">الاشتراكات</Link>
          <Link href="/daily">الصرف اليومي</Link>
          <Link href="/deals">المتاجر</Link>
          <Link href="/how-we-compare">كيف نحسب؟</Link>
        </nav>
        <div className="v4-nav-acts">
          <Link href="/sign-in" data-testid="v4-link-sign-in">دخول</Link>
          <Link href={V4_START} className="v4-btn" data-testid="v4-link-start">ابدأ مجاناً</Link>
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
          <ul><li>المنتج</li><li><Link href="/v4/cards">البطاقات</Link></li><li><Link href="/commitments">الاشتراكات</Link></li><li><Link href="/daily">الصرف اليومي</Link></li><li><Link href="/deals">المتاجر</Link></li></ul>
          <ul><li>ريال+</li><li><Link href="/about">من نحن</Link></li><li><Link href="/how-we-compare">كيف نحسب؟</Link></li><li><Link href="/contact">تواصل معنا</Link></li></ul>
          <ul><li>قانوني</li><li><Link href="/privacy">سياسة الخصوصية</Link></li><li><Link href="/terms">شروط الاستخدام</Link></li></ul>
        </div>
        <div className="v4-foot-bot"><span>© 2026 ريال+</span><span>الأرقام تقديرية حسب ما أدخلته وحسب الأسعار والشروط المنشورة.</span></div>
      </div>
    </footer>
  );
}
