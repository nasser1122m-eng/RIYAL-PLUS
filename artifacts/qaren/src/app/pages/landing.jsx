// The site's front page as an opening scene (23 Dec 2026, the owner: «change the whole design, like an app,
// simple but cinematic», then «make it really beautiful»). A dark stage in the site's own ink, one warm light
// from above, the coin turning slowly in it, the question as a title card, and one button: «ابدأ الآن».
// Below it, each of the two things the app does is its own scene: big words, then a picture from inside the
// app rising out of the dark. Then what is in our base (the numbers count up once), what people who tried it
// said, how to start, the questions, and an end card where the coin returns.
// One narrow column like an app at every width; the stage fills the screen behind it. Pieces come into place
// the first time they are reached; with reduced motion they are simply there.
// The next layer is the start journey (/app/start), then the app's two sections: the cards adviser and the
// commitments. A statement is one way to say his spending, never a condition.
// The pictures are what the app answered for one example and say so. The reviews come from lib/reviews.js,
// which holds real people's words only; while it is empty that section is not drawn.
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, Plus, Quote } from "lucide-react";
import { Link } from "wouter";
import Logo from "@/app/components/Logo";
import { REVIEWS } from "@/app/lib/reviews";
import { currentUser } from "@/app/api/base44Client";
import { journeyOf } from "@/app/lib/journey";
import { SIGN_IN, useAccount } from "@/app/lib/account";

const APP = "/app/home";
const STAGE = "#1E161C"; // the site's ink, deepened for the stage

// The two things the app does, each with a picture of the app itself (one example: 6,800 riyals a month of
// spending; three commitments) and the colour of the light behind it.
const SCENES = [
  {
    title: ["أفضل بطاقة", "لصرفك"],
    // 27 Dec 2026: points and miles are held back as «قريباً» (cards-page-fns.js, REWARDS_SOON), so the line promises
    // the cashback answer only. Before: «واختر العائد اللي تبيه: كاش باك، نقاط، أو أميال. نقارن 156 بطاقة».
    body: "اكتب كم تصرف بالشهر، ونطلّع لك أفضل بطاقة كاش باك لصرفك، وتقارنها مع بطاقاتك. مقارنة النقاط والأميال قريباً.",
    shot: "/landing/app-cards.jpg",
    alt: "صورة من التطبيق، مثال: صرف 6,800 بالشهر، وأفضل بطاقتين له",
    light: "rgba(243,107,79,0.5)",
  },
  {
    title: ["أرخص باقة", "لكل التزام"],
    body: "اختر التزاماتك: فاتورة الجوال، النت، النادي، الاشتراكات. نقول لك وش فيها توفير وكم، من أسعار الشركات المنشورة.",
    shot: "/landing/app-commit.jpg",
    alt: "صورة من التطبيق، مثال: التزامان لهما باقة أرخص، وكم توفّر بالسنة",
    light: "rgba(255,217,138,0.36)",
  },
];

// What is in our base today, read from the banks' and companies' own pages.
const BASE = [
  // 27 Dec 2026: «بطاقة نقارنها» before. While points and miles are held back, the ranking is among cashback cards.
  // 31 Dec 2026: 156 before; the reading of 23 Dec added 57. Ten more it holds are not added, on the owner's word:
  // their picture is not the card (app/data/cards.json, kept equal by lib/cards-data.test.ts).
  [213, "بطاقة في قاعدتنا"],
  [21, "بنك وجهة"],
  [91, "باقة بسعرها"],
];

const STEPS = [
  ["قل لنا صرفك", "اكتبه تقريبي، أو خل ريال+ يقرأ كشف حسابك في جهازك."],
  ["اختر بطاقاتك والتزاماتك", "أضف اللي تدفعه كل شهر، أو افحص إيصالات Gmail لاكتشاف اشتراكاتك ومواعيد تجديدها."],
  ["شوف كم تقدر توفّر", "رقم واحد بالسنة من الاثنين، ثم التفاصيل."],
];

