import { Router, type IRouter, type Request, type Response } from "express";
import { and, arrayContains, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, importJobsTable, importResultLinksTable, importRowsTable } from "@workspace/db";
import { requireAdmin, currentUser } from "../lib/auth";
import { HttpError } from "../lib/http";
import { audit } from "../lib/audit";
import {
  analyzeImport,
  executeImport,
  IMPORT_TYPES,
  MAX_IMPORT_BYTES,
  serializeJob,
  validateImportFile,
  reclassifyImportRows,
} from "../lib/smartImporter";
import { ObjectNotFoundError, ObjectStorageService } from "../lib/objectStorage";
import { RequestImportImageUploadUrlBody } from "@workspace/api-zod";

const storage = new ObjectStorageService();
const STAGED_IMAGE_PATH = /^\/objects\/imports\/staged\/[A-Za-z0-9-]+\.(jpg|jpeg|png|webp)$/;
const uploadBody = z.object({
  name: z.string().min(1).max(255),
  size: z.number().int().positive().max(MAX_IMPORT_BYTES),
  contentType: z.string(),
}).strict();
const createBody = uploadBody.extend({
  objectPath: z.string().regex(/^\/objects\/uploads\/imports\/[A-Za-z0-9_-]+\.(pdf|xlsx|xls|csv|docx|doc|jpg|png|webp|zip)$/),
  entityType: z.enum(["card", "offer", "company", "platform", "product"]),
  instructions: z.string().max(2000).default(""),
}).strict();
const patchBody = z.object({
  rows: z.array(z.object({
    id: z.number().int().positive(),
    included: z.boolean().optional(),
    targetEntityId: z.number().int().positive().nullable().optional(),
    overriddenEntityId: z.number().int().positive().nullable().optional(),
    overrideFields: z.record(z.string(), z.unknown()).optional(),
    stagedImagePath: z.string().regex(STAGED_IMAGE_PATH).nullable().optional(),
  }).strict()).max(1000),
}).strict();

const isStaged = (url: string) => url.startsWith("/objects/imports/staged/");
/** Same ceiling the image-upload-url contract declares for replacement images. */
const MAX_IMPORT_IMAGE_BYTES = 5 * 1024 * 1024;

function idOf(req: Request): number {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(400, "معرف المهمة غير صحيح");
  return id;
}
async function loadJob(id: number) {
  const [job] = await db.select().from(importJobsTable).where(eq(importJobsTable.id, id));
  if (!job) throw new HttpError(404, "مهمة الاستيراد غير موجودة");
  return job;
}
async function preview(id: number) {
  const job = await loadJob(id);
  const rows = await db.select().from(importRowsTable).where(eq(importRowsTable.jobId, id));
  return serializeJob(job, rows);
}

const router: IRouter = Router();
router.use("/admin/imports", requireAdmin);

router.post("/admin/imports/upload-url", async (req: Request, res: Response) => {
  const body = uploadBody.safeParse(req.body);
  if (!body.success) throw new HttpError(400, "بيانات الملف غير صحيحة");
  let type: { extension: string; mime: string };
  try {
    type = validateImportFile(body.data.name, body.data.size, body.data.contentType);
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : "بيانات الملف غير صحيحة");
  }
  const signed = await storage.getImportUploadURL(type.extension);
  res.json({
    ...signed,
    metadata: body.data,
  });
});

router.post("/admin/imports", async (req: Request, res: Response) => {
  const parsed = createBody.safeParse(req.body);
  if (!parsed.success) throw new HttpError(400, "بيانات الملف أو مساره غير صحيحة");
  try {
    validateImportFile(parsed.data.name, parsed.data.size, parsed.data.contentType);
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : "بيانات الملف غير صحيحة");
  }
  const user = currentUser(req);
  const [existing] = await db.select().from(importJobsTable).where(and(
    eq(importJobsTable.createdBy, user.id),
    eq(importJobsTable.objectPath, parsed.data.objectPath),
  )).limit(1);
  if (existing) {
    res.status(201).json(serializeJob(existing));
    return;
  }
  const [created] = await db.insert(importJobsTable).values({
    createdBy: user.id,
    fileName: parsed.data.name,
    fileSize: parsed.data.size,
    contentType: parsed.data.contentType,
    objectPath: parsed.data.objectPath,
    entityType: parsed.data.entityType,
    instructions: parsed.data.instructions,
    status: "upload",
  }).returning();
  if (!created) throw new HttpError(500, "تعذر إنشاء مهمة الاستيراد");
  res.status(201).json(serializeJob(created));
});

