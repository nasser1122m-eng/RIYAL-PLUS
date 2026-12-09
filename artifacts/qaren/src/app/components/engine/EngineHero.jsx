import { Sparkles } from "lucide-react";
import { money } from "@/app/lib/format";

export default function EngineHero({ savings, cardSavings, subscriptionSavings, monthlyAvg }) {
  const stats = [
    { label: "من البطاقات", value: money(cardSavings) },
    { label: "من الاشتراكات", value: money(subscriptionSavings) },
    { label: "إنفاقك الشهري", value: money(monthlyAvg) },
  ];

  return (
    <section className="relative overflow-hidden rounded-[34px] bg-ink p-7 text-white shadow-[0_20px_50px_rgba(56,45,54,0.28)] sm:p-9">
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-60 w-60 rounded-full bg-brand/40 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -left-16 h-56 w-56 rounded-full bg-[#FFD98A]/20 blur-3xl" />

      <div className="relative">
        <p className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-[0.04em] text-[#FFD98A]">
          <Sparkles className="h-3.5 w-3.5" /> نتيجة تحليل عادتك
        </p>
        <p className="num mt-2 text-[44px] font-black leading-[1.05] sm:text-[54px]">{money(savings)}</p>
        <p className="mt-1.5 text-[12.5px] leading-[1.7] text-white/70">
          توفير سنوي تقديري إن اتّبعت التوصيات · عوائد البطاقات حسب شروط البنك
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {stats.map((item) => (
            <div key={item.label} className="rounded-[20px] bg-white/[0.08] px-4 py-3">
              <p className="text-[11px] font-semibold text-white/60">{item.label}</p>
              <p className="num mt-0.5 text-[17px] font-bold">{item.value}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}