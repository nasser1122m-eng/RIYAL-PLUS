// ريال+: the offer of the full version, opened by a press on anything locked in the free one (1 Jan 2027).
// The words under the price are the journey's own: the payment is not open, the press is counted (no name, no
// figure), and the full version opens at no cost. The golden guarantee stands under the price as it does there.
import { useEffect, useState } from "react";
import { Check, Lock, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { PRICE, count } from "@/app/lib/journey";
import { onUpgradeAsked, openFull } from "@/app/lib/tier";

const OPENS = ["أي بطاقات تاخذ، ووين تدفع بكل وحدة", "الباقة الأرخص لكل التزام، وكيف تبدّل لها"];

export default function UpgradeSheet() {
  const [from, setFrom] = useState(null);
  const [pressed, setPressed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(
    () =>
      onUpgradeAsked((where) => {
        setPressed(false);
        setFrom(where || "app");
      }),
    [],
  );
  const open = async () => {
    setBusy(true);
    try {
      await openFull();
      setFrom(null);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={Boolean(from)} onOpenChange={(value) => !value && setFrom(null)}>
      <DialogContent className="rph-sheet rp-light max-h-[92vh] overflow-y-auto rounded-[26px] sm:max-w-[440px]" data-testid="upgrade-sheet" data-from={from || ""}>
        {pressed ? (
          <div className="text-center" data-testid="upgrade-not-open">
            <DialogHeader>
              <DialogTitle className="text-[20px] font-bold tracking-tight">الدفع ما فتح بعد</DialogTitle>
              <DialogDescription className="text-[15px] leading-[1.85] text-ink-soft">لأنك من أوائل اللي جرّبوا ريال+، النسخة الكاملة مفتوحة لك بدون مقابل. ما أخذنا منك أي مبلغ ولا بيانات دفع.</DialogDescription>
            </DialogHeader>
            <button type="button" disabled={busy} onClick={open} className="btn-coral focus-ring mt-4 min-h-[50px] w-full text-[15px]" data-testid="upgrade-open">
              افتحها لي
            </button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="text-[20px] font-bold tracking-tight">النسخة الكاملة</DialogTitle>
              <DialogDescription className="text-[13px] leading-[1.8] text-ink-soft">تفتح لك اللي مقفول في نسختك المجانية:</DialogDescription>
            </DialogHeader>
            <ul className="space-y-2" aria-label="اللي تفتحه النسخة الكاملة">
              {OPENS.map((line) => (
                <li key={line} className="flex items-center gap-3 rounded-[16px] bg-[#FFF4EC] px-4 py-3 text-[15px] font-bold text-ink">
                  <Lock className="h-4 w-4 shrink-0 text-brand-deep" aria-hidden="true" />
                  {line}
                </li>
              ))}
              <li className="flex items-center gap-3 px-4 text-[13px] leading-[1.8] text-ink-soft">
                <Check className="h-4 w-4 shrink-0 text-brand-deep" aria-hidden="true" />
                واللي عندك في المجانية يبقى كما هو.
              </li>
            </ul>
            <button
              type="button"
              onClick={() => {
                // Counted as the journey's own button is: the name of the press and where it was, nothing of his.
                count("plus_offer_tap", { step: "app", from });
                setPressed(true);
              }}
              className="btn-coral focus-ring min-h-[50px] w-full text-[15px]"
              data-testid="upgrade-pay"
            >
              افتح النسخة الكاملة بـ {PRICE} ريال
            </button>
            {/* the owner's words, under the payment (30 Nov 2026, and again 23 Dec 2026) */}
            <p className="flex items-center justify-center gap-2.5 rounded-[16px] border border-[#FFD98A] bg-[#FFF6DC] px-4 py-3 text-[13px] leading-[1.7] text-ink" data-testid="upgrade-guarantee">
              <ShieldCheck className="h-5 w-5 shrink-0 text-[#B8860B]" aria-hidden="true" />
              <span>
                <b>ضمان ذهبي:</b> إذا ما وفّرنا عليك، ترجع لك فلوسك.
              </span>
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
