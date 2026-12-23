// The site's front page as an opening scene (23 Dec 2026, the owner: «change the whole design, like an app,
// simple but cinematic»). A dark stage in the site's own ink, one warm light, the coin in the middle, the
// question as a title card, and one button: «ابدأ الآن». Below it, each of the two things the app does is its
// own lit scene with a picture from inside the app; then what is in our base, what people who tried it said,
// how to start, the questions, and an end card. One narrow column like an app at every width; the stage fills
// the screen behind it. Things come into focus as they are reached; with reduced motion they are simply there.
// The app itself is the next layer (/app): the cards adviser and the commitments, and neither needs a statement.
// The pictures are what the app answered for one example and say so. The reviews come from lib/reviews.js,
// which holds real people's words only; while it is empty that section is not drawn.
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Plus, Quote } from "lucide-react";
import { Link } from "wouter";
import Logo from "@/app/components/Logo";
import { REVIEWS } from "@/app/lib/reviews";

const APP = "/app/cards";
const STAGE = "#1E161C"; // the site's ink, deepened for the stage

// The two things the app does, each with a picture of the app itself (one example: 6,800 riyals a month of
// spending; three commitments) and the colour of the light behind it.
const SCENES = [
  {
    title: ["أفضل بطاقة", "لصرفك"],
    body: "اكتب كم تصرف بالشهر، واختر العائد اللي تبيه: كاش باك، نقاط، أو أميال. نقارن 156 بطاقة ونطلّع لك الأنسب، وتقارنها مع بطاقاتك.",
    shot: "/landing/app-cards.jpg",
    alt: "صورة من التطبيق: صرفك بالشهر، واختيار نوع العائد",
    light: "rgba(243,107,79,0.42)",
  },
  {
    title: ["أرخص باقة", "لكل التزام"],
    body: "اختر التزاماتك: فاتورة الجوال، النت، النادي، الاشتراكات. نقول لك وش فيها توفير وكم، من أسعار الشركات المنشورة.",
    shot: "/landing/app-commit.jpg",
    alt: "صورة من التطبيق: توفير 954 ريال بالسنة من التزامين",
    light: "rgba(255,217,138,0.3)",
  },
];

// What is in our base today, read from the banks' and companies' own pages.
const BASE = [
  ["156", "بطاقة نقارنها"],
  ["21", "بنك وجهة"],
  ["91", "باقة بسعرها"],
];

const STEPS = [
  ["اكتب صرفك والتزاماتك", "أرقام تقريبية تكفي."],
  ["اختر اللي يهمك", "نوع عائد البطاقة، والالتزامات اللي تدفعها كل شهر."],
  ["شوف الفرق", "كم ترجّع لك أفضل بطاقة، وكم توفّر من التزاماتك."],
];

const FAQ = [
  ["هل ريال+ مجاني؟", "نعم. إذا قدّمت على بطاقة من رابطنا قد يدفع لنا البنك عمولة، وهذا ما يغيّر الترتيب ولا الأرقام."],
  ["لازم أسجّل أو أرفع كشف حسابي؟", "لا. تكتب صرفك والتزاماتك بيدك وتشوف نتيجتك. ما نطلب تسجيل، ولا كشف حساب، ولا كلمة مرور بنكك."],
  ["هل الأرقام دقيقة؟", "تقديرية. نحسبها من النِّسب والأسعار اللي تنشرها البنوك والشركات، والعائد أو السعر الفعلي حسب شروطهم. والنقاط والأميال ما نحوّلها لريال إلا إذا البنك نشر قيمتها."],
  ["من وين تجيبون الأسعار؟", "من صفحة الشركة أو البنك نفسه، ومع كل سعر مصدره وتاريخ قراءته."],
];

const focus = "outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#FFD98A]";
const glass = "rounded-[28px] border border-white/10 bg-white/[0.055]";
const warm = "bg-gradient-to-l from-[#FF8A6B] to-[#FFD98A] bg-clip-text text-transparent";

