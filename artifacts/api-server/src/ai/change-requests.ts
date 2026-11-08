/**
 * Change requests: the approval gate between the AI team and the live data.
 *
 *  - agents call `proposeChange()`; it diffs against the current record,
 *    drops no-op fields, marks financial fields as major and merges with any
 *    pending request on the same record so the admin never sees duplicates;
 *  - only `applyChangeRequest()` (admin approval) writes to the public
 *    tables, validated by the same Zod schemas the admin forms use, and it
 *    records a field_history row per changed value.
 */
import { and, eq, inArray } from "drizzle-orm";
import {
  db,
  changeRequestsTable,
  fieldHistoryTable,
  offerCardsTable,
  creditCardsTable,
  type AgentKey,
  type ChangeRequestRow,
  type ChangeType,
  type EntityType,
  type FieldDiff,
  type SourceType,
} from "@workspace/db";
import {
  CreateBankBody,
  CreateCardBody,
  CreateCompanyBody,
  CreateOfferBody,
  CreatePlatformBody,
  CreateInvestmentProductBody,
  UpdateBankBody,
  UpdateCardBody,
  UpdateCompanyBody,
  UpdateOfferBody,
  UpdatePlatformBody,
  UpdateInvestmentProductBody,
} from "@workspace/api-zod";
import {
  ENTITY_TABLES,
  type EntityRecord,
  entityDisplayName,
  loadEntity,
  toPlain,
  valuesEqual,
} from "./entities";
import { MAJOR_FIELDS, agentName, fieldLabel } from "./registry";
import { logAgent, logTask, transition } from "./tasks";

export interface ProposeChangeInput {
  agentKey: AgentKey;
  taskId?: number | null;
  entityType: EntityType;
  /** null → propose a brand-new record (changeType "create"). */
  entityId: number | null;
  entityNameAr?: string;
  changeType?: ChangeType;
  /** Field → proposed value. For "create", the full record body. */
  proposedData: Record<string, unknown>;
  /** Per-field evidence (quote + confidence) when available. */
  evidence?: Record<
    string,
    { quote?: string | null; confidence?: number | null }
  >;
  summaryAr?: string;
  titleAr?: string;
  sourceId?: number | null;
  sourceUrl?: string | null;
  sourceNameAr?: string | null;
  sourceType?: SourceType | null;
  confidence?: number;
}

export type ProposeChangeResult =
  | { kind: "created"; changeRequest: ChangeRequestRow }
  | { kind: "merged"; changeRequest: ChangeRequestRow }
  | { kind: "no_change" };

const dateOnly = (d: unknown): unknown =>
  d instanceof Date
    ? d.toISOString().slice(0, 10)
    : typeof d === "string" && /^\d{4}-\d{2}-\d{2}T/.test(d)
      ? d.slice(0, 10)
      : d;

/**
 * Build the field-level diff between the current record and the proposal.
 * Fields whose value does not change are dropped.
 */
export function diffAgainst(
  entityType: EntityType,
  current: Record<string, unknown> | null,
  proposed: Record<string, unknown>,
  evidence: ProposeChangeInput["evidence"] = {},
): FieldDiff[] {
  const diffs: FieldDiff[] = [];
  for (const [field, newValue] of Object.entries(proposed)) {
    if (newValue === undefined) continue;
    const oldValue = current ? (current[field] ?? null) : null;
    if (current && valuesEqual(dateOnly(oldValue), dateOnly(newValue)))
      continue;
    diffs.push({
      field,
      labelAr: fieldLabel(entityType, field),
      oldValue: toPlain(oldValue),
      newValue: toPlain(newValue),
      evidenceQuote: evidence?.[field]?.quote ?? null,
      confidence: evidence?.[field]?.confidence ?? null,
    });
  }
  return diffs;
}

export const isMajorChange = (
  entityType: EntityType,
  diffs: FieldDiff[],
): boolean => diffs.some((d) => MAJOR_FIELDS[entityType].has(d.field));

function describeDiffs(diffs: FieldDiff[]): string {
  const parts = diffs.slice(0, 3).map((d) => d.labelAr);
  const more = diffs.length > 3 ? ` و${diffs.length - 3} حقول أخرى` : "";
  return parts.join("، ") + more;
}

