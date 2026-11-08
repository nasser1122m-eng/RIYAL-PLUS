import * as React from "react";
import {
  InvestmentType,
  Liquidity,
  Regulator,
  RiskLevel,
  useListAdminPlatforms,
  useCreatePlatform,
  useUpdatePlatform,
  type InvestmentPlatform,
  type InvestmentPlatformInput,
  type InvestmentPlatformUpdate,
} from "@workspace/api-client-react";
import { Plus } from "lucide-react";
import { Link, useSearch } from "wouter";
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
  INVESTMENT_TYPE_LABELS,
  LIQUIDITY_LABELS,
  REGULATOR_LABELS,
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
    name: "brandColor",
    label: "لون العلامة",
    kind: "color",
    section: "الأساسيات",
    required: true,
  },
  {
    name: "logoUrl",
    label: "صورة الشعار",
    kind: "image",
    section: "الأساسيات",
    nullable: true,
    altName: "logoAltAr",
  },
  {
    name: "website",
    label: "الموقع الإلكتروني",
    kind: "text",
    section: "الأساسيات",
    nullable: true,
  },
  {
    name: "companyAr",
    label: "الشركة المشغلة",
    kind: "text",
    section: "الأساسيات",
    nullable: true,
  },
  {
    name: "types",
    label: "أنواع الاستثمار",
    kind: "multiselect",
    section: "الاستثمار",
    required: true,
    options: options(INVESTMENT_TYPE_LABELS),
  },
  {
    name: "minInvestment",
    label: "الحد الأدنى للاستثمار",
    kind: "number",
    section: "الاستثمار",
    nullable: true,
  },
  {
    name: "termAr",
    label: "مدة الاستثمار",
    kind: "text",
    section: "الاستثمار",
    required: true,
  },
  {
    name: "termMonthsMin",
    label: "أقل مدة بالشهور",
    kind: "number",
    section: "الاستثمار",
    nullable: true,
  },
  {
    name: "termMonthsMax",
    label: "أعلى مدة بالشهور",
    kind: "number",
    section: "الاستثمار",
    nullable: true,
  },
  {
    name: "feesAr",
    label: "وصف الرسوم",
    kind: "text",
    section: "الرسوم",
    required: true,
  },
  {
    name: "feePercent",
    label: "نسبة الرسوم",
    kind: "number",
    section: "الرسوم",
    nullable: true,
  },
  {
    name: "publishedReturnAr",
    label: "العائد المنشور",
    kind: "text",
    section: "الأداء",
  },
  {
    name: "publishedReturnMin",
    label: "أقل عائد",
    kind: "number",
    section: "الأداء",
    nullable: true,
  },
  {
    name: "publishedReturnMax",
    label: "أعلى عائد",
    kind: "number",
    section: "الأداء",
    nullable: true,
  },
  {
    name: "defaultRateAr",
    label: "معدل التعثر المنشور",
    kind: "text",
    section: "الأداء",
  },
  {
    name: "defaultRatePercent",
    label: "نسبة التعثر",
    kind: "number",
    section: "الأداء",
    nullable: true,
  },
  {
    name: "opportunitiesCount",
    label: "عدد الفرص",
    kind: "number",
    section: "الأداء",
    nullable: true,
  },
  {
    name: "riskLevel",
    label: "مستوى المخاطر",
    kind: "select",
    section: "المخاطر والسيولة",
    required: true,
    options: options(RISK_LEVEL_LABELS),
  },
  {
    name: "liquidity",
    label: "السيولة",
    kind: "select",
    section: "المخاطر والسيولة",
    required: true,
    options: options(LIQUIDITY_LABELS),
  },
  {
    name: "liquidityAr",
    label: "وصف السيولة",
    kind: "text",
    section: "المخاطر والسيولة",
  },
  { name: "isLicensed", label: "مرخصة", kind: "boolean", section: "الترخيص" },
  {
    name: "regulator",
    label: "الجهة التنظيمية",
    kind: "select",
    section: "الترخيص",
    options: options(REGULATOR_LABELS),
  },
  {
    name: "licenseAr",
    label: "تفاصيل الترخيص",
    kind: "textarea",
    section: "الترخيص",
  },
  {
    name: "isShariaCompliant",
    label: "متوافقة مع الشريعة",
    kind: "boolean",
    section: "الترخيص",
    nullable: true,
  },
  {
    name: "marketsAr",
    label: "الأسواق (واحد في كل سطر)",
    kind: "stringList",
    section: "الوصول",
  },
  {
    name: "supportsSaudi",
    label: "يدعم السوق السعودي",
    kind: "boolean",
    section: "الوصول",
    nullable: true,
  },
  {
    name: "supportsUs",
    label: "يدعم السوق الأمريكي",
    kind: "boolean",
    section: "الوصول",
    nullable: true,
  },
  {
    name: "supportsInternational",
    label: "يدعم الأسواق الدولية",
    kind: "boolean",
    section: "الوصول",
    nullable: true,
  },
  {
    name: "accountOpeningAr",
    label: "طريقة فتح الحساب",
    kind: "textarea",
    section: "الوصول",
    nullable: true,
  },
  {
    name: "depositMethodsAr",
    label: "طرق الإيداع (واحد في كل سطر)",
    kind: "stringList",
    section: "الوصول",
  },
  {
    name: "withdrawalMethodsAr",
    label: "طرق السحب (واحد في كل سطر)",
    kind: "stringList",
    section: "الوصول",
  },
  {
    name: "promotionsAr",
    label: "العروض الترويجية",
    kind: "textarea",
    section: "المحتوى",
    nullable: true,
  },
  {
    name: "riskNotesAr",
    label: "ملاحظات المخاطر",
    kind: "textarea",
    section: "المخاطر والسيولة",
    nullable: true,
  },
  {
    name: "summaryAr",
    label: "الملخص",
    kind: "textarea",
    section: "المحتوى",
    required: true,
  },
  {
    name: "prosAr",
    label: "الإيجابيات",
    kind: "stringList",
    section: "المحتوى",
  },
  { name: "consAr", label: "السلبيات", kind: "stringList", section: "المحتوى" },
  { name: "rating", label: "التقييم", kind: "number", section: "النشر" },
  {
    name: "popularityScore",
    label: "درجة الشعبية",
    kind: "number",
    section: "النشر",
  },
];

