import { useState } from "react";
import { useAuth } from "@clerk/react";
import {
  getListMyAlertsQueryKey,
  type UserAlert,
  useListMyAlerts,
} from "@workspace/api-client-react";
import { Link } from "wouter";
import { AccountLayout } from "@/components/layout/account-layout";
import {
  DataTable,
  EmptyState,
  SectionHeading,
  StatusChip,
  type DataColumn,
} from "@/components/rp/primitives";
import { formatDate } from "@/lib/format";
import { ALERT_TYPE_LABELS } from "@/lib/labels";
import { WeeklyEmailOptIn } from "@/components/rp/weekly-email";
import AccountGuard from "./account-gate";

export default function AccountAlerts() {
  const { isSignedIn } = useAuth();
  const { data, isLoading } = useListMyAlerts({
    query: { enabled: !!isSignedIn, queryKey: getListMyAlertsQueryKey() },
  });
  const [read, setRead] = useState<Set<string>>(new Set());
  const columns: DataColumn<UserAlert>[] = [
    { key: "type", header: "النوع", cell: (a) => ALERT_TYPE_LABELS[a.type] },
    {
      key: "alert",
      header: "التنبيه",
      cell: (a) => (
        <div className="max-w-md">
          <b>{a.titleAr}</b>
          <p className="text-[13px] text-[var(--rp-ink-500)]">{a.bodyAr}</p>
        </div>
      ),
    },
    { key: "date", header: "التاريخ", cell: (a) => formatDate(a.createdAt) },
    {
      key: "state",
      header: "الحالة",
      cell: (a) => (
        <StatusChip tone={read.has(a.id) ? "neutral" : "green"}>
          {read.has(a.id) ? "مقروء" : "غير مقروء"}
        </StatusChip>
      ),
    },
    {
      key: "actions",
      header: "إجراء",
      cell: (a) => (
        <div className="flex gap-3">
          {!read.has(a.id) && (
            <button
              data-testid={`button-mark-read-${a.id}`}
              className="min-h-11 text-[var(--rp-link)]"
              onClick={() => setRead((s) => new Set(s).add(a.id))}
            >
              تعليم كمقروء
            </button>
          )}
          {a.href && <Link href={a.href}>فتح</Link>}
        </div>
      ),
    },
  ];
  return (
    <AccountGuard>
      <AccountLayout currentPath="/account/alerts">
        <SectionHeading
          title="التنبيهات"
          description="آخر التحديثات المرتبطة بحسابك."
        />
        <WeeklyEmailOptIn className="mt-5 border-y border-[var(--rp-line)]" />
        {isLoading ? (
          <div className="mt-5 h-56 animate-pulse bg-[var(--rp-surface-2)]" />
        ) : data?.length ? (
          <div className="mt-5">
            <DataTable
              columns={columns}
              rows={data}
              rowKey={(a) => a.id}
              caption="تنبيهات الحساب"
            />
          </div>
        ) : (
          <div className="mt-5">
            <EmptyState art="saved"
              title="لا توجد تنبيهات"
              text="ستظهر هنا تحديثات بطاقاتك وعروضك."
            />
          </div>
        )}
      </AccountLayout>
    </AccountGuard>
  );
}
