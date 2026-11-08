import { Link, useLocation } from "wouter";
import { SoonRibbon } from "@/components/rp/soon";
import { usePageMeta } from "@/lib/page-meta";

/** What a direct link to a switched-off section lands on (lib/features.ts): the name, the ribbon, and the open sections. */
export default function ComingSoon() {
  const [loc] = useLocation();
  // Accounts only land here on the friends' link (App.tsx ACCOUNTS_SOON), where sign-in is not set up yet.
  const name = loc.startsWith("/business") ? "ريال+ الأعمال" : loc.startsWith("/insurance") ? "التأمين" : "الحسابات";
  usePageMeta({ title: `${name} — قريباً`, noindex: true });
  return <div className="rp-container rp-soon-page" data-testid="page-coming-soon">
    <SoonRibbon />
    <h1>{name} قريباً على ريال+</h1>
    <p>نجهّز هذا القسم. لين يجهز، هذي الأقسام شغّالة:</p>
    <nav aria-label="الأقسام المتاحة">
      <Link href="/cards">البطاقات</Link>
      <Link href="/offers">العروض</Link>
      <Link href="/investments">الاستثمار</Link>
      <Link href="/loans">التمويل</Link>
      <Link href="/">الرئيسية</Link>
    </nav>
  </div>;
}
