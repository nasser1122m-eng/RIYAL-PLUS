import {
  getListAiAgentsQueryKey,
  useListAiAgents,
  usePauseAiAgent,
  useResumeAiAgent,
  useRunAiAgent,
  type AiAgentSummary,
} from "@workspace/api-client-react";
import { Link } from "wouter";
import { AdminPage } from "@/components/admin/shell";
import {
  ActionButton,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
} from "@/components/admin/kit";
import { NoticeBox, StatusChip } from "@/components/rp/primitives";
import {
  AGENT_ORDER,
  AGENT_STATUS_LABELS,
  AGENT_STATUS_TONES,
  SCHEDULE_LABELS,
  agentHref,
  formatRelativeTime,
} from "@/lib/admin-labels";
import { useToast } from "@/hooks/use-toast";

export default function AdminAiTeam() {
  const { data, isLoading, error } = useListAiAgents({
    query: {
      queryKey: getListAiAgentsQueryKey(),
      refetchInterval: 15_000,
    },
  });
  const ordered =
    data
      ?.filter((agent) => AGENT_ORDER.includes(agent.key))
      ?.slice()
      .sort(
        (a, b) => AGENT_ORDER.indexOf(a.key) - AGENT_ORDER.indexOf(b.key),
      ) ?? [];
  return (
    <AdminPage path="/admin/ai-team">
      <PageHeader
        title="فريق الذكاء الاصطناعي"
        description="موظف المحتوى وموظف SEO فقط. تبقى البطاقات والعروض والاستثمارات تحت إدارتك اليدوية."
      />
      {isLoading ? (
        <LoadingBlock rows={2} />
      ) : error ? (
        <ErrorBlock
          message={error instanceof Error ? error.message : undefined}
        />
      ) : (
        <>
          {ordered.length > 0 &&
            !ordered.some((agent) => agent.scheduleEnabled) && (
              <NoticeBox>
                الجدولة معطّلة افتراضياً لجميع الموظفين؛ فعّلها من صفحة كل موظف
                عندما تكون جاهزاً.
              </NoticeBox>
            )}
          <div className="mt-5 divide-y divide-[var(--rp-line)] border-y border-[var(--rp-line)]">
            {ordered.map((agent) => (
              <AgentRow key={agent.key} agent={agent} />
            ))}
          </div>
          {ordered.length === 0 && (
            <p className="py-8 text-[var(--rp-ink-500)]">
              لا يوجد موظفون مضافون.
            </p>
          )}
        </>
      )}
    </AdminPage>
  );
}

function AgentRow({ agent }: { agent: AiAgentSummary }) {
  const run = useRunAiAgent();
  const pause = usePauseAiAgent();
  const resume = useResumeAiAgent();
  const { toast } = useToast();
  const notifyError = (error: Error) =>
    toast({ variant: "destructive", description: error.message });
  const startRun = () =>
    run.mutate(
      { key: agent.key, data: { mode: "add_new" } },
      {
        onSuccess: (result) => toast({ description: result.messageAr }),
        onError: notifyError,
      },
    );
  return (
    <article className="py-5">
      <div className="flex flex-wrap items-start gap-5">
        <div className="min-w-[220px] flex-1">
          <Link href={agentHref(agent.key)} className="text-[19px] font-bold">
            {agent.nameAr}
          </Link>
          <p className="text-[14px] text-[var(--rp-ink-500)]">{agent.roleAr}</p>
        </div>
        <StatusChip tone={AGENT_STATUS_TONES[agent.status]}>
          {AGENT_STATUS_LABELS[agent.status]}
        </StatusChip>
        <div className="flex flex-wrap gap-2">
          <ActionButton
            size="sm"
            variant="primary"
            pending={run.isPending}
            onClick={startRun}
          >
            تشغيل الآن
          </ActionButton>
          <ActionButton
            size="sm"
            pending={pause.isPending || resume.isPending}
            onClick={() => {
              const mutation = agent.status === "paused" ? resume : pause;
              mutation.mutate(
                { key: agent.key },
                {
                  onSuccess: () =>
                    toast({
                      description:
                        agent.status === "paused"
                          ? "تم استئناف الموظف"
                          : "تم إيقاف الموظف مؤقتاً",
                    }),
                  onError: notifyError,
                },
              );
            }}
          >
            {agent.status === "paused" ? "استئناف" : "إيقاف مؤقت"}
          </ActionButton>
          <Link
            href={agentHref(agent.key)}
            className="btn-outline !h-9 !px-3 !text-[14px]"
          >
            التفاصيل
          </Link>
        </div>
      </div>
      <p className="mt-3 text-[15px] font-semibold">
        {agent.stats.currentTaskTitleAr
          ? `الآن: ${agent.stats.currentTaskTitleAr}`
          : "متوقف عن العمل الآن"}
      </p>
      <dl className="mt-3 flex flex-wrap gap-x-7 gap-y-2 text-[13px]">
        {[
          ["في الانتظار", agent.stats.queued],
          ["بانتظار موافقتك", agent.stats.awaitingApproval],
          ["أخطاء اليوم", agent.stats.errorsToday],
        ].map(([label, value]) => (
          <div key={String(label)} className="flex gap-2">
            <dt className="text-[var(--rp-ink-500)]">{label}</dt>
            <dd className="font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[14px] text-[var(--rp-ink-500)]">
        {agent.scheduleEnabled
          ? `الجدولة: ${SCHEDULE_LABELS[agent.scheduleKind]} — التشغيل القادم ${formatRelativeTime(agent.nextRunAt ? String(agent.nextRunAt) : undefined)}`
          : "الجدولة معطّلة"}
      </p>
      {(agent.lastErrorAr || agent.lastRunSummaryAr) && (
        <p
          className={`mt-1 text-[14px] ${agent.lastErrorAr ? "text-[var(--rp-red-600)]" : "text-[var(--rp-ink-700)]"}`}
        >
          {agent.lastErrorAr || agent.lastRunSummaryAr}
        </p>
      )}
    </article>
  );
}
