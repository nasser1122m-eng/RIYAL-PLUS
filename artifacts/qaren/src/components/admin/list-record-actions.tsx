import {
  useArchiveRecord,
  useDeleteRecord,
  useRestoreRecord,
  type EntityType,
} from "@workspace/api-client-react";
import { ActionButton } from "@/components/admin/kit";
import { useToast } from "@/hooks/use-toast";

function errorMessage(error: unknown): string {
  if (error && typeof error === "object") {
    const value = error as { message?: string; data?: { message?: string } };
    return value.data?.message || value.message || "تعذر تنفيذ العملية.";
  }
  return "تعذر تنفيذ العملية.";
}

export function ListRecordActions({
  entityType,
  id,
  archived,
  onEdit,
  onChanged,
}: {
  entityType: EntityType;
  id: number;
  archived: boolean;
  onEdit: () => void;
  onChanged: () => void;
}) {
  const archive = useArchiveRecord();
  const restore = useRestoreRecord();
  const remove = useDeleteRecord();
  const { toast } = useToast();

  const success = (description: string) => {
    toast({ description });
    onChanged();
  };
  const failure = (error: unknown) =>
    toast({ variant: "destructive", description: errorMessage(error) });

  return (
    <div className="flex flex-wrap gap-1.5">
      <ActionButton size="sm" onClick={onEdit}>
        تعديل
      </ActionButton>
      <ActionButton
        size="sm"
        variant="secondary"
        pending={archive.isPending || restore.isPending}
        onClick={() => {
          if (
            !archived &&
            !window.confirm(
              "سيختفي هذا السجل من الموقع العام لكن يبقى محفوظاً. متابعة؟",
            )
          )
            return;
          const mutation = archived ? restore : archive;
          mutation.mutate(
            { entityType, id },
            {
              onSuccess: () =>
                success(archived ? "تمت استعادة السجل" : "تمت أرشفة السجل"),
              onError: failure,
            },
          );
        }}
      >
        {archived ? "استعادة" : "أرشفة"}
      </ActionButton>
      <ActionButton
        size="sm"
        variant="danger"
        pending={remove.isPending}
        onClick={() => {
          if (
            !window.confirm(
              "حذف نهائي لا يمكن التراجع عنه. إن كانت هناك سجلات مرتبطة سيُرفض الحذف — استخدم الأرشفة.",
            )
          )
            return;
          remove.mutate(
            { entityType, id },
            {
              onSuccess: () => success("تم حذف السجل نهائياً"),
              onError: failure,
            },
          );
        }}
      >
        حذف
      </ActionButton>
    </div>
  );
}
