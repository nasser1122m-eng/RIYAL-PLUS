import * as React from "react";
import {
  InvestmentType,
  ProductStatus,
  RiskLevel,
  useCreateInvestmentProduct,
  useListAdminInvestmentProducts,
  useListAdminPlatforms,
  useUpdateInvestmentProduct,
  type AdminInvestmentProduct,
  type InvestmentProductInput,
  type InvestmentProductUpdate,
} from "@workspace/api-client-react";
import { Plus } from "lucide-react";
import { Link } from "wouter";
import { AdminPage } from "@/components/admin/shell";
import {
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
  INVESTMENT_TYPE_LABELS,
  LIQUIDITY_LABELS,
  PRODUCT_STATUS_LABELS,
  RISK_LEVEL_LABELS,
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
  { name: "platformId", label: "منصة الاستثمار", kind: "select", section: "الأساسيات", required: true },
  { name: "nameAr", label: "اسم المنتج أو الفرصة", kind: "text", section: "الأساسيات", required: true },
  { name: "type", label: "نوع الاستثمار", kind: "select", section: "الأساسيات", required: true, options: options(INVESTMENT_TYPE_LABELS) },
  { name: "descriptionAr", label: "الوصف", kind: "textarea", section: "الأساسيات", nullable: true },
  { name: "imageUrl", label: "الصورة الرسمية", kind: "text", section: "الأساسيات", nullable: true },
  { name: "status", label: "حالة المنتج", kind: "select", section: "الأساسيات", options: options(PRODUCT_STATUS_LABELS) },
  { name: "expectedReturnAr", label: "العائد المتوقع", kind: "text", section: "الأداء" },
  { name: "expectedReturnPercent", label: "نسبة العائد المتوقع", kind: "number", section: "الأداء", nullable: true },
  { name: "termMonths", label: "المدة بالشهور", kind: "number", section: "الأداء", nullable: true },
  { name: "fundedPercent", label: "نسبة التمويل", kind: "number", section: "الأداء", nullable: true },
  { name: "minInvestment", label: "الحد الأدنى للاستثمار", kind: "number", section: "الأداء", nullable: true },
  { name: "feesAr", label: "تفاصيل الرسوم", kind: "textarea", section: "الأداء", nullable: true },
  { name: "feePercent", label: "نسبة الرسوم", kind: "number", section: "الأداء", nullable: true },
  { name: "riskLevel", label: "مستوى المخاطر", kind: "select", section: "المخاطر", options: options(RISK_LEVEL_LABELS) },
  { name: "liquidity", label: "السيولة", kind: "select", section: "المخاطر", nullable: true, options: options(LIQUIDITY_LABELS) },
  { name: "liquidityAr", label: "وصف السيولة", kind: "text", section: "المخاطر", nullable: true },
  { name: "isShariaCompliant", label: "متوافق مع الشريعة", kind: "boolean", section: "المخاطر", nullable: true },
  { name: "prosAr", label: "الإيجابيات", kind: "stringList", section: "المحتوى" },
  { name: "consAr", label: "السلبيات", kind: "stringList", section: "المحتوى" },
  { name: "closesAt", label: "تاريخ الإغلاق", kind: "date", section: "التواريخ", nullable: true },
];

export default function AdminInvestmentProducts() {
  return (
    <AdminPage
      path="/admin/investment-products"
      title="المنتجات الاستثمارية"
      description="إدارة الفرص والمنتجات المرتبطة بمنصات الاستثمار قبل نشرها."
    >
      <Content />
    </AdminPage>
  );
}

