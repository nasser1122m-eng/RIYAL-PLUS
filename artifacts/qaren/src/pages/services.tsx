import { Link } from "wouter";
import { ArrowLeft, BadgePercent, CreditCard, LayoutDashboard, Tags, type LucideIcon } from "lucide-react";

import { trackEvent } from "@/lib/analytics";
import { usePageMeta } from "@/lib/page-meta";
import { DAILY, DEALS, SUBS, WALLET } from "@/lib/site-tabs";

import "@/components/home/services.css";

/**
 * «الخدمات» (27 Nov 2026, the owner): the four services on one page, reached from the foot of every page. Each is a
 * card that opens its service at once. The bar no longer lists them for a visitor without an account, so this page is
 * his way to them.
 */
const SERVICES: { key: string; name: string; line: string; href: string; Icon: LucideIcon }[] = [
  { key: "cards", name: "بطاقاتي", line: "البطاقة الصح لكل فئة صرف، وكم ترجع لك بالسنة.", href: WALLET, Icon: CreditCard },
  { key: "commit", name: "التزاماتي", line: "نوريك كل اشتراكاتك، حتى اللي ناسيه عشان تلغيه. ونتابع فواتيرك، ونوريك وين أرخص ووين تفاوض.", href: SUBS, Icon: Tags },
  { key: "board", name: "صرفي", line: "لوحة وحدة: كم باقي لك، بنودك، ومواعيد التزاماتك.", href: DAILY, Icon: LayoutDashboard },
  { key: "deals", name: "عروضي", line: "العروض اللي على بطاقاتك أنت.", href: DEALS, Icon: BadgePercent },
];

export default function ServicesPage() {
  usePageMeta({ title: "خدمات ريال+", description: "بطاقاتي، التزاماتي، صرفي وعروضي: كل خدمات ريال+ في صفحة وحدة." });
  return (
    <div className="sv" dir="rtl" data-testid="page-services">
      <h1>الخدمات</h1>
      <p className="sv-lead">اختر الخدمة وتفتح لك على طول.</p>
      <ul>
        {SERVICES.map((s) => (
          <li key={s.key}>
            <Link href={s.href} className="sv-card" onClick={() => trackEvent("services_open", { key: s.key })} data-testid={`link-service-${s.key}`}>
              <span className="sv-icon" aria-hidden>
                <s.Icon />
              </span>
              <span className="sv-words">
                <b>{s.name}</b>
                <span>{s.line}</span>
              </span>
              <ArrowLeft className="sv-go" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
