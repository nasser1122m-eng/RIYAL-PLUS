import * as React from "react";
import {
  useListAdminBanks,
  useCreateBank,
  useUpdateBank,
  type BankInput,
  type BankUpdate,
} from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import {
  BrandMark,
  DataTable,
  StatusChip,
  type DataColumn,
} from "@/components/rp/primitives";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Plus } from "lucide-react";
import { Link } from "wouter";
import type { Bank } from "@workspace/api-client-react";
import {
  EntityForm,
  type EntityFormField,
  type EntityFormValues,
} from "@/components/admin/entity-form";
import {
  ErrorBlock,
  FilterBar,
  LoadingBlock,
  Pagination,
} from "@/components/admin/kit";
import { ListControls } from "@/components/admin/list-controls";
import { ListRecordActions } from "@/components/admin/list-record-actions";
import { formatRelativeTime, recordHref } from "@/lib/admin-labels";

export default function AdminBanks() {
  return (
    <AdminPage
      path="/admin/banks"
      title="البنوك"
      description="إدارة أسماء البنوك وشعاراتها وبياناتها."
    >
      <BanksContent />
    </AdminPage>
  );
}

function BanksContent() {
  const [q, setQ] = React.useState("");
  const [sort, setSort] = React.useState<"updated" | "name" | "created">("updated");
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [offset, setOffset] = React.useState(0);
  const { data, isLoading, isError, error, refetch } = useListAdminBanks({
    q: q || undefined,
    includeArchived,
    sort,
    limit: 25,
    offset,
  });

  const [editing, setEditing] = React.useState<Bank | null>(null);
  const [open, setOpen] = React.useState(false);

  const columns: DataColumn<Bank>[] = [
    {
      key: "name",
      header: "البنك",
      cell: (bank) => (
        <div
          className={`flex items-center gap-3 ${bank.archivedAt ? "text-[var(--rp-ink-500)]" : ""}`}
        >
          <BrandMark
            name={bank.nameAr}
            color={bank.brandColor}
            size={40}
            src={bank.logoUrl}
          />
          <div>
            <Link href={recordHref("bank", bank.id)} className="font-bold">
              {bank.nameAr}
            </Link>
            {bank.archivedAt && <StatusChip tone="neutral">مؤرشف</StatusChip>}
            <p className="text-[12px] text-[var(--rp-ink-500)]">{bank.slug}</p>
          </div>
        </div>
      ),
    },
    { key: "cards", header: "البطاقات", cell: (bank) => bank.cardsCount },
    {
      key: "updatedAt",
      header: "آخر تحديث",
      cell: (bank) => formatRelativeTime(String(bank.updatedAt)),
    },
    {
      key: "actions",
      header: "إجراءات",
      cell: (bank) => (
        <ListRecordActions
          entityType="bank"
          id={bank.id}
          archived={!!bank.archivedAt}
          onEdit={() => {
            setEditing(bank);
            setOpen(true);
          }}
          onChanged={() => void refetch()}
        />
      ),
    },
  ];

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <button
          data-testid="button-add-bank"
          className="btn-primary"
          onClick={() => {
            setEditing(null);
            setOpen(true);
          }}
        >
          <Plus className="w-4 h-4 me-2 inline" /> إضافة بنك
        </button>
      </div>
      <FilterBar>
        <ListControls
          q={q}
          onQ={(v) => {
            setQ(v);
            setOffset(0);
          }}
          sort={sort}
          onSort={setSort}
          includeArchived={includeArchived}
          onIncludeArchived={setIncludeArchived}
        />
      </FilterBar>
      {isLoading ? (
        <LoadingBlock />
      ) : isError ? (
        <ErrorBlock
          message={
            error instanceof Error ? error.message : "تعذر تحميل البنوك."
          }
        />
      ) : (
        <div className="mt-5">
          <DataTable
            columns={columns}
            rows={data?.items || []}
            rowKey={(bank) => bank.id}
            empty="لا توجد بنوك مطابقة. عدّل الفلاتر أو أضف بنكاً جديداً."
          />
          <Pagination
            total={data?.total ?? 0}
            limit={25}
            offset={offset}
            onChange={setOffset}
          />
        </div>
      )}

      {/* Simple Form Dialog. Normally we'd use react-hook-form here but keeping it raw for brevity in this mock implementation. */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          dir="rtl"
          className="max-h-[90vh] overflow-y-auto rounded-[8px] border-[var(--rp-line)]"
        >
          <DialogHeader>
            <DialogTitle>
              {editing ? "تعديل بنك" : "إضافة بنك جديد"}
            </DialogTitle>
          </DialogHeader>
          <BankForm
            key={editing?.id ?? "new"}
            bank={editing}
            onSuccess={() => {
              setOpen(false);
              void refetch();
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BankForm({
  bank,
  onSuccess,
}: {
  bank: Bank | null;
  onSuccess: () => void;
}) {
  const create = useCreateBank();
  const update = useUpdateBank();
  const [errorText, setErrorText] = React.useState<string | null>(null);
  const fields: EntityFormField[] = [
    {
      name: "slug",
      label: "Slug",
      testId: "input-bank-slug",
      kind: "text",
      section: "الأساسيات",
      required: true,
    },
    {
      name: "nameAr",
      label: "الاسم بالعربية",
      testId: "input-bank-name-ar",
      kind: "text",
      section: "الأساسيات",
      required: true,
    },
    {
      name: "nameEn",
      label: "الاسم بالإنجليزية",
      testId: "input-bank-name-en",
      kind: "text",
      section: "الأساسيات",
      required: true,
    },
    {
      name: "shortNameAr",
      label: "الاسم المختصر",
      kind: "text",
      section: "الأساسيات",
      nullable: true,
    },
    {
      name: "logoUrl",
      label: "شعار البنك",
      kind: "image",
      section: "الهوية",
      nullable: true,
    },
    {
      name: "brandColor",
      label: "لون العلامة التجارية",
      kind: "color",
      section: "الهوية",
      required: true,
    },
    {
      name: "isIslamic",
      label: "متوافق مع الشريعة",
      kind: "boolean",
      section: "المحتوى",
    },
    {
      name: "website",
      label: "الموقع الإلكتروني",
      kind: "text",
      section: "المصدر",
      nullable: true,
    },
  ];

  const submit = (values: EntityFormValues) => {
    setErrorText(null);
    const callbacks = {
      onSuccess,
      onError: (error: Error) => setErrorText(error.message),
    };
    if (bank) {
      update.mutate(
        { id: bank.id, data: values as unknown as BankUpdate },
        callbacks,
      );
    } else {
      create.mutate({ data: values as unknown as BankInput }, callbacks);
    }
  };

  return (
    <EntityForm
      fields={fields}
      initialValues={{
        slug: bank?.slug ?? "",
        nameAr: bank?.nameAr ?? "",
        nameEn: bank?.nameEn ?? "",
        shortNameAr: bank?.shortNameAr ?? null,
        logoUrl: bank?.logoUrl ?? null,
        brandColor: bank?.brandColor ?? "#1e293b",
        isIslamic: bank?.isIslamic ?? false,
        website: bank?.website ?? null,
      }}
      onSubmit={submit}
      pending={create.isPending || update.isPending}
      errorText={errorText}
      submitTestId="button-save-bank"
    />
  );
}
