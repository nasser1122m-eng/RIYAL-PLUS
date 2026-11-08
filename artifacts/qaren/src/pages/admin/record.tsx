import { useState } from "react";
import { Link, useLocation, useRoute } from "wouter";
import {
  DetailLineKind,
  EntityType,
  useArchiveRecord,
  useCreateDetailLine,
  useDeleteDetailLine,
  useDeleteRecord,
  useGetAdminRecord,
  useRestoreRecord,
  type AdminRecord,
  type DetailLine,
  type DetailLineInput,
} from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import {
  ActionButton,
  ChangeRequestStatusPill,
  ErrorBlock,
  KeyValueList,
  LoadingBlock,
  PageHeader,
  SectionTitle,
  controlClass,
} from "@/components/admin/kit";
import {
  DataTable,
  EmptyState,
  NoticeBox,
  StatusChip,
  type DataColumn,
} from "@/components/rp/primitives";
import {
  AGENT_NAMES,
  DETAIL_LINE_LABELS,
  ENTITY_LABELS,
  ENTITY_LIST_HREF,
  formatRelativeTime,
  formatValue,
} from "@/lib/admin-labels";
import { useToast } from "@/hooks/use-toast";

export default function AdminRecordPage() {
  const [, params] = useRoute("/admin/records/:entityType/:id");
  const entityType = params?.entityType as EntityType;
  const id = Number(params?.id);
  const valid = Object.prototype.hasOwnProperty.call(ENTITY_LABELS, entityType);
  const { data, isLoading, error } = useGetAdminRecord(entityType, id, {
    query: {
      enabled: valid && Number.isFinite(id),
      queryKey: ["getAdminRecord", entityType, id],
    },
  });

  return (
    <AdminPage path={valid ? ENTITY_LIST_HREF[entityType] : "/admin/cards"}>
      {!valid || !Number.isFinite(id) ? (
        <EmptyState
          title="نوع السجل غير معروف"
          text="ارجع إلى إحدى صفحات البيانات واختر سجلاً صالحاً."
        />
      ) : isLoading ? (
        <LoadingBlock rows={9} />
      ) : error || !data ? (
        <ErrorBlock message={errorMessage(error)} />
      ) : (
        <RecordContent data={data} />
      )}
    </AdminPage>
  );
}

