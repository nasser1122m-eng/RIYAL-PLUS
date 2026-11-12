import type { Bank, CardNetwork } from "@workspace/api-client-react";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { CARD_NETWORK_LABELS } from "@/lib/labels";
import { formatSAR } from "@/lib/format";
import { SALARY_QUESTIONS } from "@/lib/features";

export type CardFilters = {
  bankId: string;
  network: CardNetwork | "";
  isIslamic: boolean;
  hasLounge: boolean;
  /** 5000 means "no cap". */
  maxFee: number;
  /** 0 means "any salary". */
  salary: number;
};

export const DEFAULT_CARD_FILTERS: CardFilters = {
  bankId: "",
  network: "",
  isIslamic: false,
  hasLounge: false,
  maxFee: 5000,
  salary: 0,
};

export function countActiveFilters(f: CardFilters): number {
  return (
    (f.bankId ? 1 : 0) +
    (f.network ? 1 : 0) +
    (f.isIslamic ? 1 : 0) +
    (f.hasLounge ? 1 : 0) +
    (f.maxFee < 5000 ? 1 : 0) +
    (f.salary > 0 ? 1 : 0)
  );
}

const selectClass =
  "mt-2 h-10 w-full rounded-[4px] border border-[var(--rp-line-strong)] bg-white px-2 text-[15px]";

export function FilterPanel({
  banks,
  filters,
  onChange,
  onClear,
  framed = true,
}: {
  banks?: Bank[];
  filters: CardFilters;
  onChange: (next: CardFilters) => void;
  onClear: () => void;
  /** Render the surrounding border (off inside the mobile sheet). */
  framed?: boolean;
}) {
  const active = countActiveFilters(filters);
  return (
    <div className={framed ? "border border-[var(--rp-line)] p-5" : undefined}>
      <div className="flex items-center justify-between">
        <h2 className="text-[17px] font-bold">تصفية النتائج</h2>
        {active > 0 && (
          <button
            type="button"
            className="text-[13px] font-semibold text-[var(--rp-link)]"
            onClick={onClear}
          >
            مسح ({active})
          </button>
        )}
      </div>

      {SALARY_QUESTIONS && (
      <div className="mt-5">
        <div className="flex justify-between text-[15px] font-semibold">
          <span>راتبك الشهري</span>
          <span className="tabular-nums">
            {filters.salary > 0 ? formatSAR(filters.salary) : "أي راتب"}
          </span>
        </div>
        <Slider
          dir="ltr"
          className="mt-3"
          value={[filters.salary]}
          max={50000}
          step={1000}
          aria-label="راتبك الشهري"
          onValueChange={(v) => onChange({ ...filters, salary: v[0] })}
        />
        <p className="mt-1 text-[13px] text-[var(--rp-ink-500)]">
          نعرض فقط البطاقات التي تستوفي حدها الأدنى للراتب.
        </p>
      </div>
      )}

      <div className="mt-5">
        <div className="flex justify-between text-[15px] font-semibold">
          <span>أقصى رسوم سنوية</span>
          <span className="tabular-nums">
            {filters.maxFee >= 5000
              ? "الكل"
              : filters.maxFee === 0
                ? "بدون رسوم"
                : formatSAR(filters.maxFee)}
          </span>
        </div>
        <Slider
          dir="ltr"
          className="mt-3"
          value={[filters.maxFee]}
          max={5000}
          step={100}
          aria-label="أقصى رسوم سنوية"
          onValueChange={(v) => onChange({ ...filters, maxFee: v[0] })}
        />
      </div>

      <label className="mt-5 block text-[15px] font-semibold">
        البنك
        <select
          className={selectClass}
          value={filters.bankId}
          onChange={(e) => onChange({ ...filters, bankId: e.target.value })}
        >
          <option value="">جميع البنوك</option>
          {banks?.map((b) => (
            <option key={b.id} value={String(b.id)}>
              {b.nameAr}
            </option>
          ))}
        </select>
      </label>

      <label className="mt-5 block text-[15px] font-semibold">
        الشبكة
        <select
          className={selectClass}
          value={filters.network}
          onChange={(e) =>
            onChange({
              ...filters,
              network: e.target.value as CardNetwork | "",
            })
          }
        >
          <option value="">الكل</option>
          {Object.entries(CARD_NETWORK_LABELS).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
      </label>

      <label className="mt-5 flex items-center justify-between text-[15px] font-semibold">
        متوافقة مع الشريعة
        <Switch
          checked={filters.isIslamic}
          onCheckedChange={(v) => onChange({ ...filters, isIslamic: v })}
        />
      </label>
      <label className="mt-4 flex items-center justify-between text-[15px] font-semibold">
        دخول صالات المطارات
        <Switch
          checked={filters.hasLounge}
          onCheckedChange={(v) => onChange({ ...filters, hasLounge: v })}
        />
      </label>

      {framed && (
        <button
          type="button"
          className="btn-outline mt-6 w-full"
          onClick={onClear}
        >
          مسح الفلاتر
        </button>
      )}
    </div>
  );
}
