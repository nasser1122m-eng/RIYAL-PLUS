// The two legal pages, in plain words: what the site keeps and where, and what its figures are.
import { ArrowRight } from "lucide-react";
import { Link } from "wouter";
import { cameFromInside } from "@/app/lib/back";

const PRIVACY = [
  // 24 Dec 2026, the owner: «حط تسجيل، و ابي اي احد يفتح يرجع من جديد اذا ما سجل». A guest's figures last for the
  // visit (the tab); a registered visitor's stay on his device under his account. Nothing of either is on our server.
  ["وين تنحفظ بياناتك", "اسمك الأول وصرفك وبطاقاتك والتزاماتك تنحفظ في متصفحك، مو عندنا. بدون تسجيل: تبقى لزيارتك هذي فقط. تنمسح لما تقفل الموقع، أو تغيب عنه ربع ساعة. إذا سجّلت: تبقى في هذا الجهاز تحت حسابك، وترجع لك كل ما دخلت منه. تمسحها متى ما تبي من زر «امسح بياناتي» في التطبيق."],
  ["التسجيل اختياري", "تستخدم الموقع كامل بدون تسجيل. فايدة التسجيل وحدة: أرقامك ونتيجتك تبقى في هذا الجهاز للمرة الجاية. أرقامك ما تنتقل لجهاز ثاني، لأنها ما تنحفظ عندنا."],
  ["وش ينحفظ إذا سجّلت", "بريدك وطريقة دخولك ينحفظون عند خدمة الدخول Clerk، وهي شركة خارج المملكة تشغّل تسجيل الدخول لنا. صرفك وبطاقاتك والتزاماتك ما تروح لها ولا لخادمنا. خدمة الدخول تتحمّل فقط لما تفتح صفحة التسجيل أو تكون مسجّل في هذا الجهاز، وتحط كوكيز لازمة لبقائك داخل. تحذف حسابك كامل من زر «احذف حسابي» في التطبيق."],
  ["وش يوصل لخادمنا", "اسمك والأرقام اللي تكتبها ما توصل لخادمنا: الحساب يصير في متصفحك. من خادمنا تتحمّل قائمة البطاقات. ويوصله عدّاد مجهول: أي خطوة من البداية وصلتها، وهل ضغطت زر فتح النتيجة، مع رقم عشوائي يتولّد في متصفحك. بدون اسمك ولا أي رقم من أرقامك."],
  ["كشف الحساب اختياري", "إذا اخترت نقرأ كشف حسابك، ينقرأ في متصفحك وناخذ منه مجموع صرفك لكل بند فقط. الملف وعملياته ما تطلع من جهازك وما تنحفظ فيه."],
  // 24 Dec 2026, before the launch: what any server sees, the visit counter, where the font and pictures come from
  // (this site, since the same day), and what happens when he opens a bank's page.
  ["سجل الخادم", "خادمنا، مثل أي موقع، يشوف العنوان الرقمي لجهازك (IP) ووقت الطلب لما تتحمّل الصفحة أو قائمة البطاقات، ويستخدمه لحماية الموقع من الطلبات المسيئة. ما نربطه باسمك ولا بأرقامك."],
  // 28 Dec 2026: the counter is on (measured on the live site, 27 Dec), and from today it also gets the name of a step
  // reached or a button pressed (lib/track.js). «قد نشغّل» and «يعدّ الصفحات» alone no longer said what happens.
  ["عدّاد الزيارات", "نشغّل عدّاد زيارات بدون كوكيز (Umami)، وهو خدمة خارج المملكة. يعدّ الصفحات اللي تنفتح ونوع الجهاز والبلد، وأي خطوة من البداية وصلتها وأي زر ضغطته، باسم الخطوة أو الزر فقط. ما يحمل اسمك ولا أرقامك ولا بطاقاتك، وما يتتبعك في مواقع ثانية."],
  ["الخط والصور", "خط الموقع وصور البطاقات تتحمّل من موقعنا نفسه، مو من شركة ثانية."],
  ["الروابط الخارجية", "أزرار «صفحة البنك» و«صفحة العرض» وخرائط قوقل تفتح مواقع ثانية في تبويب جديد. ما نرسل لها شي عنك، وهناك تنطبق خصوصية ذاك الموقع."],
  ["وش ما نطلبه", "ما نطلب كلمة مرور بنكك، ولا رقم بطاقتك، وما نوصل لحسابك البنكي."],
  ["اسمك الأول", "نسألك عن اسمك الأول عشان نخاطبك فيه، وتقدر تكمّل بدونه. ما نطلب بريدك إلا إذا اخترت تسجّل."],
];