function RecordContent({ data }: { data: AdminRecord }) {
  const [, setLocation] = useLocation();
  const [operationError, setOperationError] = useState<string>();
  const archive = useArchiveRecord();
  const restore = useRestoreRecord();
  const remove = useDeleteRecord();
  const { toast } = useToast();
  const pending = archive.isPending || restore.isPending || remove.isPending;

  const archiveOrRestore = () => {
    const action = data.isArchived ? restore : archive;
    const verb = data.isArchived ? "استعادة" : "أرشفة";
    if (!window.confirm(`هل تريد ${verb} هذا السجل؟`)) return;
    action.mutate(
      { entityType: data.entityType, id: data.entityId },
      {
        onSuccess: () => toast({ description: `تمت ${verb} السجل` }),
        onError: (e) => setOperationError(errorMessage(e)),
      },
    );
  };

  return (
    <div className="admin-record-motion">
      <style>{`
        .admin-record-motion table tbody tr {
          transition: transform 150ms ease-out;
        }
        @media (hover: hover) and (prefers-reduced-motion: no-preference) {
          .admin-record-motion table tbody tr:hover {
            transform: translateX(-1px);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .admin-record-motion table tbody tr {
            transition: none;
          }
        }
      `}</style>
      <PageHeader
        title={data.nameAr}
        description={ENTITY_LABELS[data.entityType]}
        actions={
          <>
            {data.isArchived && <StatusChip tone="amber">مؤرشف</StatusChip>}
            <Link
              href={ENTITY_LIST_HREF[data.entityType]}
              className="btn-outline"
            >
              تعديل
            </Link>
            <ActionButton pending={pending} onClick={archiveOrRestore}>
              {data.isArchived ? "استعادة" : "أرشفة"}
            </ActionButton>
            <ActionButton
              variant="danger"
              pending={remove.isPending}
              onClick={() => {
                if (
                  !window.confirm(
                    "الحذف نهائي ولا يمكن التراجع عنه. هل تريد المتابعة؟",
                  )
                )
                  return;
                setOperationError(undefined);
                remove.mutate(
                  { entityType: data.entityType, id: data.entityId },
                  {
                    onSuccess: () => {
                      toast({ description: "تم حذف السجل" });
                      setLocation(ENTITY_LIST_HREF[data.entityType]);
                    },
                    onError: (e) =>
                      setOperationError(
                        `${errorMessage(e)} استخدم الأرشفة بدلاً من الحذف إذا كانت هناك سجلات مرتبطة.`,
                      ),
                  },
                );
              }}
            >
              حذف
            </ActionButton>
          </>
        }
      />
      {operationError && <NoticeBox tone="error">{operationError}</NoticeBox>}

      <SectionTitle>البيانات الحالية</SectionTitle>
      <KeyValueList
        items={[
          ...data.fields
            .filter(
              (item) =>
                ![
                  "source",
                  "sourceUrl",
                  "verificationStatus",
                  "lastVerifiedAt",
                ].includes(item.field),
            )
            .map((item) => ({
              label: item.labelAr,
              value:
                item.value === null ||
                item.value === undefined ||
                item.value === ""
                  ? "غير معلن"
                  : formatValue(item.value),
            })),
        ]}
      />

      {(data.entityType === "card" || data.entityType === "platform") && (
        <StructuredDetails data={data} />
      )}

      <SectionTitle>سجل التغييرات</SectionTitle>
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
            key: "by",
            header: "بواسطة",
            cell: (row) => {
              const agent = row.changedByAgent
                ? AGENT_NAMES[row.changedByAgent]
                : null;
              if (row.changedByUserId && agent)
                return `اعتمده المشرف — اقترحه ${agent}`;
              if (row.changedByUserId) return "المشرف";
              return agent ? `${agent} (تلقائياً)` : "النظام";
            },
          },
          {
            key: "when",
            header: "متى",
            cell: (row) => formatRelativeTime(String(row.changedAt)),
          },
        ]}
        rows={data.history}
        rowKey={(row) => row.id}
        empty="لا توجد تغييرات مسجلة بعد."
      />

      <SectionTitle>اعتمادات تغييرات المحتوى</SectionTitle>
      <DataTable
        columns={[
          {
            key: "title",
            header: "التغيير",
            cell: (row) => (
              <Link href={`/admin/change-requests/${row.id}`}>
                {row.titleAr}
              </Link>
            ),
          },
          {
            key: "agent",
            header: "الموظف",
            cell: (row) =>
              row.agentKey ? AGENT_NAMES[row.agentKey] : row.agentNameAr || "—",
          },
          {
            key: "status",
            header: "الحالة",
            cell: (row) => <ChangeRequestStatusPill status={row.status} />,
          },
        ]}
        rows={data.changeRequests}
        rowKey={(row) => row.id}
        empty="لا توجد طلبات تغيير لهذا السجل."
      />

    </div>
  );
}

function StructuredDetails({ data }: { data: AdminRecord }) {
  const remove = useDeleteDetailLine();
  const create = useCreateDetailLine();
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string>();
  const { toast } = useToast();
  const kinds =
    data.entityType === "platform"
      ? [DetailLineKind.platform_fee]
      : [DetailLineKind.fee, DetailLineKind.benefit, DetailLineKind.reward];
  const columns: DataColumn<DetailLine>[] = [
    { key: "label", header: "البند", cell: (row) => row.labelAr },
    {
      key: "value",
      header: "القيمة",
      cell: (row) => row.valueAr || "غير معلن",
    },
    { key: "note", header: "ملاحظة", cell: (row) => row.noteAr || "—" },
    {
      key: "action",
      header: "إجراء",
      cell: (row) => (
        <ActionButton
          size="sm"
          variant="danger"
          pending={remove.isPending}
          onClick={() => {
            if (!window.confirm("هل تريد حذف هذا البند؟")) return;
            remove.mutate(
              { kind: row.kind, id: row.id },
              {
                onSuccess: () => toast({ description: "تم حذف البند" }),
                onError: (e) => setError(errorMessage(e)),
              },
            );
          }}
        >
          حذف
        </ActionButton>
      ),
    },
  ];

  return (
    <>
      <SectionTitle
        action={
          <ActionButton
            size="sm"
            onClick={() => setShowForm((value) => !value)}
          >
            إضافة بند
          </ActionButton>
        }
      >
        التفاصيل المهيكلة
      </SectionTitle>
      {error && <NoticeBox tone="error">{error}</NoticeBox>}
      {showForm && (
        <DetailLineForm
          parentId={data.entityId}
          kinds={kinds}
          pending={create.isPending}
          onSubmit={(values) =>
            create.mutate(
              { data: values },
              {
                onSuccess: () => {
                  toast({ description: "تمت إضافة البند" });
                  setShowForm(false);
                },
                onError: (e) => setError(errorMessage(e)),
              },
            )
          }
        />
      )}
      {kinds.map((kind) => {
        const rows = data.lines.filter((line) => line.kind === kind);
        return rows.length ? (
          <section key={kind} className="mt-5">
            <h4 className="mb-2 text-[15px] font-bold">
              {DETAIL_LINE_LABELS[kind]}
            </h4>
            <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} />
          </section>
        ) : null;
      })}
      {!data.lines.length && (
        <p className="border-y border-[var(--rp-line)] py-4 text-[15px] text-[var(--rp-ink-500)]">
          لا توجد تفاصيل مهيكلة بعد. أضف الرسوم أو المزايا أو المكافآت.
        </p>
      )}
    </>
  );
}