router.get("/admin/imports", async (req: Request, res: Response) => {
  const jobs = await db.select().from(importJobsTable).orderBy(desc(importJobsTable.createdAt)).limit(100);
  res.json(jobs.map((job) => serializeJob(job)));
});

router.get("/admin/imports/:id", async (req: Request, res: Response) => {
  res.json(await preview(idOf(req)));
});

router.patch("/admin/imports/:id", async (req: Request, res: Response) => {
  const body = patchBody.safeParse(req.body);
  if (!body.success) throw new HttpError(400, "تعديلات المعاينة غير صحيحة");
  const id = idOf(req);
  const job = await loadJob(id);
  if (job.status !== "preview" && job.status !== "ready") throw new HttpError(409, "يمكن تعديل الصفوف في المعاينة فقط");
  const currentRows = await db.select({
    id: importRowsTable.id,
    imageUrls: importRowsTable.imageUrls,
    rawRow: importRowsTable.rawRow,
  }).from(importRowsTable).where(eq(importRowsTable.jobId, id));
  const rowById = new Map(currentRows.map((row) => [row.id, row]));
  const ownStaged = new Set(currentRows.flatMap((row) => row.imageUrls.filter(isStaged)));

  // Validate every change before touching a row so a bad entry late in the
  // list cannot leave the preview half-updated.
  const updates: Array<{ rowId: number; set: Record<string, unknown>; releasedImages: string[] }> = [];
  for (const change of body.data.rows) {
    const current = rowById.get(change.id);
    if (!current) continue;
    const set: Record<string, unknown> = { updatedAt: new Date() };
    const releasedImages: string[] = [];
    if (change.included !== undefined) set.included = change.included;
    if (change.overriddenEntityId !== undefined) {
      // null clears a manual choice and returns the row to its automatic match.
      set.overriddenEntityId = change.overriddenEntityId;
    } else if (change.targetEntityId !== undefined) {
      set.overriddenEntityId = change.targetEntityId;
    }
    if (change.overrideFields !== undefined) set.overrideFields = change.overrideFields;
    if (change.stagedImagePath !== undefined) {
      if (change.stagedImagePath !== null && !ownStaged.has(change.stagedImagePath)) {
        await assertFreshStagedImage(change.stagedImagePath);
      }
      for (const url of current.imageUrls.filter(isStaged)) {
        if (url !== change.stagedImagePath) releasedImages.push(url);
      }
      if (change.stagedImagePath === null) {
        set.imageUrls = current.imageUrls.filter((url) => !isStaged(url));
        // An image-only row has nothing left to import once its image is discarded.
        if (current.rawRow.fileName && change.included === undefined) set.included = false;
      } else {
        set.imageUrls = [change.stagedImagePath, ...current.imageUrls.filter((url) => !isStaged(url))];
      }
    }
    updates.push({ rowId: change.id, set, releasedImages });
  }

  await db.transaction(async (tx) => {
    for (const update of updates) {
      await tx.update(importRowsTable).set(update.set)
        .where(and(eq(importRowsTable.id, update.rowId), eq(importRowsTable.jobId, id)));
    }
  });
  await reclassifyImportRows(id);

  // A released image is deleted only once no row of any job still points at
  // it; the check runs against committed data so concurrent edits are seen.
  const released = new Set(updates.flatMap((update) => update.releasedImages));
  for (const url of released) {
    const [reference] = await db.select({ id: importRowsTable.id }).from(importRowsTable)
      .where(arrayContains(importRowsTable.imageUrls, [url])).limit(1);
    if (reference) continue;
    await storage.deletePrivateObject(url).catch((error: unknown) => {
      req.log.warn({ err: error, url }, "failed to delete discarded staged import image");
    });
  }
  res.json(await preview(id));
});

