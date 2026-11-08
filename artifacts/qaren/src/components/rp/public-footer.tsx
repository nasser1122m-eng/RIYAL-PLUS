import { Link } from "wouter";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { COMPANY } from "@/lib/company";
import { CARD_CATEGORY_LABELS, INSURANCE_TYPE_LABELS, INVESTMENT_TYPE_LABELS, LOAN_TYPE_LABELS } from "@/lib/labels";
import { BUSINESS_ENABLED, INSURANCE_ENABLED } from "@/lib/features";
import { SoonRibbon } from "./soon";

const columns = [
  { title: "البطاقات", links: [["كل البطاقات", "/cards"], ...Object.entries(CARD_CATEGORY_LABELS).map(([key, label]) => [label, `/cards?category=${key}`])] },
  { title: "العروض والاستثمار", links: [["العروض", "/offers"], ["الاستثمار", "/investments"], ...Object.entries(INVESTMENT_TYPE_LABELS).map(([key, label]) => [label, `/investments?type=${key}`])] },
  { title: "التأمين والتمويل", links: [...(INSURANCE_ENABLED ? [["التأمين", "/insurance"], ...Object.entries(INSURANCE_TYPE_LABELS).map(([key, label]) => [label, `/insurance?type=${key}`])] : [["التأمين", "soon:insurance"]]), ["التمويل", "/loans"], ...Object.entries(LOAN_TYPE_LABELS).map(([key, label]) => [label, `/loans?type=${key}`]), ["ريال+ الأعمال", BUSINESS_ENABLED ? "/business" : "soon:business"]] },
  { title: "الشركة والحساب", links: [["البحث", "/search"], ["كيف نقارن؟", "/how-we-compare"], ["حسابي", "/account"], ["بطاقاتي", "/account/cards"], ["عروض بطاقاتي", "/account/offers"], ["التنبيهات", "/account/alerts"], ["الإعدادات", "/account/settings"], ["المفضلة", "/favorites"], ["تسجيل الدخول", "/sign-in"], ["إنشاء حساب", "/sign-up"]] },
];

/** A sitemap link; a section that is switched off shows its name with the «قريباً» ribbon and goes nowhere. */
function FootLink({ label, href }: { label: string; href: string }) {
  if (href.startsWith("soon:")) return <span className="rp-shell-footer-soon" aria-disabled="true">{label}<SoonRibbon /></span>;
  return <Link href={href}>{label}</Link>;
}

/** Who runs the site and the rules it works by; always visible, never folded on phones. */
const companyLinks = [["من نحن", "/about"], ["تواصل معنا", "/contact"], ["سياسة الخصوصية", "/privacy"], ["شروط الاستخدام", "/terms"], ["كيف نكسب المال", "/how-we-compare#revenue"], ["منهجية المقارنة", "/how-we-compare"]];
export function PublicFooter() {
  // Phones get one collapsible row per sitemap column (the full list was ~1,800px of links);
  // every link stays in the DOM, desktop keeps the open columns.
  const phone = useIsMobile();
  return <footer className="rp-shell-footer">
    <div className="rp-container">
      <div className="rp-shell-footer-grid">
        <div className="rp-shell-footer-brand">
          <Link className="rp-shell-logo" href="/" aria-label="ريال+">ريال<span>+</span></Link>
          <Link href="/how-we-compare">منهجية المقارنة <ArrowLeft size={15} aria-hidden /></Link>
        </div>
        {columns.map(({ title, links }) => phone
          ? <details key={title} className="rp-shell-footer-fold">
            <summary><h3>{title}</h3><ChevronDown size={20} aria-hidden /></summary>
            <nav aria-label={title}>{links.map(([label, href]) => <FootLink key={href} label={label} href={href} />)}</nav>
          </details>
          : <nav key={title} aria-label={title}>
            <h3>{title}</h3>
            {links.map(([label, href]) => <FootLink key={href} label={label} href={href} />)}
          </nav>)}
      </div>
    <div className="rp-shell-footnote">
      ريال+ منصة معلومات ومقارنة وليست بنكاً أو مستشاراً مالياً. المعلومات لأغراض التوعية والمقارنة ولا تمثل توصية ائتمانية أو استثمارية.
      قد تختلف الشروط والأهلية والرسوم، وقد تتغير في أي وقت. تحقق دائماً من أحدث التفاصيل لدى الجهة المصدرة أو المنصة الرسمية.
      الاستثمار ينطوي على مخاطر، بما في ذلك احتمال خسارة رأس المال.
    </div>
      <div className="rp-shell-legal">
        <div className="rp-shell-legal-id">
          <span>© {new Date().getFullYear()} ريال+ — جميع الحقوق محفوظة.</span>
          {COMPANY.legalName && <span data-testid="footer-legal-entity">الجهة المشغّلة: {COMPANY.legalName}{COMPANY.crNumber && <> · س.ت <bdi>{COMPANY.crNumber}</bdi></>}</span>}
        </div>
        <nav aria-label="عن ريال+" className="rp-shell-legal-links">
          {companyLinks.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
        </nav>
      </div>
    </div>
  </footer>;
}
