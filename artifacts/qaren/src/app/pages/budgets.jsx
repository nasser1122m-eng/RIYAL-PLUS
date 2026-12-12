import { useState } from "react";
import { createFileRoute } from "@/app/shim/router";
import { AlertTriangle, ChevronLeft, Plus } from "lucide-react";
import BudgetDialog from "@/app/components/budgets/BudgetDialog";
import PageHeader from "@/app/components/PageHeader";
import SpendRing from "@/app/components/SpendRing";
import { useServerData } from "@/app/hooks/useServerData";
import { categoryMeta } from "@/app/lib/categories";
import { money } from "@/app/lib/format";
import { getBudgets } from "@/app/lib/server-fns";
import { cn } from "@/app/lib/utils";

export const Route = createFileRoute("/_authed/budgets")({
  ssr: false,
  head: () => ({ meta: [{ title: "الميزانيات · ريال+" }] }),
  component: BudgetsPage,
});

const TONES = { over: "#B32348", near: "#6B4A2B", ok: "#6B3FA0", none: "#E2D8F3" };

export function BudgetsPage({ embedded = false }) {
  const { data, loading, reload } = useServerData(getBudgets, {});
  const [editing, setEditing] = useState(null);

  const rows = data?.rows ?? [];
  const totals = data?.totals ?? { spent: 0, limit: 0 };
  const daily = data?.daily;
  const overallPct = totals.limit ? Math.round((totals.spent / totals.limit) * 100) : 0;
  const alerts = rows.filter((row) => row.status === "over" || row.status === "near");

  return (
    <div className="space-y-5">
      {!embedded && (
        <PageHeader
          title="الميزانيات"
          subtitle="سقف لكل فئة، يُتابع مقابل إنفاق الشهر الفعلي. ننبّهك عند 80% ومرة أخرى عند التجاوز."
        />
      )}

      <section className="flex flex-wrap items-center gap-6 rounded-[34px] border border-ink/[0.06] bg-white p-7 shadow-soft">
        <SpendRing value={overallPct} size={92} stroke={9} tone={overallPct >= 100 ? TONES.over : TONES.ok}>
          <span className="num text-[16px] font-black text-ink">{overallPct}%</span>
        </SpendRing>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-extrabold text-ink-faint">{data?.monthTitle || "هذا الشهر"}</p>
          <p className="num mt-1 text-[28px] font-black leading-none text-ink">
            {money(totals.spent)} <span className="text-[13px] font-medium text-ink-faint">من {money(totals.limit)}</span>
          </p>
          <p className="mt-1.5 text-[12.5px] leading-[1.7] text-ink-soft">
            {totals.limit
              ? `متبقٍ ${money(Math.max(0, totals.limit - totals.spent))} في ميزانياتك`
              : "لا توجد ميزانيات بعد — اختر فئة أدناه"}
          </p>
        </div>

        {daily && daily.limit > 0 && (
          <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-ink/[0.06] pt-4">
            <p className="text-[12px] text-ink-soft">
              <span className="font-semibold text-ink">متبقٍ للإنفاق اليوم</span> · {money(daily.spentToday)} أُنفقت اليوم ·{" "}
              باقٍ {daily.daysLeft} {daily.daysLeft === 1 ? "يوم" : "أيام"}
            </p>
            <p className={cn("num text-[17px] font-bold", daily.status === "over" ? "text-rose" : "text-brand")}>
              {money(daily.todayLeft)}
              {daily.allowance > 0 && (
                <span className="ms-1.5 text-[11px] font-medium text-ink-faint">من {money(daily.allowance)}</span>
              )}
            </p>
          </div>
        )}
      </section>

      {alerts.length > 0 && (
        <section className="rounded-[30px] border-2 border-[#d9c9f0] bg-[#F6F1FC] p-5">
          <p className="flex items-center gap-2 text-[12.5px] font-extrabold text-[#4A2A7A]">
            <AlertTriangle className="h-4 w-4" /> {alerts.length} {alerts.length === 1 ? "ميزانية تحتاج" : "ميزانيات تحتاج"} انتباهك
          </p>
          <ul className="mt-2 space-y-1">
            {alerts.map((row) => (
              <li key={row.category} className="text-[11.5px] text-ink-soft">
                <span className="font-semibold text-ink">{categoryMeta(row.category).label}</span>{" "}
                {row.status === "over"
                  ? `تجاوزت الحد بـ ${money(row.spent - row.limit)}`
                  : `بلغت ${row.pct}% — متبقٍ ${money(row.limit - row.spent)}`}
              </li>
            ))}
          </ul>
        </section>
      )}

      {loading && (
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="h-[104px] animate-pulse rounded-[26px] bg-white/70" />
          ))}

        </div>
      )}

      {!loading && (
        <div className="grid gap-3 sm:grid-cols-2">
          {rows.map((row) => {
            const meta = categoryMeta(row.category);
            const Icon = meta.Icon;
            return (
              <button
                key={row.category}
                type="button"
                onClick={() => setEditing(row)}
                className="flex items-center gap-4 rounded-[26px] border border-ink/[0.06] bg-white p-5 text-start shadow-[0_10px_28px_rgba(43,27,74,0.08)] transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-lift"
              >
                <SpendRing value={row.pct} size={56} stroke={6} tone={TONES[row.status] || TONES.none}>
                  <Icon className="h-4 w-4" style={{ color: meta.ink }} />
                </SpendRing>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                    {meta.label}
                    {row.status === "over" && <span className="chip bg-rose-soft text-rose">تجاوز</span>}
                    {row.status === "near" && <span className="chip bg-sun-soft text-sun">قريب من الحد</span>}
                  </p>
                  <p className="num mt-0.5 text-[11.5px] text-ink-soft">
                    {money(row.spent)} {row.limit ? `من ${money(row.limit)}` : "أُنفق هذا الشهر"}
                  </p>
                  <p className={cn("mt-1 text-[10.5px] font-semibold", row.limit ? "text-ink-faint" : "text-brand")}>
                    {row.limit ? `${row.pct}% مستخدم` : "حدّد سقفاً"}
                  </p>
                </div>
                {row.limit ? (
                  <ChevronLeft className="h-4 w-4 shrink-0 text-ink-faint" />
                ) : (
                  <Plus className="h-4 w-4 shrink-0 text-brand" />
                )}
              </button>
            );
          })}
        </div>
      )}

      <BudgetDialog open={Boolean(editing)} onOpenChange={(value) => !value && setEditing(null)} row={editing} onSaved={reload} />
    </div>
  );
}