export default function AdminPlatforms() {
  return (
    <AdminPage
      path="/admin/investment-platforms"
      title="منصات الاستثمار"
      description="إدارة بيانات منصات الاستثمار."
    >
      <Content />
    </AdminPage>
  );
}

function Content() {
  const searchText = useSearch();
  const search = React.useMemo(
    () => new URLSearchParams(searchText),
    [searchText],
  );
  const [q, setQ] = React.useState("");
  const [regulator, setRegulator] = React.useState<Regulator | "">(
    (search.get("regulator") as Regulator) || "",
  );
  const [sort, setSort] = React.useState<"updated" | "name" | "created">("updated");
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [offset, setOffset] = React.useState(0);
  const { data, isLoading, isError, error, refetch } = useListAdminPlatforms({
    q: q || undefined,
    regulator: regulator || undefined,
    includeArchived,
    sort,
    limit: 25,
    offset,
  });
  const create = useCreatePlatform();
  const update = useUpdatePlatform();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<InvestmentPlatform | null>(null);
  const [errorText, setErrorText] = React.useState<string | null>(null);

  const openForm = (platform: InvestmentPlatform | null) => {
    setEditing(platform);
    setErrorText(null);
    setOpen(true);
  };

  const submit = (values: EntityFormValues) => {
    setErrorText(null);
    const payload = { ...values };
    const callbacks = {
      onSuccess: () => {
        toast({
          description: editing ? "تم تعديل المنصة" : "تمت إضافة المنصة",
        });
        void refetch();
        setOpen(false);
      },
      onError: (error: Error) => setErrorText(error.message),
    };
    if (editing) {
      update.mutate(
        {
          id: editing.id,
          data: payload as unknown as InvestmentPlatformUpdate,
        },
        callbacks,
      );
    } else {
      create.mutate(
        { data: payload as unknown as InvestmentPlatformInput },
        callbacks,
      );
    }
  };

  const columns: DataColumn<InvestmentPlatform>[] = [
    {
      key: "name",
      header: "المنصة",
      cell: (platform) => (
        <div className="flex items-center gap-3">
          <BrandMark
            name={platform.nameAr}
            color={platform.brandColor}
            size={40}
            src={platform.logoUrl}
          />
          <span
            className={platform.archivedAt ? "text-[var(--rp-ink-500)]" : ""}
          >
            <Link
              href={recordHref("platform", platform.id)}
              className="font-bold"
            >
              {platform.nameAr}
            </Link>
            {platform.archivedAt && (
              <StatusChip tone="neutral">مؤرشف</StatusChip>
            )}
          </span>
        </div>
      ),
    },
    {
      key: "updatedAt",
      header: "آخر تحديث",
      cell: (platform) => formatRelativeTime(String(platform.updatedAt)),
    },
    {
      key: "license",
      header: "الجهة التنظيمية",
      cell: (platform) => REGULATOR_LABELS[platform.regulator],
    },
    {
      key: "return",
      header: "العائد المعلن",
      cell: (platform) =>
        platform.publishedReturnAr || (
          <span className="text-[var(--rp-ink-500)]">غير معلن</span>
        ),
    },
    {
      key: "actions",
      header: "إجراءات",
      cell: (platform) => (
        <ListRecordActions
          entityType="platform"
          id={platform.id}
          archived={!!platform.archivedAt}
          onEdit={() => openForm(platform)}
          onChanged={() => void refetch()}
        />
      ),
    },
  ];

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <SectionHeading
          title="المنصات"
          description="بيانات منصات الاستثمار المنشورة."
        />
        <div className="flex gap-2">
          <button
            data-testid="button-add-platform"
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
          <FilterField label="الجهة التنظيمية">
            <select
              className="h-10 rounded-[4px] border px-3"
              value={regulator}
              onChange={(e) => setRegulator(e.target.value as Regulator | "")}
            >
              <option value="">كل الجهات</option>
              {Object.entries(REGULATOR_LABELS).map(([v, l]) => (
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
            error instanceof Error ? error.message : "تعذر تحميل المنصات."
          }
        />
      ) : (
        <div className="mt-5">
          <DataTable
            columns={columns}
            rows={data?.items || []}
            rowKey={(platform) => platform.id}
            empty="لا توجد منصات مطابقة. عدّل الفلاتر أو أضف منصة جديدة."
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
          className="max-h-[90vh] max-w-4xl overflow-y-auto rounded-[4px] border-[var(--rp-line)] shadow-none"
        >
          <DialogHeader>
            <DialogTitle>{editing ? "تعديل منصة" : "إضافة منصة"}</DialogTitle>
          </DialogHeader>
          <EntityForm
            key={editing?.id ?? "new"}
            fields={fields}
            initialValues={platformValues(editing)}
            onSubmit={submit}
            pending={create.isPending || update.isPending}
            errorText={errorText}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function platformValues(platform: InvestmentPlatform | null): EntityFormValues {
  return {
    slug: platform?.slug ?? "",
    nameAr: platform?.nameAr ?? "",
    nameEn: platform?.nameEn ?? "",
    brandColor: platform?.brandColor ?? "#0D6A48",
    logoUrl: platform?.logoUrl ?? null,
    logoAltAr: platform?.logoAltAr ?? null,
    website: platform?.website ?? null,
    companyAr: platform?.companyAr ?? null,
    types: platform?.types ?? [InvestmentType.saudi_stocks],
    minInvestment: platform?.minInvestment ?? null,
    feesAr: platform?.feesAr ?? "",
    feePercent: platform?.feePercent ?? null,
    publishedReturnAr: platform?.publishedReturnAr ?? "",
    publishedReturnMin: platform?.publishedReturnMin ?? null,
    publishedReturnMax: platform?.publishedReturnMax ?? null,
    defaultRateAr: platform?.defaultRateAr ?? "",
    defaultRatePercent: platform?.defaultRatePercent ?? null,
    riskLevel: platform?.riskLevel ?? RiskLevel.medium,
    liquidity: platform?.liquidity ?? Liquidity.medium,
    liquidityAr: platform?.liquidityAr ?? "",
    termAr: platform?.termAr ?? "",
    termMonthsMin: platform?.termMonthsMin ?? null,
    termMonthsMax: platform?.termMonthsMax ?? null,
    isLicensed: platform?.isLicensed ?? false,
    regulator: platform?.regulator ?? Regulator.none,
    licenseAr: platform?.licenseAr ?? "",
    opportunitiesCount: platform?.opportunitiesCount ?? null,
    isShariaCompliant: platform ? platform.isShariaCompliant : null,
    marketsAr: platform?.marketsAr ?? [],
    supportsSaudi: platform?.supportsSaudi ?? null,
    supportsUs: platform?.supportsUs ?? null,
    supportsInternational: platform?.supportsInternational ?? null,
    accountOpeningAr: platform?.accountOpeningAr ?? null,
    depositMethodsAr: platform?.depositMethodsAr ?? [],
    withdrawalMethodsAr: platform?.withdrawalMethodsAr ?? [],
    promotionsAr: platform?.promotionsAr ?? null,
    riskNotesAr: platform?.riskNotesAr ?? null,
    summaryAr: platform?.summaryAr ?? "",
    prosAr: platform?.prosAr ?? [],
    consAr: platform?.consAr ?? [],
    rating: platform?.rating ?? 0,
    popularityScore: platform?.popularityScore ?? 0,
  };
}
