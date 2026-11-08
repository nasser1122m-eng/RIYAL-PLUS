import { useQueryClient } from "@tanstack/react-query";
import {
  createInsurancePlan,
  deleteInsurancePlan,
  getListAdminInsurancePlansQueryKey,
  updateInsurancePlan,
  useListAdminInsurancePlans,
  type InsurancePlan,
  type InsurancePlanInput,
  type InsurancePlanUpdate,
} from "@workspace/api-client-react";
import { useState } from "react";
import { AdminPage } from "@/components/admin/shell";
import { FinanceAdminSection } from "@/components/admin/finance-admin";
import type { EntityFormField, EntityFormValues } from "@/components/admin/entity-form";
import type { DataColumn } from "@/components/rp/primitives";
import { compactSAR, deductibleText, premiumBasisText } from "@/components/rp/finance-ui";
import { INSURANCE_TYPE_LABELS } from "@/lib/labels";

const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

const fields: EntityFormField[] = [
  { name: "type", label: "نوع التأمين", kind: "select", section: "الأساسيات", required: true, options: options(INSURANCE_TYPE_LABELS) },
  { name: "nameAr", label: "اسم الخطة", kind: "text", section: "الأساسيات", required: true },
  { name: "slug", label: "الرابط المختصر (slug)", kind: "text", section: "الأساسيات", required: true },
  { name: "providerNameAr", label: "شركة التأمين (عربي)", kind: "text", section: "الأساسيات", required: true },
  { name: "providerNameEn", label: "شركة التأمين (إنجليزي)", kind: "text", section: "الأساسيات" },
  { name: "brandColor", label: "لون الشركة", kind: "color", section: "الأساسيات" },
  { name: "logoUrl", label: "رابط الشعار", kind: "text", section: "الأساسيات", nullable: true },
  { name: "website", label: "موقع الشركة", kind: "text", section: "الأساسيات", nullable: true },
  { name: "isSample", label: "بيانات تجريبية (أزل العلامة بعد إدخال أرقام حقيقية)", kind: "boolean", section: "الأساسيات" },
  { name: "basePremium", label: "السعر الأساسي بالريال (سنوي، أو أسبوعي للسفر، أو حد أدنى للشامل والمنازل)", kind: "number", section: "التسعير", nullable: true },
  { name: "ratePercent", label: "النسبة من القيمة المؤمَّنة سنوياً % (الشامل والمنازل)", kind: "number", section: "التسعير", nullable: true, step: "0.01" },
  { name: "deductible", label: "التحمّل بالريال", kind: "number", section: "التسعير", nullable: true },
  { name: "coverageLimit", label: "حد التغطية بالريال", kind: "number", section: "التغطية", nullable: true },
  { name: "networkSize", label: "عدد مقدمي الخدمة في الشبكة (طبي)", kind: "number", section: "التغطية", nullable: true },
  { name: "coverageAr", label: "ما تغطيه", kind: "stringList", section: "التغطية" },
  { name: "exclusionsAr", label: "ما لا تغطيه", kind: "stringList", section: "التغطية" },
  { name: "isShariaCompliant", label: "تكافلي متوافق مع الشريعة", kind: "boolean", section: "التغطية", nullable: true },
  { name: "summaryAr", label: "الملخص", kind: "textarea", section: "المحتوى" },
  { name: "prosAr", label: "المزايا", kind: "stringList", section: "المحتوى" },
  { name: "consAr", label: "ما يجب الانتباه له", kind: "stringList", section: "المحتوى" },
];

const columns: DataColumn<InsurancePlan>[] = [
  { key: "type", header: "النوع", cell: (p) => INSURANCE_TYPE_LABELS[p.type] },
  { key: "price", header: "التسعير", cell: (p) => premiumBasisText(p) },
  { key: "deductible", header: "التحمّل", cell: (p) => deductibleText(p) },
  { key: "limit", header: "حد التغطية", cell: (p) => compactSAR(p.coverageLimit) },
];

export default function AdminInsurance() {
  return (
    <AdminPage path="/admin/insurance" title="التأمين" description="خطط التأمين المعروضة في قسم التأمين: الأسعار الأساسية والتحمّل والتغطيات.">
      <Content />
    </AdminPage>
  );
}

function Content() {
  const { data, isLoading, error } = useListAdminInsurancePlans();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const run = async <R,>(work: () => Promise<R>) => {
    setPending(true);
    try {
      const result = await work();
      await queryClient.invalidateQueries({ queryKey: getListAdminInsurancePlansQueryKey() });
      return result;
    } finally {
      setPending(false);
    }
  };
  return (
    <FinanceAdminSection
      title="خطط التأمين"
      description="أضف الخطط وعدّلها. الأسعار هنا هي أساس التقدير الذي يراه الزائر."
      addLabel="إضافة خطة تأمين"
      noun="خطة التأمين"
      rows={data}
      isLoading={isLoading}
      error={error}
      columns={columns}
      fields={fields}
      newDefaults={{ type: "motor_comprehensive", brandColor: "#0c6a4c", isSample: false, coverageAr: [], exclusionsAr: [], prosAr: [], consAr: [], summaryAr: "" }}
      pending={pending}
      onCreate={(values: EntityFormValues) => run(() => createInsurancePlan(values as unknown as InsurancePlanInput))}
      onUpdate={(id, values) => run(() => updateInsurancePlan(id, values as unknown as InsurancePlanUpdate))}
      onDelete={(id) => run(() => deleteInsurancePlan(id))}
    />
  );
}
