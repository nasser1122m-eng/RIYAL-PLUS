import { useState } from "react";
import { Link, useSearch } from "wouter";
import {
  AgentKey,
  ChangeRequestStatus,
  EntityType,
  getListChangeRequestsQueryKey,
  useApproveChangeRequest,
  useListChangeRequests,
  useRejectChangeRequest,
  type ChangeRequest,
  type ListChangeRequestsParams,
} from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import {
  ActionButton,
  ChangeRequestStatusPill,
  ErrorBlock,
  FilterBar,
  FilterField,
  LoadingBlock,
  Pagination,
  PageHeader,
  SearchFilter,
  SelectFilter,
} from "@/components/admin/kit";
import {
  DataTable,
  EmptyState,
  StatusChip,
  type DataColumn,
} from "@/components/rp/primitives";
import {
  AGENT_NAMES,
  CHANGE_REQUEST_STATUS_LABELS,
  CHANGE_TYPE_LABELS,
  ENTITY_LABELS,
  formatConfidence,
  formatRelativeTime,
  recordHref,
} from "@/lib/admin-labels";
import { useToast } from "@/hooks/use-toast";

const LIMIT = 25;
const options = <T extends string>(labels: Record<T, string>) =>
  Object.entries(labels).map(([value, label]) => ({
    value: value as T,
    label: label as string,
  }));

export default function AdminChangeRequests() {
  const search = new URLSearchParams(useSearch());
  const initialStatus = search.has("status")
    ? (search.get("status") as ChangeRequestStatus)
    : ChangeRequestStatus.pending;
  const [q, setQ] = useState(search.get("q") ?? "");
  const [status, setStatus] = useState<ChangeRequestStatus | "">(initialStatus);
  const [entityType, setEntityType] = useState<EntityType | "">("");
  const [agentKey, setAgentKey] = useState<AgentKey | "">("");
  const [isMajor, setIsMajor] = useState(false);
  const [offset, setOffset] = useState(0);
  const params: ListChangeRequestsParams = {
    q: q || undefined,
    status: status || undefined,
    entityType: entityType || undefined,
    agentKey: agentKey || undefined,
    isMajor: isMajor || undefined,
    limit: LIMIT,
    offset,
  };
  const { data, isLoading, error } = useListChangeRequests(params, {
    query: {
      queryKey: getListChangeRequestsQueryKey(params),
      refetchInterval: 15_000,
    },
  });
  const approve = useApproveChangeRequest();
  const reject = useRejectChangeRequest();
  const { toast } = useToast();

  const approveRow = (row: ChangeRequest) => {
    approve.mutate(
      { id: row.id },
      {
        onSuccess: () => toast({ description: "تم اعتماد المسودة" }),
        onError: (e) => toast({ description: errorMessage(e) }),
      },
    );
  };
  const rejectRow = (row: ChangeRequest) => {
    const note = window.prompt("سبب الرفض (اختياري):");
    if (note === null) return;
    reject.mutate(
      { id: row.id, data: { note: note || null } },
      {
        onSuccess: () => toast({ description: "تم رفض المسودة" }),
        onError: (e) => toast({ description: errorMessage(e) }),
      },
    );
  };

  const columns: DataColumn<ChangeRequest>[] = [
    {
      key: "change",
      header: "المسودة",
      cell: (row) => (
        <div className="max-w-[280px]">
          <Link
            href={`/admin/change-requests/${row.id}`}
            className="font-bold"
            data-testid={`link-change-request-${row.id}`}
          >
            {row.titleAr}
          </Link>
          <p className="mt-1 line-clamp-2 text-[13px] text-[var(--rp-ink-500)]">
            {row.summaryAr}
          </p>
        </div>
      ),
    },
    {
      key: "record",
      header: "السجل",
      cell: (row) => (
        <div>
          {row.entityId ? (
            <Link href={recordHref(row.entityType, row.entityId)}>
              {row.entityNameAr}
            </Link>
          ) : (
            <span>{row.entityNameAr}</span>
          )}
          {row.changeType !== "update" && (
            <p className="mt-1">
              <StatusChip
                tone={row.changeType === "archive" ? "amber" : "green"}
              >
                {CHANGE_TYPE_LABELS[row.changeType]}
              </StatusChip>
            </p>
          )}
        </div>
      ),
    },
    {
      key: "agent",
      header: "الموظف",
      cell: (row) =>
        row.agentKey ? AGENT_NAMES[row.agentKey] : row.agentNameAr || "—",
    },
    {
      key: "fields",
      header: "الحقول",
      cell: (row) => (
        <span>
          {row.fieldDiffs.length} ·{" "}
          {row.fieldDiffs
            .slice(0, 2)
            .map((field) => field.labelAr)
            .join("، ") || "—"}
        </span>
      ),
    },
    {
      key: "confidence",
      header: "الثقة",
      cell: (row) => formatConfidence(row.confidence),
    },
    {
      key: "status",
      header: "الحالة",
      cell: (row) => <ChangeRequestStatusPill status={row.status} />,
    },
    {
      key: "detected",
      header: "رُصد",
      cell: (row) => formatRelativeTime(String(row.detectedAt)),
    },
    {
      key: "actions",
      header: "إجراءات",
      cell: (row) =>
        row.status === "pending" ? (
          <div className="flex gap-2">
            <ActionButton
              size="sm"
              variant="primary"
              pending={approve.isPending}
              onClick={() => approveRow(row)}
            >
              اعتماد
            </ActionButton>
            <ActionButton
              size="sm"
              variant="danger"
              pending={reject.isPending}
              onClick={() => rejectRow(row)}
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
    <AdminPage path="/admin/change-requests">
      <PageHeader
        title="مسودات المحتوى"
        description="كل مسودة ومقترح يجهزه الفريق لمراجعتك. لا يُنشر شيء قبل اعتمادك."
      />
      <FilterBar>
        <SearchFilter
          value={q}
          onChange={(value) => {
            setQ(value);
            setOffset(0);
          }}
          placeholder="ابحث في المسودات والسجلات"
        />
        <SelectFilter
          label="الحالة"
          value={status}
          onChange={(value) => {
            setStatus(value);
            setOffset(0);
          }}
          options={options(CHANGE_REQUEST_STATUS_LABELS)}
        />
        <SelectFilter
          label="نوع السجل"
          value={entityType}
          onChange={(value) => {
            setEntityType(value);
            setOffset(0);
          }}
          options={options(ENTITY_LABELS)}
        />
        <SelectFilter
          label="الموظف"
          value={agentKey}
          onChange={(value) => {
            setAgentKey(value);
            setOffset(0);
          }}
          options={options(AGENT_NAMES)}
        />
        <FilterField label="الأهمية">
          <label className="flex h-10 items-center gap-2">
            <input
              data-testid="checkbox-major-only"
              type="checkbox"
              checked={isMajor}
              onChange={(e) => {
                setIsMajor(e.target.checked);
                setOffset(0);
              }}
              className="h-5 w-5 accent-[var(--rp-green-600)]"
            />
            التحديثات الكبيرة فقط
          </label>
        </FilterField>
      </FilterBar>
      <div className="mt-5">
        {isLoading ? (
          <LoadingBlock />
        ) : error ? (
          <ErrorBlock message={errorMessage(error)} />
        ) : !data?.items.length ? (
          <EmptyState
            title="لا توجد مسودات مطابقة"
            text="غيّر عوامل التصفية أو أنشئ مسودة جديدة من مساعد المحتوى."
          />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={data.items}
              rowKey={(row) => row.id}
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