function Content() {
  const [q, setQ] = React.useState("");
  const [platformId, setPlatformId] = React.useState("");
  const [type, setType] = React.useState<InvestmentType | "">("");
  const [risk, setRisk] = React.useState<RiskLevel | "">("");
  const [status, setStatus] = React.useState<ProductStatus | "">("");
  const [sort, setSort] = React.useState<"updated" | "name" | "created">("updated");
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [offset, setOffset] = React.useState(0);
  const { data, isLoading, isError, error, refetch } = useListAdminInvestmentProducts({
    q: q || undefined,
    platformId: platformId ? Number(platformId) : undefined,
    type: type || undefined,
    risk: risk || undefined,
    status: status || undefined,
    includeArchived,
    sort,
    limit: 25,
    offset,
  });
  const { data: platforms } = useListAdminPlatforms({ limit: 200, includeArchived: false });
  const create = useCreateInvestmentProduct();
  const update = useUpdateInvestmentProduct();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AdminInvestmentProduct | null>(null);
  const [errorText, setErrorText] = React.useState<string | null>(null);

  const formFields = React.useMemo(
    () =>
      fields.map((field) =>
        field.name === "platformId"
          ? {
              ...field,
              options: (platforms?.items ?? []).map((platform) => ({
                value: String(platform.id),
                label: platform.nameAr,
              })),
            }
          : field,
      ),
    [platforms?.items],
  );

  const openForm = (product: AdminInvestmentProduct | null) => {
    setEditing(product);
    setErrorText(null);
    setOpen(true);
  };

  const submit = (values: EntityFormValues) => {
    setErrorText(null);
    const callbacks = {
      onSuccess: () => {
        toast({ description: editing ? "تم تعديل المنتج" : "تمت إضافة المنتج" });
        void refetch();
        setOpen(false);
      },
      onError: (mutationError: Error) => setErrorText(mutationError.message),
    };
    if (editing) {
      update.mutate(
        { id: editing.id, data: values as unknown as InvestmentProductUpdate },
        callbacks,
      );
    } else {
      create.mutate(
        { data: values as unknown as InvestmentProductInput },
        callbacks,
      );
    }
  };

  const columns: DataColumn<AdminInvestmentProduct>[] = [
    {
      key: "name",
      header: "المنتج",
      cell: (product) => (
        <div>
          <Link href={recordHref("product", product.id)} className="font-bold">
            {product.nameAr}
          </Link>
          {product.archivedAt && <StatusChip tone="neutral">مؤرشف</StatusChip>}
          <p className="text-xs text-[var(--rp-ink-500)]">{product.platformNameAr}</p>
        </div>
      ),
    },
    {
      key: "type",
      header: "النوع",
      cell: (product) => INVESTMENT_TYPE_LABELS[product.type],
    },
    {
      key: "return",
      header: "العائد",
      cell: (product) => product.expectedReturnAr || "غير معلن",
    },
    {
      key: "risk",
      header: "المخاطر",
      cell: (product) => RISK_LEVEL_LABELS[product.riskLevel],
    },
    {
      key: "status",
      header: "الحالة",
      cell: (product) => PRODUCT_STATUS_LABELS[product.status],
    },
    {
      key: "updated",
      header: "آخر تعديل",
      cell: (product) => formatRelativeTime(String(product.updatedAt)),
    },
    {
      key: "actions",
      header: "إجراءات",
      cell: (product) => (
        <ListRecordActions
          entityType="product"
          id={product.id}
          archived={!!product.archivedAt}
          onEdit={() => openForm(product)}
          onChanged={() => void refetch()}
        />
      ),
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading title="الفرص الاستثمارية" description="المنتجات والفرص المرتبطة بمنصات الاستثمار." />
        <button className="rp-button-primary" onClick={() => openForm(null)}>
          <Plus className="ms-2 h-4 w-4" /> إضافة منتج
        </button>
      </div>
      <FilterBar>
        <FilterField label="المنصة">
          <select className="rp-input" value={platformId} onChange={(event) => { setPlatformId(event.target.value); setOffset(0); }}>
            <option value="">كل المنصات</option>
            {(platforms?.items ?? []).map((platform) => <option key={platform.id} value={platform.id}>{platform.nameAr}</option>)}
          </select>
        </FilterField>
        <FilterField label="النوع">
          <select className="rp-input" value={type} onChange={(event) => { setType(event.target.value as InvestmentType | ""); setOffset(0); }}>
            <option value="">كل الأنواع</option>
            {options(INVESTMENT_TYPE_LABELS).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </FilterField>
        <FilterField label="المخاطر">
          <select className="rp-input" value={risk} onChange={(event) => { setRisk(event.target.value as RiskLevel | ""); setOffset(0); }}>
            <option value="">كل المستويات</option>
            {options(RISK_LEVEL_LABELS).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </FilterField>
      </FilterBar>
      <ListControls
        q={q}
        onQ={(value) => { setQ(value); setOffset(0); }}
        sort={sort}
        onSort={(value) => setSort(value)}
        includeArchived={includeArchived}
        onIncludeArchived={setIncludeArchived}
      >
        <FilterField label="الحالة">
          <select className="rp-input" value={status} onChange={(event) => { setStatus(event.target.value as ProductStatus | ""); setOffset(0); }}>
            <option value="">كل الحالات</option>
            {options(PRODUCT_STATUS_LABELS).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </FilterField>
      </ListControls>
      {isLoading ? <LoadingBlock /> : isError ? <ErrorBlock message={error instanceof Error ? error.message : "تعذر تحميل المنتجات"} /> : (
        <>
          <DataTable columns={columns} rows={data?.items ?? []} rowKey={(product) => product.id} empty="لا توجد منتجات استثمارية." />
          <Pagination offset={offset} limit={25} total={data?.total ?? 0} onChange={setOffset} />
        </>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? "تعديل المنتج الاستثماري" : "إضافة منتج استثماري"}</DialogTitle></DialogHeader>
          <EntityForm
            fields={formFields}
            initialValues={editing ? (editing as unknown as EntityFormValues) : { status: "open" }}
            onSubmit={submit}
            pending={create.isPending || update.isPending}
            errorText={errorText}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}