import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { ArrowRight, BadgePercent, CreditCard, LayoutGrid, PieChart, Repeat, type LucideIcon } from "lucide-react";

import { StationArt } from "@/components/home/home-top";

import { useAuth } from "@/lib/auth";
import { V4_HOME } from "@/lib/features";
import { usePageMeta } from "@/lib/page-meta";

import "./auth-frame.css";

/**
 * The frame around the sign-in and sign-up forms, and the page a visitor without an account meets on a members'
 * page (26 Nov 2026, the owner: «نطور صفحة تسجيل الدخول»). One side says what an account opens, in the site's own
 * four sections; the other holds the form. The form itself is the sign-in service's.
 */
type TileKey = "card" | "bill" | "board" | "deals";
const OPENS: { key: TileKey; title: string; words: string }[] = [
  { key: "card", title: "بطاقاتي", words: "بطاقاتك محفوظة" },
  { key: "bill", title: "التزاماتي", words: "نفس الخدمة بأقل" },
  { key: "board", title: "صرفي", words: "كم باقي لك" },
  { key: "deals", title: "عروضي", words: "عروض بطاقاتك" },
];

/**
 * 7 Dec 2026 (a team member: «عدل صفحة تسجيل الدخول بالثيم الجديد»): with the new look on, the frame wears it: ink
 * and white, the site's green only on the plus, and the four sections the new app has, each by its own mark.
 */
const FRESH: { title: string; words: string; Icon: LucideIcon }[] = [
  { title: "لوحتي", words: "ريالك الضائع وخطة ترجّعه", Icon: LayoutGrid },
  { title: "البطاقات", words: "أنسب بطاقات لصرفك", Icon: CreditCard },
  { title: "الاشتراكات", words: "نفس الخدمة بأقل", Icon: Repeat },
  { title: "المصروفات", words: "وين راح صرفك", Icon: PieChart },
];
const NEW = V4_HOME ? " af--new" : "";

