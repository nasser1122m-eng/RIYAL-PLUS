import { Link } from "@/app/shim/router";
import { Loader2, Repeat, Wand2 } from "lucide-react";
import { money } from "@/app/lib/format";

export default function AlternativesFound({ subscriptions, onSearch, searching }) {
  const { opportunities, savings, pending, activeCount } = subscriptions;

  return (
    <section className="panel flex flex-col p-6 sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-black text-ink">خطط أرخص لاشتراكاتك</h2>
          <p className="mt-1 text-[12px] leading-[1.7] text-ink-soft">
            {activeCount
              ? `${activeCount} اشتراكاً نشطاً — نقارن كل واحد بخطة تغطي نفس الحاجة بسعر أقل.`
              : "لا اشتراكات نشطة بعد — افحص عملياتك لنجدها."}
          </p>
        </div>
        {savings > 0 && <span className="chip shrink-0 bg-mint-soft text-mint">+{money(savings)}/سنة</span>}
      </div>

      <div className="mt-4 space-y-2.5">
        {opportunities.map((row) => (
          <article key={row.id} className="rounded-[20px] border border-ink/[0.06] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-[12.5px] font-bold text-ink">{row.name}</p>
              <p className="num shrink-0 text-[12px] font-bold text-mint">+{money(row.savings)}/سنة</p>
            </div>
            <p className="mt-1 text-[11.5px] text-ink-soft">
              <span className="num">{money(row.monthly)}</span> شهرياً ← <span className="font-semibold text-ink">{row.alternative}</span>{" "}
              <span className="num">({money(row.price)})</span>
            </p>
          </article>
        ))}

        {opportunities.length === 0 && (
          <p className="rounded-[20px] bg-[#F6F1FC] px-4 py-3.5 text-[12px] leading-[1.8] text-ink-soft">
            {pending > 0
              ? "لم نقارن خططك بعد — سيبدأ البحث تلقائياً بعد لحظات."
              : "لا بدائل أرخص معروفة حالياً. سنحدّث المقارنة مع كل اشتراك جديد."}
          </p>
        )}
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
        <button type="button" onClick={onSearch} disabled={searching || pending === 0} className="btn-coral focus-ring">
          {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
          {searching ? "نقارن الخطط…" : pending > 0 ? `ابحث عن بدائل (${pending})` : "كل اشتراكاتك مقارنة"}
        </button>
        <Link to="/subscriptions" className="btn-soft focus-ring">
          <Repeat className="h-3.5 w-3.5" /> إدارة الاشتراكات
        </Link>
      </div>
    </section>
  );
}