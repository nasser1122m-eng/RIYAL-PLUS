import { useEffect, useRef } from "react";
import { Link } from "wouter";
import { useUnsubscribeEmailDigest } from "@workspace/api-client-react";
import { usePageMeta } from "@/lib/page-meta";

/** Landing page of the unsubscribe link in every weekly email. Works without signing in. */
export default function EmailUnsubscribePage() {
  usePageMeta({ title: "إلغاء الاشتراك في البريد الأسبوعي", noindex: true });
  const token = new URLSearchParams(window.location.search).get("token") ?? "";
  const unsubscribe = useUnsubscribeEmailDigest();
  const started = useRef(false);

  useEffect(() => {
    if (started.current || token.length < 8) return;
    started.current = true;
    unsubscribe.mutate({ data: { token } });
  }, [token, unsubscribe]);

  const invalid = token.length < 8 || (unsubscribe.error as { status?: number } | null)?.status === 404;
  const state = invalid ? "invalid" : unsubscribe.isSuccess ? "done" : unsubscribe.isError ? "error" : "pending";

  return (
    <section className="mx-auto w-full max-w-xl px-4 py-16" data-testid="page-email-unsubscribe" aria-live="polite">
      {state === "pending" && <h1 className="text-[24px] font-bold">جاري إلغاء الاشتراك…</h1>}
      {state === "done" && (
        <>
          <h1 className="text-[24px] font-bold">ألغينا اشتراكك في رسالة «عروضك هذا الأسبوع»</h1>
          <p className="mt-3 text-[16px] leading-8 text-[var(--rp-ink-700)]">
            لن تصلك هذه الرسالة بعد الآن. إن غيّرت رأيك تستطيع تفعيلها من جديد في{" "}
            <Link href="/account/settings#weekly-email" className="font-semibold text-[var(--rp-green-700)] underline underline-offset-4">الإعدادات</Link>.
          </p>
        </>
      )}
      {state === "invalid" && (
        <>
          <h1 className="text-[24px] font-bold">الرابط غير صالح</h1>
          <p className="mt-3 text-[16px] leading-8 text-[var(--rp-ink-700)]">
            لم نتعرف على رابط إلغاء الاشتراك هذا. سجّل الدخول وأوقف الرسالة من{" "}
            <Link href="/account/settings#weekly-email" className="font-semibold text-[var(--rp-green-700)] underline underline-offset-4">الإعدادات</Link>.
          </p>
        </>
      )}
      {state === "error" && (
        <>
          <h1 className="text-[24px] font-bold">تعذر إلغاء الاشتراك الآن</h1>
          <p className="mt-3 text-[16px] leading-8 text-[var(--rp-ink-700)]">حدث خطأ مؤقت. حاول مرة أخرى بعد قليل.</p>
          <button type="button" className="btn-primary mt-4" onClick={() => unsubscribe.mutate({ data: { token } })} data-testid="button-unsubscribe-retry">
            حاول مرة أخرى
          </button>
        </>
      )}
    </section>
  );
}
