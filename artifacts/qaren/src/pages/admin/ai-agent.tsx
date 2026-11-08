import { useEffect, useMemo, useState } from "react";
import {
  getGetAiAgentQueryKey,
  getListAdminOffersQueryKey,
  getListCardsQueryKey,
  getListCompaniesQueryKey,
  getListAdminInvestmentProductsQueryKey,
  getListAdminPlatformsQueryKey,
  getListInvestmentProductsQueryKey,
  getListOffersQueryKey,
  getListPlatformsQueryKey,
  ScheduleKind,
  useGetAiAgent,
  usePauseAiAgent,
  useResumeAiAgent,
  useRunAiAgent,
  useRollbackCardsAgentRun,
  useRollbackOffersAgentRun,
  useRollbackInvestmentAgentRun,
  useUpdateAiAgent,
  AiAgentRunInputMode,
  type AiAgentSummary,
  type ChangeRequest,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "wouter";
import { AdminPage } from "@/components/admin/shell";
import {
  ActionButton,
  ActivityList,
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
  StatusChip,
  type DataColumn,
} from "@/components/rp/primitives";
import {
  AGENT_KEY_BY_SLUG,
  AGENT_NAMES,
  AGENT_STATUS_LABELS,
  AGENT_STATUS_TONES,
  SCHEDULE_LABELS,
  agentHref,
  formatConfidence,
  formatRelativeTime,
} from "@/lib/admin-labels";
import { useToast } from "@/hooks/use-toast";

export default function AdminAiAgent() {
  const { slug = "" } = useParams<{ slug: string }>();
  // Links use the hyphenated slug; also accept the raw agent key (cards_agent).
  const key =
    AGENT_KEY_BY_SLUG[slug] ?? AGENT_KEY_BY_SLUG[slug.replace(/_/g, "-")];
  return (
    <AdminPage path={`/admin/ai-team/${slug}`}>
      {!key ? (
        <EmptyState
          title="هذا الموظف غير موجود"
          text="تحقق من الرابط أو ارجع إلى قائمة الفريق."
          action={<Link href="/admin/ai-team">العودة إلى الفريق</Link>}
        />
      ) : key === "verification_agent" ? (
        <EmptyState
          title="المراجعة الآلية متوقفة"
          text="لم تعد هناك حاجة إلى مسار منفصل للتحقق من بيانات السجل."
          action={<Link href="/admin/ai-team">العودة إلى الفريق</Link>}
        />
      ) : (
        <AgentContent agentKey={key} />
      )}
    </AdminPage>
  );
}

function AgentContent({
  agentKey,
}: {
  agentKey: NonNullable<(typeof AGENT_KEY_BY_SLUG)[string]>;
}) {
  const { data, isLoading, error } = useGetAiAgent(agentKey, {
    query: {
      queryKey: getGetAiAgentQueryKey(agentKey),
      refetchInterval: 10_000,
    },
  });
  const run = useRunAiAgent();
  const rollbackRun = useRollbackCardsAgentRun();
  const rollbackOffersRun = useRollbackOffersAgentRun();
  const rollbackInvestmentRun = useRollbackInvestmentAgentRun();
  const pause = usePauseAiAgent();
  const resume = useResumeAiAgent();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [rollbackError, setRollbackError] = useState<string | null>(null);
  const isCardsAgent = agentKey === "cards_agent";
  const isOffersAgent = agentKey === "offers_agent";
  const isInvestmentAgent = agentKey === "investment_agent";
  const isDirectCatalogAgent = isCardsAgent || isOffersAgent || isInvestmentAgent;
  const runDetails = useMemo(
    () =>
      extractAgentRunDetails(
        data?.currentRun ?? data?.currentTask?.result,
        data?.latestResult,
      ),
    [data?.currentRun, data?.currentTask?.result, data?.latestResult],
  );
  if (isLoading) return <LoadingBlock rows={10} />;
  if (error || !data)
    return (
      <ErrorBlock
        message={error instanceof Error ? error.message : undefined}
      />
    );
  const { agent } = data;
  const fail = (err: Error) =>
    toast({ variant: "destructive", description: err.message });
  const rollback = () => {
    if (!runDetails.runId) return;
    if (!window.confirm("هل تريد التراجع عن تغييرات هذا التشغيل؟")) return;
    setRollbackError(null);
    const mutation = isCardsAgent
      ? rollbackRun
      : isOffersAgent
        ? rollbackOffersRun
        : rollbackInvestmentRun;
    mutation.mutate(
      { id: Number(runDetails.runId) },
      {
        onSuccess: () => {
          invalidateCatalogQueries(queryClient, agentKey);
          toast({ description: "تم التراجع عن تغييرات التشغيل بنجاح" });
        },
        onError: (error: Error) => {
          setRollbackError(error.message);
          toast({ variant: "destructive", description: error.message });
        },
      },
    );
  };
  const startRun = (mode: AiAgentRunInputMode) =>
    run.mutate(
      // The generated client will include `mode` when the backend contract is regenerated.
      { key: agentKey, data: { mode } },
      {
        onSuccess: (result) => {
          invalidateCatalogQueries(queryClient, agentKey);
          toast({ description: result.messageAr });
        },
        onError: fail,
      },
    );
  const actions = (
    <>
      {isDirectCatalogAgent ? (
        <div className="flex flex-wrap items-center gap-2">
          <ActionButton variant="primary" pending={run.isPending} onClick={() => startRun("add_new")}>
            إضافة الجديد
          </ActionButton>
          <ActionButton pending={run.isPending} onClick={() => startRun("update_all")}>
            تحديث الكل
          </ActionButton>
        </div>
      ) : (
        <ActionButton variant="primary" pending={run.isPending} onClick={() => startRun("add_new")}>
          تشغيل الآن
        </ActionButton>
      )}
      <ActionButton
        pending={pause.isPending || resume.isPending}
        onClick={() => {
          const mutation = agent.status === "paused" ? resume : pause;
          mutation.mutate(
            { key: agentKey },
            {
              onSuccess: () =>
                toast({
                  description:
                    agent.status === "paused"
                      ? "تم استئناف الموظف"
                      : "تم إيقاف الموظف مؤقتاً",
                }),
              onError: fail,
            },
          );
        }}
      >
        {agent.status === "paused" ? "استئناف" : "إيقاف مؤقت"}
      </ActionButton>
    </>
  );
  return (
    <>
      <PageHeader
        title={agent.nameAr}
        description={agent.roleAr}
        actions={actions}
      />

      {isDirectCatalogAgent && (
        <AgentRunPanel
          details={runDetails}
          agentKind={isCardsAgent ? "cards" : isOffersAgent ? "offers" : "investment"}
          rollbackError={rollbackError}
          onRollback={rollback}
          rollbackPending={
            isCardsAgent
              ? rollbackRun.isPending
              : isOffersAgent
                ? rollbackOffersRun.isPending
                : rollbackInvestmentRun.isPending
          }
        />
      )}

      <SectionTitle>الحالة الآن</SectionTitle>
      <KeyValueList
        items={[
          {
            label: "الحالة",
            value: (
              <StatusChip tone={AGENT_STATUS_TONES[agent.status]}>
                {AGENT_STATUS_LABELS[agent.status]}
              </StatusChip>
            ),
          },
          {
            label: "يعمل على",
            value: data.currentTask?.titleAr || "—",
          },
          {
            label: "آخر تشغيل",
            value: formatRelativeTime(dateString(agent.lastRunAt)),
          },
          { label: "نتيجة آخر تشغيل", value: agent.lastRunSummaryAr || "—" },
          ...(agent.lastErrorAr
            ? [
                {
                  label: "آخر خطأ",
                  value: (
                    <span className="text-[var(--rp-red-600)]">
                      {agent.lastErrorAr}
                    </span>
                  ),
                },
              ]
            : []),
          { label: "أخطاء متتالية", value: agent.consecutiveErrors },
        ]}
      />

      <SectionTitle>المسؤوليات</SectionTitle>
      <ul className="list-disc space-y-2 ps-6 text-[15px]">
        {data.responsibilitiesAr.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

      <SectionTitle>الجدولة والإعدادات</SectionTitle>
      <AgentSettings agent={agent} />

      <SectionTitle>طلبات التغيير المعلّقة</SectionTitle>
      <ChangeTable rows={data.changeRequests} />

      {agentKey === "comparison_agent" &&
      isComparisonResult(data.latestResult) ? (
        <>
          <SectionTitle>آخر نتائج المقارنة</SectionTitle>
          {data.latestResult.rules.map((rule) => (
            <div key={rule.key}>
              <h4 className="mb-2 mt-5 font-bold">{rule.nameAr}</h4>
              <DataTable
                columns={[
                  {
                    key: "rank",
                    header: "الترتيب",
                    cell: (row) => row.rank,
                  },
                  { key: "name", header: "الاسم", cell: (row) => row.nameAr },
                  { key: "score", header: "النقاط", cell: (row) => row.score },
                  {
                    key: "reasons",
                    header: "الأسباب",
                    cell: (row) => row.reasonsAr.join("، "),
                  },
                ]}
                rows={rule.top.map((item, index) => ({
                  ...item,
                  rank: index + 1,
                }))}
                rowKey={(row) => row.nameAr}
              />
            </div>
          ))}
        </>
      ) : data.latestResult ? (
        <TechnicalDetails value={data.latestResult} />
      ) : null}

      <SectionTitle>النشاط</SectionTitle>
      <ActivityList items={data.activity} showAgent={false} />
      {data.errors.length > 0 && (
        <>
          <SectionTitle>الأخطاء</SectionTitle>
          <ActivityList items={data.errors} showAgent={false} />
        </>
      )}
    </>
  );
}

type AgentRunDetails = {
  runId: string | number | null;
  mode: string | null;
  status: string | null;
  progress: number | null;
  processed: number | null;
  total: number | null;
  added: number;
  updated: number;
  archived: number;
  skipped: number;
  failed: number;
  errors: string[];
};

function extractAgentRunDetails(taskResult: unknown, latestResult: unknown): AgentRunDetails {
  const source = (taskResult && typeof taskResult === "object" ? taskResult : latestResult) as Record<string, unknown> | null;
  const number = (value: unknown): number | null =>
    typeof value === "number" && Number.isFinite(value) ? value : null;
  const list = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
      : [];
  const processed = number(source?.processed ?? source?.cursor ?? source?.completed);
  const total = number(source?.total ?? source?.totalItems);
  const status = typeof source?.status === "string" ? source.status : null;
  const mode = typeof source?.mode === "string" ? source.mode : null;
  return {
    runId:
      typeof source?.runId === "string" || typeof source?.runId === "number"
        ? source.runId
        : typeof source?.id === "number"
          ? source.id
          : null,
    mode,
    status,
    progress: number(source?.progress) ?? (processed !== null && total ? Math.round((processed / total) * 100) : null),
    processed,
    total,
    added: number(source?.added)?.valueOf() ?? 0,
    updated: number(source?.updated)?.valueOf() ?? 0,
    archived: number(source?.archived)?.valueOf() ?? 0,
    skipped: number(source?.skipped)?.valueOf() ?? 0,
    failed: number(source?.failed ?? source?.errorsCount)?.valueOf() ?? 0,
    errors: list(source?.errors ?? source?.partialErrors),
  };
}

function AgentRunPanel({
  details,
  agentKind,
  rollbackPending,
  rollbackError,
  onRollback,
}: {
  details: AgentRunDetails;
  agentKind: "cards" | "offers" | "investment";
  rollbackPending: boolean;
  rollbackError: string | null;
  onRollback: () => void;
}) {
  const hasRun = details.status || details.runId || details.progress !== null;
  const statusLabels: Record<string, string> = {
    running: "قيد التشغيل",
    completed: "اكتمل",
    completed_with_errors: "اكتمل مع أخطاء",
    conflict: "متوقف بسبب تعارض",
    rolled_back: "تم التراجع عنه",
  };
  const modeLabels: Record<string, string> = {
    add_new: "إضافة الجديد",
    update_all: "تحديث الكل",
  };
  return (
    <section className="mb-8 border border-[var(--rp-line)] bg-[var(--rp-surface-2)] p-5" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
            <h2 className="text-[17px] font-bold">
              تشغيل وكيل {agentKind === "offers" ? "العروض" : agentKind === "investment" ? "الاستثمار" : "البطاقات"}
            </h2>
          <p className="mt-1 text-[13px] text-[var(--rp-ink-500)]">
            {hasRun ? `الحالة: ${statusLabels[details.status ?? ""] ?? details.status ?? "قيد المتابعة"}` : "لم يبدأ تشغيل بعد"}
            {details.mode ? ` · ${modeLabels[details.mode] ?? details.mode}` : ""}
          </p>
        </div>
        {details.runId && details.status && /^(completed|completed_with_errors|published|success)$/i.test(details.status) && (
          <ActionButton pending={rollbackPending} onClick={onRollback}>
            تراجع عن هذا التشغيل
          </ActionButton>
        )}
      </div>
      {details.progress !== null && (
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-[12px]">
            <span>التقدم</span>
            <span>{Math.min(100, Math.max(0, details.progress))}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white">
            <div className="h-full bg-[var(--rp-green-600)] transition-all" style={{ width: `${Math.min(100, Math.max(0, details.progress))}%` }} />
          </div>
          {details.processed !== null && details.total !== null && (
            <p className="mt-1 text-[12px] text-[var(--rp-ink-500)]">{details.processed} من {details.total} سجل</p>
          )}
        </div>
      )}
      {hasRun && (
        <div className={`mt-4 grid grid-cols-2 gap-2 text-[13px] ${agentKind === "cards" ? "sm:grid-cols-4" : "sm:grid-cols-5"}`}>
          <RunMetric label="أضيف" value={details.added} />
          <RunMetric label="حُدّث" value={details.updated} />
          {agentKind !== "cards" && <RunMetric label="أُرشف" value={details.archived} />}
          <RunMetric label="تُرك دون تغيير" value={details.skipped} />
          <RunMetric label={agentKind === "cards" ? "متعذر" : "فشل"} value={details.failed} />
        </div>
      )}
      {(details.errors.length > 0 || rollbackError) && (
        <div className="mt-4 space-y-2 text-[13px]">
          {rollbackError && <p className="text-[var(--rp-red-600)]">{rollbackError}</p>}
          {details.errors.length > 0 && <div className="border-s-2 border-[var(--rp-red-600)] ps-3"><strong>أخطاء جزئية</strong><ul className="mt-1 list-disc ps-5">{details.errors.map((error) => <li key={error}>{error}</li>)}</ul></div>}
        </div>
      )}
    </section>
  );
}

function RunMetric({ label, value }: { label: string; value: number }) {
  return <div className="border border-[var(--rp-line)] bg-white p-2"><span className="block text-[11px] text-[var(--rp-ink-500)]">{label}</span><strong>{value}</strong></div>;
}

function invalidateCatalogQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  agentKey: string,
) {
  void queryClient.invalidateQueries({
    queryKey: getGetAiAgentQueryKey(agentKey as Parameters<typeof getGetAiAgentQueryKey>[0]),
  });
  if (agentKey === "offers_agent") {
    void queryClient.invalidateQueries({ queryKey: getListOffersQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListAdminOffersQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListCompaniesQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListCardsQueryKey() });
  }
  if (agentKey === "investment_agent") {
    void queryClient.invalidateQueries({ queryKey: getListPlatformsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListInvestmentProductsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListAdminPlatformsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListAdminInvestmentProductsQueryKey() });
  }
}

function AgentSettings({ agent }: { agent: AiAgentSummary }) {
  const [scheduleKind, setScheduleKind] = useState(agent.scheduleKind);
  const [enabled, setEnabled] = useState(agent.scheduleEnabled);
  const [model, setModel] = useState(agent.config.model || "");
  const [batchSize, setBatchSize] = useState(agent.config.batchSize ?? 10);
  const [maxFetches, setMaxFetches] = useState(
    agent.config.maxFetchesPerTask ?? 5,
  );
  const [staleDays, setStaleDays] = useState(agent.config.staleAfterDays ?? 30);
  const update = useUpdateAiAgent();
  const { toast } = useToast();
  useEffect(() => {
    setScheduleKind(agent.scheduleKind);
    setEnabled(agent.scheduleEnabled);
  }, [agent.scheduleKind, agent.scheduleEnabled]);
  return (
    <form
      className="grid gap-4 border-y border-[var(--rp-line)] py-5 md:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        update.mutate(
          {
            key: agent.key,
            data: {
              scheduleKind,
              scheduleEnabled: enabled,
              config: {
                model: model || null,
                batchSize,
                maxFetchesPerTask: maxFetches,
                staleAfterDays: staleDays,
              },
            },
          },
          {
            onSuccess: () => toast({ description: "تم حفظ الإعدادات" }),
            onError: (error: Error) =>
              toast({ variant: "destructive", description: error.message }),
          },
        );
      }}
    >
      <label className="text-[13px] font-semibold text-[var(--rp-ink-500)]">
        الجدول
        <select
          className={`${controlClass} mt-1 w-full`}
          value={scheduleKind}
          onChange={(event) =>
            setScheduleKind(event.target.value as ScheduleKind)
          }
        >
          {Object.entries(SCHEDULE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <LabeledInput label="النموذج" value={model} onChange={setModel} />
      <LabeledInput
        label="عدد السجلات في التشغيل الواحد"
        type="number"
        value={batchSize}
        onChange={(value) => setBatchSize(Number(value))}
      />
      <LabeledInput
        label="أقصى عدد صفحات تُجلب لكل مهمة"
        type="number"
        value={maxFetches}
        onChange={(value) => setMaxFetches(Number(value))}
      />
      <LabeledInput
        label="اعتبار السجل قديماً بعد (أيام)"
        type="number"
        value={staleDays}
        onChange={(value) => setStaleDays(Number(value))}
      />
      <label className="flex items-start gap-2 text-[14px]">
        <input
          type="checkbox"
          className="mt-1"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
        />
        <span>
          <b>تشغيل تلقائي حسب الجدول</b>
          <small className="block text-[var(--rp-ink-500)]">
            عند التعطيل لا يجلب الموظف أي صفحة من الإنترنت إلا عند الضغط على
            «تشغيل الآن».
          </small>
        </span>
      </label>
      <div className="md:col-span-2">
        <ActionButton
          type="submit"
          variant="primary"
          pending={update.isPending}
        >
          حفظ الإعدادات
        </ActionButton>
      </div>
    </form>
  );
}

