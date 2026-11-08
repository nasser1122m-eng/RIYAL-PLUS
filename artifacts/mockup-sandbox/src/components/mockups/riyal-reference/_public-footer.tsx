import { Link } from "./_local-state";
import { ArrowLeft } from "lucide-react";

const columns = [
  { title: "استكشف", links: [["البطاقات", "/cards"], ["العروض", "/offers"], ["السفر", "/travel"], ["الاستثمار", "/investments"], ["البنوك", "/banks"], ["الحاسبات", "/calculators"]] },
  { title: "تعلّم وقارن", links: [["المعرفة", "/learn"], ["قارن البطاقات", "/compare"], ["أفضل بطاقة لك", "/best-card"], ["كيف نقارن؟", "/how-we-compare"], ["الشركات", "/companies"]] },
  { title: "حسابك", links: [["صمّم محفظتك", "/wallet"], ["بطاقاتي", "/account/cards"], ["المفضلة", "/favorites"], ["حسابي", "/account"], ["تسجيل الدخول", "/sign-in"], ["إنشاء حساب", "/sign-up"]] },
];

export function PublicFooter() {
  return <div className="nr nr-site-footer">
    <div className="nr-footnote">
      ريال+ منصة معلومات ومقارنة وليست بنكاً أو مستشاراً مالياً. المعلومات لأغراض التوعية والمقارنة ولا تمثل توصية ائتمانية أو استثمارية.
      قد تختلف الشروط والأهلية والرسوم، وقد تتغير في أي وقت. تحقق دائماً من أحدث التفاصيل لدى الجهة المصدرة أو المنصة الرسمية.
      الاستثمار ينطوي على مخاطر، بما في ذلك احتمال خسارة رأس المال.
    </div>
    <footer className="nr-footer">
      <div className="nr-footer-main nr-container">
        <div className="nr-footer-brand">
          <Link className="nr-logo" href="/" aria-label="ريال+">ريال<span>+</span></Link>
          <p>معلومات مالية أوضح، تساعدك تختار على فهم.</p>
          <Link className="nr-footer-compare" href="/how-we-compare">منهجية المقارنة <ArrowLeft size={15} aria-hidden /></Link>
        </div>
        {columns.map(({ title, links }) => <nav className="nr-footer-col" key={title} aria-label={title}>
          <h3>{title}</h3>
          {links.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
        </nav>)}
      </div>
      <div className="nr-footer-bottom nr-container">
        <span>© {new Date().getFullYear()} ريال+ — جميع الحقوق محفوظة.</span>
        <span>المعلومات تتغير، راجع المصادر الرسمية دائماً.</span>
      </div>
    </footer>
  </div>;
}
