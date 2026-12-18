import { Ban, Check, Clock, Moon, MoreHorizontal, Pencil, Sparkles, TrendingUp } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/app/components/ui/dropdown-menu";
import { daysUntil, fmtDate, money } from "@/app/lib/format";
import { monthlyOf } from "@/app/lib/subscription-metrics";
import { cn } from "@/app/lib/utils";

const STATUS_STYLE = {
  active: "bg-[#FFE9B8] text-[#8A5A00]",
  snoozed: "bg-[#FFF0C9] text-[#8A5A00]",
  cancelled: "bg-[#F3E8E1] text-ink-soft",
  switched: "bg-brand-soft text-brand-deep",
};

const STATUS_LABEL = { active: "نشطة", snoozed: "مؤجلة", cancelled: "ملغاة", switched: "مبدّلة" };
const CYCLE_LABEL = { monthly: "شهري", yearly: "سنوي", weekly: "أسبوعي" };
const CYCLE_PERIOD = { monthly: "شهرياً", yearly: "سنوياً", weekly: "أسبوعياً" };

export default function SubscriptionRow({ sub, alternative, onConfirm, onSnooze, onCancel, onFindCheaper, onEdit }) {
  const daysSinceUse = sub.last_used_date ? -daysUntil(sub.last_used_date) : null;
  const unused = daysSinceUse != null && daysSinceUse >= 45;
  const increased = Number(sub.price_increase_pct) >= 3;
  const renewalIn = sub.next_renewal ? daysUntil(sub.next_renewal) : null;
  const isActive = sub.status === "active";

  return (
    <article className="flex flex-col gap-3.5 rounded-[28px] border border-ink/[0.06] bg-white p-[22px] shadow-[0_10px_28px_rgba(56,45,54,0.08)]">
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[18px] font-black text-ink">{sub.name}</h3>
            <span className={cn("chip", STATUS_STYLE[sub.status] || STATUS_STYLE.active)}>
              {STATUS_LABEL[sub.status] || sub.status}
            </span>
            {!sub.confirmed && isActive && <span className="chip bg-[#F3E8E1] text-ink-soft">تحتاج مراجعة</span>}
          </div>
          <p className="mt-1.5 text-[12px] leading-[1.6] text-ink-faint">
            {CYCLE_LABEL[sub.cycle] || sub.cycle} · {sub.next_renewal ? `يتجدد ${fmtDate(sub.next_renewal)}` : "بدون تاريخ تجديد"}
            {isActive && renewalIn != null && renewalIn >= 0 && ` · بعد ${renewalIn} أيام`}
          </p>
        </div>
        <div className="shrink-0 text-start">
          <b className="num text-[22px] font-black leading-none text-ink">{money(sub.amount, { decimals: 2 })}</b>
          <small className="mt-1 block text-[11px] text-ink-faint">{CYCLE_PERIOD[sub.cycle] || "شهرياً"}</small>
          {sub.cycle !== "monthly" && (
            <small className="num block text-[11px] text-ink-faint">≈ {money(monthlyOf(sub), { decimals: 2 })} شهرياً</small>
          )}
        </div>
      </div>

      {alternative && isActive && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[20px] bg-[#FFE9B8] px-3.5 py-3">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold text-[#8A5A00]">بديل أرخص جاهز</p>
            <h4 className="truncate text-[14px] font-extrabold text-ink">{alternative.name}</h4>
            <small className="num text-[12px] text-ink-soft">
              {money(alternative.price, { decimals: 2 })} شهرياً بدلاً من {money(monthlyOf(sub), { decimals: 2 })}
            </small>
          </div>
          <div className="flex items-center gap-2">
            <b className="num text-[13px] font-extrabold text-brand-deep">{money(alternative.savings_per_year)}/سنة</b>
            <button
              type="button"
              onClick={() => onFindCheaper(sub)}
              className="focus-ring rounded-full bg-white px-4 py-2 text-[12.5px] font-bold text-brand-deep shadow-[0_2px_8px_rgba(56,45,54,0.1)] transition-colors hover:bg-brand hover:text-white"
            >
              بدّل الآن
            </button>
          </div>
        </div>
      )}

      {(unused || increased) && isActive && (
        <div className="flex flex-wrap gap-2">
          {increased && (
            <span className="chip bg-[#FFF0C9] text-[#8A5A00]">
              <TrendingUp className="h-3.5 w-3.5" /> ارتفع السعر {Math.round(sub.price_increase_pct)}%
            </span>
          )}
          {unused && (
            <span className="chip bg-[#FDE0E4] text-[#B32348]">
              <Clock className="h-3.5 w-3.5" /> لا نشاط منذ {daysSinceUse} يوماً
            </span>
          )}
        </div>
      )}

      <div className="mt-auto flex items-center gap-2">
        {isActive && (
          <button
            type="button"
            onClick={() => onFindCheaper(sub)}
            className="focus-ring flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-[12.5px] font-bold text-white transition-colors hover:bg-[#e55a3d] active:bg-[#d14d32]"
          >
            <Sparkles className="h-3.5 w-3.5" /> {alternative ? "خيارات أرخص" : "ابحث عن أرخص"}
          </button>
        )}
        {isActive && !sub.confirmed && (
          <button
            type="button"
            onClick={() => onConfirm(sub)}
            className="focus-ring flex items-center gap-1.5 rounded-full bg-[#FFF4EC] px-3.5 py-2 text-[12.5px] font-bold text-ink-soft transition-colors hover:bg-[#FFE9B8] hover:text-[#8A5A00]"
          >
            <Check className="h-3.5 w-3.5" /> تأكيد
          </button>
        )}
        {!isActive && sub.status === "snoozed" && (
          <button
            type="button"
            onClick={() => onConfirm(sub)}
            className="focus-ring flex items-center gap-1.5 rounded-full bg-[#FFF4EC] px-3.5 py-2 text-[12.5px] font-bold text-ink-soft transition-colors hover:bg-[#FFE9B8] hover:text-[#8A5A00]"
          >
            <Check className="h-3.5 w-3.5" /> استئناف
          </button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="خيارات أخرى"
              className="focus-ring ms-auto grid h-[34px] w-[34px] place-items-center rounded-full text-ink-faint transition-colors hover:bg-[#FFF4EC] hover:text-ink"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[176px] rounded-2xl">
            <DropdownMenuItem onSelect={() => onEdit(sub)}>
              <Pencil className="me-2 h-3.5 w-3.5" /> تعديل التفاصيل
            </DropdownMenuItem>
            {isActive && (
              <>
                <DropdownMenuItem onSelect={() => onSnooze(sub)}>
                  <Moon className="me-2 h-3.5 w-3.5" /> تأجيل
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => onCancel(sub)} className="text-rose focus:text-rose">
                  <Ban className="me-2 h-3.5 w-3.5" /> إلغاء الاشتراك
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </article>
  );
}