const FAQ = [
  ["كيف أكتشف اشتراكاتي من Gmail؟", "من صفحة الاشتراكات اختر «فحص Gmail». الربط اختياري، وبإذنك يقدر ريال+ يقرأ كامل البريد بدون تعديل أو حذف. نحلّل الإيصالات ورسائل التجديد والإلغاء على جهازك، وما نرسل رسائلك أو مرفقاتك لخوادمنا. راجع النتائج واختر اللي تبي تضيفه لتقويم الدفعات. تقدر تضيف اشتراكاتك يدويًا إذا ما ربطت بريدك."],
  ["كم يكلّف ريال+؟", "تعرف كم تقدر توفّر بدون مقابل. فتح التفاصيل باشتراك 15 ريال، ومعه ضمان ذهبي: إذا ما وفّرنا عليك، ترجع لك فلوسك. والدفع ما فتح بعد: إلى أن يفتح، التفاصيل مفتوحة لأوائل المجرّبين وما نأخذ منك شي. وما نأخذ اليوم عمولة من أي بنك أو شركة: الترتيب والأرقام من حسابنا على أرقامك فقط."],
  ["لازم أسجّل أو أرفع كشف حسابي؟", "لا، ولا واحد منهم. تجرّب ريال+ كامل بدون تسجيل، وأرقامك تبقى لزيارتك وتنمسح لما تقفل الموقع. إذا تبيها تبقى للمرة الجاية، سجّل بعد ما تشوف نتيجتك: تنحفظ في جهازك فقط، مو عندنا. صرفك تكتبه بيدك، وإذا حبيت تقرأ كشف حسابك فهو ينقرأ في جهازك وما يطلع منه شي. وما نطلب كلمة مرور بنكك ولا رقم بطاقتك."],
  ["هل الأرقام دقيقة؟", "تقديرية. نحسبها من النِّسب والأسعار اللي تنشرها البنوك والشركات، والعائد أو السعر الفعلي حسب شروطهم. والنقاط والأميال ما نحوّلها لريال إلا إذا البنك نشر قيمتها."],
  ["من وين تجيبون الأسعار؟", "من صفحة الشركة أو البنك نفسه، ومع كل سعر مصدره وتاريخ قراءته."],
];

// Dust in the beam: where each mote starts (% from the left, % from the top), its size, how long it drifts,
// when it starts, and how far it leans.
const DUST = [
  [20, 60, 3, 9, 0, 16],
  [31, 44, 2, 11, 1.4, -12],
  [43, 68, 2, 8.5, 2.8, 10],
  [57, 38, 3, 12, 0.7, -16],
  [66, 62, 2, 9.5, 3.6, 14],
  [77, 50, 2, 10.5, 2, -8],
  [38, 54, 2, 13, 4.6, 18],
  [52, 72, 3, 8, 5.4, -14],
];

const focus = "focus-ring-light"; // plain CSS in index.css: the Tailwind form of it never showed a ring
const glass = "rounded-[28px] border border-white/10 bg-white/[0.055] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]";
const warm = "bg-gradient-to-l from-[#FF8A6B] to-[#FFD98A] bg-clip-text text-transparent";
const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// True from the first time the node is reached.
function useSeen(threshold = 0.16) {
  const node = useRef(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (seen || !node.current) return undefined;
    const watch = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setSeen(true); watch.disconnect(); } },
      { threshold },
    );
    watch.observe(node.current);
    return () => watch.disconnect();
  }, [seen, threshold]);
  return [node, seen];
}

