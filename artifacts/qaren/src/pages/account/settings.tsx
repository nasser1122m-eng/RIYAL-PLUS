import { useClerk, useUser } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetMeQueryKey,
  useGetMe,
  useUpdateAlertPrefs,
  type AlertPrefs,
} from "@workspace/api-client-react";
import { AccountLayout } from "@/components/layout/account-layout";
import { SectionHeading, StatusChip } from "@/components/rp/primitives";
import { USER_ROLE_LABELS } from "@/lib/labels";
import { WeeklyEmailOptIn } from "@/components/rp/weekly-email";
import AccountGuard from "./account-gate";

export default function AccountSettings() {
  return (
    <AccountGuard>
      <AccountLayout currentPath="/account/settings">
        <SettingsContent />
      </AccountLayout>
    </AccountGuard>
  );
}

const ALERT_PREFS: { key: keyof AlertPrefs; label: string; hint: string }[] = [
  {
    key: "newOfferOnMyCards",
    label: "عرض جديد على بطاقاتي",
    hint: "عند إضافة عرض تقبله إحدى بطاقاتك المسجّلة.",
  },
  {
    key: "expiringFavorites",
    label: "قرب انتهاء عرض مفضّل",
    hint: "قبل انتهاء عرض حفظته في المفضلة.",
  },
  {
    key: "feeChanges",
    label: "تغيّر الرسوم",
    hint: "عند تغيّر الرسوم السنوية أو شروط بطاقة تتابعها.",
  },
  {
    key: "newInvestmentOpportunities",
    label: "منصات استثمار جديدة",
    hint: "عند إضافة منصة أو تحديث بياناتها المنشورة.",
  },
];

function SettingsContent() {
  const { user } = useUser();
  const { signOut } = useClerk();
  const { data } = useGetMe();
  const queryClient = useQueryClient();
  const updatePrefs = useUpdateAlertPrefs({
    mutation: {
      onSuccess: (profile) => {
        queryClient.setQueryData(getGetMeQueryKey(), profile);
      },
    },
  });
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
  return (
    <div className="max-w-2xl">
      <SectionHeading
        title="الإعدادات"
        description="تفاصيل حسابك في ريال بلس."
      />
      <dl className="mt-5 divide-y divide-[var(--rp-line)] border-y border-[var(--rp-line)]">
        <Row label="الاسم" value={user?.fullName || "غير مضاف"} />
        <Row
          label="البريد الإلكتروني"
          value={user?.primaryEmailAddress?.emailAddress || "غير مضاف"}
        />
        <Row
          label="نوع الحساب"
          value={
            data?.role ? (
              <StatusChip>{USER_ROLE_LABELS[data.role]}</StatusChip>
            ) : (
              "—"
            )
          }
        />
      </dl>
      <section className="mt-10" id="weekly-email">
        <h2 className="text-[20px] font-bold">البريد الأسبوعي</h2>
        <WeeklyEmailOptIn className="mt-3 border-y border-[var(--rp-line)]" />
      </section>
      <section className="mt-10">
        <h2 className="text-[20px] font-bold">التنبيهات</h2>
        <p className="mt-1 text-[15px] text-[var(--rp-ink-500)]">
          اختر ما تريد أن نُنبّهك إليه في صفحة التنبيهات.
        </p>
        {updatePrefs.isError && (
          <p role="alert" className="mt-3 text-[14px] text-[var(--rp-red-600)]">
            تعذّر حفظ التغيير، حاول مرة أخرى.
          </p>
        )}
        <ul className="mt-4 divide-y divide-[var(--rp-line)] border-y border-[var(--rp-line)]">
          {ALERT_PREFS.map(({ key, label, hint }) => {
            const checked = data?.alertPrefs?.[key] ?? false;
            return (
              <li key={key}>
                <label className="flex min-h-16 cursor-pointer items-center justify-between gap-4 py-3">
                  <span>
                    <span className="block text-[15px] font-semibold">
                      {label}
                    </span>
                    <span className="block text-[13px] text-[var(--rp-ink-500)]">
                      {hint}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    data-testid={`checkbox-pref-${key}`}
                    className="h-5 w-5 shrink-0 accent-[var(--rp-green-600)]"
                    checked={checked}
                    disabled={!data || updatePrefs.isPending}
                    onChange={(e) =>
                      updatePrefs.mutate({ data: { [key]: e.target.checked } })
                    }
                  />
                </label>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="mt-10">
        <h2 className="text-[20px] font-bold">إدارة الحساب</h2>
        <p className="mt-1 text-[15px] text-[var(--rp-ink-500)]">
          يمكنك تسجيل الخروج من هذا الجهاز.
        </p>
        <button
          data-testid="button-account-sign-out"
          className="btn-outline mt-4 text-[var(--rp-red-600)]"
          onClick={() => signOut({ redirectUrl: basePath || "/" })}
        >
          تسجيل الخروج
        </button>
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid min-h-16 items-center gap-2 py-3 sm:grid-cols-[180px_1fr]">
      <dt className="text-[14px] font-semibold text-[var(--rp-ink-500)]">
        {label}
      </dt>
      <dd className="text-[15px] font-semibold">{value}</dd>
    </div>
  );
}