/**
 * Create (or merge into) a pending change request. Returns "no_change" when
 * the proposal matches the live record exactly.
 */
export async function proposeChange(
  input: ProposeChangeInput,
): Promise<ProposeChangeResult> {
  const changeType: ChangeType =
    input.changeType ?? (input.entityId == null ? "create" : "update");
  const current =
    input.entityId != null
      ? await loadEntity(input.entityType, input.entityId)
      : null;
  if (input.entityId != null && !current)
    throw new Error(`Record ${input.entityType}#${input.entityId} not found`);

  const proposedData = { ...input.proposedData };
  let diffs = diffAgainst(
    input.entityType,
    current,
    proposedData,
    input.evidence,
  );
  // Trust boundary, enforced here as well as in extraction: a major financial
  // field may only be proposed with a verbatim quote from the fetched page.
  // Page text is untrusted input; without a quote the value is dropped, and
  // the owner sees why in the task log.
  if (changeType === "update") {
    const unsupported = diffs.filter(
      (d) =>
        MAJOR_FIELDS[input.entityType].has(d.field) && !d.evidenceQuote?.trim(),
    );
    if (unsupported.length) {
      diffs = diffs.filter((d) => !unsupported.includes(d));
      if (input.taskId) {
        await logTask(
          input.taskId,
          "warn",
          `تم استبعاد ${unsupported.map((d) => d.labelAr).join("، ")}: قيمة مالية بلا اقتباس حرفي من المصدر، ولا تُقترح أي قيمة مالية دون دليل.`,
        );
      }
    }
  }
  if (diffs.length === 0) return { kind: "no_change" };
  // Only keep fields that actually change so approval applies a minimal patch.
  const minimal: Record<string, unknown> = {};
  for (const d of diffs) minimal[d.field] = d.newValue;

  const entityNameAr =
    input.entityNameAr ??
    entityDisplayName(input.entityType, current) ??
    String(proposedData["nameAr"] ?? proposedData["titleAr"] ?? "");
  const isMajor =
    changeType !== "update" || isMajorChange(input.entityType, diffs);
  const confidence =
    input.confidence ??
    (diffs.length
      ? diffs.reduce((s, d) => s + (d.confidence ?? 0.5), 0) / diffs.length
      : 0.5);

  // Merge with an existing pending request on the same record from the same agent.
  if (input.entityId != null) {
    const [pending] = await db
      .select()
      .from(changeRequestsTable)
      .where(
        and(
          eq(changeRequestsTable.entityType, input.entityType),
          eq(changeRequestsTable.entityId, input.entityId),
          eq(changeRequestsTable.status, "pending"),
          eq(changeRequestsTable.changeType, changeType),
          input.agentKey
            ? eq(changeRequestsTable.agentKey, input.agentKey)
            : undefined,
        ),
      )
      .limit(1);
    if (pending) {
      const mergedDiffs = [
        ...pending.fieldDiffs.filter((d) => !(d.field in minimal)),
        ...diffs,
      ];
      const [row] = await db
        .update(changeRequestsTable)
        .set({
          proposedData: { ...pending.proposedData, ...minimal },
          fieldDiffs: mergedDiffs,
          isMajor: pending.isMajor || isMajor,
          summaryAr: input.summaryAr ?? `تحديث ${describeDiffs(mergedDiffs)}`,
          confidence: Math.min(pending.confidence, confidence),
          verificationStatus: "unverified",
          verificationNoteAr: null,
          sourceId: input.sourceId ?? pending.sourceId,
          sourceUrl: input.sourceUrl ?? pending.sourceUrl,
          sourceNameAr: input.sourceNameAr ?? pending.sourceNameAr,
          sourceType: input.sourceType ?? pending.sourceType,
          taskId: input.taskId ?? pending.taskId,
          detectedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(changeRequestsTable.id, pending.id))
        .returning();
      if (input.taskId)
        await logTask(
          input.taskId,
          "info",
          `تم دمج المقترح مع طلب التغيير #${pending.id} القائم.`,
        );
      return { kind: "merged", changeRequest: row! };
    }
  }

  const titleAr =
    input.titleAr ??
    (changeType === "create"
      ? `إضافة ${entityNameAr}`
      : changeType === "archive"
        ? `أرشفة ${entityNameAr}`
        : `تحديث ${describeDiffs(diffs)} — ${entityNameAr}`);

  const [row] = await db
    .insert(changeRequestsTable)
    .values({
      taskId: input.taskId ?? null,
      agentKey: input.agentKey,
      entityType: input.entityType,
      entityId: input.entityId,
      entityNameAr,
      changeType,
      titleAr,
      summaryAr:
        input.summaryAr ??
        (changeType === "update" ? `تغيّر ${describeDiffs(diffs)}` : titleAr),
      oldData: current
        ? toPlain(pickFields(current, Object.keys(minimal)))
        : null,
      proposedData:
        changeType === "create" ? toPlain(proposedData) : toPlain(minimal),
      fieldDiffs: diffs,
      isMajor,
      sourceId: input.sourceId ?? null,
      sourceUrl: input.sourceUrl ?? null,
      sourceNameAr: input.sourceNameAr ?? null,
      sourceType: input.sourceType ?? null,
      confidence,
      verificationStatus: "unverified",
      status: "pending",
    })
    .returning();

  await logAgent({
    agentKey: input.agentKey,
    kind: changeType === "create" ? "discovered" : "proposed",
    taskId: input.taskId ?? null,
    entityType: input.entityType,
    entityId: input.entityId,
    messageAr:
      changeType === "create"
        ? `${agentName(input.agentKey)} وجد ${labelFor(input.entityType)} جديداً: «${entityNameAr}» ويحتاج التحقق.`
        : `${agentName(input.agentKey)} رصد تغييراً في ${describeDiffs(diffs)} لـ «${entityNameAr}».`,
    data: { changeRequestId: row!.id },
  });
  if (input.taskId)
    await logTask(
      input.taskId,
      "info",
      `أُنشئ طلب التغيير #${row!.id}: ${titleAr}`,
    );
  return { kind: "created", changeRequest: row! };
}

const labelFor = (t: EntityType): string =>
  ({
    bank: "بنكاً",
    card: "بطاقة",
    company: "شركة",
    offer: "عرضاً",
    platform: "منصة",
    product: "منتجاً استثمارياً",
  })[t] ?? "سجلاً";

function pickFields(
  record: Record<string, unknown>,
  fields: string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) out[f] = record[f] ?? null;
  return out;
}

