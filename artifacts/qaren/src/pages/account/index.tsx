import { forgetBrowser } from "@/lib/guest";
import { usePageMeta } from "@/lib/page-meta";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetMeQueryKey, useGetMe, useUpdateAlertPrefs } from "@workspace/api-client-react";

import { AccountView, type AccountStep } from "@/components/account/account-view";
import { loadCommit } from "@/lib/commitments";
import { loadDaily } from "@/lib/daily";
import { loadAsked } from "@/lib/my-wallet";
import { useAuth, useClerk, useUser } from "@/lib/auth";
import AccountGuard from "./account-gate";

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/**
 * «حسابي» (28 Nov 2026, the owner): his details and his alerts on one page, in place of the overview with its tabs.
 *
 * His name and his mobile number are kept with the sign-in service (the number in the account's own notes, since a
 * verified phone is a paid part of that service and we do not verify it). The alerts switch is the account's
 * «عرض جديد على بطاقاتي» preference, the same one the settings page had.
 */
export default function AccountOverview() {
  usePageMeta({ title: "حسابي", noindex: true });
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const queryClient = useQueryClient();
  const { data: me } = useGetMe({ query: { enabled: !!isSignedIn, queryKey: getGetMeQueryKey() } });
  const prefs = useUpdateAlertPrefs({ mutation: { onSuccess: (profile) => queryClient.setQueryData(getGetMeQueryKey(), profile) } });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwDone, setPwDone] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

  const phone = typeof user?.unsafeMetadata?.phone === "string" ? user.unsafeMetadata.phone : "";
  const made = user?.createdAt ? new Date(user.createdAt) : null;
  const save = async (name: string, nextPhone: string) => {
    if (!user) return;
    setSaving(true);
    setSaved(false);
    setSaveFailed(false);
    try {
      const [firstName, ...rest] = name.split(/\s+/).filter(Boolean);
      await user.update({ firstName: firstName ?? "", lastName: rest.join(" "), unsafeMetadata: { ...user.unsafeMetadata, phone: nextPhone } });
      setSaved(true);
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };
  // His path, read from this device (the questions, his commitments, his board), in the order the bar has them.
  const asked = loadAsked();
  const commitments = loadCommit().items.length;
  const board = loadDaily().set;
  const steps: AccountStep[] = [
    { key: "wallet", label: "بطاقاتي", line: asked ? "جاوبت الأسئلة، وبطاقاتك مرتبة." : "جاوب أسئلة صرفك ونرتب لك بطاقاتك.", done: asked, href: "/my-wallet" },
    { key: "commit", label: "التزاماتي", line: commitments > 0 ? `مسجّل ${commitments} ${commitments === 1 ? "التزام" : "التزامات"}.` : "أضف اشتراكاتك وفواتيرك ونشوف وين أرخص.", done: commitments > 0, href: "/commitments" },
    { key: "daily", label: "صرفي", line: board ? "لوحتك شغّالة." : "حدّد ميزانيتك وتابع كم باقي لك.", done: board, href: "/daily" },
  ];
  const [delBusy, setDelBusy] = useState(false);
  const [delError, setDelError] = useState<string | null>(null);
  const password = async (current: string, next: string) => {
    if (!user) return;
    setPwBusy(true);
    setPwDone(false);
    setPwError(null);
    try {
      await user.updatePassword({ newPassword: next, ...(user.passwordEnabled ? { currentPassword: current } : {}), signOutOfOtherSessions: true });
      setPwDone(true);
    } catch (e) {
      const code = (e as { errors?: { code?: string }[] })?.errors?.[0]?.code ?? "";
      setPwError(
        code === "form_password_incorrect" ? "كلمة المرور الحالية غلط."
          : code === "form_password_pwned" ? "هذي الكلمة مكشوفة في تسريبات سابقة. اختر غيرها."
          : code.startsWith("form_password") ? "كلمة المرور الجديدة ضعيفة. اختر أطول أو أصعب."
          : "ما قدرنا نغيّرها الحين، جرّب مرة ثانية.",
      );
    } finally {
      setPwBusy(false);
    }
  };
  const remove = async () => {
    setDelBusy(true);
    setDelError(null);
    try {
      const r = await fetch("/api/me", { method: "DELETE", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: true }) });
      if (!r.ok) {
        const said = (await r.json().catch(() => null)) as { error?: string; message?: string } | null;
        setDelError(r.status === 403 || r.status === 502 ? (said?.error ?? said?.message ?? "ما قدرنا نحذف الحساب.") : "ما قدرنا نحذف الحساب الحين، جرّب مرة ثانية.");
        return;
      }
      forgetBrowser();
      await signOut({ redirectUrl: basePath || "/" }).catch(() => window.location.assign(basePath || "/"));
    } catch {
      setDelError("ما قدرنا نحذف الحساب الحين. تأكد من اتصالك وجرّب مرة ثانية.");
    } finally {
      setDelBusy(false);
    }
  };
  return (
    <AccountGuard>
      <AccountView
        deleting={delBusy}
        deleteError={delError}
        onDelete={() => void remove()}
        name={user?.fullName ?? ""}
        email={user?.primaryEmailAddress?.emailAddress ?? ""}
        phone={phone}
        since={made ? `${MONTHS[made.getMonth()]} ${made.getFullYear()}` : ""}
        notify={me?.alertPrefs ? !!me.alertPrefs.newOfferOnMyCards : null}
        notifyBusy={prefs.isPending}
        notifyFailed={prefs.isError}
        saving={saving}
        saved={saved}
        saveFailed={saveFailed}
        steps={steps}
        hasPassword={user?.passwordEnabled ?? true}
        passwordBusy={pwBusy}
        passwordDone={pwDone}
        passwordError={pwError}
        onPassword={password}
        onSave={save}
        onNotify={(on) => prefs.mutate({ data: { newOfferOnMyCards: on } })}
        onSignOut={() => void signOut({ redirectUrl: basePath || "/" })}
      />
    </AccountGuard>
  );
}
