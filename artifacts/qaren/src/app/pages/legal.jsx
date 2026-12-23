// The two legal pages, in plain words: what the site keeps and where, and what its figures are.
import { ArrowRight } from "lucide-react";
import { Link } from "wouter";

const PRIVACY = [
  ["وين تنحفظ بياناتك", "صرفك وبطاقاتك والتزاماتك اللي تكتبها تنحفظ في جهازك فقط (تخزين المتصفح). تمسحها متى ما تبي من زر «امسح بياناتي» في التطبيق."],
  ["وش يوصل لخادمنا", "الأرقام اللي تكتبها ما توصل لخادمنا: الحساب يصير في متصفحك. ومن خادمنا تتحمّل قائمة البطاقات فقط."],
  ["وش ما نطلبه", "ما نطلب كشف حسابك، ولا كلمة مرور بنكك، ولا رقم بطاقتك، وما نوصل لحسابك البنكي."],
  ["بدون حساب", "تستخدم الموقع بدون تسجيل. ما نطلب اسمك ولا جوالك ولا بريدك."],
  ["إحصاءات الزيارات", "قد نعدّ الزيارات بأداة ما تستخدم ملفات تعريف الارتباط وما تعرّف بشخصك."],
];

const TERMS = [
  ["وش هو ريال+", "أداة تقترح لك بطاقات أنسب لصرفك وباقات أرخص لالتزاماتك، من الأرقام اللي تكتبها أنت. ما نقدّم نصيحة مالية، والقرار لك."],
  ["الأرقام تقديرية", "التوفير وعوائد البطاقات تقديرات محسوبة من الأرقام اللي تكتبها ومن الأسعار والشروط المنشورة. العائد الفعلي حسب شروط البنك أو الشركة، وقد تتغيّر بدون إشعار."],
  ["مصدر الأسعار", "أسعار الباقات وبيانات البطاقات نقرأها من صفحات الشركات والبنوك، ومع كل سعر مصدره وتاريخ قراءته. تأكد من السعر عند الشركة قبل ما تغيّر."],
  ["العمولات", "إذا قدّمت على بطاقة من رابطنا قد يدفع لنا البنك عمولة. هذا ما يغيّر الترتيب ولا الأرقام."],
  ["حنا ما نلغي ولا نغيّر عنك", "أي تغيير في اشتراك أو بطاقة تسويه أنت مع الشركة أو البنك."],
  ["مسؤوليتك", "راجع الأرقام اللي كتبتها، وتأكد من السعر والشروط عند البنك أو الشركة قبل أي قرار."],
];

function Legal({ title, rows }) {
  return (
    <div className="min-h-screen bg-[#FFF4EC] text-ink">
      <div className="mx-auto w-full max-w-[720px] px-5 py-8">
        <Link href="/" className="focus-ring inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 text-[13px] font-bold shadow-soft">
          <ArrowRight className="h-4 w-4" /> ريال+
        </Link>
        <h1 className="mt-8 text-[36px] font-bold">{title}</h1>
        <p className="mt-2 text-[13px] text-ink-faint">آخر تحديث: 9 ديسمبر 2026</p>
        <div className="mt-6 space-y-3">
          {rows.map(([head, body]) => (
            <section key={head} className="panel p-6">
              <h2 className="text-[16px] font-bold">{head}</h2>
              <p className="mt-2 text-[14.5px] leading-[1.9] text-ink-soft">{body}</p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

export const Privacy = () => <Legal title="الخصوصية" rows={PRIVACY} />;
export const Terms = () => <Legal title="الشروط" rows={TERMS} />;