// ------------------------------------------------------------------ apply

/** Validate a patch with the entity's admin Update schema (unknown fields are stripped). */
export function validatePatch(
  entityType: EntityType,
  data: Record<string, unknown>,
): Record<string, unknown> {
  switch (entityType) {
    case "bank":
      return UpdateBankBody.parse(data);
    case "card":
      return UpdateCardBody.parse(data);
    case "company":
      return UpdateCompanyBody.parse(data);
    case "offer": {
      const { startsAt, expiresAt, ...rest } = UpdateOfferBody.parse(data);
      return {
        ...rest,
        ...(startsAt !== undefined ? { startsAt: dateOnly(startsAt) } : {}),
        ...(expiresAt !== undefined ? { expiresAt: dateOnly(expiresAt) } : {}),
      };
    }
    case "platform":
      return UpdatePlatformBody.parse(data);
    case "product":
      return UpdateInvestmentProductBody.parse(data);
  }
}

export function validateCreate(
  entityType: EntityType,
  data: Record<string, unknown>,
): Record<string, unknown> {
  switch (entityType) {
    case "bank":
      return CreateBankBody.parse(data);
    case "card":
      return CreateCardBody.parse(data);
    case "company":
      return CreateCompanyBody.parse(data);
    case "offer": {
      const { startsAt, expiresAt, ...rest } = CreateOfferBody.parse(data);
      return {
        ...rest,
        startsAt: dateOnly(startsAt ?? null),
        expiresAt: dateOnly(expiresAt ?? null),
      };
    }
    case "platform":
      return CreatePlatformBody.parse(data);
    case "product":
      return CreateInvestmentProductBody.parse(data);
  }
}

export interface ApplyOptions {
  userId?: number | null;
  note?: string | null;
  /** Edited values from "edit then approve". Replaces proposedData. */
  overrideData?: Record<string, unknown> | null;
}

