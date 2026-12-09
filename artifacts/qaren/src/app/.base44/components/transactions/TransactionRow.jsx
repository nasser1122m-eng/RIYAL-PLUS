import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { categoryMeta } from "@/app/lib/categories";
import { fmtDate, money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

export default function TransactionRow({ tx, showDate }) {
  const meta = categoryMeta(tx.category);
  const Icon = meta.Icon;
  const income = tx.type === "income";

  return (
    <div className="flex items-center gap-3 py-3">
      <span className="relative shrink-0">
        <span
          className="grid h-11 w-11 place-items-center rounded-[16px] ring-1 ring-inset ring-ink/[0.07]"
          style={{ background: meta.tint }}
        >
          <Icon className="h-[19px] w-[19px]" style={{ color: meta.ink }} strokeWidth={2.2} />
        </span>
        <span
          className={cn(
            "absolute -bottom-1 -left-1 grid h-[18px] w-[18px] place-items-center rounded-full ring-2 ring-white",
            income ? "bg-[#0F7B4E]" : "bg-ink-soft",
          )}
        >
          {income ? (
            <ArrowDownLeft className="h-2.5 w-2.5 text-white" strokeWidth={3} />
          ) : (
            <ArrowUpRight className="h-2.5 w-2.5 text-white" strokeWidth={3} />
          )}
        </span>
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-bold text-ink">{tx.merchant}</p>
        <p className="truncate text-[11px] text-ink-faint">
          <span style={{ color: meta.ink }}>{meta.label}</span>
          {showDate && tx.date ? ` · ${fmtDate(tx.date)}` : ""}
        </p>
      </div>

      <p className={cn("num shrink-0 text-[13.5px] font-extrabold", income ? "text-[#8A5A00]" : "text-ink")}>
        {income ? "+" : "−"}
        {money(tx.amount, { decimals: 2 })}
      </p>
    </div>
  );
}