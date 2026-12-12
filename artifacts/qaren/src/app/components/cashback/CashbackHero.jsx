import { ReceiptText, Wallet } from "lucide-react";
import { money } from "@/app/lib/format";

export default function CashbackHero({ earned, count, onClaim }) {
  return (
    <section className="relative overflow-hidden rounded-[30px] bg-ink px-6 py-7 text-white sm:px-9 sm:py-9">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 -top-24 h-[280px] w-[280px] rounded-full bg-brand/45 blur-[70px]"
      />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[10.5px] font-extrabold tracking-[0.06em] text-white/80">
            <Wallet className="h-3 w-3" /> CASH BACK
          </span>
          <h1 className="mt-3 text-[30px] font-black leading-[1.15] sm:text-[40px]">كاش باك من فاتورتك</h1>
          <p className="mt-2 max-w-[48ch] text-[13px] leading-[1.8] text-white/70">
            ارفع صورة فاتورة من أحد شركائنا القريبين، نقرأ المبلغ ونحوّل لك 5–20% مباشرة إلى حساب هدفك.
          </p>
        </div>

        <div className="shrink-0 sm:text-end">
          <p className="num text-[38px] font-black leading-none sm:text-[44px]">{money(earned, { decimals: 2 })}</p>
          <p className="mt-1.5 text-[11.5px] font-semibold text-white/60">من {count} فاتورة مرفوعة</p>
          <button
            type="button"
            onClick={onClaim}
            className="focus-ring mt-4 inline-flex items-center gap-2 rounded-full bg-brand px-5 py-3 text-[13px] font-bold text-white shadow-[0_10px_24px_rgba(107,63,160,0.4)] transition-colors hover:bg-[#5c3490]"
          >
            <ReceiptText className="h-4 w-4" /> ارفع فاتورة
          </button>
        </div>
      </div>
    </section>
  );
}