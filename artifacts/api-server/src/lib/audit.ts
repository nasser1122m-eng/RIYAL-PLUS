import type { Request } from "express";
import { db, adminAuditLogsTable } from "@workspace/db";
import { currentUser } from "./auth";
import { logger } from "./logger";

type AuditDb = Pick<typeof db, "insert">;

export interface AuditInput {
  /** Machine key, e.g. "change_request.approve", "agent.run", "record.archive". */
  action: string;
  /** Plain Arabic sentence shown in the admin log: «اعتمد المشرف تغيير الرسوم السنوية لبطاقة …». */
  messageAr: string;
  entityType?: string | null;
  entityId?: number | null;
  data?: Record<string, unknown> | null;
}

/**
 * Record an admin action. Never throws — an audit failure must not undo the
 * action it describes, but it is logged loudly.
 */
export async function audit(
  req: Request,
  input: AuditInput,
  executor: AuditDb = db,
): Promise<void> {
  const user = currentUser(req);
  try {
    await executor.insert(adminAuditLogsTable).values({
      userId: user.id,
      userEmail: user.email,
      action: input.action,
      messageAr: input.messageAr,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      data: input.data ?? null,
    });
  } catch (err) {
    logger.error({ err, action: input.action }, "failed to write admin audit log");
  }
}
