import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetAdminEmailDigestQueryKey,
  getPreviewAdminEmailDigestQueryKey,
  useGetAdminEmailDigest,
  usePreviewAdminEmailDigest,
  useRunAdminEmailDigest,
  type EmailDigestRun,
} from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import { ActionButton, ErrorBlock, KeyValueList, LoadingBlock, PageHeader, SectionTitle } from "@/components/admin/kit";
import { DataTable, EmptyState, NoticeBox, StatusChip, type DataColumn } from "@/components/rp/primitives";
import { EMAIL_DIGEST_RUN_LABELS, EMAIL_DIGEST_RUN_TONES, formatDateTime, formatRelativeTime } from "@/lib/admin-labels";
import { formatNumber } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";


export default function AdminEmailDigest() {
  const status = useGetAdminEmailDigest({ query: { queryKey: getGetAdminEmailDigestQueryKey(), refetchInterval: (q) => (q.state.data?.runs[0]?.status === "running" ? 5_000 : false) } });
  const run = useRunAdminEmailDigest();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [showPreview, setShowPreview] = useState(false);
  const preview = usePreviewAdminEmailDigest({ query: { queryKey: getPreviewAdminEmailDigestQueryKey(), enabled: showPreview } });
  const data = status.data;
  const last = data?.runs[0];

  const columns: DataColumn<EmailDigestRun>[] = [
    { key: "week", header: "الأسبوع", cell: (r) => <bdi>{r.weekKey}</bdi> },
    { key: "status", header: "النتيجة", cell: (r) => <StatusChip tone={EMAIL_DIGEST_RUN_TONES[r.status]}>{EMAIL_DIGEST_RUN_LABELS[r.status]}</StatusChip> },
    { key: "sent", header: "أُرسلت", cell: (r) => formatNumber(r.sent) },
    { key: "skipped", header: "لا جديد لديهم", cell: (r) => formatNumber(r.skippedEmpty) },
    { key: "failed", header: "تعذر إرسالها", cell: (r) => formatNumber(r.failed) },
    { key: "trigger", header: "التشغيل", cell: (r) => (r.trigger === "manual" ? "يدوي" : "تلقائي") },
    { key: "when", header: "آخر محاولة", cell: (r) => formatRelativeTime(String(r.finishedAt ?? r.startedAt)) },
    { key: "note", header: "ملاحظة", cell: (r) => r.noteAr ?? "—" },
  ];

  return (
    <AdminPage path="/admin/email-digest" title="البريد الأسبوعي" description="رسالة «عروضك هذا الأسبوع» لمن طلبها من المستخدمين: عروض بطاقاتهم الجديدة، وعروضهم المحفوظة التي تنتهي قريباً، وتغيّر رسوم بطاقاتهم.">
      {status.isLoading ? <LoadingBlock rows={4} />
        : status.error || !data ? <ErrorBlock message={status.error instanceof Error ? status.error.message : undefined} />
        : <>
          <PageHeader
            title="حالة الإرسال"
            description="تُرسل الرسالة مرة واحدة كل أسبوع يوم الخميس الساعة الرابعة عصراً بتوقيت الرياض، ولا تصل من ليس لديه جديد."
            actions={<>
              <ActionButton variant="outline" onClick={() => setShowPreview(true)} pending={showPreview && preview.isFetching}>
                معاينة رسالتي
              </ActionButton>
              <ActionButton variant="primary" pending={run.isPending} disabled={last?.status === "running"}
                onClick={() => run.mutate(undefined, {
                  onSuccess: (next) => {
                    queryClient.setQueryData(getGetAdminEmailDigestQueryKey(), next);
                    toast({ description: next.runs[0]?.status === "no_provider" ? "لم تُرسل أي رسالة لأن خدمة البريد غير مربوطة." : "بدأ إرسال رسائل هذا الأسبوع." });
                  },
                  onError: (error: Error) => toast({ variant: "destructive", description: error.message }),
                })}>
                أرسل رسائل هذا الأسبوع الآن
              </ActionButton>
            </>}
          />
          {!data.providerConnected && (
            <NoticeBox>لم تُربط خدمة البريد بعد، فلن تُرسل أي رسالة. بعد ربطها تُستأنف رسائل الأسبوع الحالي تلقائياً.</NoticeBox>
          )}
          <div className="mt-4">
            <KeyValueList items={[
              { label: "المشتركون في الرسالة", value: formatNumber(data.optedIn) },
              { label: "خدمة البريد", value: data.providerConnected ? <StatusChip tone="green">مربوطة</StatusChip> : <StatusChip tone="red">غير مربوطة</StatusChip> },
              { label: "آخر إرسال", value: last ? `${EMAIL_DIGEST_RUN_LABELS[last.status]}، ${formatRelativeTime(String(last.finishedAt ?? last.startedAt))}` : "لم يُرسل شيء بعد" },
              { label: "الموعد التالي", value: data.schedulerEnabled ? formatDateTime(String(data.nextDueAt)) : "الإرسال التلقائي يعمل في الموقع المنشور فقط" },
            ]} />
          </div>
          <SectionTitle>آخر التشغيلات</SectionTitle>
          {data.runs.length ? <DataTable columns={columns} rows={data.runs} rowKey={(r) => r.id} />
            : <EmptyState title="لا توجد تشغيلات بعد" text="يظهر هنا كل أسبوع: كم رسالة أُرسلت، ولمن لم يكن لديه جديد، وما تعذر إرساله." />}
          {showPreview && (
            <section className="mt-8" aria-label="معاينة الرسالة">
              <SectionTitle>معاينة رسالتك هذا الأسبوع</SectionTitle>
              {preview.isLoading ? <LoadingBlock rows={3} />
                : preview.error || !preview.data ? <ErrorBlock message={preview.error instanceof Error ? preview.error.message : undefined} />
                : <>
                  <p className="mb-3 text-[15px]">
                    <b>العنوان:</b> {preview.data.subject}
                    {preview.data.itemCount === 0 && <span className="text-[var(--rp-ink-500)]"> — لا جديد على بطاقاتك، فلن تُرسل لك رسالة هذا الأسبوع.</span>}
                  </p>
                  <iframe title="معاينة الرسالة" sandbox="" srcDoc={preview.data.html} className="h-[640px] w-full max-w-[640px] border border-[var(--rp-line)] bg-white" />
                </>}
            </section>
          )}
        </>}
    </AdminPage>
  );
}
