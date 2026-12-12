import { categoryMeta } from "@/app/lib/categories";
import { money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

export default function HabitSummary({ categories = [], totals }) {
  const total = Number(totals?.spent || 0);
  const top = categories[0];
  const over = totals?.budgetLimit > 0 && totals?.budgetSpent > totals?.budgetLimit;
  const left = Math.max(0, Number(totals?.budgetLimit || 0) - Number(totals?.budgetSpent || 0));

  return (
    <section className="panel p-7">
      <p className="text-[11px] font-extrabold text-ink-faint">عاداتك هذا الشهر</p>

      <p className="mt-2 text-[14px] leading-[1.9] text-ink">
        أنفقت <span className="num font-bold">{money(total)}</span>
        {top && total > 0 ? (
          <>
            {" "}وأكثر ما تدفع عليه <span className="font-bold">{categoryMeta(top.category).label}</span> بنسبة{" "}
            <span className="num font-bold">{Math.round((top.spent / total) * 100)}%</span>.
          </>
        ) : (
          "."
        )}
      </p>

      {categories.length > 0 && (
        <ul className="mt-4 space-y-2.5">
          {categories.map((row) => {
            const meta = categoryMeta(row.category);
            const Icon = meta.Icon;
            const share = total ? Math.round((row.spent / total) * 100) : 0;
            return (
              <li key={row.category}>
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="flex min-w-0 items-center gap-1.5 font-semibold text-ink">
                    <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: meta.ink }} />
                    <span className="truncate">{meta.label}</span>
                  </span>
                  <span className="num shrink-0 text-ink-soft">
                    {money(row.spent)} <span className="text-ink-faint">· {share}%</span>
                  </span>
                </div>
                <div className="mt-1.5 h-[7px] overflow-hidden rounded-full bg-[#F6F1FC]">
                  <div className="h-full rounded-full" style={{ width: `${share}%`, background: meta.ink }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {totals?.budgetLimit > 0 && (
        <p className={cn("mt-4 border-t border-ink/[0.06] pt-3 text-[11.5px]", over ? "text-rose" : "text-ink-soft")}>
          {over
            ? `تجاوزت ميزانياتك بـ ${money(totals.budgetSpent - totals.budgetLimit)}`
            : `متبقٍ ${money(left)} في ميزانياتك`}
        </p>
      )}
    </section>
  );
}