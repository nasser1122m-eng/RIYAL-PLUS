import { useMemo, useState } from "react";
import { Link } from "wouter";
import { SpendCategory, type SpendingProfile } from "@workspace/api-client-react";
import { ToolSlider as Slider } from "@/components/rp/tool-slider";
import { formatSAR } from "@/lib/format";
import { useMySpending } from "@/hooks/use-my-spending";
import { useToast } from "@/hooks/use-toast";
import { SPEND_CATEGORY_LABELS } from "@/lib/labels";
import {
  CATEGORY_MAX,
  DEFAULT_SALARY,
  DEFAULT_SPEND,
  PRIMARY_CATEGORIES,
  SALARY_MAX,
  SECONDARY_CATEGORIES,
} from "@/lib/spending";

/**
 * One spending form for every «إنفاقك» calculator (best card, wallet planner).
 * The state hook and the fields are split so a page can keep the fields in a
 * sticky side panel while reading the profile elsewhere. Starting figures and
 * slider limits live in `@/lib/spending`.
 */
export function useSpendingProfile(
  initial: Partial<Record<SpendCategory, number>> = {},
  initialSalary: number = DEFAULT_SALARY,
) {
  const saved = useMySpending();
  const [starting] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const hasSpending = ["salary", ...Object.keys(DEFAULT_SPEND)].some(key => params.has(key));
    const profile = !hasSpending ? saved.profile : null;
    if (!profile) return { salary: initialSalary, spend: { ...DEFAULT_SPEND, ...initial } };
    const { monthlySalary, monthlySpend, eligibility: _requestOnly, ...categories } = profile;
    const other = Math.max(0, (monthlySpend ?? 0) - Object.values(categories).reduce((sum, n) => sum + n, 0));
    const spend = { ...DEFAULT_SPEND, ...categories, other };
    for (const key of Object.keys(spend) as SpendCategory[]) spend[key] = Math.min(CATEGORY_MAX, spend[key]);
    return { salary: Math.min(SALARY_MAX, monthlySalary), spend };
  });
  const [salary, setSalary] = useState(starting.salary);
  const [spend, setSpend] = useState<Record<SpendCategory, number>>(starting.spend);
  const total = useMemo(() => Object.values(spend).reduce((sum, value) => sum + value, 0), [spend]);
  const profile = useMemo<SpendingProfile>(
    () => ({
      monthlySalary: salary,
      monthlySpend: total,
      dining: spend[SpendCategory.dining],
      travel: spend[SpendCategory.travel],
      groceries: spend[SpendCategory.groceries],
      fuel: spend[SpendCategory.fuel],
      online: spend[SpendCategory.online],
      shopping: spend[SpendCategory.shopping],
      international: spend[SpendCategory.international],
    }),
    [salary, spend, total],
  );
  const setCategory = (category: SpendCategory, value: number) =>
    setSpend((current) => ({ ...current, [category]: value }));
  return { salary, setSalary, spend, setCategory, total, profile };
}

export type SpendingState = ReturnType<typeof useSpendingProfile>;

export function SliderField({
  label,
  value,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="mb-5">
      <div className="flex items-center justify-between gap-3 text-[15px]">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums text-[var(--rp-ink-700)]">{formatSAR(value)}</span>
      </div>
      <Slider
        dir="ltr"
        className="mt-2"
        value={[value]}
        max={max}
        step={step}
        aria-label={label}
        onValueChange={(next) => onChange(next[0])}
      />
    </div>
  );
}

/** Salary + spending sliders. `expanded` opens the secondary categories by default. */
export function SpendingFields({ state, expanded = false }: { state: SpendingState; expanded?: boolean }) {
  const { salary, setSalary, spend, setCategory, total } = state;
  const saved = useMySpending();
  const { toast } = useToast();
  return (
    <div className="mt-6">
      <SliderField label="الراتب الشهري" value={salary} max={SALARY_MAX} step={1000} onChange={setSalary} />
      {PRIMARY_CATEGORIES.map((category) => (
        <SliderField
          key={category}
          label={SPEND_CATEGORY_LABELS[category]}
          value={spend[category]}
          max={CATEGORY_MAX}
          step={250}
          onChange={(value) => setCategory(category, value)}
        />
      ))}
      <details className="rp-expander mb-5" open={expanded || undefined}>
        <summary data-testid="button-more-spend-categories">
          فصّل باقي إنفاقك ({SECONDARY_CATEGORIES.length} فئات)
        </summary>
        <div className="pt-4">
          {SECONDARY_CATEGORIES.map((category) => (
            <SliderField
              key={category}
              label={SPEND_CATEGORY_LABELS[category]}
              value={spend[category]}
              max={CATEGORY_MAX}
              step={250}
              onChange={(value) => setCategory(category, value)}
            />
          ))}
        </div>
      </details>
      <p className="border-t border-[var(--rp-line)] pt-3 text-[13px] text-[var(--rp-ink-500)]">
        إجمالي الإنفاق الشهري: {formatSAR(total)}
      </p>
      <button type="button" className="btn-secondary mt-4 w-full" data-testid="button-save-my-spending" onClick={() => {
        saved.save(state.profile);
        toast({ description: "حُفظ إنفاقك لاستخدامه في المقارنات." });
      }}>احفظه كإنفاقي</button>
      <p className="mt-2 text-[14px] leading-6 text-[var(--rp-ink-500)]">
        يُحفظ على جهازك، وفي حسابك إن سجّلت الدخول.{" "}
        <Link href="/privacy#spending" className="underline underline-offset-4" data-testid="link-spending-privacy">ما الذي نحفظه وكيف تحذفه</Link>
      </p>
      {saved.syncError && <p role="status" className="mt-2">{saved.syncError}</p>}
    </div>
  );
}
