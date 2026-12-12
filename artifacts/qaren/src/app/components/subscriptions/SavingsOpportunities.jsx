// Adapted for ريال+: on a phone each name takes its own line (a catalogue plan's name is a sentence, and two
// names side by side were cut to a few letters).
import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
import { money } from "@/app/lib/format";
import { monthlyOf } from "@/app/lib/subscription-metrics";

export default function SavingsOpportunities({ rows, savingTotal, onFindCheaper, onFindSavings, busy }) {
  return (
    <section className="rounded-[34px] border-2 border-[#d9c9f0] bg-white p-7 shadow-[0_14px_40px_rgba(107,63,160,0.12)] sm:px-9">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold text-ink-faint">بدائل أرخص</p>
          <h2 className="mt-1 text-[22px] font-black text-ink sm:text-[24px]">ادفع أقل مقابل الشيء نفسه</h2>
          <p className="mt-1.5 max-w-[54ch] text-[13px] leading-[1.7] text-ink-soft">
            {savingTotal > 0
              ? "التحويل إلى الخطط الأرخص التي وجدناها يوفّر في جيبك:"
              : "نقارن كل اشتراك متكرر بخطط أرخص متاحة في السعودية."}
          </p>
          {savingTotal > 0 && (
            <div className="mt-3 inline-flex items-baseline gap-2 rounded-[20px] bg-[#EDC9AF] px-4 py-2 [animation:bloom_2.4s_ease-out_both]">
              <b className="num text-[26px] font-black leading-[1.1] text-ink">{money(savingTotal)}</b>
              <span className="text-[12.5px] font-bold text-ink">توفير سنوي متاح</span>
            </div>
          )}
        </div>
        <button type="button" onClick={onFindSavings} disabled={busy} className="btn-coral focus-ring shrink-0">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {busy ? "جارٍ المقارنة…" : "ابحث عن التوفير"}
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="mt-5 rounded-[20px] bg-[#F6F1FC] px-4 py-4 text-[13px] leading-[1.8] text-ink-soft">
          لم تتم أي مقارنة بعد. شغّل الفحص وسنسعّر خططاً أرخص لخدماتك الأغلى.
        </p>
      ) : (
        <div className="mt-5 space-y-3">
          {rows.slice(0, 5).map(({ sub, best }) => (
            <div
              key={sub.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[22px] bg-[#F6F1FC] px-4 py-4 sm:flex-nowrap sm:gap-4"
            >
              <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                <b className="block text-[14px] font-extrabold text-ink sm:truncate">{sub.name}</b>
                <small className="num text-[12px] text-ink-faint">
                  {money(monthlyOf(sub), { decimals: 2 })} / شهر حالياً
                </small>
              </div>
              <ArrowLeft className="hidden h-[22px] w-[22px] shrink-0 text-brand sm:block" strokeWidth={2.6} />
              <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                <b className="block text-[14px] font-extrabold text-brand-deep sm:truncate">{best.name}</b>
                <small className="num text-[12px] text-ink-faint">
                  {Number(best.price) > 0 ? `${money(best.price, { decimals: 2 })} / شهر` : "بدون دفع إضافي"}
                </small>
              </div>
              <span className="chip shrink-0 bg-[#F6E6D9] text-[#6B4A2B]">
                يوفّر {money(best.savings_per_year)}/سنة
              </span>
              <button
                type="button"
                onClick={() => onFindCheaper(sub)}
                className="focus-ring shrink-0 rounded-full bg-white px-4 py-2 text-[12.5px] font-bold text-brand-deep shadow-[0_2px_8px_rgba(43,27,74,0.1)] transition-colors hover:bg-brand hover:text-white active:bg-[#4f2c7d]"
              >
                عرض الخيارات
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}