// A piece of the page that comes into place the first time it is reached. `rise` is for a picture: it tips up
// from the floor and sharpens, like a camera settling on it.
function Focus({ children, className = "", delay = 0, rise = false }) {
  const [node, seen] = useSeen();
  const move = rise
    ? seen
      ? "opacity-100 blur-0 [transform:perspective(900px)_rotateX(0deg)_translateY(0)_scale(1)]"
      : "opacity-0 blur-[10px] [transform:perspective(900px)_rotateX(20deg)_translateY(56px)_scale(0.92)]"
    : seen
      ? "translate-y-0 opacity-100"
      : "translate-y-8 opacity-0";
  return (
    <div
      ref={node}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-[opacity,transform,filter] ease-[cubic-bezier(0.2,0.7,0.2,1)] motion-reduce:!opacity-100 motion-reduce:!blur-0 motion-reduce:transition-none motion-reduce:![transform:none] ${rise ? "duration-[1500ms]" : "duration-[1000ms]"} ${move} ${className}`}
    >
      {children}
    </div>
  );
}

// A number that counts up once, when it is first reached.
function Count({ to }) {
  const [node, seen] = useSeen(0.4);
  const [shown, setShown] = useState(to);
  useEffect(() => {
    if (!seen || still || typeof requestAnimationFrame === "undefined") return undefined;
    let frame = 0;
    const began = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - began) / 1400);
      setShown(Math.round(to * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    setShown(0);
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [seen, to]);
  return <span ref={node}>{shown}</span>;
}

// The coin: the site's mark on a dark face with a lit rim. In the opening it turns slowly and light crosses it.
function Coin({ size = 150, alive = false }) {
  return (
    <span className="relative block [perspective:900px]" style={{ width: size, height: size }}>
      <span
        className={`${alive ? "cine-turn " : ""}relative block h-full w-full rounded-full bg-[conic-gradient(from_215deg,#FFD98A,#F36B4F_22%,#4A2A26_48%,#F36B4F_74%,#FFD98A)] p-[2.5px] shadow-[0_0_70px_rgba(243,107,79,0.55),0_34px_60px_rgba(0,0,0,0.6)]`}
      >
        <span className="relative grid h-full w-full place-items-center overflow-hidden rounded-full bg-[radial-gradient(circle_at_34%_26%,#5E4A58,#2B2029_70%)] shadow-[inset_0_2px_0_rgba(255,255,255,0.14),inset_0_-10px_24px_rgba(0,0,0,0.35)]">
          <Logo tone="dark" gap="#3D303A" title="" className="relative h-[62%] w-[62%]" />
          {alive ? <b className="cine-sweep absolute inset-y-[-24px] left-1/2 w-9 bg-white/25 blur-[10px]" /> : null}
        </span>
      </span>
    </span>
  );
}

/**
 * What the one button says. 23 Dec 2026: it said «ابدأ الآن» to everyone, also to someone whose result is open
 * and to someone who stopped half way, as if he were to begin again. It leads to the same place as before: the
 * app, which opens his result, or the step of the start he stopped at.
 */
/** The way back in for someone who registered before: a guest starts afresh each time (24 Dec 2026). */
function SignInLine() {
  const account = useAccount();
  // 29 Dec 2026: not while the sign-in service is still answering for a browser that may be a member's: he was
  // offered «ادخل» as if he were a guest, and pressing it only sent him back to his result.
  if (!account.open || account.signedIn || !account.loaded) return null;
  return (
    <p className="mt-1 text-center">
      <Link href={SIGN_IN} className={`inline-flex min-h-[44px] items-center text-[13px] font-bold text-white/70 underline underline-offset-4 ${focus}`} data-testid="landing-sign-in">
        سجّلت قبل؟ ادخل
      </Link>
    </p>
  );
}

function startWord() {
  try {
    const journey = journeyOf(currentUser());
    if (journey.unlocked) return "افتح نتيجتي";
    if (Number(journey.step) > 0) return "كمّل من وين وقفت";
  } catch {
    /* a browser that keeps nothing: the first word */
  }
  return "ابدأ الآن";
}

function Start({ sticky = false, tabIndex }) {
  const [word] = useState(startWord);
  return (
    <Link
      href={APP}
      tabIndex={tabIndex}
      className={`btn-coral ${focus} relative w-full overflow-hidden ${sticky ? "min-h-[56px] text-[17px] shadow-[0_14px_40px_rgba(243,107,79,0.45)]" : "min-h-[60px] text-[20px] shadow-[0_20px_56px_rgba(243,107,79,0.55)]"}`}
      data-testid="try-app"
    >
      <i className="cine-shine pointer-events-none absolute inset-y-0 left-0 w-14 bg-white/25 blur-[10px]" aria-hidden />
      <span className="relative">{word}</span>
      <ArrowLeft className="relative h-[18px] w-[18px]" />
    </Link>
  );
}

function Reviews() {
  if (!REVIEWS.length) return null;
  return (
    <section className="py-14" aria-labelledby="reviews-title" data-testid="reviews">
      <Focus>
        <h2 id="reviews-title" className="px-6 text-[30px] font-bold leading-[1.25]">وش قالوا اللي جرّبوه</h2>
        <ul className="mt-6 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-6 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {REVIEWS.map(({ text, name, about }) => (
            <li key={`${name}:${text}`} className={`${glass} flex w-[272px] shrink-0 snap-center flex-col p-5`} data-testid="review">
              <Quote className="h-5 w-5 text-[#FFD98A]" aria-hidden />
              <blockquote className="mt-3 flex-1 text-[17px] leading-[1.9]">{text}</blockquote>
              <footer className="mt-4 flex items-center gap-3 border-t border-white/10 pt-3.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#FFD98A] text-[15px] font-bold text-[#382D36]" aria-hidden>
                  {name.trim().charAt(0)}
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-bold">{name}</p>
                  {about ? <p className="text-[13px] text-white/50">{about}</p> : null}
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
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(120%_80%_at_50%_30%,transparent_42%,rgba(0,0,0,0.62)_100%)]" aria-hidden />
      <div className="cine-grain pointer-events-none fixed inset-0 z-30" aria-hidden />

      <div className="relative mx-auto w-full max-w-[430px]" data-testid="app-page">
        <main className="relative pb-28">
          <section className="relative flex min-h-[100svh] flex-col px-6 pb-5 pt-6">
            {/* the light from above, and the dust in it */}
            <div className="cine-lit pointer-events-none absolute inset-x-[-45%] top-[-8%] h-[78%] bg-[conic-gradient(from_180deg_at_50%_0%,transparent_41%,rgba(255,176,146,0.4)_50%,transparent_59%)] blur-[24px] [mask-image:linear-gradient(to_bottom,black_30%,transparent)]" aria-hidden />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[70%] overflow-hidden" aria-hidden>
              {DUST.map(([left, top, size, seconds, delay, lean]) => (
                <i
                  key={`${left}:${top}`}
                  className="cine-dust absolute rounded-full bg-[#FFD9C2]"
                  style={{ left: `${left}%`, top: `${top}%`, width: size, height: size, animationDuration: `${seconds}s`, animationDelay: `${delay}s`, "--dx": `${lean}px` }}
                />
              ))}
            </div>


            <div className="cine-lit relative mx-auto mt-auto grid h-[250px] w-[250px] place-items-center [animation-delay:150ms]" aria-hidden>
              <i className="cine-breathe absolute inset-[-84px] rounded-full bg-[radial-gradient(circle,rgba(243,107,79,0.62),rgba(243,107,79,0.17)_45%,transparent_68%)] blur-[30px]" />
              <i className="absolute inset-[30px] rounded-full bg-[radial-gradient(circle,rgba(255,157,133,0.6),transparent_70%)] blur-[18px]" />
              <i className="cine-pulse absolute inset-[40px] rounded-full border border-[#FF9D85]/50" />
              <i className="cine-pulse absolute inset-[40px] rounded-full border border-[#FF9D85]/50 [animation-delay:2.2s]" />
              <i className="absolute inset-[8px] rounded-full border border-white/[0.05]" />
              <i className="absolute bottom-[22px] h-6 w-[136px] rounded-[50%] bg-black/65 blur-[14px]" />
              <Coin alive />
            </div>

            <h1 className="cine-in relative mt-6 text-center text-[56px] font-bold leading-[1.14] [animation-delay:380ms]">
              <span className={`${warm} inline-block pb-2`}>وين يضيع</span>
              <br />
              ريالك؟
            </h1>
            <p className="cine-in relative mx-auto mt-3.5 max-w-[31ch] text-center text-[17px] leading-[1.85] text-white/65 [animation-delay:560ms]">
              اكتب صرفك والتزاماتك، وريال+ يقول لك أفضل بطاقة لك، وأرخص باقة لكل التزام.
            </p>

            <div ref={first} className="cine-in relative mt-auto pt-8 [animation-delay:780ms]">
              <Start />
              <p className="mt-3.5 text-center text-[13px] text-white/45">جرّب بدون تسجيل · بدون كلمة مرور البنك</p>
              <SignInLine />
              <ChevronDown className="cine-cue mx-auto mt-2 h-4 w-4 text-white/40" aria-hidden />
            </div>
          </section>

          {SCENES.map(({ title, body, shot, alt, light }) => (
            <section key={shot} className="px-6 pb-6 pt-16">
              <Focus>
                <h2 className="text-[40px] font-bold leading-[1.18]">
                  {title[0]}
                  <br />
                  <span className={`${warm} inline-block pb-2`}>{title[1]}</span>
                </h2>
                <p className="mt-2 text-[17px] leading-[1.9] text-white/60">{body}</p>
              </Focus>
              <div className="relative mt-10">
                <i className="absolute left-1/2 top-[46%] h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[36px]" style={{ background: `radial-gradient(circle, ${light}, transparent 66%)` }} aria-hidden />
                <Focus rise delay={120} className="relative">
                  {/* the picture rises out of the dark: its lower part fades into the stage */}
                  <div className="relative mx-auto w-[262px] overflow-hidden rounded-t-[42px] border-[6px] border-b-0 border-[#0E0A0D] bg-[#FFF4EC] shadow-[0_0_0_1px_rgba(255,255,255,0.08)] [mask-image:linear-gradient(to_bottom,black_58%,transparent_97%)]">
                    <img src={shot} alt={alt} width="390" height="630" loading="lazy" decoding="async" className="block h-auto w-full" />
                    <span className="absolute left-3 top-3 rounded-full bg-[#1E161C] px-2.5 py-1 text-[13px] font-bold text-white">مثال</span>
                  </div>
                </Focus>
              </div>
            </section>
          ))}

          <section className="px-6 py-14" aria-label="اللي في قاعدتنا اليوم">
            <Focus>
              <div className="grid grid-cols-3 divide-x divide-x-reverse divide-white/10 text-center">
                {BASE.map(([n, label]) => (
                  <div key={label} className="px-1">
                    <p className={`num text-[46px] font-bold leading-none ${warm}`}><Count to={n} /></p>
                    <p className="mt-2.5 text-[13px] text-white/55">{label}</p>
                  </div>
                ))}
              </div>
              <p className="mt-6 text-center text-[13px] text-white/40">اللي في قاعدتنا اليوم، من صفحات البنوك والشركات نفسها.</p>
            </Focus>
          </section>

          <Reviews />

          <section className="px-6 py-14" aria-labelledby="start-title">
            <Focus>
              <h2 id="start-title" className="text-[30px] font-bold leading-[1.25]">كيف تبدأ؟</h2>
            </Focus>
            <ol className="relative mt-7 space-y-3">
              {STEPS.map(([title, body], index) => (
                <li key={title}>
                  <Focus delay={index * 130} className={`${glass} relative flex items-center gap-4 p-5`}>
                    <span className="num relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-[15px] font-bold text-on-brand shadow-[0_0_24px_rgba(243,107,79,0.6)]">{index + 1}</span>
                    <div>
                      <h3 className="text-[17px] font-bold">{title}</h3>
                      <p className="mt-1 text-[15px] leading-[1.8] text-white/55">{body}</p>
                    </div>
                  </Focus>
                </li>
              ))}
            </ol>
          </section>

          <section className="px-6 py-14" aria-labelledby="faq-title">
            <Focus>
              <h2 id="faq-title" className="text-[30px] font-bold leading-[1.25]">الأسئلة المتكررة</h2>
              <div className="mt-6 space-y-2.5">
                {FAQ.map(([q, a]) => (
                  <details key={q} className={`group ${glass} px-5 py-1`}>
                    <summary className={`flex min-h-[54px] cursor-pointer list-none items-center justify-between gap-3 rounded-[20px] text-[15px] font-bold [&::-webkit-details-marker]:hidden ${focus}`}>
                      {q}
                      <Plus className="h-4 w-4 shrink-0 text-[#FFD98A] transition-transform duration-300 group-open:rotate-45" />
                    </summary>
                    <p className="pb-4 text-[15px] leading-[1.9] text-white/60">{a}</p>
                  </details>
                ))}
              </div>
            </Focus>
          </section>

          <footer className="relative px-6 pb-6 pt-20 text-center">
            <i className="pointer-events-none absolute left-1/2 top-[130px] h-[360px] w-[360px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(243,107,79,0.5),transparent_66%)] blur-[32px]" aria-hidden />
            <Focus rise className="relative mx-auto w-fit">
              <span aria-hidden><Coin size={96} /></span>
            </Focus>
            <Focus className="relative mt-9" delay={160}>
              <p className="text-[24px] font-bold leading-[1.5] text-white/60">يطلع منك ريال…</p>
              <p className="mt-1 text-[46px] font-bold leading-[1.22]">
                يرجع لك <span className={`${warm} inline-block pb-2`}>ريال+</span>
              </p>
            </Focus>
            {/* 25 Dec 2026, a team member: the address people write to, at the foot of the front page. */}
            <p className="relative mt-14 text-[15px] text-white/60" data-testid="contact">
              للتواصل:{" "}
              <a href="mailto:contact@riyalplus.org" dir="ltr" className={`inline-flex min-h-[44px] items-center font-bold text-white underline underline-offset-4 ${focus}`} data-testid="contact-email">
                contact@riyalplus.org
              </a>
            </p>
            <p className="relative mt-2 flex justify-center gap-5 text-[15px] text-white/45">
              <Link href="/privacy" className={`inline-flex min-h-[44px] min-w-[44px] items-center underline underline-offset-4 ${focus}`}>الخصوصية</Link>
              <Link href="/terms" className={`inline-flex min-h-[44px] min-w-[44px] items-center underline underline-offset-4 ${focus}`}>الشروط</Link>
            </p>
          </footer>
        </main>

        <div
          className={`fixed bottom-0 left-1/2 z-40 w-full max-w-[430px] -translate-x-1/2 bg-gradient-to-t from-[#1E161C] via-[#1E161C]/95 to-transparent px-6 pt-9 transition-[transform,opacity] duration-500 [padding-bottom:calc(14px+env(safe-area-inset-bottom,0px))] ${away ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-full opacity-0"}`}
          aria-hidden={!away}
        >
          <Start sticky tabIndex={away ? 0 : -1} />
        </div>
      </div>
    </div>
  );
}
