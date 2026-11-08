import { useQueryClient } from "@tanstack/react-query";
import {
  createLoanProduct,
  deleteLoanProduct,
  getListAdminLoanProductsQueryKey,
  updateLoanProduct,
  useListAdminLoanProducts,
  useListAdminBanks,
  type LoanProduct,
  type LoanProductInput,
  type LoanProductUpdate,
} from "@workspace/api-client-react";
import { useMemo, useState } from "react";
import { AdminPage } from "@/components/admin/shell";
import { FinanceAdminSection } from "@/components/admin/finance-admin";
import type { EntityFormField, EntityFormValues } from "@/components/admin/entity-form";
import type { DataColumn } from "@/components/rp/primitives";
import { adminFeeRuleText, aprRangeText, compactSAR, orUnpublished } from "@/components/rp/finance-ui";
import { LOAN_TYPE_LABELS } from "@/lib/labels";

const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

const baseFields: EntityFormField[] = [
  { name: "type", label: "نوع التمويل", kind: "select", section: "الأساسيات", required: true, options: options(LOAN_TYPE_LABELS) },
  { name: "nameAr", label: "اسم المنتج", kind: "text", section: "الأساسيات", required: true },
  { name: "slug", label: "الرابط المختصر (slug)", kind: "text", section: "الأساسيات", required: true },
  { name: "bankId", label: "البنك (اختياري — اتركه فارغاً لشركات التمويل)", kind: "select", section: "الأساسيات", nullable: true, valueType: "number" },
  { name: "providerNameAr", label: "اسم الجهة (عربي)", kind: "text", section: "الأساسيات", required: true },
  { name: "providerNameEn", label: "اسم الجهة (إنجليزي)", kind: "text", section: "الأساسيات" },
  { name: "brandColor", label: "لون الجهة", kind: "color", section: "الأساسيات" },
  { name: "logoUrl", label: "رابط الشعار", kind: "text", section: "الأساسيات", nullable: true },
  { name: "website", label: "موقع الجهة", kind: "text", section: "الأساسيات", nullable: true },
  { name: "isSample", label: "بيانات تجريبية (أزل العلامة بعد إدخال أرقام حقيقية)", kind: "boolean", section: "الأساسيات" },
  { name: "aprMin", label: "أقل نسبة سنوية %", kind: "number", section: "التسعير", nullable: true, step: "0.01" },
  { name: "aprMax", label: "أعلى نسبة سنوية %", kind: "number", section: "التسعير", nullable: true, step: "0.01" },
  { name: "adminFeePercent", label: "الرسوم الإدارية %", kind: "number", section: "التسعير", nullable: true, step: "0.01" },
  { name: "adminFeeMax", label: "الحد الأقصى للرسوم الإدارية بالريال", kind: "number", section: "التسعير", nullable: true },
  { name: "minSalary", label: "الحد الأدنى للراتب", kind: "number", section: "الأهلية", nullable: true },
  { name: "minAmount", label: "أقل مبلغ", kind: "number", section: "الأهلية", nullable: true },
  { name: "maxAmount", label: "أعلى مبلغ", kind: "number", section: "الأهلية", nullable: true },
  { name: "minTermMonths", label: "أقل مدة بالأشهر", kind: "number", section: "الأهلية", nullable: true },
  { name: "maxTermMonths", label: "أطول مدة بالأشهر", kind: "number", section: "الأهلية", nullable: true },
  { name: "maxDsrPercent", label: "أقصى نسبة استقطاع من الراتب %", kind: "number", section: "الأهلية", nullable: true },
  { name: "salaryTransferRequired", label: "يشترط تحويل الراتب", kind: "boolean", section: "الأهلية" },
  { name: "isShariaCompliant", label: "متوافق مع الشريعة", kind: "boolean", section: "الأهلية", nullable: true },
  { name: "featuresAr", label: "المزايا المعلنة", kind: "stringList", section: "المحتوى" },
  { name: "summaryAr", label: "الملخص", kind: "textarea", section: "المحتوى" },
  { name: "prosAr", label: "المزايا", kind: "stringList", section: "المحتوى" },
  { name: "consAr", label: "ما يجب الانتباه له", kind: "stringList", section: "المحتوى" },
];

const columns: DataColumn<LoanProduct>[] = [
  { key: "type", header: "النوع", cell: (p) => LOAN_TYPE_LABELS[p.type] },
  { key: "apr", header: "النسبة السنوية", cell: (p) => aprRangeText(p) },
  { key: "fee", header: "الرسوم الإدارية", cell: (p) => adminFeeRuleText(p) },
  { key: "salary", header: "الحد الأدنى للراتب", cell: (p) => orUnpublished(p.minSalary) },
  { key: "max", header: "أعلى مبلغ", cell: (p) => compactSAR(p.maxAmount) },
];

export default function AdminLoans() {
  return (
    <AdminPage path="/admin/loans" title="التمويل" description="منتجات التمويل الشخصي والسيارات والعقاري: النسب والرسوم وشروط الأهلية.">
      <Content />
    </AdminPage>
  );
}

function Content() {
  const { data, isLoading, error } = useListAdminLoanProducts();
  const { data: banks } = useListAdminBanks({ limit: 200 });
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const fields = useMemo(
    () => baseFields.map((f) => (f.name === "bankId" ? { ...f, options: (banks?.items ?? []).map((b) => ({ value: String(b.id), label: b.nameAr })) } : f)),
    [banks?.items],
  );
  const run = async <R,>(work: () => Promise<R>) => {
    setPending(true);
    try {
      const result = await work();
      await queryClient.invalidateQueries({ queryKey: getListAdminLoanProductsQueryKey() });
      return result;
    } finally {
      setPending(false);
    }
  };
  return (
    <FinanceAdminSection
      title="منتجات التمويل"
      description="أضف المنتجات وعدّلها. النسب والرسوم هنا هي أساس حاسبة القسط التي يراها الزائر."
      addLabel="إضافة منتج تمويل"
      noun="منتج التمويل"
      rows={data}
      isLoading={isLoading}
      error={error}
      columns={columns}
      fields={fields}
      newDefaults={{ type: "personal", brandColor: "#0c6a4c", isSample: false, salaryTransferRequired: false, featuresAr: [], prosAr: [], consAr: [], summaryAr: "" }}
      pending={pending}
      onCreate={(values: EntityFormValues) => run(() => createLoanProduct(values as unknown as LoanProductInput))}
      onUpdate={(id, values) => run(() => updateLoanProduct(id, values as unknown as LoanProductUpdate))}
      onDelete={(id) => run(() => deleteLoanProduct(id))}
    />
  );
}
