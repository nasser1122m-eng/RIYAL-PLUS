import { SummaryBox } from "@/components/rp/template";
import { CompanyPage, CompanyDetails, InlineLink } from "./company-layout";
import { usePageMeta } from "@/lib/page-meta";

const listClass = "list-disc space-y-2 ps-6";

export default function AboutPage() {
  usePageMeta({ title: "من نحن", description: "ريال بلس منصة عربية مستقلة لمقارنة البطاقات والعروض ومنصات الاستثمار والتأمين والتمويل في السعودية." });
  return (
    <CompanyPage
      testId="page-about"
      title="من نحن"
      dek="ريال+ منصة سعودية مستقلة تساعدك تفهم البطاقات والعروض والاستثمار قبل أن تختار."
      illus="bank"
      lead={
        <SummaryBox
          title="باختصار"
          points={[
            "نقارن البطاقات الائتمانية والعروض ومنصات الاستثمار والتأمين والتمويل في السعودية بالعربية.",
            "لسنا بنكاً ولا شركة تأمين ولا مستشاراً مالياً، ولا نبيع أي منتج.",
            "لا يدفع أحد ليتقدم في ترتيبنا.",
          ]}
        />
      }
      sections={[
        {
          id: "what",
          title: "ماذا نفعل",
          body: (
            <>
              <p>
                الشروط المالية مكتوبة غالباً بلغة يصعب مقارنتها: رسوم في صفحة، ونسبة مكافآت في أخرى، وسقف في ملف شروط. نجمع
                هذه المعلومات من مصادرها الرسمية، ونضعها في صيغة واحدة، ونحسب ما تعنيه لإنفاقك أنت.
              </p>
              <ul className={listClass}>
                <li>
                  <InlineLink href="/best-card">أفضل بطاقة لك</InlineLink> و
                  <InlineLink href="/wallet">صمّم محفظتك</InlineLink>: صافي القيمة السنوية بعد الرسوم على إنفاقك.
                </li>
                <li>
                  <InlineLink href="/offers">العروض</InlineLink>: الخصومات المتاحة على بطاقاتك، بشروطها وتاريخ انتهائها.
                </li>
                <li>
                  <InlineLink href="/investments">الاستثمار</InlineLink>: العوائد والرسوم والمخاطر كما تعلنها المنصات.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "not",
          title: "ما لسنا عليه",
          body: (
            <p>
              لسنا بنكاً، ولا جهة تمويل، ولا شركة أو وسيط تأمين، ولا مستشاراً استثمارياً. لا نقرر قبول طلبك ولا نحدد سعرك.
              نعرض المعلومات لتقارن، والقرار والشروط النهائية لدى الجهة المصدرة. التفاصيل في{" "}
              <InlineLink href="/terms">شروط الاستخدام</InlineLink>.
            </p>
          ),
        },
        {
          id: "data",
          title: "من أين تأتي البيانات",
          body: (
            <p>
              ندخل بيانات البطاقات والعروض والاستثمار يدوياً من مواقع البنوك والشركات وملفات شروطها، ونكتب تاريخ آخر تحديث
              بجانب كل منتج. ما لا تعلنه الجهة يظهر «غير معلن» ولا نخمّنه. طريقة الحساب كاملة في{" "}
              <InlineLink href="/how-we-compare">كيف نقارن؟</InlineLink>.
            </p>
          ),
        },
        {
          id: "money",
          title: "كيف نكسب المال",
          body: (
            <p>
              قد نتقاضى عمولة حين تنتقل إلى موقع بنك أو شركة عبر بعض الروابط. العمولة لا ترفع منتجاً في الترتيب ولا تغيّر
              تقييمه، ولا تمنع ظهور منتج لا يدفع شيئاً. الإفصاح الكامل في{" "}
              <InlineLink href="/how-we-compare#revenue">كيف نكسب المال</InlineLink>.
            </p>
          ),
        },
        {
          id: "company",
          title: "بيانات الجهة المشغّلة",
          body: (
            <>
              <CompanyDetails />
              <p>
                للتواصل أو الإبلاغ عن خطأ أو للشراكات: <InlineLink href="/contact">تواصل معنا</InlineLink>. ولمعرفة ما
                نحفظه عنك: <InlineLink href="/privacy">سياسة الخصوصية</InlineLink>.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
