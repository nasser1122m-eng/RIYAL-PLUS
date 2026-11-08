import { useMemo, useState } from "react";
import { AdminPage } from "@/components/admin/shell";
import { PageHeader, ActionButton, ErrorBlock } from "@/components/admin/kit";
import { StatusChip } from "@/components/rp/primitives";
import { useToast } from "@/hooks/use-toast";
import {
  useRequestImportUploadUrl,
  useCreateImportJob,
  useAnalyzeImportJob,
  useExecuteImportJob,
  useEditImportPreview,
  useListImportJobs,
  useRetryImportAnalysis,
  useRequestImportImageUploadUrl,
  useListBanks,
  useListCards,
  useListCompanies,
  useListAdminPlatforms,
  getListBanksQueryKey,
  getListCardsQueryKey,
  getListCompaniesQueryKey,
  getListAdminPlatformsQueryKey,
} from "@workspace/api-client-react";
import type {
  ImportPreview,
  ImportResult,
  ImportRow,
  ImportUploadRequestContentType,
  ImportImageUploadRequestContentType,
  ImportPreviewPatchRowsItem,
  CreateImportJobRequestEntityType,
} from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ImportRowEditor,
  type RelationOptions,
  type StagedImageOption,
} from "@/components/admin/import-row-editor";

type Step = "upload" | "processing" | "preview" | "executing" | "result";

const STAGED_PREFIX = "/objects/imports/staged/";

/**
 * Values the reviewer should see for a row: the importer's proposal with any
 * edits already saved on top. Saved edits live in `overrideFields`, which the
 * server keeps separate from the proposal so the original reading survives.
 */
function effectiveRowFields(row: ImportRow): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...row.proposedFields };
  for (const [key, value] of Object.entries(row.overrideFields ?? {})) {
    if (value === null) delete merged[key]; // a cleared value is not imported
    else merged[key] = value;
  }
  return merged;
}
const ENTITY_OPTIONS: Array<{ value: CreateImportJobRequestEntityType; label: string }> = [
  { value: "card", label: "بطاقات ائتمانية" },
  { value: "offer", label: "عروض" },
  { value: "company", label: "شركات / تجار" },
  { value: "platform", label: "منصات استثمار" },
  { value: "product", label: "منتجات استثمارية" },
];

const errorText = (err: unknown, fallback: string) => {
  const e = err as { response?: { data?: { message?: string } }; message?: string } | undefined;
  return e?.response?.data?.message || e?.message || fallback;
};