export class ChangeRequestError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ChangeRequestError";
  }
}

/**
 * Approve and apply a change request. Writes field history, marks the record
 * verified, supersedes other pending requests touching the same fields and
 * moves the linked task to `published`.
 *
 * Everything that touches public data runs in ONE transaction: the request
 * row is locked and claimed first (so two admins clicking "approve" at the
 * same time cannot both apply it), the target row is locked, and either every
 * write lands or none does. Task/log bookkeeping happens after the commit.
 */
export async function applyChangeRequest(
  id: number,
  opts: ApplyOptions = {},
): Promise<ChangeRequestRow> {
  const now = new Date();
  let supersededTaskIds: number[] = [];
  let claimed: ChangeRequestRow | null = null;

  const runTransaction = async (): Promise<ChangeRequestRow> =>
    db.transaction(async (tx) => {
      const [cr] = await tx
        .select()
        .from(changeRequestsTable)
        .where(eq(changeRequestsTable.id, id))
        .limit(1)
        .for("update");
      if (!cr) throw new ChangeRequestError(404, "Change request not found");
      if (cr.status !== "pending")
        throw new ChangeRequestError(
          409,
          "This change request has already been reviewed",
        );
      claimed = cr;

      // The review UI may submit only the fields it edited. Preserve the
      // remaining proposed fields so an override cannot accidentally turn a
      // valid create request into an incomplete one.
      const data = opts.overrideData
        ? { ...cr.proposedData, ...opts.overrideData }
        : cr.proposedData;
      let entityId = cr.entityId;
      const table = ENTITY_TABLES[cr.entityType];

      if (cr.changeType === "create") {
        const body = validateCreate(cr.entityType, data);
        const { eligibleCardIds, ...fields } = body as {
          eligibleCardIds?: number[];
        } & Record<string, unknown>;
        const [created] = await tx
          .insert(table)
          .values({
            ...(fields as object),
            ...(cr.sourceUrl ? { sourceUrl: cr.sourceUrl } : {}),
          } as never)
          .returning({ id: table.id });
        entityId = created!.id;
        if (cr.entityType === "offer" && eligibleCardIds?.length) {
          const cardIds = [...new Set(eligibleCardIds)];
          const cards = await tx
            .select({ id: creditCardsTable.id })
            .from(creditCardsTable)
            .where(inArray(creditCardsTable.id, cardIds));
          if (cards.length !== cardIds.length)
            throw new ChangeRequestError(
              422,
              "تحتوي روابط العرض على بطاقة غير موجودة",
            );
          await tx
            .insert(offerCardsTable)
            .values(
              cardIds.map((cardId) => ({ offerId: entityId!, cardId })),
            );
        }
        await tx.insert(fieldHistoryTable).values(
          Object.entries({
            ...fields,
            ...(cr.entityType === "offer" && eligibleCardIds?.length
              ? { eligibleCardIds: [...new Set(eligibleCardIds)] }
              : {}),
          }).map(([field, newValue]) => ({
            entityType: cr.entityType,
            entityId: entityId!,
            field,
            labelAr: fieldLabel(cr.entityType, field),
            oldValue: null,
            newValue: toPlain(newValue),
            sourceId: cr.sourceId,
            sourceUrl: cr.sourceUrl,
            sourceNameAr: cr.sourceNameAr,
            changeRequestId: cr.id,
            changedByUserId: opts.userId ?? null,
            changedByAgent: cr.agentKey,
          })),
        );
      } else {
        if (entityId == null)
          throw new ChangeRequestError(
            422,
            "Change request is not linked to a record",
          );
        const patch =
          cr.changeType === "archive"
            ? { archivedAt: now }
            : validatePatch(cr.entityType, data);
        const [currentRow] = await tx
          .select()
          .from(table)
          .where(eq(table.id, entityId))
          .limit(1)
          .for("update");
        if (!currentRow)
          throw new ChangeRequestError(404, "Target record no longer exists");
        const current: EntityRecord = {
          ...(currentRow as unknown as EntityRecord),
        };
        if (cr.entityType === "offer") {
          const links = await tx
            .select({ cardId: offerCardsTable.cardId })
            .from(offerCardsTable)
            .where(eq(offerCardsTable.offerId, entityId));
          current["eligibleCardIds"] = links
            .map((l) => l.cardId)
            .sort((a, b) => a - b);
        }
        const { eligibleCardIds, ...fields } = patch as {
          eligibleCardIds?: number[];
        } & Record<string, unknown>;
        const normalizedEligibleCardIds = eligibleCardIds
          ? [...new Set(eligibleCardIds)]
          : undefined;
        const updated = await tx
          .update(table)
          .set({
            ...(fields as object),
            updatedAt: now,
            ...(cr.sourceUrl ? { sourceUrl: cr.sourceUrl } : {}),
          } as never)
          .where(eq(table.id, entityId))
          .returning({ id: table.id });
        if (updated.length !== 1)
          throw new ChangeRequestError(404, "Target record no longer exists");
        if (cr.entityType === "offer" && normalizedEligibleCardIds) {
          const cardIds = normalizedEligibleCardIds;
          const cards = await tx
            .select({ id: creditCardsTable.id })
            .from(creditCardsTable)
            .where(inArray(creditCardsTable.id, cardIds));
          if (cards.length !== cardIds.length)
            throw new ChangeRequestError(
              422,
              "تحتوي روابط العرض على بطاقة غير موجودة",
            );
          await tx
            .delete(offerCardsTable)
            .where(eq(offerCardsTable.offerId, entityId));
          if (cardIds.length) {
            await tx
              .insert(offerCardsTable)
              .values(
                cardIds.map((cardId) => ({
                  offerId: entityId!,
                  cardId,
                })),
              );
          }
        }
        const changed = Object.entries({
          ...fields,
          ...(normalizedEligibleCardIds
            ? { eligibleCardIds: normalizedEligibleCardIds }
            : {}),
        }).filter(
          ([field, value]) =>
            !valuesEqual(dateOnly(current[field] ?? null), dateOnly(value)),
        );
        if (changed.length) {
          await tx.insert(fieldHistoryTable).values(
            changed.map(([field, newValue]) => ({
              entityType: cr.entityType,
              entityId: entityId!,
              field,
              labelAr: fieldLabel(cr.entityType, field),
              oldValue: toPlain(current[field] ?? null),
              newValue: toPlain(newValue),
              sourceId: cr.sourceId,
              sourceUrl: cr.sourceUrl,
              sourceNameAr: cr.sourceNameAr,
              changeRequestId: cr.id,
              changedByUserId: opts.userId ?? null,
              changedByAgent: cr.agentKey,
            })),
          );
        }
        // Other pending proposals for the same fields are now stale.
        const touched = new Set(Object.keys(fields));
        const others = await tx
          .select()
          .from(changeRequestsTable)
          .where(
            and(
              eq(changeRequestsTable.entityType, cr.entityType),
              eq(changeRequestsTable.entityId, entityId),
              eq(changeRequestsTable.status, "pending"),
            ),
          )
          .for("update");
        const stale = others.filter(
          (o) =>
            o.id !== cr.id && o.fieldDiffs.some((d) => touched.has(d.field)),
        );
        if (stale.length) {
          await tx
            .update(changeRequestsTable)
            .set({
              status: "superseded",
              reviewNote: `تم تجاوزه بطلب التغيير #${cr.id}`,
              updatedAt: now,
            })
            .where(
              and(
                inArray(
                  changeRequestsTable.id,
                  stale.map((o) => o.id),
                ),
                eq(changeRequestsTable.status, "pending"),
              ),
            );
          supersededTaskIds = stale.flatMap((o) =>
            o.taskId ? [o.taskId] : [],
          );
        }
      }

      const [applied] = await tx
        .update(changeRequestsTable)
        .set({
          status: "applied",
          entityId,
          proposedData: opts.overrideData ? toPlain(data) : cr.proposedData,
          reviewedAt: now,
          reviewedByUserId: opts.userId ?? null,
          reviewNote:
            opts.note ??
            (opts.overrideData ? "تمت الموافقة بعد التعديل" : null),
          appliedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(changeRequestsTable.id, cr.id),
            eq(changeRequestsTable.status, "pending"),
          ),
        )
        .returning();
      if (!applied)
        throw new ChangeRequestError(
          409,
          "This change request has already been reviewed",
        );
      return applied;
    });

  let applied: ChangeRequestRow;
  try {
    applied = await runTransaction();
  } catch (err) {
    if (err instanceof ChangeRequestError) throw err;
    const message = err instanceof Error ? err.message : String(err);
    // The transaction rolled back, so public data is untouched; only flag the request.
    if (claimed) {
      await db
        .update(changeRequestsTable)
        .set({
          status: "error",
          errorAr: `تعذر تطبيق التغيير: ${message.slice(0, 300)}`,
          updatedAt: now,
        })
        .where(
          and(
            eq(changeRequestsTable.id, id),
            eq(changeRequestsTable.status, "pending"),
          ),
        );
    }
    throw new ChangeRequestError(
      422,
      `Proposed data does not match the record schema: ${message.slice(0, 200)}`,
    );
  }

  for (const taskId of supersededTaskIds) {
    await transition(taskId, "archived", {
      noteAr: `تم تجاوز الطلب بعد اعتماد طلب التغيير #${applied.id}.`,
    });
  }
  if (applied.taskId) {
    await transition(applied.taskId, "published", {
      noteAr: `وافق المشرف على طلب التغيير #${applied.id} وتم نشره.`,
      resultSummaryAr: `تم نشر التغيير على «${applied.entityNameAr}».`,
    });
  }
  await logAgent({
    agentKey: applied.agentKey ?? "manager_agent",
    kind: "published",
    taskId: applied.taskId,
    entityType: applied.entityType,
    entityId: applied.entityId,
    messageAr: `تم اعتماد ونشر «${applied.titleAr}».`,
    data: { changeRequestId: applied.id },
  });
  return applied;
}

