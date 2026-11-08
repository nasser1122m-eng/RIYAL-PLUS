import { useState } from "react";
import { Link, useRoute } from "wouter";
import {
  useApproveChangeRequest,
  useGetChangeRequest,
  useRejectChangeRequest,
  type ChangeRequestDetail,
  type FieldDiff,
} from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import {
  ActionButton,
  ChangeRequestStatusPill,
  DiffTable,
  ErrorBlock,
  KeyValueList,
  LoadingBlock,
  PageHeader,
  SectionTitle,
  controlClass,
  parseEdited,
  rawValue,
} from "@/components/admin/kit";
import {
  DataTable,
  NoticeBox,
} from "@/components/rp/primitives";
import {
  AGENT_NAMES,
  ENTITY_LABELS,
  formatConfidence,
  formatRelativeTime,
  formatValue,
  recordHref,
} from "@/lib/admin-labels";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

export default function AdminChangeRequest() {
  const [, params] = useRoute("/admin/change-requests/:id");
  const id = Number(params?.id);
  const { data, isLoading, error } = useGetChangeRequest(id, {
    query: { enabled: Number.isFinite(id), queryKey: ["getChangeRequest", id] },
  });
  return (
    <AdminPage path="/admin/change-requests">
      {isLoading ? (
        <LoadingBlock rows={9} />
      ) : error || !data ? (
        <ErrorBlock message={errorMessage(error)} />
      ) : (
        <ChangeRequestContent detail={data} />
      )}
    </AdminPage>
  );
}

