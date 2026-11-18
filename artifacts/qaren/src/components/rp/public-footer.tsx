import type { CSSProperties } from "react";
import { Link } from "wouter";
import { ChevronDown } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { COMPANY } from "@/lib/company";
import { CARD_CATEGORY_LABELS, INSURANCE_TYPE_LABELS, INVESTMENT_TYPE_LABELS, LOAN_TYPE_LABELS } from "@/lib/labels";
import { BUSINESS_ENABLED, CARDS_ONLY, INSURANCE_ENABLED, INVESTMENTS_ENABLED, isClosed, isHiddenLink } from "@/lib/features";

/**
 * The sitemap columns. Links into a section that is switched off (lib/features.ts) drop out, and a column left with
 * nothing is not shown, so today the footer is about cards only; the other columns return with their sections.
 */
const allColumns: { title: string; links: string[][] }[] = [
  { title: "البطاقات", links: [["كل البطاقات", "/cards"], ...Object.entries(CARD_CATEGORY_LABELS).map(([key, label]) => [label, `/cards?category=${key}`])] },
  { title: "الأدوات", links: [["صمّم محفظتك مع ريال+", "/rayyan"], ["أفضل بطاقة لإنفاقك", "/best-card"], ["هل بطاقتك تخسّرك؟", "/current-card"], ["قارن البطاقات", "/compare"], ["أفضل بطاقة لرحلتك", "/travel"], ["وين أدفع اليوم؟", "/where-to-pay"], ["الحاسبات", "/calculators"]] },
  { title: "العروض والاستثمار", links: [["العروض", "/offers"], ["الاستثمار", "/investments"], ...Object.entries(INVESTMENT_TYPE_LABELS).map(([key, label]) => [label, `/investments?type=${key}`])] },
  { title: "التأمين والتمويل", links: [...(INSURANCE_ENABLED ? [["التأمين", "/insurance"], ...Object.entries(INSURANCE_TYPE_LABELS).map(([key, label]) => [label, `/insurance?type=${key}`])] : [["التأمين", "soon:insurance"]]), ["التمويل", "/loans"], ...Object.entries(LOAN_TYPE_LABELS).map(([key, label]) => [label, `/loans?type=${key}`]), ["ريال+ الأعمال", BUSINESS_ENABLED ? "/business" : "soon:business"]] },
  { title: "تعلّم", links: [["أدلة البطاقات", "/learn"], ["كيف نقارن؟", "/how-we-compare"], ["البنوك اللي نقارنها", "/banks"], ["البحث", "/search"]] },
  { title: "الحساب", links: [["حسابي", "/account"], ["بطاقاتي", "/account/cards"], ["عروض بطاقاتي", "/account/offers"], ["التنبيهات", "/account/alerts"], ["الإعدادات", "/account/settings"], ["المفضلة", "/favorites"], ["تسجيل الدخول", "/sign-in"], ["إنشاء حساب", "/sign-up"]] },
];
/**
 * The footer follows what Riyal+ does (17 Nov 2026): the wallet and tools, the cards, the offers, and who we
 * are. The long sitemap above returns when another section is switched back on.
 */
const cardColumns: { title: string; links: string[][] }[] = [
  { title: "أدوات ريال+", links: [["صمّم محفظتي", "/my-wallet"], ["اسأل ريال+", "/rayyan"], ["أدلة البطاقات", "/learn"]] },
  // «بدّل نقاطك» lives in the footer, not the menu (Head of Design, 18 Nov 2026).
  { title: "العروض", links: [["عروض البنوك", "/offers"], ["وين تدفع أونلاين؟", "/shops"], ["بدّل نقاطك", "/rewards"]] },
  { title: "البطاقات", links: [["كل البطاقات", "/cards"], ["كاش باك", "/cards?category=cashback"], ["أميال وسفر", "/cards?category=miles"], ["بدون رسوم سنوية", "/cards?category=no_fee"], ["متوافقة مع الشريعة", "/cards?category=islamic"], ["قارن بطاقتين", "/cards/compare"], ["البنوك اللي نقارنها", "/banks"]] },
  { title: "ريال+", links: [["من نحن", "/about"], ["كيف نقارن ونكسب؟", "/how-we-compare"], ["تواصل معنا", "/contact"]] },
];
const columns = (CARDS_ONLY ? cardColumns : allColumns)
  .map(({ title, links }) => ({ title, links: links.filter(([, href]) => !href.startsWith("soon:") && !isClosed(href) && !isHiddenLink(href)) }))
  .filter(({ links }) => links.length > 0);

/** A sitemap link. */
function FootLink({ label, href }: { label: string; href: string }) {
  return <Link href={href}>{label}</Link>;
}

/** Who runs the site and the rules it works by; always visible, never folded on phones. */
const companyLinks = CARDS_ONLY
  ? [["سياسة الخصوصية", "/privacy"], ["شروط الاستخدام", "/terms"]]
  : [["من نحن", "/about"], ["تواصل معنا", "/contact"], ["سياسة الخصوصية", "/privacy"], ["شروط الاستخدام", "/terms"], ["كيف نكسب المال", "/how-we-compare#revenue"], ["منهجية المقارنة", "/how-we-compare"]];
export function PublicFooter() {
  // Phones get one collapsible row per sitemap column (the full list was ~1,800px of links);
  // every link stays in the DOM, desktop keeps the open columns.
  const phone = useIsMobile();
  return <footer className="rp-shell-footer">
    <div className="rp-container">
      <div className="rp-shell-footer-grid" style={{ "--rp-foot-cols": columns.length } as CSSProperties}>
        <div className="rp-shell-footer-brand">
          <Link className="rp-shell-logo" href="/" aria-label="ريال+">ريال<span>+</span></Link>
          <p className="rp-shell-footer-line">يطلع منك ريال… يرجع لك ريال+</p>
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
      ريال+ منصة معلومات ومقارنة وليست بنكاً أو مستشاراً مالياً. المعلومات لأغراض التوعية والمقارنة ولا تمثل توصية ائتمانية{INVESTMENTS_ENABLED ? " أو استثمارية" : ""}.
      قد تختلف الشروط والأهلية والرسوم، وقد تتغير في أي وقت. تحقق دائماً من أحدث التفاصيل لدى الجهة المصدرة{INVESTMENTS_ENABLED ? " أو المنصة الرسمية" : ""}.
      {INVESTMENTS_ENABLED && " الاستثمار ينطوي على مخاطر، بما في ذلك احتمال خسارة رأس المال."}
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
