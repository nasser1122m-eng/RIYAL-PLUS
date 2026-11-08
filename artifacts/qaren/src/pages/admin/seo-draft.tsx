import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useRoute } from "wouter";
import {
  getGetSeoDraftQueryKey,
  useApproveSeoDraft,
  useGetSeoDraft,
  useRejectSeoDraft,
  useUpdateSeoDraft,
  type EntityType,
  type SeoDraft,
  type SeoDraftUpdate,
} from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import {
  ActionButton,
  ErrorBlock,
  KeyValueList,
  LoadingBlock,
  PageHeader,
  SectionTitle,
  controlClass,
} from "@/components/admin/kit";
import { NoticeBox } from "@/components/rp/primitives";
import {
  ENTITY_LABELS,
  SEO_KIND_LABELS,
  SEO_STATUS_LABELS,
  formatDateTime,
  recordHref,
} from "@/lib/admin-labels";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

type FormState = Required<SeoDraftUpdate>;

const toForm = (draft: SeoDraft): FormState => ({
  titleAr: draft.titleAr,
  slug: draft.slug,
  targetKeywords: draft.targetKeywords,
  metaDescriptionAr: draft.metaDescriptionAr,
  outlineAr: draft.outlineAr,
  bodyAr: draft.bodyAr,
});