// A piece of the page that comes into focus the first time it is reached, like a camera settling on it.
function Focus({ children, className = "", delay = 0 }) {
  const node = useRef(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (seen || !node.current) return undefined;
    const watch = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setSeen(true); watch.disconnect(); } },
      { threshold: 0.16 },
    );
    watch.observe(node.current);
    return () => watch.disconnect();
  }, [seen]);
  return (
    <div
      ref={node}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-[opacity,transform,filter] duration-[1100ms] ease-[cubic-bezier(0.2,0.7,0.2,1)] motion-reduce:!translate-y-0 motion-reduce:!scale-100 motion-reduce:!opacity-100 motion-reduce:!blur-0 motion-reduce:transition-none ${seen ? "translate-y-0 scale-100 opacity-100 blur-0" : "translate-y-8 scale-[0.97] opacity-0 blur-[8px]"} ${className}`}
    >
      {children}
    </div>
  );
}

function Reviews() {
  if (!REVIEWS.length) return null;
  return (
    <section className="py-14" aria-labelledby="reviews-title" data-testid="reviews">
      <Focus>
        <h2 id="reviews-title" className="px-6 text-[30px] font-bold leading-[1.25] text-[#FFF4EC]">وش قالوا اللي جرّبوه</h2>
        <ul className="mt-6 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-6 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {REVIEWS.map(({ text, name, about }) => (
            <li key={`${name}:${text}`} className={`${glass} flex w-[272px] shrink-0 snap-center flex-col p-5`} data-testid="review">
              <Quote className="h-5 w-5 text-[#FFD98A]" aria-hidden />
              <blockquote className="mt-3 flex-1 text-[15px] leading-[1.9] text-[#FFF4EC]">{text}</blockquote>
              <footer className="mt-4 flex items-center gap-3 border-t border-white/10 pt-3.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#FFD98A] text-[14px] font-bold text-[#382D36]" aria-hidden>
                  {name.trim().charAt(0)}
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-bold text-[#FFF4EC]">{name}</p>
                  {about ? <p className="text-[12px] text-white/50">{about}</p> : null}
                </div>
              </footer>
            </li>
          ))}
        </ul>
      </Focus>
    </section>
  );
}

export default function Landing() {
  // The stage is dark, so while this page is up the browser's own bar and the ground behind the page are too.
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    const before = { theme: meta?.getAttribute("content"), ground: document.body.style.backgroundColor };
    meta?.setAttribute("content", STAGE);
    document.body.style.backgroundColor = STAGE;
    return () => {
      if (meta && before.theme) meta.setAttribute("content", before.theme);
      document.body.style.backgroundColor = before.ground;
    };
  }, []);

  // The button stays within reach, as in an app: once the first one scrolls away, the same button holds the
  // bottom of the screen.
  const first = useRef(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const node = first.current;
    if (!node || typeof IntersectionObserver === "undefined") return undefined;
    const watch = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting));
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  return (
    <div className="relative min-h-screen overflow-x-clip text-[#FFF4EC]" style={{ backgroundColor: STAGE }}>
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(120%_80%_at_50%_30%,transparent_40%,rgba(0,0,0,0.6)_100%)]" aria-hidden />
      <div className="cine-grain pointer-events-none fixed inset-0 z-30" aria-hidden />

      <div className="relative mx-auto w-full max-w-[430px]" data-testid="app-page">
        <main className="relative pb-28">
          <section className="relative flex min-h-[100svh] flex-col px-6 pb-7 pt-6">
            <div className="pointer-events-none absolute inset-x-[-40%] top-[-6%] h-[74%] bg-[conic-gradient(from_180deg_at_50%_0%,transparent_42%,rgba(255,170,140,0.34)_50%,transparent_58%)] blur-[22px] [mask-image:linear-gradient(to_bottom,black_35%,transparent)]" aria-hidden />
            <p className="cine-in relative text-[15px] font-bold text-white/55">ريال+</p>

            <div className="cine-in relative mx-auto mt-auto grid h-[236px] w-[236px] place-items-center [animation-delay:120ms]" aria-hidden>
              <i className="cine-breathe absolute inset-[-78px] rounded-full bg-[radial-gradient(circle,rgba(243,107,79,0.6),rgba(243,107,79,0.16)_45%,transparent_68%)] blur-[30px]" />
              <i className="absolute inset-[26px] rounded-full bg-[radial-gradient(circle,rgba(255,157,133,0.55),transparent_70%)] blur-[18px]" />
              <i className="absolute inset-[6px] rounded-full border border-white/[0.05]" />
              <i className="absolute inset-[34px] rounded-full border border-white/10" />
              <i className="absolute bottom-[26px] h-5 w-[128px] rounded-[50%] bg-black/60 blur-[14px]" />
              <span className="cine-float relative grid h-[138px] w-[138px] place-items-center overflow-hidden rounded-full bg-[radial-gradient(circle_at_34%_28%,#54424F,#2A2028_72%)] shadow-[0_0_0_1px_rgba(255,157,133,0.4),0_0_60px_rgba(243,107,79,0.5),0_30px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.18)]">
                <Logo tone="dark" gap="#3A2D37" title="" className="relative h-[88px] w-[88px]" />
                <b className="cine-sweep absolute inset-y-[-20px] left-1/2 w-9 bg-white/20 blur-[10px]" />
              </span>
            </div>

            <h1 className="cine-in relative mt-7 text-center text-[52px] font-bold leading-[1.16] [animation-delay:320ms]">
              <span className={`${warm} inline-block pb-2`}>وين يضيع</span>
              <br />
              ريالك؟
            </h1>
            <p className="cine-in relative mx-auto mt-4 max-w-[31ch] text-center text-[16px] leading-[1.85] text-white/65 [animation-delay:520ms]">
              اكتب صرفك والتزاماتك، وريال+ يقول لك أفضل بطاقة لك، وأرخص باقة لكل التزام.
            </p>

            <div ref={first} className="cine-in relative mt-auto pt-9 [animation-delay:760ms]">
              <Link href={APP} className={`btn-coral ${focus} min-h-[58px] w-full text-[17.5px] shadow-[0_18px_50px_rgba(243,107,79,0.5)]`} data-testid="try-app">
                ابدأ الآن <ArrowLeft className="h-[18px] w-[18px]" />
              </Link>
              <p className="mt-3.5 text-center text-[12.5px] text-white/45">مجاناً · بدون تسجيل · بدون كشف حساب</p>
            </div>
          </section>

          {SCENES.map(({ title, body, shot, alt, light }) => (
            <section key={shot} className="px-6 py-14">
              <Focus>
                <h2 className="text-[38px] font-bold leading-[1.2]">
                  {title[0]}
                  <br />
                  <span className={`${warm} inline-block pb-2`}>{title[1]}</span>
                </h2>
                <p className="mt-2 text-[15.5px] leading-[1.9] text-white/60">{body}</p>
              </Focus>
              <Focus delay={140} className="relative mt-10">
                <i className="absolute left-1/2 top-1/2 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[34px]" style={{ background: `radial-gradient(circle, ${light}, transparent 66%)` }} aria-hidden />
                <div className="relative mx-auto w-[252px] overflow-hidden rounded-[40px] border-[6px] border-[#0E0A0D] bg-[#FFF4EC] shadow-[0_50px_100px_rgba(0,0,0,0.65)]">
                  <img src={shot} alt={alt} width="390" height="630" loading="lazy" decoding="async" className="block h-auto w-full" />
                  <span className="absolute bottom-3 left-3 rounded-full bg-[#1E161C] px-2.5 py-1 text-[10.5px] font-bold text-white">مثال</span>
                </div>
              </Focus>
            </section>
          ))}

          <section className="px-6 py-14" aria-label="اللي في قاعدتنا اليوم">
            <Focus>
              <div className="grid grid-cols-3 divide-x divide-x-reverse divide-white/10 text-center">
                {BASE.map(([n, label]) => (
                  <div key={label} className="px-1">
                    <p className="num text-[42px] font-bold leading-none">{n}</p>
                    <p className="mt-2.5 text-[12px] text-white/50">{label}</p>
                  </div>
                ))}
              </div>
              <p className="mt-6 text-center text-[12px] text-white/40">اللي في قاعدتنا اليوم، من صفحات البنوك والشركات نفسها.</p>
            </Focus>
          </section>

          <Reviews />

          <section className="px-6 py-14" aria-labelledby="start-title">
            <Focus>
              <h2 id="start-title" className="text-[30px] font-bold leading-[1.25]">كيف تبدأ؟</h2>
              <ol className={`${glass} mt-6 divide-y divide-white/10`}>
                {STEPS.map(([title, body], index) => (
                  <li key={title} className="flex items-start gap-4 p-5">
                    <span className="num grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-[14px] font-bold text-white">{index + 1}</span>
                    <div>
                      <h3 className="text-[15.5px] font-bold">{title}</h3>
                      <p className="mt-1 text-[13.5px] leading-[1.8] text-white/55">{body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Focus>
          </section>

          <section className="px-6 py-14" aria-labelledby="faq-title">
            <Focus>
              <h2 id="faq-title" className="text-[30px] font-bold leading-[1.25]">الأسئلة المتكررة</h2>
              <div className="mt-6 space-y-2.5">
                {FAQ.map(([q, a]) => (
                  <details key={q} className={`group ${glass} px-5 py-1`}>
                    <summary className={`flex min-h-[54px] cursor-pointer list-none items-center justify-between gap-3 rounded-[20px] text-[14.5px] font-bold [&::-webkit-details-marker]:hidden ${focus}`}>
                      {q}
                      <Plus className="h-4 w-4 shrink-0 text-[#FFD98A] transition-transform group-open:rotate-45" />
                    </summary>
                    <p className="pb-4 text-[13.5px] leading-[1.9] text-white/60">{a}</p>
                  </details>
                ))}
              </div>
            </Focus>
          </section>

          <footer className="relative px-6 pb-6 pt-24 text-center">
            <i className="pointer-events-none absolute left-1/2 top-[38%] h-[320px] w-[320px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(243,107,79,0.4),transparent_66%)] blur-[30px]" aria-hidden />
            <Focus className="relative">
              <p className="text-[24px] font-bold leading-[1.5] text-white/60">يطلع منك ريال…</p>
              <p className="mt-1 text-[44px] font-bold leading-[1.25]">
                يرجع لك <span className={`${warm} inline-block pb-2`}>ريال+</span>
              </p>
            </Focus>
            <p className="relative mt-16 flex justify-center gap-5 text-[13px] text-white/45">
              <Link href="/privacy" className={`inline-flex min-h-[44px] items-center underline underline-offset-4 ${focus}`}>الخصوصية</Link>
              <Link href="/terms" className={`inline-flex min-h-[44px] items-center underline underline-offset-4 ${focus}`}>الشروط</Link>
            </p>
          </footer>
        </main>

        <div
          className={`fixed bottom-0 left-1/2 z-40 w-full max-w-[430px] -translate-x-1/2 bg-gradient-to-t from-[#1E161C] via-[#1E161C]/95 to-transparent px-6 pt-8 transition-[transform,opacity] duration-500 [padding-bottom:calc(14px+env(safe-area-inset-bottom,0px))] ${away ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-full opacity-0"}`}
          aria-hidden={!away}
        >
          <Link href={APP} tabIndex={away ? 0 : -1} className={`btn-coral ${focus} min-h-[56px] w-full text-[17px] shadow-[0_14px_40px_rgba(243,107,79,0.45)]`} data-testid="try-app">
            ابدأ الآن <ArrowLeft className="h-[18px] w-[18px]" />
          </Link>
        </div>
      </div>
    </div>
  );
}
