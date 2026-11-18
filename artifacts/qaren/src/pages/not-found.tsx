import { Link, useLocation } from "wouter";
import { PageBand } from "@/components/rp/shell";
import "@/components/rp/utility.css";
import { usePageMeta } from "@/lib/page-meta";
import { openLinks } from "@/lib/features";
import { NAMES } from "@/lib/names";

const categories = openLinks([
  ["البطاقات", "/cards"], ["صمّم محفظتك", "/my-wallet"], ["العروض", "/offers"], ["الاستثمار", "/investments"],
  ["السفر", "/travel"], ["الحاسبات", "/calculators"],
  [NAMES.learn, "/learn"], ["المقارنة", "/compare"], ["المفضلة", "/favorites"], ["البنوك", "/banks"],
] as const);

export default function NotFound() {
  usePageMeta({ title: "الصفحة غير موجودة", noindex: true });
  const [, setLocation] = useLocation();
  return <div className="rp-utility">
    <PageBand disclosure={false} title="الصفحة غير موجودة" dek="قد يكون الرابط قد تغيّر. ابحث عمّا تحتاجه أو اختر أحد الأقسام." crumbs={[{ label: "خطأ 404" }]} />
    <div className="rp-container py-16">
      <div className="rp-utility-disc" aria-hidden><img src={`${import.meta.env.BASE_URL}images/riyal-illus/notfound.webp`} alt="" width={112} height={112} /></div>
      <form className="rp-utility-search" role="search" onSubmit={event => {
        event.preventDefault();
        const q = String(new FormData(event.currentTarget).get("q") || "").trim();
        setLocation(`/search?q=${encodeURIComponent(q)}`);
      }}>
        <input name="q" type="search" aria-label="ابحث في ريال+" placeholder="عن ماذا تبحث؟" data-testid="input-notfound-search" />
        <button className="btn-primary" type="submit" data-testid="button-notfound-search">بحث</button>
      </form>
      <nav className="rp-utility-categories" aria-label="شوف الأقسام">{categories.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}</nav>
      <p className="mt-8 text-center"><Link href="/">العودة للرئيسية</Link></p>
    </div>
  </div>;
}
