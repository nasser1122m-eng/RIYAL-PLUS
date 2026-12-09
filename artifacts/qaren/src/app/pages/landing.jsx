// The site's front page: what ريال+ does, said simply, and one way in: «جرّب ريال+». The app is the next layer
// (/app). The figures in the phone are the sample statement's own results, and say they are an example.
import { ArrowLeft, FileUp, ListChecks, LockKeyhole, PieChart, Plus, Repeat, Sparkles, UserRoundX } from "lucide-react";
import { Link } from "wouter";

const APP = "/app";

// The main things the app does, each shown by a picture of the app itself (taken with the sample statement).
const FEATURES = [
  { Icon: PieChart, title: "تعرف وين تروح فلوسك", body: "صرف الشهر مقسّم حسب البند، ومقارنة مع الأشهر اللي قبله. وتحط ميزانية لكل بند.", shot: "/landing/app-spend.jpg", alt: "صورة من التطبيق: صرف الشهر حسب البند" },
  { Icon: Repeat, title: "اشتراكاتك، وخطة أرخص لكل واحد", body: "نطلّع كل دفعة تتكرر في كشفك، ومعها خطة أرخص من أسعار الشركة نفسها، وكم توفّر بالسنة.", shot: "/landing/app-subs.jpg", alt: "صورة من التطبيق: خطة أرخص لكل اشتراك" },
  { Icon: ListChecks, title: "كل عملية في بندها", body: "عملياتك مصنّفة جاهزة: بقالة، مطاعم، بنزين، تسوق. وتغيّر بند أي عملية بضغطة.", shot: "/landing/app-tx.jpg", alt: "صورة من التطبيق: العمليات مصنّفة" },
];

function Shot({ src, alt }) {
  return (
    <div className="relative mx-auto w-[264px] overflow-hidden rounded-[40px] border-[7px] border-ink bg-[#FFF4EC] shadow-[0_30px_60px_rgba(56,45,54,0.2)]">
      <img src={src} alt={alt} width="390" height="630" loading="lazy" decoding="async" className="block h-auto w-full" />
      <span className="absolute bottom-3 left-3 rounded-full bg-ink px-2.5 py-1 text-[10.5px] font-bold text-white">مثال من كشف تجريبي</span>
    </div>
  );
}

const STEPS = [
  { Icon: FileUp, title: "ارفع كشف حسابك", body: "PDF أو Excel من تطبيق بنكك. أو جرّب بكشف تجريبي." },
  { Icon: PieChart, title: "شوف صرفك", body: "عملياتك مصنّفة، واشتراكاتك مكشوفة، في دقيقة." },
  { Icon: Sparkles, title: "وفّر", body: "خطوات واضحة: خطة أرخص، أو بطاقة أنسب." },
];

const FAQ = [
  ["هل ريال+ مجاني؟", "نعم. إذا قدّمت على بطاقة من رابطنا قد يدفع لنا البنك عمولة، وهذا ما يغيّر الترتيب ولا الأرقام."],
  ["لازم أسجّل؟", "لا. تجرّب وتشوف نتيجتك بدون حساب."],
  ["هل كشف حسابي آمن؟", "ينقرا في جوالك فقط. الملف ما ينرفع لنا، وما نطلب كلمة مرورك."],
  ["من وين تجيبون الأسعار؟", "من صفحة الشركة أو البنك نفسه، ومع كل سعر مصدره وتاريخ قراءته."],
];

