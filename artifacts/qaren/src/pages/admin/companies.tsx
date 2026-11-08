import * as React from "react";
import {
  OfferCategory,
  useListAdminCompanies,
  useCreateCompany,
  useUpdateCompany,
  type Company,
  type CompanyInput,
  type CompanyUpdate,
} from "@workspace/api-client-react";
import { Plus } from "lucide-react";
import { Link } from "wouter";
import { AdminPage } from "@/components/admin/shell";
import {
  BrandMark,
  DataTable,
  SectionHeading,
  StatusChip,
  type DataColumn,
} from "@/components/rp/primitives";
import {
  EntityForm,
  type EntityFormField,
  type EntityFormValues,
} from "@/components/admin/entity-form";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  OFFER_CATEGORY_LABELS,
} from "@/lib/labels";
import { useToast } from "@/hooks/use-toast";
import {
  ErrorBlock,
  FilterBar,
  FilterField,
  LoadingBlock,
  Pagination,
} from "@/components/admin/kit";
import { ListControls } from "@/components/admin/list-controls";
import { ListRecordActions } from "@/components/admin/list-record-actions";
import { formatRelativeTime, recordHref } from "@/lib/admin-labels";

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

const fields: EntityFormField[] = [
  {
    name: "slug",
    label: "Slug",
    kind: "text",
    section: "الأساسيات",
    required: true,
  },
  {
    name: "nameAr",
    label: "الاسم بالعربية",
    kind: "text",
    section: "الأساسيات",
    required: true,
  },
  {
    name: "nameEn",
    label: "الاسم بالإنجليزية",
    kind: "text",
    section: "الأساسيات",
    required: true,
  },
  {
    name: "category",
    label: "الفئة",
    kind: "select",
    section: "الأساسيات",
    required: true,
    options: options(OFFER_CATEGORY_LABELS),
  },
  {
    name: "brandColor",
    label: "لون العلامة",
    kind: "color",
    section: "الهوية",
    required: true,
  },
  {
    name: "logoUrl",
    label: "صورة الشعار",
    kind: "image",
    section: "الهوية",
    nullable: true,
    altName: "logoAltAr",
  },
  {
    name: "website",
    label: "الموقع الإلكتروني",
    kind: "text",
    section: "الهوية",
    nullable: true,
  },
  {
    name: "descriptionAr",
    label: "الوصف",
    kind: "textarea",
    section: "المحتوى",
    nullable: true,
  },
];

export default function AdminCompanies() {
  return (
    <AdminPage
      path="/admin/companies"
      title="الشركات"
      description="إدارة بيانات الشركات وعلاماتها التجارية."
    >
      <Content />
    </AdminPage>
  );
}

function Content() {
  const [q, setQ] = React.useState("");
  const [category, setCategory] = React.useState<OfferCategory | "">("");
  const [sort, setSort] = React.useState<"updated" | "name" | "created">("updated");
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [offset, setOffset] = React.useState(0);
  const { data, isLoading, isError, error, refetch } = useListAdminCompanies({
    q: q || undefined,
    category: category || undefined,
    includeArchived,
    sort,
    limit: 25,
    offset,
  });
  const create = useCreateCompany();
  const update = useUpdateCompany();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Company | null>(null);
  const [errorText, setErrorText] = React.useState<string | null>(null);

  const openForm = (company: Company | null) => {
    setEditing(company);
    setErrorText(null);
    setOpen(true);
  };

  const submit = (values: EntityFormValues) => {
    setErrorText(null);
    const callbacks = {
      onSuccess: () => {
        toast({
          description: editing ? "تم تعديل الشركة" : "تمت إضافة الشركة",
        });
        void refetch();
        setOpen(false);
      },
      onError: (error: Error) => setErrorText(error.message),
    };
    if (editing) {
      update.mutate(
        { id: editing.id, data: values as unknown as CompanyUpdate },
        callbacks,
      );
    } else {
      create.mutate({ data: values as unknown as CompanyInput }, callbacks);
    }
  };

  const columns: DataColumn<Company>[] = [
    {
      key: "name",
      header: "الشركة",
      cell: (company) => (
        <div className="flex items-center gap-3">
          <BrandMark
            name={company.nameAr}
            color={company.brandColor}
            size={40}
            src={company.logoUrl}
          />
          <span
            className={company.archivedAt ? "text-[var(--rp-ink-500)]" : ""}
          >
            <Link
              href={recordHref("company", company.id)}
              className="font-bold"
            >
              {company.nameAr}
            </Link>
            {company.archivedAt && (
              <StatusChip tone="neutral">مؤرشف</StatusChip>
            )}
          </span>
        </div>
      ),
    },
    {
      key: "updatedAt",
      header: "آخر تحديث",
      cell: (company) => formatRelativeTime(String(company.updatedAt)),
    },
    {
      key: "category",
      header: "الفئة",
      cell: (company) => OFFER_CATEGORY_LABELS[company.category],
    },
    {
      key: "offers",
      header: "العروض",
      cell: (company) => String(company.offersCount),
    },
    {
      key: "actions",
      header: "إجراءات",
      cell: (company) => (
        <ListRecordActions
          entityType="company"
          id={company.id}
          archived={!!company.archivedAt}
          onEdit={() => openForm(company)}
          onChanged={() => void refetch()}
        />
      ),
    },
  ];

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <SectionHeading
          title="الشركات"
          description="الشركات والعلامات التي تنشر العروض."
        />
        <div className="flex gap-2">
          <button
            data-testid="button-add-company"
            className="btn-primary shrink-0"
            onClick={() => openForm(null)}
          >
            <Plus className="me-2 inline h-4 w-4" /> إضافة
          </button>
        </div>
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
        >
          <FilterField label="الفئة">
            <select
              className="h-10 rounded-[4px] border px-3"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as OfferCategory | "")
              }
            >
              <option value="">كل الفئات</option>
              {Object.entries(OFFER_CATEGORY_LABELS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </FilterField>
        </ListControls>
      </FilterBar>
      {isLoading ? (
        <LoadingBlock />
      ) : isError ? (
        <ErrorBlock
          message={
            error instanceof Error ? error.message : "تعذر تحميل الشركات."
          }
        />
      ) : (
        <div className="mt-5">
          <DataTable
            columns={columns}
            rows={data?.items || []}
            rowKey={(company) => company.id}
            empty="لا توجد شركات مطابقة. عدّل الفلاتر أو أضف شركة جديدة."
          />
          <Pagination
            total={data?.total ?? 0}
            limit={25}
            offset={offset}
            onChange={setOffset}
          />
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          dir="rtl"
          className="max-h-[90vh] max-w-3xl overflow-y-auto rounded-[4px] border-[var(--rp-line)] shadow-none"
        >
          <DialogHeader>
            <DialogTitle>{editing ? "تعديل شركة" : "إضافة شركة"}</DialogTitle>
          </DialogHeader>
          <EntityForm
            key={editing?.id ?? "new"}
            fields={fields}
            initialValues={companyValues(editing)}
            onSubmit={submit}
            pending={create.isPending || update.isPending}
            errorText={errorText}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function companyValues(company: Company | null): EntityFormValues {
  return {
    slug: company?.slug ?? "",
    nameAr: company?.nameAr ?? "",
    nameEn: company?.nameEn ?? "",
    category: company?.category ?? OfferCategory.shopping,
    brandColor: company?.brandColor ?? "#0D6A48",
    logoUrl: company?.logoUrl ?? null,
    logoAltAr: company?.logoAltAr ?? null,
    website: company?.website ?? null,
    descriptionAr: company?.descriptionAr ?? null,
  };
}
