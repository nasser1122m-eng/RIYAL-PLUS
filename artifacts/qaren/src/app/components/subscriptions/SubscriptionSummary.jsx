import { CalendarClock } from "lucide-react";
import { money } from "@/app/lib/format";

function Seal() {
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className="seal-spin pointer-events-none absolute left-[30px] top-[26px] z-0 h-[96px] w-[96px]"
    >
      <g fill="#FFD98A">
        <polygon points="50,2 56,18 72,8 72,26 90,24 82,40 98,50 82,60 90,76 72,74 72,92 56,82 50,98 44,82 28,92 28,74 10,76 18,60 2,50 18,40 10,24 28,26 28,8 44,18" />
      </g>
      <circle cx="50" cy="50" r="28" fill="#F36B4F" />
      <path
        d="M38 52l8 8 16-18"
        stroke="#FFD98A"
        strokeWidth="6"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function SubscriptionSummary({ totals, next }) {
  return (
    <section className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
      <div className="relative overflow-hidden rounded-[34px] bg-brand p-8 text-on-brand shadow-[0_20px_50px_rgba(243,107,79,0.35)] [animation:bloom_2.4s_ease-out_both] sm:p-9">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-[110px] -left-[60px] h-[300px] w-[300px] rounded-full bg-[radial-gradient(#ffd98a88,transparent_70%)]"
        />
        <Seal />
        <p className="relative z-10 text-[13px] font-extrabold opacity-85">بدائل أرخص</p>
        <p className="num relative z-10 mt-2.5 text-[54px] font-black leading-[1.1] sm:text-[84px]">
          {money(totals.savings)}
        </p>
        <div className="relative z-10 mt-3.5 flex flex-wrap gap-2.5">
          <span className="chip bg-[#FFD98A] text-ink">
            {totals.savings > 0 ? "توفير سنوي متاح" : "لا بدائل جاهزة بعد"}
          </span>
          <span className="chip bg-white/20 text-white">{money(totals.potential)}/سنة معرّضة للهدر</span>
          <span className="chip bg-ink/25 text-white">{totals.flagged} تحتاج مراجعة</span>
        </div>
      </div>

      <div className="grid gap-5">
        <div className="panel flex flex-col justify-center p-7">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-extrabold text-ink-faint">الاشتراكات الشهرية</p>
            <span className="chip bg-brand-soft text-brand-deep">نشطة · {totals.count}</span>
          </div>
          <p className="num mt-2 text-[38px] font-black leading-[1.15] text-ink">
            {money(totals.monthly, { decimals: 2 })}
          </p>
          <p className="mt-1 text-[15px] text-ink-soft">
            ما يعادل <b className="text-ink">{money(totals.annual)}</b> سنوياً
          </p>
        </div>

        <div className="panel flex items-center gap-3 p-6">
          <CalendarClock className="h-[22px] w-[22px] shrink-0 text-brand" strokeWidth={2.2} />
          {next ? (
            <p className="min-w-0 text-[15px] leading-[1.6] text-ink-soft">
              <b className="text-ink">{next.name}</b> · {money(next.amount, { decimals: 2 })} ·{" "}
              {next.days <= 0 ? "يتجدد اليوم" : `بعد ${next.days} ${next.days === 1 ? "يوم" : "أيام"}`}
            </p>
          ) : (
            <p className="min-w-0 text-[15px] leading-[1.6] text-ink-soft">لا يوجد تجديد قادم مسجّل بعد.</p>
          )}
        </div>
      </div>
    </section>
  );
}