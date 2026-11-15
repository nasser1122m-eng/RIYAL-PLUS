import { isClosed } from "@/lib/features";
import type { ReactNode } from "react";
import { Link } from "wouter";
import { NoticeBox, SectionHeading, StickyToc } from "@/components/rp/primitives";
import { PageBand } from "@/components/rp/shell";
import { BandArt, type BandIllustration } from "@/components/rp/band-art";
import { COMPANY, PENDING_DETAIL, formatPolicyDate } from "@/lib/company";
import "@/components/rp/hubs.css";

export type CompanySection = { id: string; title: string; body: ReactNode };

export const companySectionClass =
  "scroll-mt-24 space-y-3 text-[17px] leading-8 text-[var(--rp-ink-700)]";

/** Shared frame for من نحن / تواصل معنا / الخصوصية / الشروط: band, optional lead block, sections with a contents rail. */
export function CompanyPage({
  title,
  dek,
  illus,
  lead,
  sections,
  testId,
}: {
  title: string;
  dek: string;
  illus?: BandIllustration;
  lead?: ReactNode;
  sections: CompanySection[];
  testId: string;
}) {
  return (
    <div className="rp-hub" data-testid={testId}>
      <PageBand art={illus ? <BandArt illus={illus} /> : undefined} disclosure={false} title={title} dek={dek} crumbs={[{ label: title }]} />
      <div className="rp-container rp-hub-content">
        {lead}
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-12">
            {sections.map((s) => (
              <section key={s.id} id={s.id} className={companySectionClass}>
                <SectionHeading title={s.title} rule />
                {s.body}
              </section>
            ))}
          </div>
          <aside>
            <StickyToc items={sections.map((s) => ({ id: s.id, label: s.title }))} />
          </aside>
        </div>
      </div>
    </div>
  );
}

/** Legal pages are plain-language drafts until the owner's adviser signs them off. */
export function DraftNotice({ document }: { document: string }) {
  return (
    <div data-testid="notice-legal-draft">
      <NoticeBox>
        <span>
          <b>مسودة قيد المراجعة القانونية.</b> كتبنا {document} بلغة مبسطة لتعرف كيف نتعامل معك ومع بياناتك، ولم
          يعتمدها مستشار قانوني بعد. قد يتغير النص بعد المراجعة، وسنحدّث التاريخ أدناه عند أي تغيير.
          آخر تحديث: <bdi>{formatPolicyDate(COMPANY.policiesUpdated)}</bdi>.
        </span>
      </NoticeBox>
    </div>
  );
}

/** Registered identity of the operator. Only filled values are shown; nothing is guessed. */
export function CompanyDetails() {
  const rows: [string, ReactNode][] = [["اسم المنصة", COMPANY.brand]];
  if (COMPANY.legalName?.trim()) rows.push(["الكيان القانوني", COMPANY.legalName]);
  if (COMPANY.crNumber?.trim()) rows.push(["رقم السجل التجاري", <bdi key="cr">{COMPANY.crNumber}</bdi>]);
  if (COMPANY.city?.trim()) rows.push(["المدينة", COMPANY.city]);
  if (COMPANY.email?.trim()) rows.push(["البريد الإلكتروني", <ContactEmail key="email" />]);
  const pending = !COMPANY.legalName?.trim() || !COMPANY.crNumber?.trim();
  return (
    <>
      <dl className="divide-y divide-[var(--rp-line)] border-y border-[var(--rp-line)]" data-testid="company-details">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-1 py-3 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
            <dt className="font-semibold text-[var(--rp-ink-900)]">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {pending && <p className="mt-3 text-[15px] text-[var(--rp-ink-500)]" data-testid="company-details-pending">تُنشر بيانات الكيان القانوني والسجل التجاري هنا عند اكتمال التسجيل.</p>}
    </>
  );
}

export function ContactEmail() {
  if (!COMPANY.email) return <span data-testid="contact-email-pending">{PENDING_DETAIL}</span>;
  return (
    <a href={`mailto:${COMPANY.email}`} dir="ltr" className="font-semibold text-[var(--rp-green-700)] underline" data-testid="link-contact-email">
      {COMPANY.email}
    </a>
  );
}

export function InlineLink({ href, children }: { href: string; children: ReactNode }) {
  // A page that is switched off is named in plain words; a link to it would land on «قريباً».
  if (isClosed(href.split("#")[0])) return <>{children}</>;
  return (
    <Link href={href} className="font-semibold text-[var(--rp-green-700)] underline underline-offset-4">
      {children}
    </Link>
  );
}
