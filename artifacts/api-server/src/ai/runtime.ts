/**
 * In-process runtime: one worker loop that claims tasks one at a time, a
 * scheduler that plans runs for agents whose schedule is enabled, and the
 * "run now" entry point used by the admin API.
 *
 * Schedules are disabled by default (see registry / seed); nothing fetches
 * external pages until the owner enables a schedule or presses "run now".
 */
import { and, eq, sql } from "drizzle-orm";
import {
  db,
  aiAgentsTable,
  aiTasksTable,
  type AgentConfig,
  type AgentKey,
  type AiAgentRow,
  type LogLevel,
  type ScheduleKind,
} from "@workspace/db";
import { logger } from "../lib/logger";
import { AGENT_DEFINITIONS, AGENT_BY_KEY, agentName } from "./registry";
import {
  claimNextTask,
  failTask,
  logAgent,
  logTask,
  releaseStuckTasks,
  renewTaskLease,
} from "./tasks";
import type { AgentModule, PlanResult, RunScope, RunTrigger } from "./types";
import { AGENT_MODULES } from "./agents";

const WORKER_TICK_MS = 3000;
const SCHEDULER_TICK_MS = 60_000;
const HOUSEKEEPING_TICK_MS = 5 * 60_000;
const LEASE_HEARTBEAT_MS = 2 * 60_000;

let started = false;
let busy = false;
let workerTimer: NodeJS.Timeout | null = null;
let schedulerTimer: NodeJS.Timeout | null = null;
let housekeepingTimer: NodeJS.Timeout | null = null;

async function housekeeping(): Promise<void> {
  await releaseStuckTasks();
}

export const isRuntimeStarted = (): boolean => started;

/** Keep only the two editorial agents and retire legacy automated catalogue work. */
export async function ensureAgentRows(): Promise<void> {
  await db.execute(sql`
    update ${aiTasksTable}
    set status = 'archived', locked_at = null, locked_by = null,
        finished_at = coalesce(finished_at, now()), updated_at = now(),
        result_summary_ar = coalesce(result_summary_ar, 'أُغلقت المهمة بعد تحويل إدارة السجل إلى العمل اليدوي.')
    where agent_key not in ('content_agent', 'seo_agent')
      and status in ('new','researching','ready_for_verification','verifying','verified','content_generation','ready_for_approval','approved','needs_human_review','conflict')
  `);
  await db.execute(sql`
    delete from ${aiAgentsTable}
    where key not in ('content_agent', 'seo_agent')
  `);
  for (const def of AGENT_DEFINITIONS) {
    await db
      .insert(aiAgentsTable)
      .values({
        key: def.key,
        nameAr: def.nameAr,
        roleAr: def.roleAr,
        descriptionAr: def.descriptionAr,
        status: "active",
        scheduleKind: def.defaultSchedule,
        scheduleEnabled: false,
        config: def.defaultConfig,
      })
      .onConflictDoUpdate({
        target: aiAgentsTable.key,
        set: {
          nameAr: def.nameAr,
          roleAr: def.roleAr,
          descriptionAr: def.descriptionAr,
          updatedAt: new Date(),
        },
      });
  }
}

export async function getAgentRow(key: AgentKey): Promise<AiAgentRow> {
  const [row] = await db
    .select()
    .from(aiAgentsTable)
    .where(eq(aiAgentsTable.key, key))
    .limit(1);
  if (row) return row;
  await ensureAgentRows();
  const [again] = await db
    .select()
    .from(aiAgentsTable)
    .where(eq(aiAgentsTable.key, key))
    .limit(1);
  if (!again) throw new Error(`Agent ${key} missing`);
  return again;
}

export const effectiveConfig = (agent: AiAgentRow): AgentConfig => ({
  ...AGENT_BY_KEY[agent.key].defaultConfig,
  ...agent.config,
});

export function computeNextRun(
  kind: ScheduleKind,
  from: Date = new Date(),
): Date | null {
  if (kind === "manual") return null;
  const next = new Date(from);
  // Run in the early morning Riyadh time (UTC+3) so pages are quiet.
  next.setUTCHours(1, 30, 0, 0);
  if (kind === "daily") {
    if (next <= from) next.setUTCDate(next.getUTCDate() + 1);
  } else {
    // weekly → next Monday
    do next.setUTCDate(next.getUTCDate() + 1);
    while (next.getUTCDay() !== 1 || next <= from);
  }
  return next;
}

export interface RunAgentOptions {
  trigger: RunTrigger;
  userId?: number | null;
  scope?: RunScope;
}

const running = new Set<AgentKey>();

/**
 * Plan a run for an agent right now. Returns the plan summary; created
 * tasks are processed asynchronously by the worker.
 */
