import { useEffect, useId, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  getGetMyEmailDigestQueryKey,
  useGetMyEmailDigest,
  useMarkEmailDigestInviteShown,
  useUpdateMyEmailDigest,
  type EmailDigestPreference,
} from "@workspace/api-client-react";
import { CARD_SAVED_EVENT } from "@/lib/weekly-email";

export const WEEKLY_EMAIL_LABEL = "أرسل لي عروض بطاقاتي كل أسبوع بالبريد";

export function useWeeklyEmail() {
  const { isSignedIn, userId } = useAuth();
  const queryClient = useQueryClient();
  // Scoped to the signed-in account so switching accounts never shows the previous person's email or choice.
  const queryKey = [...getGetMyEmailDigestQueryKey(), userId ?? "signed-out"];
  const query = useGetMyEmailDigest({
    query: { enabled: !!isSignedIn && !!userId, queryKey },
  });
  // The cache key is captured when the request starts, so a reply never lands in another account's cache.
  const scoped = {
    onMutate: () => ({ key: queryKey }),
    onSuccess: (pref: EmailDigestPreference, _vars: unknown, ctx: { key: unknown[] } | undefined) => {
      if (ctx) queryClient.setQueryData(ctx.key, pref);
    },
  };
  const update = useUpdateMyEmailDigest({ mutation: scoped });
  const markShown = useMarkEmailDigestInviteShown({ mutation: scoped });
  return { isSignedIn: !!isSignedIn, userId, query, update, markShown };
}

function PrivacyNote({ email }: { email?: string }) {
  return (
    <span className="block text-[13px] text-[var(--rp-ink-500)]">
      رسالة واحدة يوم الخميس فيها العروض الجديدة على بطاقاتك المحفوظة، والعروض التي حفظتها وتنتهي خلال 7 أيام، وتغيّر
      رسوم بطاقاتك. لا نرسلها في أسبوع بلا جديد، وتلغيها بضغطة من أي رسالة.
      {email ? <> تصل إلى <bdi>{email}</bdi>.</> : null}{" "}
      <Link href="/privacy#email" className="font-semibold text-[var(--rp-green-700)] underline underline-offset-4">
        ما الذي نحفظه لذلك
      </Link>
    </span>
  );
}

/** The consent switch, shared by the settings and alerts pages. Off until the user turns it on. */
export function WeeklyEmailOptIn({ className = "" }: { className?: string }) {
  const { query, update } = useWeeklyEmail();
  const pref = query.data;
  return (
    <div className={className} data-testid="weekly-email-optin">
      <label className="flex min-h-16 cursor-pointer items-center justify-between gap-4 py-3">
        <span>
          <span className="block text-[15px] font-semibold">{WEEKLY_EMAIL_LABEL}</span>
          <PrivacyNote email={pref?.email} />
        </span>
        <input
          type="checkbox"
          data-testid="checkbox-weekly-email"
          className="h-5 w-5 shrink-0 accent-[var(--rp-green-600)]"
          checked={pref?.enabled ?? false}
          disabled={!pref || update.isPending}
          onChange={(e) => update.mutate({ data: { enabled: e.target.checked } })}
        />
      </label>
      {update.isError && (
        <p role="alert" className="text-[14px] text-[var(--rp-red-600)]">
          تعذّر حفظ اختيارك، حاول مرة أخرى.
        </p>
      )}
    </div>
  );
}

/**
 * One-time invitation after the user saves a card. Shown at most once per
 * account (recorded on the server when it appears); never turns anything on by itself.
 */
export function WeeklyEmailInviteHost() {
  const { isSignedIn, userId, query, update, markShown } = useWeeklyEmail();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const titleId = useId();

  useEffect(() => {
    setOpen(false);
    setDone(false);
  }, [userId]);

  useEffect(() => {
    if (!isSignedIn) return;
    const onSaved = () => {
      const pref = query.data;
      if (!pref || pref.enabled || pref.inviteShown || markShown.isPending) return;
      setOpen(true);
      markShown.mutate();
    };
    window.addEventListener(CARD_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(CARD_SAVED_EVENT, onSaved);
  }, [isSignedIn, query.data, markShown]);

  if (!open) return null;
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      data-testid="weekly-email-invite"
      className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-lg border border-[var(--rp-line)] bg-[var(--rp-surface)] p-4 shadow-lg md:bottom-32"
    >
      {done ? (
        <div aria-live="polite">
          <p id={titleId} className="text-[15px] font-semibold">ستصلك أول رسالة يوم الخميس إن وُجد جديد على بطاقاتك.</p>
          <button type="button" className="btn-ghost btn-sm mt-2" onClick={() => setOpen(false)} data-testid="button-invite-close">
            إغلاق
          </button>
        </div>
      ) : (
        <>
          <h2 id={titleId} className="text-[16px] font-bold">{WEEKLY_EMAIL_LABEL}؟</h2>
          <div className="mt-1"><PrivacyNote email={query.data?.email} /></div>
          {update.isError && (
            <p role="alert" className="mt-2 text-[14px] text-[var(--rp-red-600)]">تعذّر التفعيل، حاول مرة أخرى.</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-primary btn-sm"
              disabled={update.isPending}
              data-testid="button-invite-accept"
              onClick={() => update.mutate({ data: { enabled: true } }, { onSuccess: () => setDone(true) })}
            >
              نعم، أرسلها لي
            </button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)} data-testid="button-invite-dismiss">
              ليس الآن
            </button>
          </div>
        </>
      )}
    </section>
  );
}