function ChangeRequestContent({ detail }: { detail: ChangeRequestDetail }) {
  const request = detail.changeRequest;
  const [editMode, setEditMode] = useState(false);
  const [edited, setEdited] = useState<Record<string, unknown>>(() =>
    initialEdits(request),
  );
  const [extraKey, setExtraKey] = useState("");
  const [extraValue, setExtraValue] = useState("");
  const [note, setNote] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [apiError, setApiError] = useState<string>();
  const approve = useApproveChangeRequest();
  const reject = useRejectChangeRequest();
  const { toast } = useToast();

  const approveNow = (withEdits: boolean) => {
    setApiError(undefined);
    approve.mutate(
      {
        id: request.id,
        data: withEdits
          ? { note: note || null, proposedData: edited }
          : undefined,
      },
      {
        onSuccess: () => {
          toast({ description: "تم اعتماد المسودة" });
          setEditMode(false);
        },
        onError: (e) => setApiError(errorMessage(e)),
      },
    );
  };
  return (
    <>
      <PageHeader
        title={request.titleAr}
        description={`اقترحه ${request.agentNameAr || "الفريق"} — ${ENTITY_LABELS[request.entityType]} ${request.entityNameAr}`}
        actions={
          request.status === "pending" ? (
            <>
              <ActionButton
                variant="primary"
                pending={approve.isPending}
                onClick={() => approveNow(false)}
              >
                اعتماد
              </ActionButton>
              <ActionButton onClick={() => setEditMode((value) => !value)}>
                تعديل ثم اعتماد
              </ActionButton>
              <ActionButton
                variant="danger"
                onClick={() => setRejectOpen(true)}
              >
                رفض
              </ActionButton>
            </>
          ) : (
            <ChangeRequestStatusPill status={request.status} />
          )
        }
      />
      {request.reviewNote && (
        <p className="mt-3 text-[14px] text-[var(--rp-ink-700)]">
          ملاحظة المراجعة: {request.reviewNote}
        </p>
      )}
      {request.appliedAt && (
        <p className="mt-1 text-[13px] text-[var(--rp-ink-500)]">
          طُبق {formatRelativeTime(String(request.appliedAt))}
        </p>
      )}
      {apiError && (
        <div className="mt-4">
          <NoticeBox tone="error">
            تعذر الاعتماد: {apiError}. راجع الحقول الناقصة وأكملها قبل المحاولة
            مرة أخرى.
          </NoticeBox>
        </div>
      )}

      <SectionTitle>ما الذي سيتغير</SectionTitle>
      {request.changeType === "create" ? (
        <>
          <p className="mb-4 text-[14px] text-[var(--rp-ink-700)]">
            سجل جديد سيُنشأ عند الاعتماد. أكمل الحقول الناقصة عبر «تعديل ثم
            اعتماد» إن لزم.
          </p>
          {!editMode && (
            <KeyValueList
              items={Object.entries(request.proposedData).map(
                ([key, value]) => ({
                  label: key,
                  value: formatValue(value),
                }),
              )}
            />
          )}
        </>
      ) : (
        !editMode && <DiffTable diffs={request.fieldDiffs} />
      )}
      {editMode && (
        <div className="space-y-4 border border-[var(--rp-line)] p-4">
          {request.changeType === "create" ? (
            <div className="grid gap-3">
              {Object.entries(edited).map(([key, value]) => (
                <label
                  key={key}
                  className="grid gap-1 text-[13px] font-semibold"
                >
                  {key}
                  <textarea
                    data-testid={`textarea-proposed-${key}`}
                    className={`${controlClass} min-h-20 py-2 font-normal`}
                    value={rawValue(value)}
                    onChange={(e) =>
                      setEdited((current) => ({
                        ...current,
                        [key]: parseEdited(e.target.value, value),
                      }))
                    }
                  />
                </label>
              ))}
              <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
                <input
                  data-testid="input-extra-field-key"
                  className={controlClass}
                  placeholder="اسم الحقل الناقص"
                  value={extraKey}
                  onChange={(e) => setExtraKey(e.target.value)}
                />
                <input
                  data-testid="input-extra-field-value"
                  className={controlClass}
                  placeholder="القيمة"
                  value={extraValue}
                  onChange={(e) => setExtraValue(e.target.value)}
                />
                <ActionButton
                  onClick={() => {
                    if (!extraKey.trim()) return;
                    setEdited((current) => ({
                      ...current,
                      [extraKey.trim()]: extraValue,
                    }));
                    setExtraKey("");
                    setExtraValue("");
                  }}
                >
                  إضافة حقل
                </ActionButton>
              </div>
            </div>
          ) : (
            <DiffTable
              diffs={request.fieldDiffs}
              editable
              values={edited}
              onEdit={(field, value) => {
                const diff = request.fieldDiffs.find(
                  (item) => item.field === field,
                );
                setEdited((current) => ({
                  ...current,
                  [field]: parseEdited(value, diff?.newValue),
                }));
              }}
            />
          )}
          <label className="block text-[13px] font-semibold">
            ملاحظة الاعتماد (اختيارية)
            <textarea
              data-testid="textarea-approval-note"
              className={`${controlClass} mt-1 min-h-20 py-2 font-normal`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              pending={approve.isPending}
              onClick={() => approveNow(true)}
            >
              حفظ التعديلات واعتمادها
            </ActionButton>
            <ActionButton
              onClick={() => {
                setEdited(initialEdits(request));
                setNote("");
                setEditMode(false);
              }}
            >
              إلغاء التعديل
            </ActionButton>
          </div>
        </div>
      )}

      <SectionTitle>تفاصيل الاقتراح</SectionTitle>
      <KeyValueList
        items={[
          { label: "الثقة", value: formatConfidence(request.confidence) },
          { label: "رُصد في", value: formatRelativeTime(String(request.detectedAt)) },
        ]}
      />

      <SectionTitle>آخر التحديثات على هذا السجل</SectionTitle>
      <DataTable
        columns={[
          { key: "field", header: "الحقل", cell: (row) => row.labelAr },
          {
            key: "old",
            header: "من",
            cell: (row) => formatValue(row.oldValue),
          },
          {
            key: "new",
            header: "إلى",
            cell: (row) => formatValue(row.newValue),
          },
          {
            key: "when",
            header: "متى",
            cell: (row) => formatRelativeTime(String(row.changedAt)),
          },
          {
            key: "by",
            header: "بواسطة",
            cell: (row) =>
              row.changedByAgent ? AGENT_NAMES[row.changedByAgent] : "المشرف",
          },
        ]}
        rows={detail.history}
        rowKey={(row) => row.id}
        empty="لا توجد تحديثات سابقة على هذا السجل."
      />

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>رفض المسودة</DialogTitle>
          </DialogHeader>
          <label className="text-[14px] font-semibold">
            سبب الرفض (اختياري)
            <textarea
              data-testid="textarea-rejection-note"
              className={`${controlClass} mt-2 min-h-28 py-2 font-normal`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <DialogFooter>
            <ActionButton
              variant="danger"
              pending={reject.isPending}
              onClick={() =>
                reject.mutate(
                  { id: request.id, data: { note: note || null } },
                  {
                    onSuccess: () => {
                      toast({ description: "تم رفض المسودة" });
                      setRejectOpen(false);
                    },
                    onError: (e) => setApiError(errorMessage(e)),
                  },
                )
              }
            >
              تأكيد الرفض
            </ActionButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function errorMessage(error: unknown): string {
  if (error && typeof error === "object") {
    const value = error as {
      message?: string;
      response?: { data?: { message?: string } };
    };
    return (
      value.response?.data?.message ||
      value.message ||
      "تعذر تحميل المسودة."
    );
  }
  return "تعذر تحميل المسودة.";
}

function initialEdits(request: {
  changeType: string;
  proposedData: Record<string, unknown>;
  fieldDiffs: { field: string; newValue: unknown }[];
}): Record<string, unknown> {
  return request.changeType === "create"
    ? { ...request.proposedData }
    : Object.fromEntries(request.fieldDiffs.map((d) => [d.field, d.newValue]));
}