function LabeledInput({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  type?: "text" | "number";
}) {
  return (
    <label className="text-[13px] font-semibold text-[var(--rp-ink-500)]">
      {label}
      <input
        className={`${controlClass} mt-1 w-full`}
        type={type}
        min={type === "number" ? 1 : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function ChangeTable({ rows }: { rows: ChangeRequest[] }) {
  const columns: DataColumn<ChangeRequest>[] = [
    {
      key: "title",
      header: "الطلب",
      cell: (row) => (
        <Link href={`/admin/change-requests/${row.id}`}>{row.titleAr}</Link>
      ),
    },
    { key: "entity", header: "السجل", cell: (row) => row.entityNameAr },
    {
      key: "status",
      header: "الحالة",
      cell: (row) => (
        <ChangeRequestStatusPill status={row.status} />
      ),
    },
    {
      key: "confidence",
      header: "الثقة",
      cell: (row) => formatConfidence(row.confidence),
    },
    {
      key: "time",
      header: "متى",
      cell: (row) => formatRelativeTime(String(row.updatedAt)),
    },
  ];
  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      empty="لا توجد طلبات تغيير معلّقة."
    />
  );
}

function TechnicalDetails({ value }: { value: unknown }) {
  return (
    <details className="mt-8 border-y border-[var(--rp-line)] py-3">
      <summary className="cursor-pointer font-semibold">تفاصيل تقنية</summary>
      <pre
        dir="ltr"
        className="mt-3 overflow-x-auto whitespace-pre-wrap text-[12px]"
      >
        {JSON.stringify(value, null, 2)}
      </pre>
    </details>
  );
}

type ComparisonResult = {
  rules: {
    key: string;
    nameAr: string;
    top: { nameAr: string; score: number; reasonsAr: string[] }[];
  }[];
};

function isComparisonResult(value: unknown): value is ComparisonResult {
  return (
    !!value &&
    typeof value === "object" &&
    Array.isArray((value as { rules?: unknown }).rules)
  );
}

const dateString = (value: Date | string | null): string | undefined =>
  value ? String(value) : undefined;
