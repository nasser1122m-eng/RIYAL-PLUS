// The two legal pages, in plain words: what the site keeps and where, and what its figures are.
import { ArrowRight } from "lucide-react";
import { Link } from "wouter";

const PRIVACY = [
  ["كشف حسابك", "ينفتح وينقرا في متصفحك. الملف ما ينرفع لخادمنا وما نحفظ نسخة منه."],
  ["وين تنحفظ بياناتك", "عملياتك وميزانياتك واشتراكاتك تنحفظ في جهازك فقط (تخزين المتصفح). تمسحها متى ما تبي من صفحة «الحسابات» في التطبيق."],
  ["وش يوصل لخادمنا", "أسماء المتاجر اللي ما نعرفها، بالاسم فقط، عشان نصنّفها. بدون مبالغ ولا تواريخ ولا رصيد. وقد نستعين بخدمة ذكاء اصطناعي لتصنيف هذه الأسماء."],
  ["وش ما نطلبه", "ما نطلب كلمة مرور بنكك ولا رقم بطاقتك، وما نوصل لحسابك البنكي."],
  ["بدون حساب", "تستخدم الموقع بدون تسجيل. ما نطلب اسمك ولا جوالك ولا بريدك."],
  ["إحصاءات الزيارات", "قد نعدّ الزيارات بأداة ما تستخدم ملفات تعريف الارتباط وما تعرّف بشخصك."],
];

const TERMS = [
  ["وش هو ريال+", "أداة تعرض لك صرفك من كشف حسابك، وتقترح خططاً أرخص وبطاقات أنسب. ما نقدّم نصيحة مالية، والقرار لك."],
  ["الأرقام تقديرية", "التوفير وعوائد البطاقات تقديرات محسوبة من كشفك ومن الأسعار والشروط المنشورة. العائد الفعلي حسب شروط البنك أو الشركة، وقد تتغيّر بدون إشعار."],
  ["مصدر الأسعار", "أسعار الباقات وبيانات البطاقات نقرأها من صفحات الشركات والبنوك، ومع كل سعر مصدره وتاريخ قراءته. تأكد من السعر عند الشركة قبل ما تغيّر."],
  ["العمولات", "إذا قدّمت على بطاقة من رابطنا قد يدفع لنا البنك عمولة. هذا ما يغيّر الترتيب ولا الأرقام."],
  ["حنا ما نلغي ولا نغيّر عنك", "أي تغيير في اشتراك أو بطاقة تسويه أنت مع الشركة أو البنك."],
  ["مسؤوليتك", "راجع قراءتنا لكشفك قبل ما تعتمد عليها. قد نخطئ في قراءة صف أو تصنيفه."],
];

function Legal({ title, rows }) {
  return (
    <div className="min-h-screen bg-[#F6F1FC] text-ink">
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
