import { categoryMeta } from "@/app/lib/categories";
import { money, pct } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

export default function HabitProfile({ habits, days }) {
  const stats = [
    { label: "إنفاق شهري", value: money(habits.monthlyAvg) },
    { label: "إنفاق سنوي", value: money(habits.annualSpend) },
    { label: "متوسط العملية", value: money(habits.avgTicket) },
    { label: "حصة الاشتراكات", value: pct(habits.subscriptions.share) },
  ];
  const { trend } = habits;

  return (
    <section className="panel p-6 sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-black text-ink sm:text-[22px]">قراءة عادتك</h2>
          <p className="mt-1 text-[12.5px] leading-[1.7] text-ink-soft">
            {habits.transactionCount} عملية على مدى {habits.months} أشهر · آخر {days} يوماً لتقدير المكافآت
          </p>
        </div>
        {trend.pct != null && (
          <span className={cn("chip", trend.pct > 0 ? "bg-rose-soft text-rose" : "bg-mint-soft text-mint")}>
            {trend.pct > 0 ? "▲" : "▼"} {pct(Math.abs(trend.pct))} عن الشهر الماضي
          </span>
        )}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((item) => (
          <div key={item.label} className="rounded-[20px] bg-[#F6F1FC] px-4 py-3">
            <p className="text-[11px] font-bold text-ink-faint">{item.label}</p>
            <p className="num mt-0.5 text-[16px] font-black text-ink">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 space-y-3">
        {habits.categories.map((row) => {
          const meta = categoryMeta(row.category);
          return (
            <div key={row.category}>
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="flex items-center gap-1.5 font-bold text-ink">
                  <span className="h-2 w-2 rounded-full" style={{ background: meta.ink }} />
                  {meta.label}
                </span>
                <span className="num text-ink-soft">
                  {money(row.monthly)} · {pct(row.share)}
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#F6F1FC]">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.max(4, row.share)}%`, background: meta.ink }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {habits.topMerchants.length > 0 && (
        <div className="mt-6 border-t border-ink/[0.06] pt-4">
          <p className="text-[11px] font-extrabold text-ink-faint">أكبر بنودك المتكررة</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {habits.topMerchants.map((row) => (
              <span key={row.merchant} className="chip bg-[#F6F1FC] text-ink-soft">
                {row.merchant} · {money(row.total)}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}