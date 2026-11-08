import { useState } from "react";
import { Link, useSearch } from "wouter";
import {
  useApproveSeoDraft,
  useListSeoDrafts,
  useRejectSeoDraft,
  type SeoDraft,
  type SeoDraftStatus,
} from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import {
  ActionButton,
  ErrorBlock,
  FilterBar,
  Pagination,
  PageHeader,
  SelectFilter,
  LoadingBlock,
} from "@/components/admin/kit";
import {
  DataTable,
  EmptyState,
  NoticeBox,
  StatusChip,
  type DataColumn,
} from "@/components/rp/primitives";
import {
  SEO_KIND_LABELS,
  SEO_STATUS_LABELS,
  SEO_STATUS_TONES,
  formatRelativeTime,
} from "@/lib/admin-labels";
import { useToast } from "@/hooks/use-toast";

const LIMIT = 25;

export default function AdminSeoDrafts() {
  const search = useSearch();
  const initialStatus =
    (new URLSearchParams(search).get("status") as SeoDraftStatus | null) ??
    "draft_needs_approval";
  const [status, setStatus] = useState<SeoDraftStatus | "">(initialStatus);
  const [offset, setOffset] = useState(0);
  const params = { status: status || undefined, limit: LIMIT, offset };
  const { data, isLoading, error } = useListSeoDrafts(params);
  const approve = useApproveSeoDraft();
  const reject = useRejectSeoDraft();
  const { toast } = useToast();

  const actionError = (error: Error) =>
    toast({ variant: "destructive", description: error.message });
  const approveDraft = (id: number) =>
    approve.mutate(
      { id },
      {
        onSuccess: () => toast({ description: "تم اعتماد المسودة" }),
        onError: actionError,
      },
    );
  const rejectDraft = (id: number) => {
    const note = window.prompt("سبب الرفض (اختياري):");
    if (note === null) return;
    reject.mutate(
      { id, data: note.trim() ? { note: note.trim() } : undefined },
      {
        onSuccess: () => toast({ description: "تم رفض المسودة" }),
        onError: actionError,
      },
    );
  };

  const columns: DataColumn<SeoDraft>[] = [
    {
      key: "title",
      header: "العنوان",
      cell: (draft) => (
        <div>
          <Link
            href={`/admin/seo-drafts/${draft.id}`}
            className="font-bold text-[var(--rp-link)]"
          >
            {draft.titleAr}
          </Link>
          <p className="mt-1 text-[13px] text-[var(--rp-ink-500)]">
            {SEO_KIND_LABELS[draft.kind]} ·{" "}
            <span dir="ltr" className="inline-block">
              {draft.slug}
            </span>
          </p>
        </div>
      ),
    },
    {
      key: "keywords",
      header: "الكلمات المستهدفة",
      cell: (draft) => draft.targetKeywords.slice(0, 3).join("، ") || "—",
    },
    {
      key: "status",
      header: "الحالة",
      cell: (draft) => (
        <StatusChip tone={SEO_STATUS_TONES[draft.status]}>
          {SEO_STATUS_LABELS[draft.status]}
        </StatusChip>
      ),
    },
    {
      key: "created",
      header: "أُنشئت",
      cell: (draft) => formatRelativeTime(String(draft.createdAt)),
    },
    {
      key: "actions",
      header: "إجراءات",
      cell: (draft) =>
        draft.status === "draft_needs_approval" ? (
          <div className="flex gap-2">
            <ActionButton
              size="sm"
              variant="primary"
              pending={approve.isPending}
              onClick={() => approveDraft(draft.id)}
            >
              اعتماد
            </ActionButton>
            <ActionButton
              size="sm"
              pending={reject.isPending}
              onClick={() => rejectDraft(draft.id)}
            >
              رفض
            </ActionButton>
          </div>
        ) : (
          "—"
        ),
    },
  ];

  return (
    <AdminPage
      path="/admin/seo-drafts"
      title="مسودات SEO"
      description="مقالات وصفحات اقترحها موظف SEO. تبقى مسودات حتى توافق عليها، ولا تُنشر تلقائياً."
    >
      <PageHeader
        title="المسودات المقترحة"
        description="راجع المحتوى والكلمات المستهدفة قبل الاعتماد."
      />
      <NoticeBox>
        الاعتماد يعني أن النص أصبح جاهزاً للنشر لاحقاً؛ لا تُنشر أي صفحة على
        الموقع تلقائياً.
      </NoticeBox>
      <div className="mt-6">
        <FilterBar>
          <SelectFilter
            label="الحالة"
            value={status}
            onChange={(value) => {
              setStatus(value);
              setOffset(0);
            }}
            options={Object.entries(SEO_STATUS_LABELS).map(
              ([value, label]) => ({
                value: value as SeoDraftStatus,
                label,
              }),
            )}
          />
        </FilterBar>
      </div>
      <div className="mt-5">
        {isLoading ? (
          <LoadingBlock />
        ) : error ? (
          <ErrorBlock message={error.message} />
        ) : !data?.items.length ? (
          <EmptyState
            title="لا توجد مسودات بعد"
            text="شغّل موظف SEO من صفحة الفريق ليقترح مقالات وصفحات جديدة."
            action={
              <Link href="/admin/ai-team/seo-agent" className="btn-primary">
                فتح صفحة موظف SEO
              </Link>
            }
          />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={data.items}
              rowKey={(draft) => draft.id}
            />
            <Pagination
              total={data.total}
              limit={LIMIT}
              offset={offset}
              onChange={setOffset}
            />
          </>
        )}
      </div>
    </AdminPage>
  );
}
