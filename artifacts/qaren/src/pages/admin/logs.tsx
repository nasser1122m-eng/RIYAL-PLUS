import { useState } from "react";
import { Link, useSearch } from "wouter";
import {
  getListActivityLogsQueryKey,
  useListActivityLogs,
  type AgentKey,
  type EntityType,
  type LogLevel,
  type LogScope,
} from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import {
  ErrorBlock,
  FilterBar,
  FilterField,
  LevelPill,
  LoadingBlock,
  Pagination,
  PageHeader,
  SearchFilter,
  SelectFilter,
  controlClass,
} from "@/components/admin/kit";
import { EmptyState, StatusChip } from "@/components/rp/primitives";
import {
  AGENT_NAMES,
  ENTITY_LABELS,
  formatDateTime,
  recordHref,
} from "@/lib/admin-labels";

const LIMIT = 25;
const levelOptions: { value: LogLevel; label: string }[] = [
  { value: "info", label: "معلومة" },
  { value: "warn", label: "تنبيه" },
  { value: "error", label: "خطأ" },
];

export default function AdminLogs() {
  const search = useSearch();
  const initial = new URLSearchParams(search);
  const [scope, setScope] = useState<LogScope | "">(
    (initial.get("scope") as LogScope | null) ?? "",
  );
  const [agentKey, setAgentKey] = useState<AgentKey | "">(
    (initial.get("agentKey") as AgentKey | null) ?? "",
  );
  const [level, setLevel] = useState<LogLevel | "">(
    (initial.get("level") as LogLevel | null) ?? "",
  );
  const [entityType, setEntityType] = useState<EntityType | "">(
    (initial.get("entityType") as EntityType | null) ?? "",
  );
  const [entityId, setEntityId] = useState(initial.get("entityId") ?? "");
  const [from, setFrom] = useState(initial.get("from")?.slice(0, 10) ?? "");
  const [to, setTo] = useState(initial.get("to")?.slice(0, 10) ?? "");
  const [q, setQ] = useState(initial.get("q") ?? "");
  const [offset, setOffset] = useState(0);
  const resetPage = () => setOffset(0);
  const logParams = {
    scope: scope || undefined,
    agentKey: scope === "admin" ? undefined : agentKey || undefined,
    level: level || undefined,
    entityType: entityType || undefined,
    entityId: entityId ? Number(entityId) : undefined,
    from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined,
    q: q || undefined,
    limit: LIMIT,
    offset,
  };
  const { data, isLoading, error } = useListActivityLogs(logParams, {
    query: {
      queryKey: getListActivityLogsQueryKey(logParams),
      refetchInterval: 15_000,
    },
  });
  return (
    <AdminPage
      path="/admin/logs"
      title="السجلات"
      description="كل ما فعله الفريق وكل ما فعلته أنت، بترتيب زمني."
    >
      <PageHeader
        title="سجل النشاط"
        description="استخدم المرشحات للوصول إلى إجراء أو سجل محدد."
      />
      <FilterBar>
        <SelectFilter
          label="النطاق"
          value={scope}
          onChange={(value) => {
            setScope(value);
            resetPage();
          }}
          allLabel="الكل"
          options={[
            { value: "ai", label: "نشاط الفريق" },
            { value: "admin", label: "إجراءات المشرف" },
          ]}
        />
        <SelectFilter
          label="الموظف"
          value={agentKey}
          onChange={(value) => {
            setAgentKey(value);
            resetPage();
          }}
          options={Object.entries(AGENT_NAMES).map(([value, label]) => ({
            value: value as AgentKey,
            label,
          }))}
        />
        <SelectFilter
          label="المستوى"
          value={level}
          onChange={(value) => {
            setLevel(value);
            resetPage();
          }}
          options={levelOptions}
        />
        <SelectFilter
          label="نوع السجل"
          value={entityType}
          onChange={(value) => {
            setEntityType(value);
            resetPage();
          }}
          options={Object.entries(ENTITY_LABELS).map(([value, label]) => ({
            value: value as EntityType,
            label,
          }))}
        />
        <FilterField label="رقم السجل">
          <input
            type="number"
            dir="ltr"
            min="1"
            className={`${controlClass} w-32 text-left`}
            value={entityId}
            onChange={(event) => {
              setEntityId(event.target.value);
              resetPage();
            }}
          />
        </FilterField>
        <FilterField label="من تاريخ">
          <input
            type="date"
            dir="ltr"
            className={controlClass}
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              resetPage();
            }}
          />
        </FilterField>
        <FilterField label="إلى تاريخ">
          <input
            type="date"
            dir="ltr"
            className={controlClass}
            value={to}
            onChange={(event) => {
              setTo(event.target.value);
              resetPage();
            }}
          />
        </FilterField>
        <SearchFilter
          label="بحث"
          value={q}
          placeholder="ابحث في رسائل السجل"
          onChange={(value) => {
            setQ(value);
            resetPage();
          }}
        />
      </FilterBar>
      <div className="mt-6">
        {isLoading ? (
          <LoadingBlock rows={8} />
        ) : error ? (
          <ErrorBlock message={error.message} />
        ) : !data?.items.length ? (
          <EmptyState
            title="لا توجد سجلات مطابقة"
            text="غيّر المرشحات أو شغّل أحد الموظفين من صفحة الفريق لإنشاء نشاط جديد."
          />
        ) : (
          <>
            <ol className="border-y border-[var(--rp-line)]">
              {data.items.map((log) => (
                <li
                  key={`${log.scope}-${log.id}`}
                  className="grid gap-3 border-b border-[var(--rp-line)] py-4 last:border-b-0 md:grid-cols-[170px_1fr]"
                >
                  <div>
                    <time
                      dateTime={String(log.createdAt)}
                      className="text-[13px] tabular-nums text-[var(--rp-ink-500)]"
                    >
                      {formatDateTime(String(log.createdAt))}
                    </time>
                    <div className="mt-2">
                      <LevelPill level={log.level} />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {log.agentKey ? (
                        <StatusChip tone="neutral">
                          {log.agentNameAr ?? AGENT_NAMES[log.agentKey]}
                        </StatusChip>
                      ) : (
                        <StatusChip tone="neutral">
                          المشرف{log.userEmail ? ` ${log.userEmail}` : ""}
                        </StatusChip>
                      )}
                      <span className="text-[13px] text-[var(--rp-ink-500)]">
                        {log.kind}
                      </span>
                    </div>
                    <p className="mt-2 text-[15px] leading-7">
                      {log.messageAr}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-4 text-[13px]">
                      {log.entityType && log.entityId && (
                        <Link href={recordHref(log.entityType, log.entityId)}>
                          فتح {ENTITY_LABELS[log.entityType]} #{log.entityId}
                        </Link>
                      )}
                      {log.taskId && (
                        <Link href={`/admin/ai-tasks/${log.taskId}`}>
                          فتح المهمة #{log.taskId}
                        </Link>
                      )}
                    </div>
                    {log.data && (
                      <details className="mt-3 text-[13px]">
                        <summary className="cursor-pointer font-semibold text-[var(--rp-link)]">
                          تفاصيل تقنية
                        </summary>
                        <pre
                          dir="ltr"
                          className="mt-2 overflow-x-auto whitespace-pre-wrap border bg-[var(--rp-surface-2)] p-3 text-left"
                        >
                          {JSON.stringify(log.data, null, 2)}
                        </pre>
                      </details>
                    )}
                  </div>
                </li>
              ))}
            </ol>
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
