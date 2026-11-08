import { useState } from "react";
import {
  useListComparisonRules,
  useUpdateComparisonRule,
  type ComparisonRule,
  type ComparisonWeights,
} from "@workspace/api-client-react";
import { AdminPage } from "@/components/admin/shell";
import {
  ActionButton,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  SectionTitle,
  controlClass,
} from "@/components/admin/kit";
import { EmptyState } from "@/components/rp/primitives";
import { formatRelativeTime } from "@/lib/admin-labels";
import { useToast } from "@/hooks/use-toast";

const WEIGHT_FIELDS: {
  key: keyof ComparisonWeights;
  label: string;
  help?: string;
  kind: "number" | "boolean";
}[] = [
  {
    key: "loungeBonusSar",
    label: "مكافأة صالات المطار (ر.س)",
    help: "تُضاف مرة واحدة إذا كانت البطاقة تشمل صالات المطار",
    kind: "number",
  },
  {
    key: "ratingWeight",
    label: "وزن التقييم",
    help: "يُضرب في التقييم (0–5) × 100",
    kind: "number",
  },
  {
    key: "fxCostWeight",
    label: "وزن تكلفة العملات الأجنبية",
    help: "يُضرب في تكلفة العملات الأجنبية المقدّرة على إنفاق 5,000 ر.س سنوياً",
    kind: "number",
  },
  {
    key: "feeWeight",
    label: "وزن الرسوم",
    help: "يُضرب في الرسوم السنوية",
    kind: "number",
  },
  {
    key: "shariaBonus",
    label: "مكافأة التوافق مع الشريعة",
    kind: "number",
  },
  {
    key: "minInvestmentWeight",
    label: "وزن الحد الأدنى للاستثمار",
    help: "يُطرح لكل 1,000 ر.س من الحد الأدنى (منصات الاستثمار)",
    kind: "number",
  },
  {
    key: "eligibilityFirst",
    label: "الأهلية أولاً",
    help: "عند التعادل تتقدم البطاقة الأسهل في الأهلية",
    kind: "boolean",
  },
  {
    key: "licensedOnly",
    label: "المنصات المرخصة فقط",
    kind: "boolean",
  },
];

export default function AdminComparisonRules() {
  const { data, isLoading, error } = useListComparisonRules();
  return (
    <AdminPage
      path="/admin/comparison-rules"
      title="قواعد المقارنة"
      description="الترتيب على الموقع حسابي بالكامل ويعتمد على هذه الأوزان. غيّرها هنا وسيعيد موظف المقارنات الحساب في التشغيل التالي."
    >
      <PageHeader
        title="الأوزان الحسابية"
        description="لكل قاعدة إعدادات مستقلة ويمكن إيقافها دون حذفها."
      />
      {isLoading ? (
        <LoadingBlock rows={10} />
      ) : error ? (
        <ErrorBlock message={error.message} />
      ) : !data?.length ? (
        <EmptyState
          title="لا توجد قواعد مقارنة"
          text="لم تُضف قواعد حسابية بعد. راجع إعدادات موظف المقارنات."
        />
      ) : (
        <div className="space-y-6">
          {data.map((rule) => (
            <RuleEditor
              key={`${rule.key}-${String(rule.updatedAt)}`}
              rule={rule}
            />
          ))}
        </div>
      )}
    </AdminPage>
  );
}

function RuleEditor({ rule }: { rule: ComparisonRule }) {
  const [descriptionAr, setDescription] = useState(rule.descriptionAr);
  const [weights, setWeights] = useState(rule.weights);
  const [isActive, setActive] = useState(rule.isActive);
  const update = useUpdateComparisonRule();
  const { toast } = useToast();
  const dirty =
    descriptionAr !== rule.descriptionAr ||
    isActive !== rule.isActive ||
    JSON.stringify(weights) !== JSON.stringify(rule.weights);
  const visible = WEIGHT_FIELDS.filter((field) => {
    if (
      rule.key.startsWith("cards_") &&
      (field.key === "minInvestmentWeight" || field.key === "licensedOnly")
    )
      return false;
    if (
      rule.key.startsWith("platforms_") &&
      (field.key === "loungeBonusSar" ||
        field.key === "fxCostWeight" ||
        field.key === "eligibilityFirst")
    )
      return false;
    return true;
  });
  const save = () =>
    update.mutate(
      { key: rule.key, data: { descriptionAr, weights, isActive } },
      {
        onSuccess: () => toast({ description: "تم حفظ القاعدة" }),
        onError: (error: Error) =>
          toast({ variant: "destructive", description: error.message }),
      },
    );
  return (
    <section className="border border-[var(--rp-line)] p-5 md:p-6">
      <SectionTitle>{rule.nameAr}</SectionTitle>
      <label className="block text-[13px] font-semibold text-[var(--rp-ink-500)]">
        وصف القاعدة
        <textarea
          className={`${controlClass} mt-1 h-24 w-full py-2`}
          value={descriptionAr}
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>
      <label className="mt-4 flex min-h-11 items-center gap-2 text-[15px] font-semibold">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[var(--rp-green-600)]"
          checked={isActive}
          onChange={(event) => setActive(event.target.checked)}
        />
        مفعّلة
      </label>
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        {visible.map((field) =>
          field.kind === "boolean" ? (
            <label
              key={field.key}
              className="flex min-h-11 items-start gap-3 border-t border-[var(--rp-line)] pt-4"
            >
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-[var(--rp-green-600)]"
                checked={Boolean(weights[field.key])}
                onChange={(event) =>
                  setWeights({ ...weights, [field.key]: event.target.checked })
                }
              />
              <span>
                <b className="block text-[15px]">{field.label}</b>
                {field.help && (
                  <span className="text-[13px] text-[var(--rp-ink-500)]">
                    {field.help}
                  </span>
                )}
              </span>
            </label>
          ) : (
            <label
              key={field.key}
              className="text-[13px] font-semibold text-[var(--rp-ink-500)]"
            >
              {field.label}
              <input
                type="number"
                dir="ltr"
                step="any"
                className={`${controlClass} mt-1 w-full text-left tabular-nums`}
                value={Number(weights[field.key])}
                onChange={(event) =>
                  setWeights({
                    ...weights,
                    [field.key]: Number(event.target.value),
                  })
                }
              />
              {field.help && (
                <span className="mt-1 block font-normal">{field.help}</span>
              )}
            </label>
          ),
        )}
      </div>
      <div className="mt-6 flex items-center justify-between gap-4 border-t border-[var(--rp-line)] pt-4">
        <span className="text-[13px] text-[var(--rp-ink-500)]">
          آخر تعديل {formatRelativeTime(String(rule.updatedAt))}
        </span>
        <ActionButton
          variant="primary"
          disabled={!dirty}
          pending={update.isPending}
          onClick={save}
        >
          حفظ
        </ActionButton>
      </div>
    </section>
  );
}
