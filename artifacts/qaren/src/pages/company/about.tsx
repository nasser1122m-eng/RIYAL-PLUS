import { SummaryBox } from "@/components/rp/template";
import { CompanyPage, CompanyDetails, InlineLink } from "./company-layout";
import { usePageMeta } from "@/lib/page-meta";
import { CARDS_ONLY, isClosed } from "@/lib/features";
import { NAMES } from "@/lib/names";

const listClass = "list-disc space-y-2 ps-6";

export default function AboutPage() {
  usePageMeta({ title: "من نحن", description: CARDS_ONLY ? "ريال+ منصة سعودية مستقلة تساعدك تستفيد من كل ريال: البطاقة الأنسب لصرفك، والتزاماتك بأقل سعر، وصرفك تحت عينك." : "ريال+ منصة عربية مستقلة لمقارنة البطاقات والعروض ومنصات الاستثمار والتأمين والتمويل في السعودية." });
  return (
    <CompanyPage
      testId="page-about"
      title="من نحن"
      dek={CARDS_ONLY ? "ريال+ منصة سعودية مستقلة تساعدك تستفيد من كل ريال: البطاقة الأنسب لصرفك، والتزاماتك بأقل سعر، وصرفك تحت عينك." : "ريال+ منصة سعودية مستقلة تساعدك تفهم البطاقات والعروض والاستثمار قبل أن تختار."}
      illus="bank"
      lead={
        <SummaryBox
          title="باختصار"
          points={[
            CARDS_ONLY ? "نحسب كم ترجع لك كل بطاقة ائتمانية في السعودية بالريال، ونتابع معك التزاماتك وصرفك الشهري." : "نقارن البطاقات الائتمانية والعروض ومنصات الاستثمار والتأمين والتمويل في السعودية بالعربية.",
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
                هذه المعلومات من مصادرها الرسمية، ونضعها في صيغة واحدة، ونحسب ما تعنيه لصرفك أنت.
              </p>
              <ul className={listClass}>
                {isClosed("/best-card") ? (
                  <li>
                    <InlineLink href="/my-wallet">بطاقاتي</InlineLink>: كم ترجع لك بالسنة بعد الرسوم على صرفك.
                  </li>
                ) : (
                  <li>
                    <InlineLink href="/best-card">أفضل بطاقة لك</InlineLink> و
                    <InlineLink href="/wallet">{NAMES.wallet}</InlineLink>: كم ترجع لك بالسنة بعد الرسوم على صرفك.
                  </li>
                )}
                {CARDS_ONLY && <>
                  <li>
                    <InlineLink href="/cards">{NAMES.cards}</InlineLink>: الرسوم والمكافآت والشروط كما ينشرها البنك، مع رابط المصدر.
                  </li>
                  <li>
                    <InlineLink href="/cards/compare">قارن البطاقات</InlineLink>: بطاقتين أو أكثر جنب بعض، صف بصف.
                  </li>
                </>}
                {CARDS_ONLY && <>
                  <li>
                    <InlineLink href="/commitments">التزاماتي</InlineLink>: اشتراكاتك وفواتيرك في مكان واحد، ووين تلقاها أرخص. تفتح بحسابك.
                  </li>
                  <li>
                    <InlineLink href="/daily">صرفي</InlineLink>: كم باقي لك هذا الشهر على كل بند، ومواعيد دفعاتك. تفتح بحسابك.
                  </li>
                </>}
                {!isClosed("/offers") && <li>
                  <InlineLink href="/offers">العروض</InlineLink>: الخصومات المتاحة على بطاقاتك، بشروطها وتاريخ انتهائها.
                </li>}
                {!isClosed("/investments") && <li>
                  <InlineLink href="/investments">الاستثمار</InlineLink>: العوائد والرسوم والمخاطر كما تعلنها المنصات.
                </li>}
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
              {CARDS_ONLY ? "ندخل بيانات البطاقات يدوياً من مواقع البنوك وملفات شروطها، ونكتب تاريخ آخر تحديث" : "ندخل بيانات البطاقات والعروض والاستثمار يدوياً من مواقع البنوك والشركات وملفات شروطها، ونكتب تاريخ آخر تحديث"}{" "}
              بجانب كل منتج. ما لا تعلنه الجهة يظهر «غير معلن» ولا نخمّنه. طريقة الحساب كاملة في{" "}
              <InlineLink href="/how-we-compare">{NAMES.method}</InlineLink>.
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
