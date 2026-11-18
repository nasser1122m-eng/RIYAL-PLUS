import { Link, useLocation } from "wouter";
import { SoonRibbon } from "@/components/rp/soon";
import { usePageMeta } from "@/lib/page-meta";
import { NAMES as FEATURE } from "@/lib/names";

const NAMES: [string, string][] = [
  ["/offers/cashback", "كاش باك المحلات"],
  ["/offers", "العروض"],
  ["/companies", "دليل الشركات"],
  ["/where-to-pay", "«وين أدفع اليوم؟»"],
  ["/account/offers", "عروض بطاقاتي"],
  ["/best-card", "«أفضل بطاقة لصرفك»"],
  ["/wallet", "مخطّط المحفظة"],
  ["/current-card", "«هل بطاقتك تخسّرك؟»"],
  ["/investments", "الاستثمار"],
  ["/loans", "التمويل"],
  ["/insurance", "التأمين"],
  ["/business", "ريال+ الأعمال"],
  ["/market-index", "مؤشر ريال+"],
  ["/points", "نجوم ريال+"],
  ["/account/points", "نجوم ريال+"],
];

/**
 * What a direct link to a switched-off section lands on (lib/features.ts). Riyal+ is a cards website now, so the page
 * says what is closed and offers the three ways into the cards. Accounts land here only on the demo link
 * (App.tsx ACCOUNTS_SOON), where sign-in is not set up yet.
 */
export default function ComingSoon() {
  const [loc] = useLocation();
  const section = NAMES.find(([root]) => loc === root || loc.startsWith(`${root}/`))?.[1];
  const name = section ?? "الحسابات";
  // Shop cashback and accounts are on their way; the other sections have no date, so the page does not promise one.
  const soon = !section || loc.startsWith("/offers/cashback");
  usePageMeta({ title: soon ? `${name} — قريباً` : `${name} مقفل الحين`, noindex: true });
  return <div className="rp-container rp-soon-page" data-testid="page-coming-soon">
    {soon && <SoonRibbon />}
    <h1>{soon ? `${name} قريباً` : `${name} مقفل الحين`}</h1>
    <p>ريال+ الحين للبطاقات: نقول لك أي بطاقة توفّر لك أكثر. تقدر تبدأ من هنا:</p>
    <nav aria-label="صفحات البطاقات">
      <Link href="/rayyan">{FEATURE.ask}</Link>
      <Link href="/cards">{FEATURE.cards}</Link>
      <Link href="/">الرئيسية</Link>
    </nav>
  </div>;
}
