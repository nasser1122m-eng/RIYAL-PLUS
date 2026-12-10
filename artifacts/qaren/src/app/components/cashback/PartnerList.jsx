import { CATEGORIES } from "@/app/lib/cashback-meta";
import { cn } from "@/app/lib/utils";

export default function PartnerList({ partners, category, onCategory, onPick, onFocus }) {
  return (
    <section className="panel flex flex-col p-4">
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => onCategory("all")}
          className={cn(
            "focus-ring shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-bold transition-colors",
            category === "all" ? "bg-brand text-white" : "bg-[#FFF4EC] text-ink-soft hover:bg-[#FFE9B8]",
          )}
        >
          الكل
        </button>
        {CATEGORIES.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => onCategory(key)}
            className={cn(
              "focus-ring shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-bold transition-colors",
              category === key ? "bg-brand text-white" : "bg-[#FFF4EC] text-ink-soft hover:bg-[#FFE9B8]",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-3 max-h-[420px] divide-y divide-ink/[0.06] overflow-y-auto pe-1">
        {partners.map((partner) => (
          <div key={partner.id} className="flex items-center gap-3 py-3">
            <button type="button" onClick={() => onFocus(partner)} className="min-w-0 flex-1 text-start">
              <p className="truncate text-[13px] font-bold text-ink">{partner.name_ar}</p>
              <p className="mt-0.5 truncate text-[10.5px] font-semibold text-ink-faint">
                {partner.address_ar || partner.city}
                {partner.distance != null ? ` · ${partner.distance} كم` : ""}
              </p>
            </button>
            <span className="chip shrink-0 bg-[#E9F7EF] px-2.5 py-1 text-[11px] text-[#0F7B4E]">
              {partner.cashback_pct}%
            </span>
            <button
              type="button"
              onClick={() => onPick(partner)}
              className="focus-ring shrink-0 rounded-full bg-ink px-3 py-1.5 text-[10.5px] font-bold text-white transition-colors hover:bg-ink/85"
            >
              فاتورة
            </button>
          </div>
        ))}

        {partners.length === 0 && (
          <p className="py-8 text-center text-[12px] font-semibold text-ink-faint">لا شركاء في هذه الفئة بعد.</p>
        )}
      </div>
    </section>
  );
}