import { useMemo, useState } from "react";
import { CalendarDays, Check, ChevronDown } from "lucide-react";
import { useMonth } from "@/app/components/MonthProvider";
import { monthKey, monthTitle } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

/** The month the whole app reads: every imported statement month, plus "this month". */
export default function MonthSelector({ className }) {
  const { month, setMonth, months } = useMonth();
  const [open, setOpen] = useState(false);
  const current = monthKey();

  const list = useMemo(() => {
    const byMonth = new Map(months.map((row) => [row.month, row]));
    if (!byMonth.has(current)) {
      byMonth.set(current, { month: current, count: 0, spent: 0, active: false });
    }
    return [...byMonth.values()].sort((a, b) => b.month.localeCompare(a.month));
  }, [months, current]);

  const pick = (value) => {
    setMonth(value);
    setOpen(false);
  };

  return (
    <div className={cn("relative", className)}>
      <button
        type="button"
        data-testid="month-selector"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="focus-ring flex w-full items-center justify-between gap-2 rounded-full border border-ink/[0.08] bg-white px-4 py-2.5 text-[12.5px] font-bold text-ink shadow-[0_4px_14px_rgba(56,45,54,0.06)] transition-colors hover:border-brand/40"
      >
        <span className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-brand" />
          <span className="truncate">{monthTitle(month)}</span>
        </span>
        <ChevronDown className={cn("h-3.5 w-3.5 text-ink-faint transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="إغلاق"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 cursor-default bg-transparent"
          />
          <div className="absolute inset-x-0 top-full z-50 mt-2 min-w-[248px] rounded-[22px] border border-ink/[0.06] bg-white p-2.5 shadow-[0_20px_50px_rgba(56,45,54,0.18)]">
            <button
              type="button"
              onClick={() => pick(current)}
              className={cn(
                "mb-1.5 flex w-full items-center justify-between rounded-2xl px-3 py-2 text-[12px] font-bold transition-colors",
                month === current ? "bg-brand text-white" : "bg-[#FFF4EC] text-ink hover:bg-[#FFE9B8]",
              )}
            >
              هذا الشهر
              {month === current && <Check className="h-3.5 w-3.5" />}
            </button>

            <p className="px-2 py-1 text-[10.5px] font-extrabold text-ink-faint">الأشهر المستوردة</p>
            <div className="max-h-[280px] space-y-1 overflow-y-auto">
              {list.map((row) => {
                const active = row.month === month;
                return (
                  <button
                    key={row.month}
                    type="button"
                    onClick={() => pick(row.month)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2 text-start transition-colors",
                      active ? "bg-brand-soft text-brand-deep" : "text-ink hover:bg-[#FFF4EC]",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[12px] font-bold">{monthTitle(row.month)}</span>
                      <span className="block text-[10px] text-ink-faint">
                        {row.count ? `${row.count} عملية` : "لا كشف مستورد"}
                      </span>
                    </span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-brand" />}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}