export async function rejectChangeRequest(
  id: number,
  opts: { userId?: number | null; note?: string | null } = {},
): Promise<ChangeRequestRow> {
  const now = new Date();
  const { row, taskId, agentKey, entityType, entityId, titleAr } =
    await db.transaction(async (tx) => {
      // Reject must claim the same pending row atomically as approval. Without
      // the lock, an approval racing this read could publish the data and then
      // be relabeled as rejected by the stale reject response.
      const [cr] = await tx
        .select()
        .from(changeRequestsTable)
        .where(eq(changeRequestsTable.id, id))
        .limit(1)
        .for("update");
      if (!cr) throw new ChangeRequestError(404, "Change request not found");
      if (cr.status !== "pending")
        throw new ChangeRequestError(
          409,
          "This change request has already been reviewed",
        );
      const [row] = await tx
        .update(changeRequestsTable)
        .set({
          status: "rejected",
          reviewedAt: now,
          reviewedByUserId: opts.userId ?? null,
          reviewNote: opts.note ?? null,
          updatedAt: now,
        })
        .where(
          and(
            eq(changeRequestsTable.id, id),
            eq(changeRequestsTable.status, "pending"),
          ),
        )
        .returning();
      if (!row) {
        throw new ChangeRequestError(
          409,
          "This change request has already been reviewed",
        );
      }
      return {
        row,
        taskId: cr.taskId,
        agentKey: cr.agentKey,
        entityType: cr.entityType,
        entityId: cr.entityId,
        titleAr: cr.titleAr,
      };
    });
  if (taskId)
    await transition(taskId, "rejected", {
      noteAr: `رفض المشرف طلب التغيير #${id}${opts.note ? `: ${opts.note}` : "."}`,
    });
  await logAgent({
    agentKey: agentKey ?? "manager_agent",
    kind: "rejected",
    taskId,
    entityType,
    entityId,
    messageAr: `رفض المشرف «${titleAr}».`,
    data: { changeRequestId: id },
  });
  return row!;
}

export async function pendingChangeRequestsFor(
  entityType: EntityType,
  entityId: number,
): Promise<ChangeRequestRow[]> {
  return db
    .select()
    .from(changeRequestsTable)
    .where(
      and(
        eq(changeRequestsTable.entityType, entityType),
        eq(changeRequestsTable.entityId, entityId),
        inArray(changeRequestsTable.status, ["pending"]),
      ),
    );
}
