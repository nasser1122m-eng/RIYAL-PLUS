import { CreditCard, Plus, Sparkles, X } from "lucide-react";
import { money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

const PREFS = [
  { key: "value", label: "أعلى قيمة" },
  { key: "cashback", label: "كاش باك" },
  { key: "miles", label: "أميال" },
  { key: "points", label: "نقاط" },
];

/** Which cards the user carries, and how far the recommended wallet beats them. */
export default function WalletPanel({ data, preference, onPreference, onAdd, onRemove }) {
  if (!data) return null;
  const detected = data.detected ?? [];
  const wallet = data.wallet ?? [];
  const recommended = data.recommendation ?? { net: 0, cards: [] };
  const delta = Number(data.delta || 0);
  const ahead = delta > 0;

  return (
    <section className="panel space-y-5 p-6 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-extrabold text-ink">بطاقاتك الآن</h2>
          <p className="mt-1 text-[12px] leading-[1.7] text-ink-soft">
            نقرأ البطاقة من كشفك، وأي بطاقة أخرى تضيفها يدوياً — والمقارنة تُحسب على إنفاقك الفعلي.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PREFS.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => onPreference(option.key)}
              className={cn(
                "focus-ring rounded-full px-3.5 py-1.5 text-[11.5px] font-bold transition-colors",
                preference === option.key
                  ? "bg-ink text-white"
                  : "bg-[#FFF4EC] text-ink-soft hover:bg-[#FFE9B8] hover:text-[#8A5A00]",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {detected.length > 0 && (
        <div>
          <p className="text-[10.5px] font-extrabold text-ink-faint">مكتشفة من الكشوف</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {detected.map((card) => (
              <span key={card.label} className="chip bg-canvas text-ink">
                <CreditCard className="h-3 w-3 text-brand" /> {card.label}
                <span className="text-[10px] font-semibold text-ink-faint">{money(card.spent)}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between">
          <p className="text-[10.5px] font-extrabold text-ink-faint">محفظتك المسجّلة</p>
          <button
            type="button"
            onClick={onAdd}
            className="focus-ring inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1.5 text-[11px] font-bold text-brand-deep transition-colors hover:bg-[#FFE9B8]"
          >
            <Plus className="h-3 w-3" /> هل لديك بطاقة أخرى؟
          </button>
        </div>
        {wallet.length === 0 ? (
          <p className="mt-2 rounded-[18px] bg-canvas px-4 py-3 text-[11.5px] leading-[1.8] text-ink-soft">
            {detected.length > 0
              ? "اختر بطاقاتك من الكتالوج لنقارنها مع المحفظة المثالية."
              : "لم نجد عمود بطاقة في كشفك — أضف بطاقاتك من الكتالوج لنعرف ما تستخدمه فعلاً."}
          </p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {wallet.map((card) => (
              <span key={card.id} className="chip bg-[#FFE9B8] text-[#8A5A00]">
                {card.name}
                <button
                  type="button"
                  onClick={() => onRemove(card.slug)}
                  aria-label={`إزالة ${card.name}`}
                  className="focus-ring rounded-full p-0.5 transition-colors hover:bg-white/60"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-[20px] bg-canvas px-4 py-3.5">
          <p className="text-[10.5px] font-extrabold text-ink-faint">محفظتك الآن</p>
          <p className="num mt-1 text-[19px] font-black text-ink">{money(data.currentNet)}</p>
          <p className="text-[10.5px] text-ink-soft">صافي العائد سنوياً</p>
        </div>
        <div className="rounded-[20px] bg-canvas px-4 py-3.5">
          <p className="text-[10.5px] font-extrabold text-ink-faint">المحفظة المقترحة</p>
          <p className="num mt-1 text-[19px] font-black text-ink">{money(recommended.net)}</p>
          <p className="text-[10.5px] text-ink-soft">بعد الرسوم السنوية</p>
        </div>
        <div
          className={cn(
            "rounded-[20px] px-4 py-3.5",
            ahead ? "bg-[#FFE9B8]" : "bg-rose-soft",
          )}
        >
          <p className="flex items-center gap-1 text-[10.5px] font-extrabold text-ink-faint">
            <Sparkles className="h-3 w-3 text-brand" /> الفرق
          </p>
          <p className={cn("num mt-1 text-[19px] font-black", ahead ? "text-[#8A5A00]" : "text-rose")}>
            {money(Math.abs(delta), { sign: ahead })}
          </p>
          <p className={cn("text-[10.5px]", ahead ? "text-[#8A5A00]" : "text-rose")}>
            {ahead ? "أكثر سنوياً" : "محفظتك أفضل حالياً"}
          </p>
        </div>
      </div>
    </section>
  );
}