/** What an account opens, as four pictures with a word or two each; they light up in turn, and under his finger. */
export function AuthBenefits({ title, line }: { title: string; line: string }) {
  const [on, setOn] = useState(0);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => setOn((i) => (i + 1) % OPENS.length), 2200);
    return () => window.clearInterval(t);
  }, [held]);
  if (V4_HOME) {
    return (
      <div className="af-side">
        <Link href="/" className="af-logo" aria-label="ريال+، الرئيسية">
          ريال<span>+</span>
        </Link>
        <h1>{title}</h1>
        <p className="af-line">{line}</p>
        <ul className="af-opens">
          {FRESH.map(({ title: name, words, Icon }) => (
            <li key={name}>
              <span aria-hidden><Icon /></span>
              <div>
                <b>{name}</b>
                <small>{words}</small>
              </div>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="af-side">
      <Link href="/" className="af-logo" aria-label="ريال+، الرئيسية">
        ريال<span>+</span>
      </Link>
      <h1>{title}</h1>
      <p className="af-line">{line}</p>
      <ul className="af-tiles" onPointerLeave={() => setHeld(false)}>
        {OPENS.map((o, i) => (
          <li key={o.key} className={i === on ? "is-on" : undefined} onPointerEnter={() => { setHeld(true); setOn(i); }} onClick={() => { setHeld(true); setOn(i); }}>
            <span className="af-pic" aria-hidden>
              {o.key === "deals" ? <BadgePercent className="af-pic-icon" /> : <StationArt station={o.key} example={null} size="sm" />}
            </span>
            <b>{o.title}</b>
            <small>{o.words}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AuthFrame({ mode, children, note }: { mode: "in" | "up"; children: ReactNode; note?: ReactNode }) {
  // The form is the sign-in service's. When it has not answered after a while (no connection, or sign-in is not
  // set up on this address), the visitor is told so instead of facing an empty page.
  usePageMeta({ title: mode === "in" ? "تسجيل الدخول" : "أنشئ حسابك", description: "حساب ريال+ يحفظ بطاقاتك والتزاماتك وصرفك، وتلقاها على أي جهاز.", noindex: true });
  const { isLoaded } = useAuth();
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (isLoaded) return setLate(false);
    const t = window.setTimeout(() => setLate(true), 7000);
    return () => window.clearTimeout(t);
  }, [isLoaded]);
  return (
    <div dir="rtl" className={`rp-public af${NEW}`} data-testid={`auth-${mode}`}>
      <AuthBenefits
        title={mode === "in" ? "أهلاً برجعتك. كمّل من وين وقفت." : "أنشئ حسابك، وابدأ إدارة أموالك بذكاء."}
        line={mode === "in" ? "سجّل دخولك وتلقى بطاقاتك والتزاماتك وصرفك مثل ما تركتها." : "الحساب مجاني وياخذ دقيقة. بدون رقم بطاقة وبدون ربط بنكي."}
      />
      <div className="af-form">
        <Link href="/" className="af-back">
          <ArrowRight aria-hidden /> الرئيسية
        </Link>
        {children}
        {late && !isLoaded ? (
          <div className="af-late" role="status" data-testid="auth-late">
            <b>نموذج التسجيل ما حمّل</b>
            <span>جرّب تحدّث الصفحة بعد شوي. وتقدر الحين تجرّب «بطاقاتي» بدون حساب.</span>
            <Link href="/my-wallet" className="af-btn">
              جرّب بدون حساب
            </Link>
          </div>
        ) : null}
        {/* 28 Nov 2026: the form says this itself, in its foot; ours shows only while the form has not come. */}
        {!isLoaded ? (
          <p className="af-switch">
            {mode === "in" ? (
              <>
                ما عندك حساب؟ <Link href="/sign-up">أنشئ حسابك</Link>
              </>
            ) : (
              <>
                عندك حساب؟ <Link href="/sign-in">سجّل دخولك</Link>
              </>
            )}
          </p>
        ) : null}
        {note}
      </div>
    </div>
  );
}

/**
 * «تسجيل الدخول» on an address where sign-in cannot work yet (the hosting company's own address: the sign-in service
 * needs the site's own domain). The same frame, and plain words in the form's place.
 */
export function AuthSoon() {
  return (
    <div dir="rtl" className={`rp-public af${NEW}`} data-testid="auth-soon">
      <AuthBenefits title="الحسابات تنفتح قريب" line="تسجيل الدخول يشتغل أول ما ينربط ريال+ بدومينه. لين ذاك الوقت كل الخدمات مفتوحة لك بدون حساب." />
      <div className="af-form">
        <Link href="/" className="af-back">
          <ArrowRight aria-hidden /> الرئيسية
        </Link>
        <div className="af-late" role="status">
          <b>تسجيل الدخول مو متاح على هذا العنوان</b>
          <span>تقدر تستخدم كل الخدمات الحين بدون حساب.</span>
          <Link href="/services" className="af-btn" data-testid="link-auth-soon-services">
            افتح الخدمات
          </Link>
        </div>
      </div>
    </div>
  );
}

/** A members' page opened without an account: what it is, and the two ways in, coming back to the same page. */
export function MembersOnly({ path }: { path: string }) {
  const back = `?redirect_url=${encodeURIComponent(path)}`;
  const name = path.startsWith("/daily") ? "صرفي" : path.startsWith("/deals") ? "عروضي" : "التزاماتي";
  return (
    <div dir="rtl" className={`af af--inline${NEW}`} data-testid="members-only">
      <AuthBenefits title={`«${name}» تفتح بحسابك`} line="سجّل دخولك أو أنشئ حساب مجاني، ونرجّعك لهالصفحة على طول." />
      <div className="af-form af-form--gate">
        <Link href={`/sign-up${back}`} className="af-btn af-btn--fill" data-testid="link-gate-sign-up">
          أنشئ حساب
        </Link>
        <Link href={`/sign-in${back}`} className="af-btn" data-testid="link-gate-sign-in">
          تسجيل الدخول
        </Link>
        <p className="af-switch">
          تبي تجرّب أول؟ <Link href="/my-wallet">ابدأ بدون حساب</Link>
        </p>
      </div>
    </div>
  );
}