export async function runAgent(
  key: AgentKey,
  opts: RunAgentOptions,
): Promise<PlanResult & { agent: AiAgentRow }> {
  const module = AGENT_MODULES[key];
  if (!module) throw new Error(`No module for agent ${key}`);
  if (running.has(key)) {
    return {
      createdTasks: 0,
      summaryAr: `${agentName(key)} يعمل حالياً، انتظر انتهاء التشغيل الحالي.`,
      agent: await getAgentRow(key),
    };
  }
  running.add(key);
  const agent = await getAgentRow(key);
  const config = effectiveConfig(agent);
  await logAgent({
    agentKey: key,
    kind: "run_started",
    messageAr:
      opts.trigger === "manual"
        ? `بدأ ${agent.nameAr} تشغيلاً يدوياً بطلب من المشرف.`
        : `بدأ ${agent.nameAr} تشغيله المجدول.`,
  });
  try {
    const result = await module.plan({
      agent,
      config,
      trigger: opts.trigger,
      userId: opts.userId ?? null,
      scope: opts.scope,
    });
    const now = new Date();
    const [updated] = await db
      .update(aiAgentsTable)
      .set({
        lastRunAt: now,
        lastRunSummaryAr: result.summaryAr,
        lastErrorAr: null,
        consecutiveErrors: 0,
        status: agent.status === "error" ? "active" : agent.status,
        nextRunAt: agent.scheduleEnabled
          ? computeNextRun(agent.scheduleKind, now)
          : agent.nextRunAt,
        updatedAt: now,
      })
      .where(eq(aiAgentsTable.key, key))
      .returning();
    await logAgent({
      agentKey: key,
      kind: "run_finished",
      messageAr: result.summaryAr,
      data: result.details ?? null,
    });
    kick();
    return { ...result, agent: updated ?? agent };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error({ err, agent: key }, "agent run failed");
    const errors = agent.consecutiveErrors + 1;
    const [updated] = await db
      .update(aiAgentsTable)
      .set({
        lastRunAt: new Date(),
        lastErrorAr: message.slice(0, 500),
        consecutiveErrors: errors,
        status: errors >= 3 ? "error" : agent.status,
        nextRunAt: agent.scheduleEnabled
          ? computeNextRun(agent.scheduleKind)
          : agent.nextRunAt,
        updatedAt: new Date(),
      })
      .where(eq(aiAgentsTable.key, key))
      .returning();
    await logAgent({
      agentKey: key,
      kind: "error",
      messageAr: `فشل تشغيل ${agent.nameAr}: ${message.slice(0, 200)}`,
    });
    return {
      createdTasks: 0,
      summaryAr: `فشل التشغيل: ${message.slice(0, 200)}`,
      agent: updated ?? agent,
    };
  } finally {
    running.delete(key);
  }
}

/** Process one task if any is runnable. Returns true when work was done. */
export async function workOnce(): Promise<boolean> {
  if (busy) return false;
  busy = true;
  try {
    const task = await claimNextTask();
    if (!task) return false;
    const module = AGENT_MODULES[task.agentKey];
    const agent = await getAgentRow(task.agentKey);
    if (!module) {
      await failTask(task, new Error(`No module for agent ${task.agentKey}`), {
        retryable: false,
      });
      return true;
    }
    const heartbeat = setInterval(() => {
      void renewTaskLease(task.id).catch((err) =>
        logger.warn({ err, taskId: task.id }, "lease renewal failed"),
      );
    }, LEASE_HEARTBEAT_MS);
    heartbeat.unref();
    try {
      await module.handleTask({
        task,
        agent,
        config: effectiveConfig(agent),
        log: (
          messageAr: string,
          level: LogLevel = "info",
          data: Record<string, unknown> | null = null,
        ) => logTask(task.id, level, messageAr, data),
      });
    } catch (err) {
      const failedTask = await failTask(task, err);
      void failedTask;
    } finally {
      clearInterval(heartbeat);
    }
    return true;
  } finally {
    busy = false;
  }
}

/** Ask the worker to look for work immediately (after creating tasks). */
export function kick(): void {
  if (!started) return;
  setTimeout(() => void drain(), 50);
}

async function drain(): Promise<void> {
  // Keep going while there is work so a manual run finishes quickly.
  for (let i = 0; i < 25; i++) {
    let did = false;
    try {
      did = await workOnce();
    } catch (err) {
      logger.error({ err }, "worker tick failed");
    }
    if (!did) break;
  }
}

async function schedulerTick(): Promise<void> {
  const now = new Date();
  const due = await db
    .select()
    .from(aiAgentsTable)
    .where(
      sql`${aiAgentsTable.scheduleEnabled} = true and ${aiAgentsTable.status} = 'active' and ${aiAgentsTable.nextRunAt} <= ${now}`,
    );
  for (const agent of due) {
    await runAgent(agent.key, { trigger: "schedule" });
  }
}

export async function startRuntime(): Promise<void> {
  if (started) return;
  started = true;
  await ensureAgentRows();
  // Never blanket-release locks on boot: another instance may be mid-task.
  // Leases simply expire (STUCK_LOCK_MINUTES) unless their worker heartbeats.
  await housekeeping().catch((err) =>
    logger.error({ err }, "initial housekeeping failed"),
  );
  workerTimer = setInterval(() => void drain(), WORKER_TICK_MS);
  schedulerTimer = setInterval(
    () =>
      void schedulerTick().catch((err) =>
        logger.error({ err }, "scheduler tick failed"),
      ),
    SCHEDULER_TICK_MS,
  );
  housekeepingTimer = setInterval(
    () =>
      void housekeeping().catch((err) =>
        logger.error({ err }, "housekeeping failed"),
      ),
    HOUSEKEEPING_TICK_MS,
  );
  workerTimer.unref();
  schedulerTimer.unref();
  housekeepingTimer.unref();
  logger.info("AI team runtime started");
}

export function stopRuntime(): void {
  if (workerTimer) clearInterval(workerTimer);
  if (schedulerTimer) clearInterval(schedulerTimer);
  if (housekeepingTimer) clearInterval(housekeepingTimer);
  started = false;
}