function Phone() {
  return (
    <div
      className="relative mx-auto w-[270px] rounded-[42px] border-[7px] border-ink bg-[#FFF4EC] p-3.5 shadow-[0_30px_60px_rgba(56,45,54,0.22)]"
      role="img"
      aria-label="مثال من التطبيق: صرف الشهر 9,948 ريال، وتوفير ممكن 936 ريال بالسنة"
    >
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-bold text-ink">ريال+</span>
        <span className="rounded-full bg-[#FFE9B8] px-2 py-0.5 text-[10px] font-bold text-[#8A5A00]">مثال</span>
      </div>
      <div className="mt-3 rounded-[22px] bg-ink p-4 text-white">
        <p className="text-[10px] font-bold text-white/50">صرفك في نوفمبر</p>
        <p className="num mt-1 text-[26px] font-bold leading-none">9,948 <span className="text-[12px] font-semibold text-white/60">ر.س</span></p>
        <div className="mt-3 flex h-1.5 gap-0.5 overflow-hidden rounded-full">
          <i className="flex-[30] bg-brand" />
          <i className="flex-[22] bg-[#FFB59F]" />
          <i className="flex-[18] bg-[#FFD98A]" />
          <i className="flex-[30] bg-white/25" />
        </div>
        <p className="mt-2 text-[10px] text-white/55">مقسّم حسب البند</p>
      </div>
      <div className="mt-2.5 rounded-[22px] bg-brand p-4 text-white">
        <p className="text-[10px] font-bold text-white/75">تقدر توفّر</p>
        <p className="num mt-1 text-[22px] font-bold leading-none">936 <span className="text-[11px] font-semibold text-white/75">ر.س بالسنة</span></p>
      </div>
      <div className="mt-2.5 space-y-2 rounded-[22px] bg-white p-3.5">
        {[
          ["Netflix: انزل إلى Standard", "264"],
          ["Spotify: يكفيك YouTube", "288"],
          ["شاهد: الباقة الأرخص", "384"],
        ].map(([name, saves]) => (
          <div key={name} className="flex items-center justify-between gap-2 text-[10.5px]">
            <span className="min-w-0 truncate font-semibold text-ink">{name}</span>
            <span className="num shrink-0 rounded-full bg-[#FFE9B8] px-2 py-0.5 font-bold text-[#8A5A00]">{saves} ر.س</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const Try = ({ className = "" }) => (
  <Link href={APP} className={`btn-coral focus-ring min-h-[52px] px-8 text-[16px] ${className}`} data-testid="try-app">
    جرّب ريال+ <ArrowLeft className="h-4 w-4" />
  </Link>
);

export default function Landing() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#FFF4EC] text-ink">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[760px] overflow-hidden" aria-hidden>
        <i className="absolute -top-24 right-[-90px] h-[420px] w-[420px] rounded-full bg-[radial-gradient(#ffb59f,transparent_70%)] opacity-55 blur-[70px] [animation:drift_9s_ease-in-out_infinite_alternate]" />
        <i className="absolute left-[-120px] top-[240px] h-[460px] w-[460px] rounded-full bg-[radial-gradient(#ffd98a,transparent_70%)] opacity-50 blur-[70px] [animation:drift_11s_ease-in-out_infinite_alternate-reverse]" />
      </div>
      <header className="relative mx-auto flex w-full max-w-[1080px] items-center justify-between px-5 py-5">
        <span className="flex items-center gap-2.5 text-[19px] font-bold">
          <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-brand text-white shadow-[0_8px_20px_rgba(243,107,79,0.35)]">
            <Sparkles className="h-[18px] w-[18px]" />
          </span>
          ريال+
        </span>
        <Link href={APP} className="focus-ring inline-flex min-h-[44px] items-center rounded-full bg-white px-5 text-[13.5px] font-bold text-ink shadow-soft">
          جرّب ريال+
        </Link>
      </header>

      <main>
        <section className="relative mx-auto grid w-full max-w-[1080px] items-center gap-12 px-5 pb-16 pt-8 lg:grid-cols-2 lg:pb-24 lg:pt-16">
          <div>
            <h1 className="text-[48px] font-bold leading-[1.12] sm:text-[68px]">
              <span className="text-brand">وين يضيع</span> ريالك؟
            </h1>
            <p className="mt-4 max-w-[30ch] text-[17px] leading-[1.8] text-ink-soft">
              ارفع كشف حسابك، وريال+ يوريك وين تروح فلوسك ووين تقدر توفّر.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Try />
              <span className="text-[13px] text-ink-faint">مجاناً · بدون تسجيل</span>
            </div>
            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-[13px] font-semibold text-ink-soft">
              <li className="flex items-center gap-1.5"><LockKeyhole className="h-4 w-4 text-brand" />الكشف ما يطلع من جوالك</li>
              <li className="flex items-center gap-1.5"><UserRoundX className="h-4 w-4 text-brand" />بدون كلمة مرور البنك</li>
            </ul>
          </div>
          <div className="relative mx-auto">
            <Phone />
            <span className="rise absolute -left-3 top-[46%] flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[12px] font-bold text-ink shadow-[0_14px_30px_rgba(56,45,54,0.16)] sm:-left-10">
              <Sparkles className="h-3.5 w-3.5 text-brand" /> لقينا 12 دفعة تتكرر
            </span>
          </div>
        </section>

        <section className="relative mx-auto w-full max-w-[1080px] px-5 pb-14">
          <div className="grid grid-cols-3 divide-x divide-x-reverse divide-white/10 rounded-[30px] bg-ink px-2 py-6 text-center text-white">
            {[["115", "عملية انقرت"], ["12", "دفعة تتكرر"], ["936", "ر.س توفير بالسنة"]].map(([n, label]) => (
              <div key={label} className="px-2">
                <p className="num text-[28px] font-bold leading-none sm:text-[40px]">{n}</p>
                <p className="mt-2 text-[11.5px] text-white/60 sm:text-[13px]">{label}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-center text-[12px] text-ink-faint">مثال: نتيجة الكشف التجريبي اللي تقدر تجرّبه بنفسك.</p>
        </section>

        <section className="bg-white py-14 lg:py-20">
          <div className="mx-auto w-full max-w-[1080px] px-5">
            <h2 className="text-[28px] font-bold sm:text-[36px]">وش يسوي لك ريال+</h2>
            <div className="mt-10 space-y-14 lg:space-y-20">
              {FEATURES.map(({ Icon, title, body, shot, alt }, index) => (
                <article key={title} className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
                  <div className={index % 2 ? "lg:order-2" : ""}>
                    <span className="grid h-12 w-12 place-items-center rounded-[16px] bg-[#FFF4EC] text-brand"><Icon className="h-5 w-5" /></span>
                    <h3 className="mt-4 text-[24px] font-bold leading-[1.3] sm:text-[30px]">{title}</h3>
                    <p className="mt-3 max-w-[40ch] text-[15.5px] leading-[1.9] text-ink-soft">{body}</p>
                  </div>
                  <div className="rounded-[36px] bg-[#FFF4EC] px-4 py-10">
                    <Shot src={shot} alt={alt} />
                  </div>
                </article>
              ))}
            </div>
            <p className="mt-10 rounded-[22px] bg-[#FFF4EC] px-5 py-4 text-[14px] leading-[1.9] text-ink-soft">
              <b className="text-ink">وبعد:</b> مستشار البطاقات يقارن صرفك مع 156 بطاقة في السوق السعودي، حسب شروط كل بنك.
            </p>
          </div>
        </section>

        <section className="mx-auto w-full max-w-[1080px] px-5 py-14 lg:py-20">
          <h2 className="text-[28px] font-bold sm:text-[36px]">كيف تبدأ؟</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map(({ Icon, title, body }, index) => (
              <li key={title} className="panel flex items-start gap-4 p-6">
                <span className="num grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-[16px] font-bold text-white">{index + 1}</span>
                <div>
                  <h3 className="flex items-center gap-2 text-[16px] font-bold"><Icon className="h-4 w-4 text-brand" />{title}</h3>
                  <p className="mt-1.5 text-[13.5px] leading-[1.8] text-ink-soft">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-white py-14 lg:py-20">
          <div className="mx-auto w-full max-w-[720px] px-5">
            <h2 className="text-[28px] font-bold sm:text-[36px]">الأسئلة المتكررة</h2>
            <div className="mt-6 space-y-2.5">
              {FAQ.map(([q, a], index) => (
                <details key={q} open={index === 0} className="group rounded-[22px] bg-[#FFF4EC] px-5 py-1">
                  <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 text-[15.5px] font-bold [&::-webkit-details-marker]:hidden">
                    {q}
                    <Plus className="h-4 w-4 shrink-0 text-brand transition-transform group-open:rotate-45" />
                  </summary>
                  <p className="pb-4 text-[14px] leading-[1.9] text-ink-soft">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-ink px-5 py-16 text-center text-white lg:py-24">
          <h2 className="text-[34px] font-bold leading-[1.2] sm:text-[48px]">يطلع منك ريال…<br />يرجع لك <span className="text-brand">ريال+</span></h2>
          <div className="mt-7 flex justify-center"><Try /></div>
          <p className="mt-4 text-[13px] text-white/55">مجاناً · بدون تسجيل · كشفك ما يطلع من جوالك</p>
          <p className="mt-8 flex justify-center gap-5 text-[13px] text-white/55">
            <Link href="/privacy" className="inline-flex min-h-[44px] items-center underline underline-offset-4">الخصوصية</Link>
            <Link href="/terms" className="inline-flex min-h-[44px] items-center underline underline-offset-4">الشروط</Link>
          </p>
        </section>
      </main>
    </div>
  );
}
