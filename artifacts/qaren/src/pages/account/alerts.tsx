import { useAuth } from "@/lib/auth";
import { AlertType, getListMyAlertsQueryKey, useListMyAlerts } from "@workspace/api-client-react";

import { AlertsView, type AlertItem } from "@/components/account/alerts-view";
import { useWeeklyEmail } from "@/components/rp/weekly-email";
import { formatDate } from "@/lib/format";
import { ALERT_TYPE_LABELS } from "@/lib/labels";
import { usePageMeta } from "@/lib/page-meta";
import AccountGuard from "./account-gate";

const KIND: Record<AlertType, AlertItem["kind"]> = {
  [AlertType.new_offer_on_card]: "offer",
  [AlertType.offer_expiring]: "ending",
  [AlertType.fee_updated]: "fee",
  [AlertType.new_opportunity]: "note",
  [AlertType.system]: "note",
};

/** «التنبيهات» (28 Nov 2026): his alerts and the weekly email, in the look of «حسابي» (components/account). */
export default function AccountAlerts() {
  usePageMeta({ title: "التنبيهات", noindex: true });
  const { isSignedIn } = useAuth();
  const list = useListMyAlerts({ query: { enabled: !!isSignedIn, queryKey: getListMyAlertsQueryKey() } });
  const { query: weekly, update } = useWeeklyEmail();
  const alerts: AlertItem[] | null = list.data
    ? // The server fills an empty list with one stand-in note («لا توجد تنبيهات جديدة», leading to the old cards page);
      // the page has its own words for «none», so the stand-in is left out.
      list.data.filter((a) => a.id !== "system-welcome").map((a) => ({ id: a.id, kind: KIND[a.type] ?? "note", kindLabel: ALERT_TYPE_LABELS[a.type] ?? "تنبيه", title: a.titleAr, body: a.bodyAr ?? "", date: formatDate(a.createdAt), href: a.href ?? null }))
    : null;
  return (
    <AccountGuard>
      <AlertsView
        alerts={alerts}
        failed={list.isError}
        failCode={(list.error as { status?: number } | null)?.status ?? null}
        onRetry={() => void list.refetch()}
        weekly={weekly.data ? !!weekly.data.enabled : null}
        weeklyEmail={weekly.data?.email ?? ""}
        weeklyBusy={update.isPending}
        weeklyFailed={update.isError || weekly.isError}
        onWeekly={(on) => update.mutate({ data: { enabled: on } })}
      />
    </AccountGuard>
  );
}
