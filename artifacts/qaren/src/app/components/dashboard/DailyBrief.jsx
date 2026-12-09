import { Link } from "@/app/shim/router";
import { money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

export default function DailyBrief({ daily }) {
  if (!daily) return null;

  // A past statement has no daily pace left to plan: show what the month actually cost.
  if (daily.status === "past") {
    const limit = Number(daily.limit || 0);
    const spent = Number(daily.spent || 0);
    const pct = limit ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
    return (
      <section className="panel flex flex-col p-7">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[11px] font-extrabold text-ink-faint">مصروف ميزانيات الشهر</p>
          <span className="chip bg-[#FFE9B8] text-[#8A5A00]">كشف مغلق</span>
        </div>
        <p className="num mt-2.5 text-[40px] font-black leading-[1.1] text-ink">{money(spent)}</p>
        <p className="mt-1.5 text-[12.5px] leading-[1.7] text-ink-soft">
          {limit ? `من ${money(limit)} موزّعة على ميزانياتك · ${pct}%` : "مجموع مصروف الشهر المختار"}
        </p>
        <div className="mt-auto pt-6">
          <div className="h-[9px] overflow-hidden rounded-full bg-[#FFF4EC]">
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2.5 text-[11.5px] text-ink-faint">بدّل الشهر من المحدّد أعلى الشاشة.</p>
        </div>
      </section>
    );
  }

  // Without a monthly budget there is no pace to show: invite the user to set one
  // instead of hiding the card entirely.
  if (!daily.limit) {
    return (
      <section className="panel flex flex-col p-7">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[11px] font-extrabold text-ink-faint">متبقٍ للإنفاق اليوم</p>
          <span className="chip bg-[#FFE9B8] text-[#8A5A00]">بدون ميزانية</span>
        </div>
        <p className="mt-3 text-[19px] font-black leading-[1.35] text-ink">
          حدّد ميزانية شهرية لتعرف كم يتبقى لك كل يوم
        </p>
        <p className="mt-2 text-[12.5px] leading-[1.7] text-ink-soft">
          {money(daily.spentToday)} أُنفقت اليوم · بدون سقف شهري لا يمكننا حساب المتبقي.
        </p>
        <div className="mt-auto pt-6">
          <Link to="/budgets" className="btn-coral focus-ring">
            حدّد ميزانيتك
          </Link>
        </div>
      </section>
    );
  }

  const over = daily.status === "over";
  const allowance = Number(daily.allowance || 0);
  const spent = Number(daily.spentToday || 0);
  const usedPct = allowance ? Math.min(100, Math.round((spent / allowance) * 100)) : 100;

  return (
    <section className="panel flex flex-col p-7">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-extrabold text-ink-faint">متبقٍ للإنفاق اليوم</p>
        <span className={cn("chip", over ? "bg-[#FDE0E4] text-[#B32348]" : "bg-[#FFE9B8] text-[#8A5A00]")}>
          {over ? "تجاوزت الوتيرة" : "على المسار"}
        </span>
      </div>

      <p className={cn("num mt-2.5 text-[40px] font-black leading-[1.1]", over ? "text-[#B32348]" : "text-ink")}>
        {money(daily.todayLeft)}
      </p>
      <p className="mt-1.5 text-[12.5px] leading-[1.7] text-ink-soft">
        {allowance > 0 ? `${money(allowance)} يومياً من ميزانيتك` : "لا يوجد مبلغ يومي متبقٍ هذا الشهر"}
      </p>

      <div className="mt-auto pt-6">
        <div className="flex items-baseline justify-between text-[12px] font-bold">
          <span className="text-ink">{money(spent)} أُنفقت اليوم</span>
          <span className="num text-ink-faint">{usedPct}%</span>
        </div>
        <div className="mt-2 h-[9px] overflow-hidden rounded-full bg-[#FFF4EC]">
          <div
            className={cn("h-full rounded-full transition-all", over ? "bg-[#B32348]" : "bg-brand")}
            style={{ width: `${usedPct}%` }}
          />
        </div>
        <p className="mt-2.5 text-[11.5px] text-ink-faint">
          باقٍ {daily.daysLeft} {daily.daysLeft === 1 ? "يوم" : "أيام"} · متبقٍ {money(daily.left)} من {money(daily.limit)}
        </p>
      </div>
    </section>
  );
}