import { ExternalLink, MapPin } from "lucide-react";
import { CATEGORIES, CATEGORY_COLOR, CATEGORY_LABEL } from "@/app/lib/cashback-meta";
import { cn } from "@/app/lib/utils";

export default function PartnerDirectory({ partners, category, counts, onCategory, onSelect, selectedId }) {
  return (
    <section className="panel flex flex-col overflow-hidden">
      <div className="flex gap-2 overflow-x-auto border-b border-ink/[0.06] px-4 py-3">
        <Chip active={category === "all"} onClick={() => onCategory("all")} label="الكل" count={counts.all} />
        {CATEGORIES.map((entry) => (
          <Chip
            key={entry.key}
            active={category === entry.key}
            onClick={() => onCategory(entry.key)}
            label={entry.label}
            count={counts[entry.key] ?? 0}
            color={CATEGORY_COLOR[entry.key]}
          />
        ))}
      </div>

      <div className="max-h-[520px] divide-y divide-ink/[0.06] overflow-y-auto pe-1">
        {partners.map((partner, index) => (
          <div
            key={partner.id}
            className={cn(
              "flex items-center gap-3 px-4 py-3 transition-colors",
              selectedId === partner.id ? "bg-[#FFF4EC]" : "hover:bg-[#FFF9F4]",
            )}
          >
            <span
              className="num grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11.5px] font-extrabold text-white"
              style={{ background: CATEGORY_COLOR[partner.category] || "#F36B4F" }}
            >
              {index + 1}
            </span>

            <button type="button" onClick={() => onSelect(partner)} className="min-w-0 flex-1 text-start">
              <p className="truncate text-[13px] font-bold text-ink">{partner.name_ar}</p>
              <p className="mt-0.5 flex items-center gap-1 truncate text-[10.5px] font-semibold text-ink-faint">
                <MapPin className="h-3 w-3 shrink-0" />
                {CATEGORY_LABEL[partner.category] || "شريك"}
                {partner.distance != null ? ` · ${partner.distance} كم` : ""}
              </p>
            </button>

            <span className="chip shrink-0 bg-[#E9F7EF] px-2.5 py-1 text-[11px] text-[#0F7B4E]">{partner.cashback_pct}%</span>

            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${partner.lat},${partner.lng}`}
              target="_blank"
              rel="noreferrer"
              aria-label={`الاتجاهات إلى ${partner.name_ar}`}
              className="focus-ring grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink/[0.06] text-ink-soft transition-colors hover:bg-ink hover:text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        ))}

        {partners.length === 0 && (
          <p className="py-10 text-center text-[12px] font-semibold text-ink-faint">لا شركاء في هذه الفئة بعد.</p>
        )}
      </div>
    </section>
  );
}

function Chip({ active, onClick, label, count, color }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "focus-ring flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-bold transition-colors",
        active ? "bg-brand text-white" : "bg-[#FFF4EC] text-ink-soft hover:bg-[#FFE9B8]",
      )}
    >
      {color && <span className="h-2 w-2 rounded-full" style={{ background: active ? "#fff" : color }} />}
      {label}
      <span className={cn("num text-[10px]", active ? "text-white/80" : "text-ink-faint")}>{count}</span>
    </button>
  );
}