import * as React from "react";
import { usePurgeSampleRecords } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DataTable, SectionHeading, StatusChip, type DataColumn } from "@/components/rp/primitives";
import { EntityForm, type EntityFormField, type EntityFormValues } from "@/components/admin/entity-form";
import { ErrorBlock, LoadingBlock } from "@/components/admin/kit";
import { useToast } from "@/hooks/use-toast";

/** «بيانات تجريبية» chip for sample rows in admin tables. */
export function SampleChip() {
  return <StatusChip tone="amber">بيانات تجريبية</StatusChip>;
}

/**
 * One action that deletes every sample insurance plan and finance product.
 * Owner-entered records (isSample = false) are never touched.
 */
export function SamplePurgeButton({ sampleCount }: { sampleCount: number }) {
  const purge = usePurgeSampleRecords();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <button
        type="button"
        data-testid="button-purge-samples"
        disabled={sampleCount === 0 || purge.isPending}
        className="btn-outline inline-flex items-center disabled:opacity-50"
        onClick={() => setOpen(true)}
      >
        <Trash2 className="ms-2 h-4 w-4" /> حذف كل البيانات التجريبية
      </button>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>حذف كل البيانات التجريبية؟</AlertDialogTitle>
          <AlertDialogDescription>
            سيُحذف كل سجل تأمين وتمويل عليه علامة «بيانات تجريبية» نهائياً. السجلات التي أدخلتها أو أزلت عنها العلامة لن تتأثر.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>إلغاء</AlertDialogCancel>
          <AlertDialogAction
            data-testid="button-confirm-purge-samples"
            onClick={() =>
              purge.mutate(
                { data: { confirm: true } },
                {
                  onSuccess: (result) => {
                    toast({ description: `حُذفت ${result.insuranceDeleted} خطة تأمين و${result.loansDeleted} منتج تمويل تجريبي.` });
                    void queryClient.invalidateQueries();
                  },
                  onError: (err: Error) => toast({ description: err.message, variant: "destructive" }),
                },
              )
            }
          >
            حذف نهائياً
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type Row = { id: number; nameAr: string; providerNameAr: string; isSample: boolean };

/** List + create/edit/delete for a finance catalogue section. */
export function FinanceAdminSection<T extends Row>({
  title,
  description,
  addLabel,
  rows,
  isLoading,
  error,
  columns,
  fields,
  newDefaults,
  onCreate,
  onUpdate,
  onDelete,
  pending,
  noun,
}: {
  title: string;
  description: string;
  addLabel: string;
  rows: T[] | undefined;
  isLoading: boolean;
  error: unknown;
  columns: DataColumn<T>[];
  fields: EntityFormField[];
  newDefaults: EntityFormValues;
  onCreate: (values: EntityFormValues) => Promise<unknown>;
  onUpdate: (id: number, values: EntityFormValues) => Promise<unknown>;
  onDelete: (id: number) => Promise<unknown>;
  pending: boolean;
  noun: string;
}) {
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<T | null>(null);
  const [errorText, setErrorText] = React.useState<string | null>(null);
  const [q, setQ] = React.useState("");
  const [deleting, setDeleting] = React.useState<T | null>(null);

  const filtered = (rows ?? []).filter((r) => !q || r.nameAr.includes(q) || r.providerNameAr.includes(q));
  const sampleCount = (rows ?? []).filter((r) => r.isSample).length;

  const openForm = (row: T | null) => {
    setEditing(row);
    setErrorText(null);
    setOpen(true);
  };
  const submit = async (values: EntityFormValues) => {
    setErrorText(null);
    try {
      if (editing) await onUpdate(editing.id, values);
      else await onCreate(values);
      toast({ description: editing ? `تم تعديل ${noun}` : `تمت إضافة ${noun}` });
      setOpen(false);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : "تعذر الحفظ");
    }
  };

  const allColumns: DataColumn<T>[] = [
    {
      key: "name",
      header: "الاسم",
      cell: (row) => (
        <div className="space-y-1">
          <button type="button" className="text-start font-bold" onClick={() => openForm(row)}>{row.nameAr}</button>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[var(--rp-ink-500)]">{row.providerNameAr}</span>
            {row.isSample && <SampleChip />}
          </div>
        </div>
      ),
    },
    ...columns,
    {
      key: "actions",
      header: "إجراءات",
      cell: (row) => (
        <div className="flex gap-3 text-[13px] font-semibold">
          <button type="button" data-testid={`button-edit-${row.id}`} onClick={() => openForm(row)}>تعديل</button>
          <button type="button" data-testid={`button-delete-${row.id}`} className="text-[var(--rp-red-600)]" onClick={() => setDeleting(row)}>حذف</button>
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading title={title} description={description} />
        <div className="flex flex-wrap gap-3">
          <SamplePurgeButton sampleCount={sampleCount} />
          <button type="button" className="btn-primary inline-flex items-center" data-testid="button-add-finance-record" onClick={() => openForm(null)}>
            <Plus className="ms-2 h-4 w-4" /> {addLabel}
          </button>
        </div>
      </div>
      {sampleCount > 0 && (
        <p className="rounded-[8px] border border-[var(--rp-line)] bg-[var(--rp-surface-2)] p-3 text-[14px]" data-testid="text-sample-count">
          {sampleCount} من {rows?.length ?? 0} سجلات هنا بيانات تجريبية للعرض فقط. عدّل السجل وأزل علامة «بيانات تجريبية» بعد إدخال أرقام حقيقية، أو احذف كل التجريبي دفعة واحدة.
        </p>
      )}
      <label className="block max-w-sm text-[14px] font-semibold">
        بحث
        <input className="mt-1 h-10 w-full rounded-[6px] border border-[var(--rp-line-strong)] bg-white px-3 font-normal" data-testid="input-finance-admin-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="الاسم أو الجهة" />
      </label>
      {isLoading ? (
        <LoadingBlock />
      ) : error ? (
        <ErrorBlock message={error instanceof Error ? error.message : "تعذر التحميل"} />
      ) : (
        <DataTable columns={allColumns} rows={filtered} rowKey={(r) => r.id} empty="لا توجد سجلات." />
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? `تعديل ${noun}` : addLabel}</DialogTitle></DialogHeader>
          <EntityForm
            fields={fields}
            initialValues={editing ? (editing as unknown as EntityFormValues) : newDefaults}
            onSubmit={submit}
            pending={pending}
            errorText={errorText}
          />
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف «{deleting?.nameAr}»؟</AlertDialogTitle>
            <AlertDialogDescription>سيُحذف السجل نهائياً من الموقع.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              data-testid="button-confirm-delete"
              onClick={() => {
                const row = deleting;
                if (!row) return;
                onDelete(row.id)
                  .then(() => toast({ description: `تم حذف ${noun}` }))
                  .catch((err: Error) => toast({ description: err.message, variant: "destructive" }));
              }}
            >
              حذف
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
