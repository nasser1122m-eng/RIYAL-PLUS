/**
 * Row → API shape mappers shared by the admin routers. Keeping them in one
 * place guarantees the same JSON for a task whether it is shown on the
 * dashboard, the agent page or a record page.
 */
import type {
  AdminAuditLogRow,
  AiAgentLogRow,
  AiAgentRow,
  AiTaskLogRow,
  AiTaskRow,
  CardBenefitRow,
  CardFeeRow,
  CardRewardRow,
  ChangeRequestRow,
  ComparisonRuleRow,
  FieldHistoryRow,
  InvestmentPlatformFeeRow,
  SeoDraftRow,
  SourceRow,
  VerificationRecordRow,
} from "@workspace/db";
import type {
  ActivityLog,
  AiAgentSummary,
  AiTask,
  AiTaskLog,
  ChangeRequest,
  ComparisonRule,
  DetailLine,
  FieldHistory,
  SeoDraft,
  Source,
  VerificationRecord,
} from "@workspace/api-zod";
import { agentName, TASK_STATUS_LABELS } from "./registry";
import { effectiveConfig } from "./runtime";

export function serializeTask(row: AiTaskRow): AiTask {
  return {
    id: row.id,
    agentKey: row.agentKey,
    agentNameAr: agentName(row.agentKey),
    originAgentKey: row.originAgentKey,
    type: row.type,
    titleAr: row.titleAr,
    descriptionAr: row.descriptionAr,
    status: row.status,
    statusLabelAr: TASK_STATUS_LABELS[row.status],
    entityType: row.entityType,
    entityId: row.entityId,
    entityNameAr: row.entityNameAr,
    parentTaskId: row.parentTaskId,
    payload: row.payload ?? {},
    result: row.result ?? null,
    resultSummaryAr: row.resultSummaryAr,
    priority: row.priority,
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
    scheduledFor: row.scheduledFor,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    errorAr: row.errorAr,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function serializeTaskLog(row: AiTaskLogRow): AiTaskLog {
  return {
    id: row.id,
    taskId: row.taskId,
    level: row.level,
    messageAr: row.messageAr,
    data: row.data ?? null,
    createdAt: row.createdAt,
  };
}

export function serializeChangeRequest(row: ChangeRequestRow): ChangeRequest {
  return {
    id: row.id,
    taskId: row.taskId,
    agentKey: row.agentKey,
    agentNameAr: row.agentKey ? agentName(row.agentKey) : null,
    entityType: row.entityType,
    entityId: row.entityId,
    entityNameAr: row.entityNameAr,
    changeType: row.changeType,
    titleAr: row.titleAr,
    summaryAr: row.summaryAr,
    oldData: row.oldData ?? null,
    proposedData: row.proposedData,
    fieldDiffs: row.fieldDiffs ?? [],
    isMajor: row.isMajor,
    sourceId: row.sourceId,
    sourceUrl: row.sourceUrl,
    sourceNameAr: row.sourceNameAr,
    sourceType: row.sourceType,
    confidence: row.confidence,
    verificationStatus: row.verificationStatus,
    verificationNoteAr: row.verificationNoteAr,
    status: row.status,
    detectedAt: row.detectedAt,
    reviewedAt: row.reviewedAt,
    reviewNote: row.reviewNote,
    appliedAt: row.appliedAt,
    errorAr: row.errorAr,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function serializeVerificationRecord(row: VerificationRecordRow): VerificationRecord {
  return {
    id: row.id,
    changeRequestId: row.changeRequestId,
    taskId: row.taskId,
    agentKey: row.agentKey,
    verdict: row.verdict,
    confidence: row.confidence,
    sourcesChecked: row.sourcesChecked ?? [],
    notesAr: row.notesAr,
    conflictsAr: row.conflictsAr ?? [],
    createdAt: row.createdAt,
  };
}

export function serializeFieldHistory(row: FieldHistoryRow): FieldHistory {
  return {
    id: row.id,
    entityType: row.entityType,
    entityId: row.entityId,
    field: row.field,
    labelAr: row.labelAr,
    oldValue: row.oldValue ?? null,
    newValue: row.newValue ?? null,
    sourceUrl: row.sourceUrl,
    sourceNameAr: row.sourceNameAr,
    changeRequestId: row.changeRequestId,
    changedByUserId: row.changedByUserId,
    changedByAgent: row.changedByAgent,
    changedAt: row.changedAt,
  };
}

export function serializeSource(row: SourceRow, entityNameAr: string | null = null): Source {
  return {
    id: row.id,
    entityType: row.entityType,
    entityId: row.entityId,
    entityNameAr,
    nameAr: row.nameAr,
    url: row.url,
    sourceType: row.sourceType,
    isListing: row.isListing,
    isActive: row.isActive,
    notes: row.notes,
    lastFetchedAt: row.lastFetchedAt,
    lastFetchStatus: row.lastFetchStatus,
    lastFetchError: row.lastFetchError,
    lastContentExcerpt: row.lastContentExcerpt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Agent activity line → unified log entry (scope "ai"). */
export function serializeAgentLog(row: AiAgentLogRow): ActivityLog {
  return {
    id: row.id,
    scope: "ai",
    agentKey: row.agentKey,
    agentNameAr: agentName(row.agentKey),
    taskId: row.taskId,
    kind: row.kind,
    level: row.level,
    messageAr: row.messageAr,
    entityType: row.entityType,
    entityId: row.entityId,
    userEmail: null,
    data: row.data ?? null,
    createdAt: row.createdAt,
  };
}

const ENTITY_TYPES = new Set([
  "bank",
  "card",
  "company",
  "offer",
  "platform",
  "product",
]);

/** Admin audit line → unified log entry (scope "admin"). */
export function serializeAuditLog(row: AdminAuditLogRow): ActivityLog {
  const entityType = row.entityType && ENTITY_TYPES.has(row.entityType) ? (row.entityType as ActivityLog["entityType"]) : null;
  return {
    id: row.id,
    scope: "admin",
    agentKey: null,
    agentNameAr: null,
    taskId: typeof row.data?.taskId === "number" ? (row.data.taskId as number) : null,
    kind: row.action,
    level: "info",
    messageAr: row.messageAr,
    entityType,
    entityId: entityType ? row.entityId : null,
    userEmail: row.userEmail || null,
    data: row.data ?? null,
    createdAt: row.createdAt,
  };
}

export function serializeSeoDraft(row: SeoDraftRow): SeoDraft {
  return {
    id: row.id,
    taskId: row.taskId,
    kind: row.kind,
    titleAr: row.titleAr,
    slug: row.slug,
    targetKeywords: row.targetKeywords ?? [],
    metaDescriptionAr: row.metaDescriptionAr,
    outlineAr: row.outlineAr ?? [],
    bodyAr: row.bodyAr,
    basedOn: row.basedOn ?? {},
    status: row.status,
    createdByAgent: row.createdByAgent,
    reviewedAt: row.reviewedAt,
    reviewNote: row.reviewNote,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function serializeComparisonRule(row: ComparisonRuleRow): ComparisonRule {
  return {
    id: row.id,
    key: row.key,
    nameAr: row.nameAr,
    descriptionAr: row.descriptionAr,
    weights: row.weights,
    isActive: row.isActive,
    updatedAt: row.updatedAt,
  };
}

/** Everything of an agent summary except the live `stats` block. */
export function serializeAgentBase(row: AiAgentRow): Omit<AiAgentSummary, "stats"> {
  return {
    key: row.key,
    nameAr: row.nameAr,
    roleAr: row.roleAr,
    descriptionAr: row.descriptionAr,
    status: row.status,
    scheduleKind: row.scheduleKind,
    scheduleEnabled: row.scheduleEnabled,
    nextRunAt: row.nextRunAt,
    lastRunAt: row.lastRunAt,
    lastRunSummaryAr: row.lastRunSummaryAr,
    lastErrorAr: row.lastErrorAr,
    consecutiveErrors: row.consecutiveErrors,
    config: effectiveConfig(row),
  };
}

// ------------------------------------------------------------------ detail lines

export const serializeCardFee = (r: CardFeeRow): DetailLine => ({
  id: r.id,
  kind: "fee",
  parentId: r.cardId,
  typeKey: r.feeType,
  labelAr: r.labelAr,
  valueAr: r.valueAr,
  amountSar: r.amountSar,
  percent: r.percent,
  noteAr: r.noteAr,
  sourceUrl: r.sourceUrl,
});

export const serializeCardBenefit = (r: CardBenefitRow): DetailLine => ({
  id: r.id,
  kind: "benefit",
  parentId: r.cardId,
  typeKey: r.benefitType,
  labelAr: r.titleAr,
  valueAr: r.detailAr ?? "",
  amountSar: null,
  percent: null,
  noteAr: null,
  sourceUrl: r.sourceUrl,
});

export const serializeCardReward = (r: CardRewardRow): DetailLine => ({
  id: r.id,
  kind: "reward",
  parentId: r.cardId,
  typeKey: r.rewardType,
  labelAr: r.programAr ? `${r.categoryAr} — ${r.programAr}` : r.categoryAr,
  valueAr: r.rate == null ? (r.capAr ?? "غير معلن") : `${r.rate} ${r.rateUnitAr}`,
  amountSar: null,
  percent: r.rateUnitAr === "%" ? r.rate : null,
  noteAr: [r.capAr, r.noteAr].filter(Boolean).join(" — ") || null,
  sourceUrl: r.sourceUrl,
});

export const serializePlatformFee = (r: InvestmentPlatformFeeRow): DetailLine => ({
  id: r.id,
  kind: "platform_fee",
  parentId: r.platformId,
  typeKey: r.feeType,
  labelAr: r.labelAr,
  valueAr: r.valueAr,
  amountSar: r.amountSar,
  percent: r.percent,
  noteAr: r.noteAr,
  sourceUrl: r.sourceUrl,
});
