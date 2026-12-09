// Adapted for ريال+: the card shows what the statement shows (the month's spending). No balance is read.
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Landmark } from "lucide-react";
import { money } from "@/app/lib/format";
import { cn } from "@/app/lib/utils";

const TYPE_LABEL = { current: "حساب جارٍ", savings: "حساب توفير", credit: "بطاقة ائتمانية" };

export default function AccountSwitcher({ accounts = [], monthTitle = "" }) {
  const [index, setIndex] = useState(0);
  const count = accounts.length;

  useEffect(() => {
    if (index > count - 1) setIndex(0);
  }, [count, index]);

  if (!count) return null;

  const account = accounts[Math.min(index, count - 1)];
  const swap = (step) => setIndex((i) => (i + step + count) % count);

  return (
    <section className="relative overflow-hidden rounded-[34px] bg-ink p-7 text-white shadow-[0_20px_50px_rgba(56,45,54,0.28)] sm:p-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full blur-3xl"
        style={{ background: account.color || "#F36B4F", opacity: 0.38 }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -right-16 h-56 w-56 rounded-full bg-[#FFD98A]/20 blur-3xl"
      />
      <div className="relative flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[11px] font-semibold text-white/60">
          <Landmark className="h-3.5 w-3.5" />
          {account.institution} · {TYPE_LABEL[account.account_type] || "حساب"}
        </p>
        {count > 1 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => swap(-1)}
              aria-label="الحساب السابق"
              className="focus-ring grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => swap(1)}
              aria-label="الحساب التالي"
              className="focus-ring grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <p className="relative mt-4 text-[10.5px] font-bold text-white/45">
        صرفك{monthTitle ? ` في ${monthTitle}` : ""} · {account.rows} عملية
      </p>
      <p className="num relative mt-1.5 text-[42px] font-black leading-none sm:text-[52px]">{money(account.spent)}</p>

      <div className="relative mt-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {accounts.map((item, i) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`عرض ${item.institution}`}
              className={cn("h-1.5 rounded-full transition-all", i === index ? "w-5 bg-white" : "w-1.5 bg-white/30")}
            />
          ))}
        </div>
        <p className="text-[10.5px] text-white/45">
          {count === 1 ? "من كشف حسابك" : `من كشوف ${count} حسابات`}
        </p>
      </div>
    </section>
  );
}