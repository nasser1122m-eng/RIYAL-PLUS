// The two forms of the sign-in service, on the site's own ground (12 Dec 2026). The privacy policy is linked
// before an account is created (PDPL). Where sign-in is not set up, the page says so and leads back.
import { SignIn, SignUp } from "@clerk/react";
import { Link } from "wouter";
import Logo from "@/app/components/Logo";
import { ACCOUNTS_OPEN, SIGN_IN, SIGN_UP } from "@/app/lib/account";

function Frame({ children }) {
  return (
    <div className="min-h-screen bg-canvas px-5 py-8">
      <header className="mx-auto flex w-full max-w-[480px] items-center justify-between">
        <Link href="/" aria-label="ريال+: الصفحة الأولى">
          <Logo className="h-11 w-11" />
        </Link>
        <Link href="/app" className="focus-ring inline-flex min-h-[44px] items-center rounded-full bg-white px-5 text-[13px] font-bold text-ink shadow-soft">
          كمّل بدون حساب
        </Link>
      </header>
      <main className="mx-auto mt-8 flex w-full max-w-[480px] flex-col items-center gap-5">
        {ACCOUNTS_OPEN ? (
          children
        ) : (
          <div className="panel w-full p-6 text-center" data-testid="sign-closed">
            <h1 className="text-[20px] font-extrabold text-ink">تسجيل الدخول غير متاح على هذا الرابط</h1>
            <p className="mt-2 text-[13px] leading-[1.9] text-ink-soft">تقدر تستخدم ريال+ كامل بدون حساب.</p>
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

// After signing in he lands on his account page, unless the link he came by names another place (redirect_url).
export function SignInPage() {
  return (
    <Frame>
      <SignIn routing="path" path={SIGN_IN} signUpUrl={SIGN_UP} fallbackRedirectUrl="/app/account" />
    </Frame>
  );
}

export function SignUpPage() {
  return (
    <Frame>
      <SignUp routing="path" path={SIGN_UP} signInUrl={SIGN_IN} fallbackRedirectUrl="/app/account" />
    </Frame>
  );
}
