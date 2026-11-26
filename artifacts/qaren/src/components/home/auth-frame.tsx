import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { ArrowRight, BadgePercent, CalendarClock, ReceiptText, Wallet } from "lucide-react";

import { useAuth } from "@/lib/auth";

import "./auth-frame.css";

/**
 * The frame around the sign-in and sign-up forms, and the page a visitor without an account meets on a members'
 * page (26 Nov 2026, the owner: «نطور صفحة تسجيل الدخول»). One side says what an account opens, in the site's own
 * four sections; the other holds the form. The form itself is the sign-in service's.
 */
const OPENS = [
  { Icon: Wallet, title: "محفظتي", line: "بطاقاتك ونتيجتك محفوظة، وما تعيد الأسئلة كل مرة." },
  { Icon: CalendarClock, title: "التزاماتي", line: "وين تلقى اشتراكاتك وفواتيرك أرخص، ووين فيه مجال تفاوض." },
  { Icon: ReceiptText, title: "صرفي", line: "لوحة وحدة: كم باقي لك هالشهر، بنودك، ومواعيد التزاماتك." },
  { Icon: BadgePercent, title: "عروضي", line: "العروض اللي على بطاقاتك أنت." },
];

export function AuthBenefits({ title, line }: { title: string; line: string }) {
  return (
    <div className="af-side">
      <Link href="/" className="af-logo" aria-label="ريال+، الرئيسية">
        ريال<span>+</span>
      </Link>
      <h1>{title}</h1>
      <p className="af-line">{line}</p>
      <ul>
        {OPENS.map(({ Icon, title: t, line: l }) => (
          <li key={t}>
            <span aria-hidden>
              <Icon />
            </span>
            <div>
              <b>{t}</b>
              <small>{l}</small>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AuthFrame({ mode, children, note }: { mode: "in" | "up"; children: ReactNode; note?: ReactNode }) {
  // The form is the sign-in service's. When it has not answered after a while (no connection, or sign-in is not
  // set up on this address), the visitor is told so instead of facing an empty page.
  const { isLoaded } = useAuth();
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (isLoaded) return setLate(false);
    const t = window.setTimeout(() => setLate(true), 7000);
    return () => window.clearTimeout(t);
  }, [isLoaded]);
  return (
    <div dir="rtl" className="rp-public af" data-testid={`auth-${mode}`}>
      <AuthBenefits
        title={mode === "in" ? "أهلاً برجعتك. كمّل من وين وقفت." : "أنشئ حسابك، واحفظ بطاقاتك."}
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
            <span>جرّب تحدّث الصفحة بعد شوي. وتقدر الحين تجرّب «محفظتي» بدون حساب.</span>
            <Link href="/my-wallet" className="af-btn">
              جرّب بدون حساب
            </Link>
          </div>
        ) : null}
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
        {note}
      </div>
    </div>
  );
}

/** A members' page opened without an account: what it is, and the two ways in, coming back to the same page. */
export function MembersOnly({ path }: { path: string }) {
  const back = `?redirect_url=${encodeURIComponent(path)}`;
  const name = path.startsWith("/daily") ? "صرفي" : path.startsWith("/deals") ? "عروضي" : "التزاماتي";
  return (
    <div dir="rtl" className="af af--inline" data-testid="members-only">
      <AuthBenefits title={`«${name}» تفتح بحسابك`} line="سجّل دخولك أو أنشئ حساب مجاني، ونرجّعك لهالصفحة على طول." />
      <div className="af-form af-form--gate">
        <Link href={`/sign-up${back}`} className="af-btn af-btn--fill" data-testid="link-gate-sign-up">
          أنشئ حساب
        </Link>
        <Link href={`/sign-in${back}`} className="af-btn" data-testid="link-gate-sign-in">
          تسجيل الدخول
        </Link>
        <p className="af-switch">
          تبي تجرّب أول؟ <Link href="/my-wallet">صمّم محفظتك بدون حساب</Link>
        </p>
      </div>
    </div>
  );
}