const TYPE_OPTIONS: Record<DetailLineKind, [string, string][]> = {
  fee: [
    ["annual", "الرسوم السنوية"],
    ["additional_card", "بطاقة إضافية"],
    ["foreign_tx", "رسوم العملات الأجنبية"],
    ["cash_withdrawal", "السحب النقدي"],
    ["late_payment", "التأخر في السداد"],
    ["replacement", "استبدال البطاقة"],
    ["other", "أخرى"],
  ],
  benefit: [
    ["lounge", "صالات المطار"],
    ["travel_insurance", "تأمين السفر"],
    ["purchase_protection", "حماية المشتريات"],
    ["concierge", "خدمة الكونسيرج"],
    ["valet", "صف السيارات"],
    ["dining", "المطاعم"],
    ["entertainment", "الترفيه"],
    ["installments", "التقسيط"],
    ["wallet", "المحافظ الرقمية"],
    ["other", "أخرى"],
  ],
  reward: [
    ["cashback", "كاش باك"],
    ["points", "نقاط"],
    ["miles", "أميال"],
  ],
  platform_fee: [
    ["subscription", "اشتراك"],
    ["management", "إدارة"],
    ["trading_commission", "عمولة تداول"],
    ["deposit", "إيداع"],
    ["withdrawal", "سحب"],
    ["fx", "تحويل عملات"],
    ["custody", "حفظ"],
    ["other", "أخرى"],
  ],
};

function DetailLineForm({
  parentId,
  kinds,
  pending,
  onSubmit,
}: {
  parentId: number;
  kinds: DetailLineKind[];
  pending: boolean;
  onSubmit: (values: DetailLineInput) => void;
}) {
  const [values, setValues] = useState<DetailLineInput>({
    kind: kinds[0],
    parentId,
    typeKey: TYPE_OPTIONS[kinds[0]][0][0],
    labelAr: "",
    valueAr: "",
    amountSar: null,
    percent: null,
    noteAr: null,
  });
  const field = (
    label: string,
    key: keyof DetailLineInput,
    type: "text" | "number" | "url" = "text",
  ) => (
    <label className="space-y-1 text-[13px] font-semibold">
      <span>{label}</span>
      <input
        data-testid={`input-detail-${key}`}
        type={type}
        dir={type === "text" ? undefined : "ltr"}
        className={controlClass}
        value={(values[key] as string | number | null) ?? ""}
        onChange={(e) =>
          setValues({
            ...values,
            [key]:
              type === "number"
                ? e.target.value
                  ? Number(e.target.value)
                  : null
                : e.target.value || null,
          })
        }
      />
    </label>
  );
  return (
    <form
      className="mb-5 grid gap-3 border border-[var(--rp-line)] p-4 sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(values);
      }}
    >
      <label className="space-y-1 text-[13px] font-semibold">
        النوع
        <select
          data-testid="select-detail-kind"
          className={controlClass}
          value={values.kind}
          onChange={(e) => {
            const kind = e.target.value as DetailLineKind;
            setValues({ ...values, kind, typeKey: TYPE_OPTIONS[kind][0][0] });
          }}
        >
          {kinds.map((kind) => (
            <option key={kind} value={kind}>
              {DETAIL_LINE_LABELS[kind]}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1 text-[13px] font-semibold">
        فئة البند
        <select
          data-testid="select-detail-type"
          className={controlClass}
          value={values.typeKey}
          onChange={(e) => setValues({ ...values, typeKey: e.target.value })}
        >
          {TYPE_OPTIONS[values.kind].map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {field("البند", "labelAr")}
      {field("القيمة", "valueAr")}
      {field("مبلغ (ر.س)", "amountSar", "number")}
      {field("نسبة %", "percent", "number")}
      {field("ملاحظة", "noteAr")}
      <button
        data-testid="button-create-detail"
        className="btn-primary self-end"
        type="submit"
        disabled={pending}
      >
        {pending ? "جارٍ الإضافة…" : "إضافة البند"}
      </button>
    </form>
  );
}

function errorMessage(error: unknown): string {
  if (error && typeof error === "object") {
    const value = error as {
      message?: string;
      response?: { data?: { message?: string } };
    };
    return (
      value.response?.data?.message || value.message || "تعذر تنفيذ العملية."
    );
  }
  return "تعذر تنفيذ العملية.";
}
