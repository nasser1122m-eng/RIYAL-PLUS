import type { AgentConfig, AgentKey, AiAgentRow, AiTaskRow, CardRunMode, EntityType, LogLevel } from "@workspace/db";

export type RunTrigger = "manual" | "schedule" | "system";

export interface RunScope {
  entityType?: EntityType;
  entityId?: number;
  /** Free-form Arabic instruction from the admin ("راجع بطاقات الراجحي فقط"). */
  noteAr?: string;
  mode?: CardRunMode;
}

export interface PlanInput {
  agent: AiAgentRow;
  config: AgentConfig;
  trigger: RunTrigger;
  userId?: number | null;
  scope?: RunScope;
}

export interface PlanResult {
  /** Tasks created by this run (0 is fine — e.g. "لا يوجد ما يحتاج مراجعة"). */
  createdTasks: number;
  /** Plain Arabic sentence shown as the agent's last-run summary. */
  summaryAr: string;
  /** Anything else worth surfacing on the agent page. */
  details?: Record<string, unknown>;
}

export interface TaskContext {
  task: AiTaskRow;
  agent: AiAgentRow;
  config: AgentConfig;
  /** Append a line to the task log. */
  log: (messageAr: string, level?: LogLevel, data?: Record<string, unknown> | null) => Promise<void>;
}

/**
 * Contract every AI employee implements. Modules never call each other —
 * they only create tasks / change requests and update statuses.
 */
export interface AgentModule {
  key: AgentKey;
  /**
   * Decide what to do for a run and create tasks. Must be idempotent: the
   * task engine already refuses duplicates, but planning should also avoid
   * creating noise (e.g. skip fresh records).
   */
  plan: (input: PlanInput) => Promise<PlanResult>;
  /**
   * Process one claimed task. Must finish by moving the task to a new status
   * via `transition()`; throwing is fine — the runtime records the failure
   * and retries transient errors.
   */
  handleTask: (ctx: TaskContext) => Promise<void>;
}
