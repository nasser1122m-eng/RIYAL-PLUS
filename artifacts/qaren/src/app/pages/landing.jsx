// The site's front page: what ريال+ does, said simply, and one way in: «ابدأ الآن». The app is the next layer
// (/app). 10 Dec 2026: the app is two things, the cards adviser and commitments, and neither needs a statement;
// this page says those two. The figures in the phone and the pictures are what the app itself answered for one
// example (6,800 riyals a month of spending; three commitments), and say they are an example.
// 23 Dec 2026: the button says «ابدأ الآن», and under the first screen sits what people who tried it said.
// Those words come from lib/reviews.js, which holds real people's words only; while it is empty the section
// is not drawn.
import { ArrowLeft, CreditCard, LockKeyhole, Pencil, Plus, Quote, Repeat, Sparkles, UserRoundX } from "lucide-react";
import { Link } from "wouter";
import Logo from "@/app/components/Logo";
import { REVIEWS } from "@/app/lib/reviews";

const APP = "/app/cards";

// The two things the app does, each shown by a picture of the app itself (taken with the example above).
const FEATURES = [
  { Icon: CreditCard, title: "أفضل بطاقة لصرفك", body: "اكتب كم تصرف بالشهر، واختر العائد اللي تبيه: كاش باك، نقاط، أو أميال. نقارن 156 بطاقة ونطلّع لك الأنسب، وتقارنها مع بطاقاتك وتشوف الفرق.", shot: "/landing/app-cards.jpg", alt: "صورة من التطبيق: صرفك بالشهر، واختيار نوع العائد" },
  { Icon: Repeat, title: "أرخص باقة لكل التزام", body: "اختر التزاماتك: فاتورة الجوال، النت، النادي، الاشتراكات. نقول لك وش فيها توفير وكم، ووش ما فيها، من أسعار الشركات المنشورة.", shot: "/landing/app-commit.jpg", alt: "صورة من التطبيق: توفير 954 ريال بالسنة من التزامين" },
];

function Shot({ src, alt }) {
  return (
    <div className="relative mx-auto w-[264px] overflow-hidden rounded-[40px] border-[7px] border-ink bg-[#FFF4EC] shadow-[0_30px_60px_rgba(56,45,54,0.2)]">
      <img src={src} alt={alt} width="390" height="630" loading="lazy" decoding="async" className="block h-auto w-full" />
      <span className="absolute bottom-3 left-3 rounded-full bg-ink px-2.5 py-1 text-[10.5px] font-bold text-white">مثال</span>
    </div>
  );
}

const STEPS = [
  { Icon: Pencil, title: "اكتب صرفك والتزاماتك", body: "أرقام تقريبية تكفي. بدون كشف حساب وبدون تسجيل." },
  { Icon: CreditCard, title: "اختر اللي يهمك", body: "نوع عائد البطاقة، والالتزامات اللي تدفعها كل شهر." },
  { Icon: Sparkles, title: "شوف الفرق", body: "كم ترجّع لك أفضل بطاقة، وكم توفّر من التزاماتك." },
];

const FAQ = [
  ["هل ريال+ مجاني؟", "نعم. إذا قدّمت على بطاقة من رابطنا قد يدفع لنا البنك عمولة، وهذا ما يغيّر الترتيب ولا الأرقام."],
  ["لازم أسجّل أو أرفع كشف حسابي؟", "لا. تكتب صرفك والتزاماتك بيدك وتشوف نتيجتك. ما نطلب تسجيل، ولا كشف حساب، ولا كلمة مرور بنكك."],
  ["هل الأرقام دقيقة؟", "تقديرية. نحسبها من النِّسب والأسعار اللي تنشرها البنوك والشركات، والعائد أو السعر الفعلي حسب شروطهم. والنقاط والأميال ما نحوّلها لريال إلا إذا البنك نشر قيمتها."],
  ["من وين تجيبون الأسعار؟", "من صفحة الشركة أو البنك نفسه، ومع كل سعر مصدره وتاريخ قراءته."],
];

