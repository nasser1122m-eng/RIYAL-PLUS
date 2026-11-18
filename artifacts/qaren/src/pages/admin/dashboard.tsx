import { Link } from "wouter";
import { AdminPage } from "@/components/admin/shell";
import { PageHeader, SectionTitle } from "@/components/admin/kit";

export default function AdminDashboard() {
  return (
    <AdminPage path="/admin/dashboard">
      <PageHeader
        title="لوحة التحكم"
        description="انتقل مباشرة إلى المحتوى الذي تريد إدارته."
      />
      <SectionTitle>القياس</SectionTitle>
      <div className="grid gap-x-6 sm:grid-cols-2">
        <QuickLink href="/admin/events" title="سجل الأحداث: الحلقة وضغطات البنوك كل أسبوع" />
        <QuickLink href="/admin/card-checks" title="تدقيق البطاقات: الرسوم والإعفاء والسقف والحد الأدنى" />
      </div>
      <SectionTitle>المحتوى</SectionTitle>
      <div className="grid gap-x-6 sm:grid-cols-2">
        <QuickLink href="/admin/cards" title="البطاقات" />
        <QuickLink href="/admin/offers" title="العروض" />
        <QuickLink href="/admin/banks" title="البنوك" />
        <QuickLink href="/admin/companies" title="الشركات" />
        <QuickLink href="/admin/investment-platforms" title="منصات الاستثمار" />
        <QuickLink href="/admin/investment-products" title="المنتجات الاستثمارية" />
      </div>
      <SectionTitle>أدوات المحتوى</SectionTitle>
      <div className="grid gap-x-6 sm:grid-cols-2">
        <QuickLink href="/admin/smart-import" title="استيراد ملف ومراجعة معاينته" />
        <QuickLink href="/admin/content-assistant" title="مساعد كتابة المحتوى" />
        <QuickLink href="/admin/change-requests" title="اعتمادات تغييرات المحتوى" />
      </div>
    </AdminPage>
  );
}

function QuickLink({ href, title }: { href: string; title: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-14 items-center justify-between border-b border-[var(--rp-line)] py-3 font-semibold text-[var(--rp-ink-900)]"
    >
      {title}
      <span aria-hidden className="text-[var(--rp-green-700)]">
        ←
      </span>
    </Link>
  );
}