export default function AdminSmartImport() {
  const { toast } = useToast();

  const [step, setStep] = useState<Step>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [entityType, setEntityType] = useState<CreateImportJobRequestEntityType>("card");
  const [instructions, setInstructions] = useState<string>("");
  const [apiError, setApiError] = useState<string>();

  const [previewData, setPreviewData] = useState<ImportPreview | null>(null);
  const [resultData, setResultData] = useState<ImportResult | null>(null);

  // Local review state. `fieldsByRow` is the source of truth for the values the
  // reviewer sees; the JSON editor is a mirror for advanced edits.
  const [rowEdits, setRowEdits] = useState<Record<number, ImportPreviewPatchRowsItem>>({});
  const [fieldsByRow, setFieldsByRow] = useState<Record<number, Record<string, unknown>>>({});
  const [dirtyFields, setDirtyFields] = useState<Record<number, boolean>>({});
  const [jsonText, setJsonText] = useState<Record<number, string>>({});
  const [jsonErrors, setJsonErrors] = useState<Record<number, string>>({});
  const [imageBusyRow, setImageBusyRow] = useState<number | null>(null);

  const requestUpload = useRequestImportUploadUrl();
  const createJob = useCreateImportJob();
  const analyzeJob = useAnalyzeImportJob();
  const executeJob = useExecuteImportJob();
  const editPreview = useEditImportPreview();
  const jobsQuery = useListImportJobs();
  const retryAnalysis = useRetryImportAnalysis();
  const requestImageUpload = useRequestImportImageUploadUrl();
  const inPreview = step === "preview";
  const banksQuery = useListBanks({ query: { enabled: inPreview, queryKey: getListBanksQueryKey() } });
  const companiesQuery = useListCompanies(undefined, { query: { enabled: inPreview, queryKey: getListCompaniesQueryKey() } });
  // The public platform list only returns trust-gated platforms; the importer
  // must be able to attach products to any live platform, so it reads the admin list.
  const platformsQuery = useListAdminPlatforms({ limit: 200 }, { query: { enabled: inPreview, queryKey: getListAdminPlatformsQueryKey({ limit: 200 }) } });
  const cardsQuery = useListCards({ limit: 200 }, { query: { enabled: inPreview, queryKey: getListCardsQueryKey({ limit: 200 }) } });
  const relations = useMemo<RelationOptions>(() => ({
    bank: (banksQuery.data ?? []).map((bank) => ({ value: bank.id, label: bank.nameAr })),
    company: (companiesQuery.data ?? []).map((company) => ({ value: company.id, label: company.nameAr })),
    platform: (platformsQuery.data?.items ?? []).map((platform) => ({ value: platform.id, label: platform.nameAr })),
    card: (cardsQuery.data ?? []).map((card) => ({ value: card.id, label: card.nameAr })),
  }), [banksQuery.data, companiesQuery.data, platformsQuery.data, cardsQuery.data]);

  const loadPreview = (preview: ImportPreview) => {
    setPreviewData(preview);
    setResultData(null);
    setRowEdits(Object.fromEntries(preview.rows.map((row) => [row.id, { id: row.id, included: row.included }])));
    const fields = Object.fromEntries(preview.rows.map((row) => [row.id, effectiveRowFields(row)]));
    setFieldsByRow(fields);
    setJsonText(Object.fromEntries(preview.rows.map((row) => [row.id, JSON.stringify(fields[row.id], null, 2)])));
    setDirtyFields({});
    setJsonErrors({});
  };
  const scoreSummary =
    resultData?.result && typeof resultData.result === "object"
      ? (resultData.result as {
          scoreSummary?: Array<{
            key: string;
            nameAr: string;
            top: Array<{ id: number; nameAr: string; score: number }>;
          }>;
        }).scoreSummary
      : undefined;

  const restoreJob = async (id: number) => {
    try {
      const preview = await retryAnalysis.mutateAsync({ id });
      loadPreview(preview);
      setStep("preview");
    } catch (err: unknown) {
      setApiError(errorText(err, "تعذر استعادة مهمة الاستيراد"));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFile(e.target.files[0]);
    }
  };

  const handleStartImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;

    setApiError(undefined);
    setStep("processing");

    try {
      const uploadMeta = await requestUpload.mutateAsync({
        data: {
          name: file.name,
          size: file.size,
          contentType: file.type as ImportUploadRequestContentType,
        },
      });

      const putRes = await fetch(uploadMeta.uploadURL, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type },
      });
      if (!putRes.ok) throw new Error("تعذر رفع الملف إلى التخزين السحابي");

      const job = await createJob.mutateAsync({
        data: {
          name: file.name,
          size: file.size,
          contentType: file.type,
          objectPath: uploadMeta.objectPath,
          entityType,
          instructions,
        },
      });

      const preview = await analyzeJob.mutateAsync({ id: job.id });
      loadPreview(preview);
      setStep("preview");
    } catch (err: unknown) {
      setApiError(errorText(err, "حدث خطأ أثناء رفع وتحليل الملف"));
      setStep("upload");
    }
  };

  const handleRowEdit = (rowId: number, field: keyof ImportPreviewPatchRowsItem, value: unknown) => {
    setRowEdits((prev) => ({
      ...prev,
      [rowId]: { ...prev[rowId], id: rowId, [field]: value },
    }));
  };

  const setRowFields = (rowId: number, next: Record<string, unknown>) => {
    setFieldsByRow((prev) => ({ ...prev, [rowId]: next }));
    setDirtyFields((prev) => ({ ...prev, [rowId]: true }));
  };

  const handleFieldChange = (rowId: number, key: string, value: unknown) => {
    const next = { ...(fieldsByRow[rowId] ?? {}) };
    if (value === undefined || value === "") delete next[key];
    else next[key] = value;
    setRowFields(rowId, next);
    setJsonText((prev) => ({ ...prev, [rowId]: JSON.stringify(next, null, 2) }));
    setJsonErrors((prev) => {
      const copy = { ...prev };
      delete copy[rowId];
      return copy;
    });
  };

  const handleJsonChange = (rowId: number, value: string) => {
    setJsonText((prev) => ({ ...prev, [rowId]: value }));
    try {
      const parsed = JSON.parse(value) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("expected object");
      setRowFields(rowId, parsed as Record<string, unknown>);
      setJsonErrors((prev) => {
        const copy = { ...prev };
        delete copy[rowId];
        return copy;
      });
    } catch {
      setJsonErrors((prev) => ({ ...prev, [rowId]: "صيغة JSON غير مكتملة أو غير صحيحة" }));
    }
  };

  const pendingPatchRows = (): ImportPreviewPatchRowsItem[] => {
    if (!previewData) return [];
    return previewData.rows.flatMap((orig) => {
      const edit = rowEdits[orig.id] ?? { id: orig.id };
      const patch: ImportPreviewPatchRowsItem = { id: orig.id };
      if (edit.included !== undefined && edit.included !== orig.included) patch.included = edit.included;
      if (edit.overriddenEntityId !== undefined && edit.overriddenEntityId !== (orig.overriddenEntityId ?? null)) {
        patch.overriddenEntityId = edit.overriddenEntityId;
      }
      if (dirtyFields[orig.id]) patch.overrideFields = overridePatchFor(orig, fieldsByRow[orig.id] ?? {});
      return Object.keys(patch).length > 1 ? [patch] : [];
    });
  };

  /**
   * The server layers overrideFields on top of the importer's proposal, so a
   * key the reviewer removed has to be sent as an explicit null; leaving it
   * out would let the proposed value come back after the save.
   */
  const overridePatchFor = (orig: ImportRow, edited: Record<string, unknown>): Record<string, unknown> => {
    const override: Record<string, unknown> = { ...edited };
    for (const key of Object.keys(orig.proposedFields)) {
      if (!(key in override) && orig.proposedFields[key] !== null && orig.proposedFields[key] !== undefined) {
        override[key] = null;
      }
    }
    return override;
  };

  const savePendingEdits = async (): Promise<ImportPreview | null> => {
    if (!previewData) return null;
    const rows = pendingPatchRows();
    if (rows.length === 0) return previewData;
    const updated = await editPreview.mutateAsync({ id: previewData.id, data: { rows } });
    loadPreview(updated);
    return updated;
  };

  const handleRecheck = async () => {
    if (!previewData || Object.keys(jsonErrors).length > 0) return;
    setApiError(undefined);
    try {
      await savePendingEdits();
      toast({ title: "تم حفظ التعديلات وإعادة فحص الصفوف" });
    } catch (err: unknown) {
      setApiError(errorText(err, "تعذر حفظ التعديلات"));
    }
  };

  /**
   * Image changes are applied immediately so the reviewer sees the server's
   * verdict (target match, operation) instead of a local guess. Unsaved field
   * edits are flushed first so nothing typed so far is lost.
   */
  const patchRowImage = async (rowId: number, stagedImagePath: string | null) => {
    if (!previewData) return;
    setImageBusyRow(rowId);
    setApiError(undefined);
    try {
      const rows = pendingPatchRows();
      const own = rows.find((row) => row.id === rowId);
      if (own) own.stagedImagePath = stagedImagePath;
      else rows.push({ id: rowId, stagedImagePath });
      // Borrowing an image from an "image only" row leaves that row with
      // nothing else to import, so it is excluded rather than imported twice.
      const source = stagedImagePath
        ? previewData.rows.find((row) => row.id !== rowId && row.rawRow.fileName && row.imageUrls.includes(stagedImagePath))
        : undefined;
      if (source) {
        const existing = rows.find((row) => row.id === source.id);
        if (existing) existing.included = false;
        else rows.push({ id: source.id, included: false });
      }
      const updated = await editPreview.mutateAsync({ id: previewData.id, data: { rows } });
      loadPreview(updated);
    } catch (err: unknown) {
      setApiError(errorText(err, "تعذر تحديث الصورة"));
    } finally {
      setImageBusyRow(null);
    }
  };

  const handleReplaceImage = async (rowId: number, imageFile: File) => {
    if (!previewData) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(imageFile.type) || imageFile.size > 5 * 1024 * 1024) {
      setApiError("الصورة يجب أن تكون JPEG أو PNG أو WebP وبحجم لا يتجاوز 5 ميغابايت");
      return;
    }
    setImageBusyRow(rowId);
    setApiError(undefined);
    try {
      const signed = await requestImageUpload.mutateAsync({
        id: previewData.id,
        data: {
          name: imageFile.name,
          size: imageFile.size,
          contentType: imageFile.type as ImportImageUploadRequestContentType,
        },
      });
      const putRes = await fetch(signed.uploadURL, {
        method: "PUT",
        body: imageFile,
        headers: { "Content-Type": imageFile.type },
      });
      if (!putRes.ok) throw new Error("تعذر رفع الصورة إلى التخزين");
      await patchRowImage(rowId, signed.objectPath);
    } catch (err: unknown) {
      setApiError(errorText(err, "تعذر استبدال الصورة"));
      setImageBusyRow(null);
    }
  };

  const otherImagesFor = (rowId: number): StagedImageOption[] => {
    if (!previewData) return [];
    // A borrowed image is referenced by two rows; offer each distinct image
    // once, named after the row the file was extracted for, and note where
    // else it is already in use.
    const holders = new Map<string, ImportRow[]>();
    for (const row of previewData.rows) {
      if (row.id === rowId) continue;
      for (const url of row.imageUrls) {
        if (!url.startsWith(STAGED_PREFIX)) continue;
        holders.set(url, [...(holders.get(url) ?? []), row]);
      }
    }
    const rowLabel = (row: ImportRow) =>
      `الصف ${row.rowNumber}: ${String(row.rawRow.fileName ?? row.proposedFields.nameAr ?? row.proposedFields.titleAr ?? "")}`.trim();
    return [...holders.entries()].map(([path, rows]) => {
      const source = rows.find((row) => row.rawRow.fileName) ?? rows[0];
      const users = rows.filter((row) => row.id !== source.id).map((row) => row.rowNumber);
      return {
        path,
        label: users.length ? `${rowLabel(source)} (مستخدمة أيضًا في الصف ${users.join("، ")})` : rowLabel(source),
      };
    });
  };

  const handleExecute = async () => {
    if (!previewData || Object.keys(jsonErrors).length > 0) return;
    setStep("executing");
    setApiError(undefined);

    try {
      const saved = await savePendingEdits();
      const result = await executeJob.mutateAsync({ id: (saved ?? previewData).id });
      setResultData(result);
      setStep("result");
    } catch (err: unknown) {
      setApiError(errorText(err, "حدث خطأ أثناء تنفيذ العمليات"));
      setStep("preview");
    }
  };

  const noPendingEdits = pendingPatchRows().length === 0;

  return (
    <AdminPage path="/admin/smart-import" title="المستورد الذكي">
      <PageHeader
        title="المستورد المالي الذكي"
        description="ارفع ملفات (PDF، Excel، CSV، صور، ZIP) لتحويلها إلى بطاقات أو عروض أو شركات أو منصات أو منتجات استثمارية. لا يُحفظ شيء قبل مراجعتك وتنفيذك للعمليات."
      />

      {apiError && (
        <div className="mb-6">
          <ErrorBlock message={apiError} />
        </div>
      )}

      {step === "upload" && (
        <div className="space-y-6 mt-6">
          {jobsQuery.data && jobsQuery.data.length > 0 && (
            <div className="max-w-2xl rounded-[8px] border border-[var(--rp-line)] bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-[15px] font-bold">المهام السابقة والاستئناف</h3>
              <div className="space-y-2">
                {jobsQuery.data.slice(0, 8).map((job) => (
                  <div key={job.id} className="flex items-center justify-between gap-3 rounded border border-[var(--rp-line)] p-3 text-[13px]">
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{job.fileName}</div>
                      <div className="text-[var(--rp-ink-500)]">{job.stage ?? job.status} · {job.progress ?? 0}%</div>
                    </div>
                    {(job.status === "failed" || job.status === "analyzing" || job.status === "preview" || job.status === "ready") && (
                      <ActionButton variant="secondary" onClick={() => restoreJob(job.id)} pending={retryAnalysis.isPending}>
                        استئناف
                      </ActionButton>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="max-w-2xl rounded-[8px] border border-[var(--rp-line)] bg-white p-6 shadow-sm">
          <form onSubmit={handleStartImport} className="space-y-6">
            <div className="space-y-2 text-[13px] font-semibold text-[var(--rp-ink-700)]">
              <label>نوع السجلات المستهدفة</label>
              <select
                className="w-full h-11 rounded-[4px] border border-[var(--rp-line-strong)] bg-white px-3 text-[14px] outline-none focus:ring-2 focus:ring-[var(--rp-green-500)]"
                value={entityType}
                onChange={(e) => setEntityType(e.target.value as CreateImportJobRequestEntityType)}
              >
                {ENTITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2 text-[13px] font-semibold text-[var(--rp-ink-700)]">
              <label>تعليمات إضافية للذكاء الاصطناعي (اختياري)</label>
              <Textarea 
                placeholder="مثال: استخرج العروض المتعلقة باليوم الوطني فقط..." 
                className="min-h-[80px] rounded-[4px] border-[var(--rp-line-strong)] p-3 focus-visible:ring-[var(--rp-green-500)]"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
            </div>

            <div className="space-y-2 text-[13px] font-semibold text-[var(--rp-ink-700)]">
              <label>اختر الملف</label>
              <Input 
                type="file" 
                accept=".pdf,.xlsx,.xls,.csv,.doc,.docx,.jpg,.png,.webp,.zip"
                onChange={handleFileChange}
                required
                className="h-11 rounded-[4px] border-[var(--rp-line-strong)] focus-visible:ring-[var(--rp-green-500)] p-2 text-[14px] file:h-full file:border-0 file:bg-transparent file:text-sm file:font-semibold"
              />
            </div>

            <div className="pt-2">
              <ActionButton 
                variant="primary" 
                type="submit" 
                disabled={!file}
                className="w-full h-11 text-[15px] font-semibold"
              >
                رفع وتحليل الملف
              </ActionButton>
            </div>
          </form>
          </div>
        </div>
      )}

      {(step === "processing" || step === "executing") && (
        <div className="py-24 text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-[var(--rp-line)] border-t-[var(--rp-green-600)] mb-4" />
          <p className="text-[18px] font-semibold">
            {step === "processing" ? "جارِ رفع الملف وتحليله... قد تستغرق هذه العملية بضع دقائق." : "جارِ تنفيذ العمليات وحفظها في قاعدة البيانات..."}
          </p>
        </div>
      )}

      {step === "preview" && previewData && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] bg-white p-4 border border-[var(--rp-line)] shadow-sm">
            <div className="flex gap-6 text-[14px]">
              <div><span className="text-[var(--rp-ink-500)] ml-2">إنشاء:</span><strong className="text-[var(--rp-green-700)] tabular-nums">{previewData.counts.create}</strong></div>
              <div><span className="text-[var(--rp-ink-500)] ml-2">تحديث:</span><strong className="text-[var(--rp-amber-700)] tabular-nums">{previewData.counts.update}</strong></div>
              <div><span className="text-[var(--rp-ink-500)] ml-2">بلا تغيير:</span><strong className="tabular-nums">{previewData.counts.noChange}</strong></div>
              <div><span className="text-[var(--rp-ink-500)] ml-2">غير محلول:</span><strong className="text-[var(--rp-red-600)] tabular-nums">{previewData.counts.unresolved}</strong></div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton
                variant="secondary"
                onClick={handleRecheck}
                pending={editPreview.isPending}
                disabled={Object.keys(jsonErrors).length > 0 || noPendingEdits}
              >
                حفظ التعديلات وإعادة الفحص
              </ActionButton>
              <ActionButton
                variant="primary"
                onClick={handleExecute}
                pending={editPreview.isPending}
                disabled={Object.keys(jsonErrors).length > 0}
              >
                تنفيذ العمليات المحددة
              </ActionButton>
            </div>
          </div>

          <div className="space-y-4">
            {previewData.rows.map((row) => {
              const editState = rowEdits[row.id] ?? { id: row.id, included: row.included };
              const entityLabel = ENTITY_OPTIONS.find((option) => option.value === row.entityType)?.label ?? "سجل";
              const targetOptions = row.entityType && row.entityType in relations
                ? relations[row.entityType as keyof RelationOptions]
                : null;
              const targetValue = editState.overriddenEntityId !== undefined
                ? editState.overriddenEntityId
                : row.overriddenEntityId ?? row.targetEntityId ?? null;
              return (
                <article
                  key={row.id}
                  className={`rounded-[8px] border bg-white p-4 shadow-sm ${row.operation === "unresolved" ? "border-[var(--rp-red-600)]/40" : "border-[var(--rp-line)]"}`}
                >
                  <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-[13px] font-semibold">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-[var(--rp-line-strong)] text-[var(--rp-green-600)] focus:ring-[var(--rp-green-500)]"
                          checked={editState.included ?? row.included}
                          onChange={(e) => handleRowEdit(row.id, "included", e.target.checked)}
                        />
                        تضمين
                      </label>
                      <span className="text-[13px] text-[var(--rp-ink-500)]">الصف {row.rowNumber} · {entityLabel}</span>
                      <OperationChip op={row.operation} />
                    </div>
                    {(row.operation === "update" || row.operation === "unresolved" || targetValue) && (
                      <label className="flex items-center gap-2 text-[12px] font-semibold text-[var(--rp-ink-700)]">
                        السجل المستهدف
                        {targetOptions ? (
                          <select
                            className="h-9 min-w-[200px] rounded-[4px] border border-[var(--rp-line-strong)] bg-white px-2 text-[13px]"
                            value={targetValue ?? ""}
                            onChange={(e) => handleRowEdit(row.id, "overriddenEntityId", e.target.value ? Number(e.target.value) : null)}
                          >
                            <option value="">{row.targetEntityId ? "— المطابقة التلقائية —" : "— سجل جديد —"}</option>
                            {targetValue && !targetOptions.some((option) => option.value === targetValue) && (
                              <option value={targetValue}>#{targetValue}</option>
                            )}
                            {targetOptions.map((option) => (
                              <option key={option.value} value={option.value}>{option.label} (#{option.value})</option>
                            ))}
                          </select>
                        ) : (
                          <Input
                            type="number"
                            placeholder="ID"
                            className="h-9 w-28 px-2 text-center text-[13px] tabular-nums"
                            value={targetValue ?? ""}
                            onChange={(e) => handleRowEdit(row.id, "overriddenEntityId", e.target.value ? Number(e.target.value) : null)}
                          />
                        )}
                      </label>
                    )}
                  </header>
                  {row.errorMessage && (
                    <div className="mb-4 rounded-[6px] border border-[var(--rp-red-600)]/30 bg-[#FDECEA] px-3 py-2 text-[13px] leading-relaxed text-[var(--rp-red-600)]">
                      {row.errorMessage}
                    </div>
                  )}
                  <ImportRowEditor
                    row={row}
                    fields={fieldsByRow[row.id] ?? effectiveRowFields(row)}
                    onFieldChange={(key, value) => handleFieldChange(row.id, key, value)}
                    jsonText={jsonText[row.id] ?? ""}
                    jsonError={jsonErrors[row.id]}
                    onJsonChange={(text) => handleJsonChange(row.id, text)}
                    relations={relations}
                    otherImages={otherImagesFor(row.id)}
                    imageBusy={imageBusyRow === row.id}
                    onDiscardImage={() => patchRowImage(row.id, null)}
                    onReplaceImage={(imageFile) => handleReplaceImage(row.id, imageFile)}
                    onPickImage={(path) => patchRowImage(row.id, path)}
                  />
                </article>
              );
            })}
          </div>
        </div>
      )}

      {step === "result" && resultData && (
        <div className="space-y-6">
          <div className="rounded-[8px] border border-[var(--rp-green-500)] bg-[var(--rp-green-50)] p-8 text-center shadow-sm">
            <h3 className="text-[22px] font-bold text-[var(--rp-green-700)] mb-3">تم تنفيذ العمليات بنجاح</h3>
            <div className="flex justify-center gap-8 text-[15px] mt-6 bg-white p-4 rounded-[8px] border border-[var(--rp-line)] inline-flex">
              <div><span className="text-[var(--rp-ink-500)] ml-2">سجلات أضيفت:</span><strong className="text-[var(--rp-green-700)] tabular-nums text-lg">{resultData.counts.create}</strong></div>
              <div><span className="text-[var(--rp-ink-500)] ml-2">سجلات حُدثت:</span><strong className="text-[var(--rp-amber-700)] tabular-nums text-lg">{resultData.counts.update}</strong></div>
              <div><span className="text-[var(--rp-ink-500)] ml-2">تم تجاهلها:</span><strong className="tabular-nums text-lg">{resultData.counts.noChange + resultData.counts.unresolved}</strong></div>
            </div>
            {scoreSummary?.length ? (
              <div className="mx-auto mt-6 max-w-3xl rounded-[8px] border border-[var(--rp-line)] bg-white p-5 text-start">
                <h4 className="mb-2 text-[15px] font-bold">تم تحديث تقييم البطاقات</h4>
                <p className="mb-4 text-[13px] text-[var(--rp-ink-500)]">
                  أُعيد حساب قوائم الترتيب من بيانات الكتالوج بعد الاستيراد، وستستخدم البطاقة الجديدة في التوصيات والمقارنات.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {scoreSummary.map((rule) => (
                    <div key={rule.key} className="rounded border border-[var(--rp-line)] p-3">
                      <div className="mb-2 text-[13px] font-semibold">{rule.nameAr}</div>
                      <div className="space-y-1 text-[12px] text-[var(--rp-ink-700)]">
                        {rule.top.slice(0, 3).map((item, index) => (
                          <div key={item.id} className="flex items-center justify-between gap-3">
                            <span>{index + 1}. {item.nameAr}</span>
                            <strong className="tabular-nums">{item.score}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            
            <div className="mt-8 flex justify-center">
              <ActionButton variant="primary" onClick={() => {
                setStep("upload");
                setFile(null);
                setPreviewData(null);
                setResultData(null);
                setEntityType("card");
                setInstructions("");
              }}>
                استيراد ملف جديد
              </ActionButton>
            </div>
            {resultData.links?.some((link) => link.kind === "entity") && (
              <div className="mt-8 rounded-[8px] border border-[var(--rp-line)] bg-white p-4 text-start">
                <h4 className="mb-3 text-[14px] font-semibold">روابط السجلات الناتجة</h4>
                <div className="flex flex-wrap gap-3">
                  {resultData.links.filter((link) => link.kind === "entity" && link.url).map((link, index) => (
                    <a
                      key={`${link.url}-${index}`}
                      href={link.url ?? "#"}
                      className="text-[13px] font-semibold text-[var(--rp-green-700)] underline"
                    >
                      تعديل {link.entityType ?? "السجل"} #{link.entityId}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AdminPage>
  );
}

function OperationChip({ op }: { op: string }) {
  if (op === "create") return <StatusChip tone="green">إنشاء جديد</StatusChip>;
  if (op === "update") return <StatusChip tone="amber">تحديث</StatusChip>;
  if (op === "no_change") return <StatusChip tone="neutral">بلا تغيير</StatusChip>;
  return <StatusChip tone="red">غير محلول</StatusChip>;
}