const TERMS = [
  ["وش هو ريال+", "أداة تقترح لك بطاقات أنسب لصرفك وباقات أرخص لالتزاماتك، من الأرقام اللي تعطيها أنت. ما نقدّم نصيحة مالية، والقرار لك."],
  ["الاشتراك", "تعرف كم تقدر توفّر بدون مقابل. فتح التفاصيل باشتراك 15 ريال، والدفع ما فتح بعد: إلى أن يفتح، التفاصيل مفتوحة بدون مقابل، وما نأخذ منك أي مبلغ ولا بيانات دفع. لما يفتح الدفع نكتب هنا شروطه قبل ما تدفع."],
  ["الضمان الذهبي", "إذا ما وفّرنا عليك، ترجع لك فلوسك. الضمان يبدأ مع فتح الدفع، وقبلها ما فيه مبلغ ينرجع لأننا ما نأخذ مبلغ. شروطه بالتفصيل (وش يعني «وفّرنا»، خلال كم، وكيف تطلب فلوسك) تنكتب هنا قبل ما يفتح الدفع."],
  ["الأرقام تقديرية", "التوفير وعوائد البطاقات تقديرات محسوبة من الأرقام اللي تعطيها ومن الأسعار والشروط المنشورة. العائد الفعلي حسب شروط البنك أو الشركة، وقد تتغيّر بدون إشعار."],
  ["مصدر الأسعار", "أسعار الباقات وبيانات البطاقات نقرأها من صفحات الشركات والبنوك، ومع كل سعر مصدره وتاريخ قراءته. تأكد من السعر عند الشركة قبل ما تغيّر."],
  // 24 Dec 2026: said as it is today. No bank or company pays us, and our links are plain links to their pages.
  // (Being paid by a lender for sending it customers is «الوساطة الرقمية التمويلية», which the central bank
  // licenses: a decision for the owner and a specialist before it is ever done, not a line to promise in passing.)
  ["العمولات", "ما نأخذ اليوم عمولة من أي بنك أو شركة، وروابطنا روابط عادية لصفحاتهم. الترتيب والأرقام من حسابنا على أرقامك فقط. وإذا تغيّر هذا نكتبه هنا قبل ما يبدأ."],
  ["الحساب", "التسجيل اختياري وبدون مقابل. إذا سجّلت، حافظ على بريدك وكلمة مرورك. تحذف حسابك متى ما تبي من التطبيق."],
  ["حنا ما نلغي ولا نغيّر عنك", "أي تغيير في اشتراك أو بطاقة تسويه أنت مع الشركة أو البنك."],
  ["مسؤوليتك", "راجع الأرقام اللي أعطيتها، وتأكد من السعر والشروط عند البنك أو الشركة قبل أي قرار."],
];

function Legal({ title, rows, updated }) {
  // Someone who came here from a page of the site goes back to that page (23 Dec 2026: from the app's footer, the
  // only way back led to the front page). Someone who opened this address directly goes to the front page.
  const inside = cameFromInside();
  return (
    <div className="min-h-screen bg-[#FFF4EC] text-ink">
      <div className="mx-auto w-full max-w-[720px] px-5 py-8">
        <Link
          href="/"
          onClick={(event) => {
            if (!inside) return;
            event.preventDefault();
            window.history.back();
          }}
          className="focus-ring inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 text-[13px] font-bold shadow-soft"
          data-testid="legal-back"
        >
          <ArrowRight className="h-4 w-4" /> {inside ? "رجوع" : "ريال+"}
        </Link>
        <h1 className="mt-8 text-[36px] font-bold">{title}</h1>
        <p className="mt-2 text-[13px] text-ink-faint">آخر تحديث: {updated}</p>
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

// Each page says when its own words last changed (28 Dec 2026: the visits counter's line in «الخصوصية»).
export const Privacy = () => <Legal title="الخصوصية" rows={PRIVACY} updated="28 ديسمبر 2026" />;
export const Terms = () => <Legal title="الشروط" rows={TERMS} updated="24 ديسمبر 2026" />;