export default function AdminSeoDraft() {
  const [, params] = useRoute("/admin/seo-drafts/:id");
  const id = Number(params?.id);
  const { data, isLoading, error } = useGetSeoDraft(id, {
    query: {
      enabled: Number.isFinite(id),
      queryKey: getGetSeoDraftQueryKey(id),
    },
  });
  const [form, setForm] = useState<FormState | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reviewNote, setReviewNote] = useState("");
  const update = useUpdateSeoDraft();
  const approve = useApproveSeoDraft();
  const reject = useRejectSeoDraft();
  const { toast } = useToast();

  useEffect(() => {
    if (data) setForm(toForm(data));
  }, [data]);

  const dirty = useMemo(
    () =>
      !!data && !!form && JSON.stringify(form) !== JSON.stringify(toForm(data)),
    [data, form],
  );
  const editable = data?.status === "draft_needs_approval";
  const failure = (error: Error) =>
    toast({ variant: "destructive", description: error.message });

  const save = () => {
    if (!form) return;
    update.mutate(
      { id, data: form },
      {
        onSuccess: (saved) => {
          setForm(toForm(saved));
          toast({ description: "تم حفظ التعديلات" });
        },
        onError: failure,
      },
    );
  };
  const approveDraft = () =>
    approve.mutate(
      { id },
      {
        onSuccess: () => toast({ description: "تم اعتماد المسودة" }),
        onError: failure,
      },
    );
  const rejectDraft = () =>
    reject.mutate(
      {
        id,
        data: reviewNote.trim() ? { note: reviewNote.trim() } : undefined,
      },
      {
        onSuccess: () => {
          setRejectOpen(false);
          toast({ description: "تم رفض المسودة" });
        },
        onError: failure,
      },
    );

  return (
    <AdminPage path="/admin/seo-drafts">
      {isLoading ? (
        <LoadingBlock rows={10} />
      ) : error || !data || !form ? (
        <ErrorBlock message={error?.message ?? "تعذر العثور على المسودة."} />
      ) : (
        <>
          <PageHeader
            title={data.titleAr}
            description={`${SEO_KIND_LABELS[data.kind]} · ${SEO_STATUS_LABELS[data.status]} · بواسطة موظف SEO`}
            actions={
              editable ? (
                <>
                  <ActionButton
                    variant="primary"
                    disabled={!dirty}
                    pending={update.isPending}
                    onClick={save}
                  >
                    حفظ التعديلات
                  </ActionButton>
                  <ActionButton
                    variant="secondary"
                    pending={approve.isPending}
                    onClick={approveDraft}
                  >
                    اعتماد
                  </ActionButton>
                  <ActionButton
                    variant="danger"
                    onClick={() => setRejectOpen(true)}
                  >
                    رفض
                  </ActionButton>
                </>
              ) : undefined
            }
          />
          <NoticeBox>
            راجع كل رقم في النص. الموظف لا يخترع أرقاماً، لكن الاعتماد النهائي
            مسؤوليتك.
          </NoticeBox>
          <DraftForm form={form} setForm={setForm} readOnly={!editable} />
          <SectionTitle>معاينة</SectionTitle>
          <article className="border border-[var(--rp-line)] p-5 leading-8">
            <MarkdownPreview text={form.bodyAr} />
          </article>
          <SectionTitle>مبني على</SectionTitle>
          <KeyValueList items={basedOnItems(data)} />
        </>
      )}
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent dir="rtl" className="rounded-[4px] shadow-none">
          <DialogHeader>
            <DialogTitle>رفض المسودة</DialogTitle>
          </DialogHeader>
          <label className="text-[13px] font-semibold text-[var(--rp-ink-500)]">
            ملاحظة المراجعة (اختيارية)
            <textarea
              className={`${controlClass} mt-1 h-28 w-full py-2`}
              value={reviewNote}
              onChange={(event) => setReviewNote(event.target.value)}
            />
          </label>
          <DialogFooter className="gap-2">
            <ActionButton onClick={() => setRejectOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton
              variant="danger"
              pending={reject.isPending}
              onClick={rejectDraft}
            >
              تأكيد الرفض
            </ActionButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}

function DraftForm({
  form,
  setForm,
  readOnly,
}: {
  form: FormState;
  setForm: (value: FormState) => void;
  readOnly: boolean;
}) {
  const field = (key: keyof FormState, value: string | string[]) =>
    setForm({ ...form, [key]: value });
  const areaClass = `${controlClass} h-auto w-full py-2`;
  return (
    <fieldset
      disabled={readOnly}
      className="mt-8 space-y-5 disabled:opacity-80"
    >
      <label className="block text-[13px] font-semibold text-[var(--rp-ink-500)]">
        العنوان
        <input
          className={`${controlClass} mt-1 w-full`}
          value={form.titleAr}
          onChange={(e) => field("titleAr", e.target.value)}
        />
      </label>
      <label className="block text-[13px] font-semibold text-[var(--rp-ink-500)]">
        الرابط
        <input
          dir="ltr"
          className={`${controlClass} mt-1 w-full text-left`}
          value={form.slug}
          onChange={(e) => field("slug", e.target.value)}
        />
      </label>
      <label className="block text-[13px] font-semibold text-[var(--rp-ink-500)]">
        <span className="flex justify-between">
          <span>الوصف التعريفي</span>
          <span className="tabular-nums">
            {form.metaDescriptionAr.length}/160
          </span>
        </span>
        <textarea
          maxLength={160}
          className={`${areaClass} mt-1 min-h-24`}
          value={form.metaDescriptionAr}
          onChange={(e) => field("metaDescriptionAr", e.target.value)}
        />
      </label>
      <div className="grid gap-5 md:grid-cols-2">
        <label className="block text-[13px] font-semibold text-[var(--rp-ink-500)]">
          الكلمات المستهدفة (واحدة في كل سطر)
          <textarea
            className={`${areaClass} mt-1 min-h-36`}
            value={form.targetKeywords.join("\n")}
            onChange={(e) => field("targetKeywords", lines(e.target.value))}
          />
        </label>
        <label className="block text-[13px] font-semibold text-[var(--rp-ink-500)]">
          المخطط (عنوان في كل سطر)
          <textarea
            className={`${areaClass} mt-1 min-h-36`}
            value={form.outlineAr.join("\n")}
            onChange={(e) => field("outlineAr", lines(e.target.value))}
          />
        </label>
      </div>
      <label className="block text-[13px] font-semibold text-[var(--rp-ink-500)]">
        النص
        <textarea
          className={`${areaClass} mt-1 min-h-[400px] font-sans`}
          value={form.bodyAr}
          onChange={(e) => field("bodyAr", e.target.value)}
        />
      </label>
    </fieldset>
  );
}

const lines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

function MarkdownPreview({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flushBullets = () => {
    if (!bullets.length) return;
    blocks.push(
      <ul key={`list-${blocks.length}`} className="list-disc space-y-1 ps-6">
        {bullets.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>,
    );
    bullets = [];
  };
  text.split("\n").forEach((raw) => {
    const line = raw.trim();
    if (line.startsWith("- ")) {
      bullets.push(line.slice(2));
      return;
    }
    flushBullets();
    if (!line) return;
    if (line.startsWith("# "))
      blocks.push(
        <h1
          key={blocks.length}
          className="mt-6 text-[28px] font-bold first:mt-0"
        >
          {line.slice(2)}
        </h1>,
      );
    else if (line.startsWith("## "))
      blocks.push(
        <h2 key={blocks.length} className="mt-5 text-[22px] font-bold">
          {line.slice(3)}
        </h2>,
      );
    else blocks.push(<p key={blocks.length}>{line}</p>);
  });
  flushBullets();
  return blocks.length ? (
    blocks
  ) : (
    <p className="text-[var(--rp-ink-500)]">لا يوجد نص للمعاينة.</p>
  );
}

const isEntityType = (value: unknown): value is EntityType =>
  typeof value === "string" && value in ENTITY_LABELS;

function basedOnItems(draft: SeoDraft) {
  const basedOn = draft.basedOn as Record<string, unknown>;
  const entityType = basedOn.entityType;
  const entityIds = Array.isArray(basedOn.entityIds)
    ? basedOn.entityIds
    : basedOn.entityId !== undefined
      ? [basedOn.entityId]
      : [];
  const items: { label: string; value: ReactNode }[] = [];
  if (isEntityType(entityType)) {
    items.push({ label: "نوع السجل", value: ENTITY_LABELS[entityType] });
    items.push({
      label: "السجلات",
      value: entityIds.length
        ? entityIds.map((value, index) => (
            <span key={String(value)}>
              {index > 0 && "، "}
              <Link href={recordHref(entityType, Number(value))}>
                #{String(value)}
              </Link>
            </span>
          ))
        : "—",
    });
  }
  items.push(
    { label: "النموذج", value: String(basedOn.model ?? "—") },
    {
      label: "تاريخ الإنشاء",
      value: formatDateTime(String(basedOn.generatedAt ?? draft.createdAt)),
    },
  );
  if (draft.reviewNote)
    items.push({ label: "ملاحظة المراجعة", value: draft.reviewNote });
  if (draft.reviewedAt)
    items.push({
      label: "تاريخ المراجعة",
      value: formatDateTime(String(draft.reviewedAt)),
    });
  return items;
}
