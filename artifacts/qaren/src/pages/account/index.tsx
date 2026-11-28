import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetMeQueryKey, useGetMe, useUpdateAlertPrefs } from "@workspace/api-client-react";

import { AccountView } from "@/components/account/account-view";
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
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const queryClient = useQueryClient();
  const { data: me } = useGetMe({ query: { enabled: !!isSignedIn, queryKey: getGetMeQueryKey() } });
  const prefs = useUpdateAlertPrefs({ mutation: { onSuccess: (profile) => queryClient.setQueryData(getGetMeQueryKey(), profile) } });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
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
  return (
    <AccountGuard>
      <AccountView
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
        onSave={save}
        onNotify={(on) => prefs.mutate({ data: { newOfferOnMyCards: on } })}
        onSignOut={() => void signOut({ redirectUrl: basePath || "/" })}
      />
    </AccountGuard>
  );
}