function Phone() {
  return (
    <div
      className="relative mx-auto w-[270px] rounded-[42px] border-[7px] border-ink bg-[#FFF4EC] p-3.5 shadow-[0_30px_60px_rgba(56,45,54,0.22)]"
      role="img"
      aria-label="مثال من التطبيق: أفضل البطاقات ترجّع 281 ريال بالشهر مقابل 171 لبطاقاتك، وتوفير 954 ريال بالسنة من الالتزامات"
    >
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-bold text-ink">ريال+</span>
        <span className="rounded-full bg-[#FFE9B8] px-2 py-0.5 text-[10px] font-bold text-[#8A5A00]">مثال</span>
      </div>
      <div className="mt-3 rounded-[22px] bg-ink p-4 text-white">
        <p className="text-[10px] font-bold text-white/50">أفضل البطاقات لصرفك</p>
        <p className="num mt-1 text-[26px] font-bold leading-none">281 <span className="text-[12px] font-semibold text-white/60">ر.س بالشهر</span></p>
        <div className="mt-3 flex h-1.5 gap-0.5 overflow-hidden rounded-full">
          <i className="flex-[171] bg-white/35" />
          <i className="flex-[110] bg-brand" />
        </div>
        <p className="mt-2 text-[10px] text-white/60">بطاقاتك 171 · الفرق <span className="num font-bold text-[#FFD98A]">+110</span> بالشهر</p>
      </div>
      <div className="mt-2.5 rounded-[22px] bg-brand p-4 text-white">
        <p className="text-[10px] font-bold text-white/75">ومن التزاماتك تقدر توفّر</p>
        <p className="num mt-1 text-[22px] font-bold leading-none">954 <span className="text-[11px] font-semibold text-white/75">ر.س بالسنة</span></p>
      </div>
      <div className="mt-2.5 space-y-2 rounded-[22px] bg-white p-3.5">
        {[
          ["إنترنت البيت: سرعة أقل", "690"],
          ["Netflix: انزل إلى Standard", "264"],
          ["فاتورة الجوال", null],
        ].map(([name, saves]) => (
          <div key={name} className="flex items-center justify-between gap-2 text-[10.5px]">
            <span className="min-w-0 truncate font-semibold text-ink">{name}</span>
            {saves ? (
              <span className="num shrink-0 rounded-full bg-[#FFE9B8] px-2 py-0.5 font-bold text-[#8A5A00]">{saves} ر.س</span>
            ) : (
              <span className="shrink-0 rounded-full bg-[#FFF4EC] px-2 py-0.5 font-bold text-ink-faint">ما فيها توفير</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const Try = ({ className = "" }) => (
  <Link href={APP} className={`btn-coral focus-ring min-h-[52px] px-8 text-[16px] ${className}`} data-testid="try-app">
    ابدأ الآن <ArrowLeft className="h-4 w-4" />
  </Link>
);

function Reviews() {
  if (!REVIEWS.length) return null;
  return (
    <section className="relative mx-auto w-full max-w-[1080px] px-5 pb-14" aria-labelledby="reviews-title" data-testid="reviews">
      <h2 id="reviews-title" className="text-[24px] font-bold sm:text-[30px]">وش قالوا اللي جرّبوه</h2>
      <ul className="mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 [scrollbar-width:none] md:grid md:grid-cols-3 md:overflow-visible md:pb-0 [&::-webkit-scrollbar]:hidden">
        {REVIEWS.map(({ text, name, about }) => (
          <li key={`${name}:${text}`} className="panel flex w-[84%] shrink-0 snap-start flex-col p-6 md:w-auto" data-testid="review">
            <Quote className="h-6 w-6 text-brand" aria-hidden />
            <blockquote className="mt-3 flex-1 text-[15.5px] leading-[1.9] text-ink">{text}</blockquote>
            <footer className="mt-5 flex items-center gap-3 border-t border-ink/[0.06] pt-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#FFE9B8] text-[15px] font-bold text-[#8A5A00]" aria-hidden>
                {name.trim().charAt(0)}
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-bold">{name}</p>
                {about ? <p className="text-[12px] text-ink-faint">{about}</p> : null}
              </div>
            </footer>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Landing() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#FFF4EC] text-ink">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[760px] overflow-hidden" aria-hidden>
        <i className="absolute -top-24 right-[-90px] h-[420px] w-[420px] rounded-full bg-[radial-gradient(#FFB59F,transparent_70%)] opacity-55 blur-[70px] [animation:drift_9s_ease-in-out_infinite_alternate]" />
        <i className="absolute left-[-120px] top-[240px] h-[460px] w-[460px] rounded-full bg-[radial-gradient(#ffd98a,transparent_70%)] opacity-50 blur-[70px] [animation:drift_11s_ease-in-out_infinite_alternate-reverse]" />
      </div>
      <header className="relative mx-auto flex w-full max-w-[1080px] items-center justify-between px-5 py-5">
        <Logo className="h-11 w-11" />
        <Link href={APP} className="focus-ring inline-flex min-h-[44px] items-center rounded-full bg-white px-5 text-[13.5px] font-bold text-ink shadow-soft">
          ابدأ الآن
        </Link>
      </header>

      <main>
        <section className="relative mx-auto grid w-full max-w-[1080px] items-center gap-12 px-5 pb-16 pt-8 lg:grid-cols-2 lg:pb-24 lg:pt-16">
          <div>
            <h1 className="text-[48px] font-bold leading-[1.12] sm:text-[68px]">
              <span className="text-brand">وين يضيع</span> ريالك؟
            </h1>
            <p className="mt-4 max-w-[30ch] text-[17px] leading-[1.8] text-ink-soft">
              اكتب صرفك والتزاماتك، وريال+ يقول لك أفضل بطاقة لك، وأرخص باقة لكل التزام.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Try />
              <span className="text-[13px] text-ink-faint">مجاناً · بدون تسجيل</span>
            </div>
            <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-[13px] font-semibold text-ink-soft">
              <li className="flex items-center gap-1.5"><LockKeyhole className="h-4 w-4 text-brand" />بدون كشف حساب</li>
              <li className="flex items-center gap-1.5"><UserRoundX className="h-4 w-4 text-brand" />بدون كلمة مرور البنك</li>
            </ul>
          </div>
          <div className="relative mx-auto">
            <Phone />
            <span className="rise absolute -left-3 top-[46%] flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[12px] font-bold text-ink shadow-[0_14px_30px_rgba(56,45,54,0.16)] sm:-left-10">
              <Sparkles className="h-3.5 w-3.5 text-brand" /> نقارن 156 بطاقة
            </span>
          </div>
        </section>

        <Reviews />

        <section className="relative mx-auto w-full max-w-[1080px] px-5 pb-14">
          <div className="grid grid-cols-3 divide-x divide-x-reverse divide-white/10 rounded-[30px] bg-ink px-2 py-6 text-center text-white">
            {[["156", "بطاقة نقارنها"], ["21", "بنك وجهة"], ["91", "باقة بسعرها المنشور"]].map(([n, label]) => (
              <div key={label} className="px-2">
                <p className="num text-[28px] font-bold leading-none sm:text-[40px]">{n}</p>
                <p className="mt-2 text-[11.5px] text-white/60 sm:text-[13px]">{label}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-center text-[12px] text-ink-faint">اللي في قاعدتنا اليوم، من صفحات البنوك والشركات نفسها.</p>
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
          <p className="mt-4 text-[13px] text-white/55">مجاناً · بدون تسجيل · بدون كشف حساب</p>
          <p className="mt-8 flex justify-center gap-5 text-[13px] text-white/55">
            <Link href="/privacy" className="inline-flex min-h-[44px] items-center underline underline-offset-4">الخصوصية</Link>
            <Link href="/terms" className="inline-flex min-h-[44px] items-center underline underline-offset-4">الشروط</Link>
          </p>
        </section>
      </main>
    </div>
  );
}
