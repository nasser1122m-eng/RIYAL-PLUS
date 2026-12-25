// The two forms of the sign-in service, on the site's own ground (12 Dec 2026; back on 24 Dec 2026 with the
// owner's «حط تسجيل»). The privacy policy is linked before an account is created (PDPL), and the page says what
// an account is for here: keeping his figures on this device. Where sign-in is not set up, the page says so and
// leads back.
import { SignIn, SignUp } from "@clerk/react";
import { Link } from "wouter";
import Logo from "@/app/components/Logo";
import { ACCOUNTS_OPEN, AFTER_SIGN, SIGN_IN, SIGN_UP, useSignReady } from "@/app/lib/account";

function Frame({ title, children }) {
  // The form is drawn only once the sign-in service's provider is around this page (25 Dec 2026: drawn one render
  // early, the library threw and the whole page fell over).
  const ready = useSignReady();
  return (
    <div className="min-h-screen bg-canvas px-5 py-8">
      <header className="mx-auto flex w-full max-w-[480px] items-center justify-between">
        <Link href="/" aria-label="ريال+: الصفحة الأولى" className="focus-ring inline-flex min-h-[44px] min-w-[44px] items-center rounded-full">
          <Logo className="h-11 w-11" />
        </Link>
        <Link href="/app" className="focus-ring inline-flex min-h-[44px] items-center rounded-full bg-white px-5 text-[13px] font-bold text-ink shadow-soft" data-testid="sign-skip">
          كمّل بدون تسجيل
        </Link>
      </header>
      <main className="mx-auto mt-8 flex w-full max-w-[480px] flex-col items-center gap-5">
        <h1 className="sr-only">{title}</h1>
        <p className="max-w-[440px] text-center text-[13.5px] leading-[1.9] text-ink" data-testid="sign-why">
          التسجيل يخلّي أرقامك ونتيجتك <b>محفوظة في هذا الجهاز</b> كل ما رجعت. بدون تسجيل تنمسح لما تقفل الموقع.
        </p>
        {ACCOUNTS_OPEN ? (
          ready ? (
            children
          ) : (
            <p className="py-10 text-[13.5px] font-bold text-ink-soft" role="status" data-testid="sign-loading">نحمّل نموذج التسجيل…</p>
          )
        ) : (
          <div className="panel w-full p-6 text-center" data-testid="sign-closed">
            <p className="text-[20px] font-extrabold text-ink">التسجيل غير متاح على هذا الرابط</p>
            <p className="mt-2 text-[13px] leading-[1.9] text-ink-soft">تقدر تستخدم ريال+ كامل بدون تسجيل.</p>
          </div>
        )}
        <p className="max-w-[440px] text-center text-[12.5px] leading-[1.9] text-ink-soft" data-testid="sign-privacy">
          بإنشاء حساب أو تسجيل الدخول فإنك توافق على{" "}
          <Link href="/terms" className="font-bold text-brand-deep underline underline-offset-4">شروط الاستخدام</Link>، وتقرّ بأنك قرأت{" "}
          <Link href="/privacy" className="font-bold text-brand-deep underline underline-offset-4">سياسة الخصوصية</Link> التي تشرح ما نحفظه عنك وكيف تحذفه.
        </p>
      </main>
    </div>
  );
}

// Signed in, he lands on his result, unless the link he came by names another place (redirect_url).
export function SignInPage() {
  return (
    <Frame title="تسجيل الدخول">
      <SignIn routing="path" path={SIGN_IN} signUpUrl={SIGN_UP} fallbackRedirectUrl={AFTER_SIGN} />
    </Frame>
  );
}

export function SignUpPage() {
  return (
    <Frame title="إنشاء حساب">
      <SignUp routing="path" path={SIGN_UP} signInUrl={SIGN_IN} fallbackRedirectUrl={AFTER_SIGN} />
    </Frame>
  );
}
