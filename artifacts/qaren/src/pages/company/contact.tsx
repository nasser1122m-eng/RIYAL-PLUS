import { CompanyPage, CompanyDetails, ContactEmail, InlineLink } from "./company-layout";
import { usePageMeta } from "@/lib/page-meta";

const listClass = "list-disc space-y-2 ps-6";

export default function ContactPage() {
  usePageMeta({ title: "تواصل معنا", description: "طرق التواصل مع فريق ريال بلس لتصحيح معلومة أو اقتراح إضافة أو أي استفسار." });
  return (
    <CompanyPage
      testId="page-contact"
      title="تواصل معنا"
      dek="بلاغ عن رقم تغيّر، أو طلب يخص بياناتك، أو شراكة: هنا تجد كيف تصلنا."
      illus="heart"
      lead={
        <section className="rp-template-summary" aria-labelledby="contact-channel">
          <h2 id="contact-channel">البريد الإلكتروني</h2>
          <p className="text-[17px] leading-8">
            <ContactEmail />
          </p>
          <p className="text-[15px] leading-7 text-[var(--rp-ink-700)]">
            اكتب في عنوان الرسالة نوع طلبك (تصحيح بيانات، خصوصية، شراكة) ليصل إلى المسؤول عنه أسرع.
          </p>
        </section>
      }
      sections={[
        {
          id: "report",
          title: "وجدت معلومة خاطئة؟",
          body: (
            <>
              <p>نصحح البيانات حين تتغير، ونحدّث تاريخ آخر تعديل بجانبها. ليصل بلاغك كاملاً أرسل:</p>
              <ul className={listClass}>
                <li>رابط الصفحة في ريال+.</li>
                <li>المعلومة الخاطئة وما تراه صحيحاً.</li>
                <li>رابط المصدر الرسمي (صفحة البنك أو ملف الشروط) إن توفر.</li>
              </ul>
            </>
          ),
        },
        {
          id: "privacy",
          title: "طلبات الخصوصية وحذف الحساب",
          body: (
            <p>
              راسلنا من البريد المسجّل في حسابك لطلب نسخة من بياناتك أو تصحيحها أو حذف الحساب كله. ما نحفظه وكيف تحذف جزءاً
              منه بنفسك مشروح في <InlineLink href="/privacy#delete">سياسة الخصوصية</InlineLink>.
            </p>
          ),
        },
        {
          id: "partners",
          title: "البنوك والشركات",
          body: (
            <p>
              إن كنت تمثل بنكاً أو شركة وتريد تحديث بيانات منتجك أو مناقشة شراكة، راسلنا مع رابط المصدر الرسمي. الشراكة لا
              تغيّر الترتيب ولا التقييم، كما نوضح في <InlineLink href="/how-we-compare#revenue">كيف نكسب المال</InlineLink>.
            </p>
          ),
        },
        {
          id: "not-handled",
          title: "ما لا نستطيع المساعدة فيه",
          body: (
            <p>
              لسنا بنكاً، فلا نستطيع متابعة طلب بطاقة أو قرض أو مطالبة تأمين، ولا الاطلاع على حسابك البنكي. تواصل مع الجهة
              المصدرة مباشرة. لا ترسل لنا أبداً رقم بطاقتك أو كلمة مرورك أو رمز تحقق.
            </p>
          ),
        },
        {
          id: "company",
          title: "بيانات الجهة المشغّلة",
          body: <CompanyDetails />,
        },
      ]}
    />
  );
}