/**
 * A staged path that no row of this job references must be a fresh upload
 * from the image-upload-url flow: it may not belong to another job's preview,
 * and it must be a real image within the declared upload limit.
 */
async function assertFreshStagedImage(objectPath: string) {
  const [elsewhere] = await db.select({ id: importRowsTable.id }).from(importRowsTable)
    .where(arrayContains(importRowsTable.imageUrls, [objectPath])).limit(1);
  if (elsewhere) throw new HttpError(400, "هذه الصورة تخص مهمة استيراد أخرى؛ ارفع الصورة من جهازك بدلًا من ذلك");
  try {
    const file = await storage.getObjectEntityFile(objectPath);
    const [metadata] = await file.getMetadata();
    if (!String(metadata.contentType ?? "").startsWith("image/")) throw new HttpError(400, "الملف المرفوع ليس صورة");
    if (Number(metadata.size ?? 0) > MAX_IMPORT_IMAGE_BYTES) {
      throw new HttpError(400, "الصورة البديلة أكبر من 5 ميغابايت");
    }
  } catch (error) {
    if (error instanceof ObjectNotFoundError) throw new HttpError(400, "الصورة البديلة غير موجودة؛ أعد رفعها");
    throw error;
  }
}

router.post("/admin/imports/:id/image-upload-url", async (req: Request, res: Response) => {
  const body = RequestImportImageUploadUrlBody.safeParse(req.body);
  if (!body.success) throw new HttpError(400, "الصور يجب أن تكون JPEG أو PNG أو WebP وبحجم لا يتجاوز 5 ميغابايت");
  const job = await loadJob(idOf(req));
  if (job.status !== "preview" && job.status !== "ready") throw new HttpError(409, "يمكن استبدال الصور في المعاينة فقط");
  const extension = body.data.contentType === "image/jpeg" ? "jpg" : body.data.contentType === "image/png" ? "png" : "webp";
  const signed = await storage.getStagedImportImageUploadURL(extension);
  res.json({ ...signed, previewUrl: `/api/storage${signed.objectPath}` });
});

async function analyzeRequest(req: Request, res: Response) {
  const job = await loadJob(idOf(req));
  if (job.status === "completed") {
    res.json(await preview(job.id));
    return;
  }
  const result = await analyzeImport(job);
  res.json(await preview(result.id));
}
router.post("/admin/imports/:id/analyze", analyzeRequest);
router.post("/admin/imports/:id/retry", analyzeRequest);

router.post("/admin/imports/:id/execute", async (req: Request, res: Response) => {
  const result = await executeImport(idOf(req), currentUser(req).id);
  const links = await db.select().from(importResultLinksTable).where(eq(importResultLinksTable.jobId, result.id));
  const failedRows = await db.select({ id: importRowsTable.id }).from(importRowsTable)
    .where(and(eq(importRowsTable.jobId, result.id), eq(importRowsTable.included, true), eq(importRowsTable.operation, "unresolved")));
  await audit(req, {
    action: "import.execute",
    messageAr: `نفذ المشرف مهمة الاستيراد رقم ${result.id}.`,
    data: { links: links.length, status: result.status },
  });
  res.json({
    ...serializeJob(result),
    jobId: result.id,
    created: result.createCount,
    updated: result.updateCount,
    noChange: result.noChangeCount,
    failed: failedRows.length,
    unresolved: result.unresolvedCount,
    results: links,
    links,
  });
});

router.get("/admin/imports/:id/result", async (req: Request, res: Response) => {
  const id = idOf(req);
  const job = await loadJob(id);
  if (job.status !== "completed") throw new HttpError(409, "لم تنفذ المهمة بعد");
  const links = await db.select().from(importResultLinksTable).where(eq(importResultLinksTable.jobId, id));
  res.json({ ...serializeJob(job), links });
});

export default router;