import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";
import { base44 } from "@/app/api/base44Client";
import { cn } from "@/app/lib/utils";
import { cleanMonths, MAX_MONTHS, MIN_MONTHS, monthsOf } from "@/lib/cycle";

const CYCLES = [
  { value: "monthly", label: "شهري" },
  { value: "yearly", label: "سنوي" },
  { value: "weekly", label: "أسبوعي" },
  { value: "months", label: "أخرى" },
];

export default function SubscriptionEditDialog({ subscription, open, onOpenChange, onSaved }) {
  const [amount, setAmount] = useState("");
  const [cycle, setCycle] = useState("monthly");
  const [months, setMonths] = useState("");
  const [renewal, setRenewal] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!subscription) return;
    setAmount(String(subscription.amount ?? ""));
    setCycle(subscription.cycle || "monthly");
    setMonths(String(monthsOf(subscription) ?? ""));
    setRenewal(subscription.next_renewal || "");
  }, [subscription?.id, open]);

  const stopped = subscription?.status === "cancelled" || subscription?.status === "switched";
  const toggle = async () => {
    setBusy(true);
    try {
      await base44.entities.Subscription.update(subscription.id, { status: stopped ? "active" : "cancelled" });
      toast.success(stopped ? `رجّعنا ${subscription.name} لقائمتك` : `علّمنا ${subscription.name} كموقّفة`);
      onOpenChange(false);
      onSaved?.();
    } catch (error) {
      toast.error("تعذّر التحديث", { description: error?.message });
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const price = Number(amount);
    if (!Number.isFinite(price) || price <= 0) {
      toast.error("أدخل مبلغاً أكبر من صفر");
      return;
    }
    const everyMonths = cycle === "months" ? cleanMonths(months) : null;
    if (cycle === "months" && !everyMonths) {
      toast.error(`اكتب عدد الشهور، من ${MIN_MONTHS} إلى ${MAX_MONTHS}`);
      return;
    }
    setBusy(true);
    try {
      await base44.entities.Subscription.update(subscription.id, {
        amount: price,
        cycle,
        every_months: everyMonths ?? undefined,
        next_renewal: renewal || undefined,
      });
      toast.success(`تم تحديث ${subscription.name}`);
      onOpenChange(false);
      onSaved?.();
    } catch (error) {
      toast.error("تعذّر التحديث", { description: error?.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-[26px] sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-extrabold tracking-tight">{subscription?.name}</DialogTitle>
          <DialogDescription className="text-[12.5px]">
            صحّح ما يظهر في كشف بنكك لتبقى حسابات التوفير دقيقة.
          </DialogDescription>
        </DialogHeader>

        <label className="block">
          <span className="eyebrow">المبلغ (ر.س)</span>
          <Input
            type="number"
            step="0.01"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="mt-2 h-11 rounded-2xl font-semibold"
          />
        </label>

        <div className="mt-3">
          <span className="eyebrow">دورة الفوترة</span>
          <div className="mt-2 flex gap-2">
            {CYCLES.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setCycle(option.value)}
                className={cn(
                  "flex-1 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-all",
                  cycle === option.value
                    ? "border-brand bg-brand text-white"
                    : "border-ink/[0.08] bg-white text-ink-soft hover:border-ink/20",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          {cycle === "months" && (
            <label className="mt-3 block">
              <span className="eyebrow">يتكرر كل كم شهر؟</span>
              <Input
                type="number"
                inputMode="numeric"
                min={MIN_MONTHS}
                max={MAX_MONTHS}
                step="1"
                placeholder="مثال: 3"
                value={months}
                onChange={(event) => setMonths(event.target.value)}
                className="mt-2 h-11 rounded-2xl font-semibold"
                data-testid="edit-sub-months"
              />
            </label>
          )}
        </div>

        <label className="mt-3 block">
          <span className="eyebrow">الدفعة الجاية</span>
          <Input
            type="date"
            value={renewal}
            onChange={(event) => setRenewal(event.target.value)}
            className="mt-2 h-11 rounded-2xl"
            data-testid="edit-sub-next"
          />
          <span className="mt-1.5 block text-[11.5px] leading-[1.7] text-ink-soft">على هذا اليوم يطلع الالتزام في تقويمك، وفي كل دفعة بعده.</span>
        </label>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          {/* Adapted for ريال+: he tells us he stopped a payment, or took it back. We stop nothing for him. */}
          <button type="button" onClick={toggle} disabled={busy} className="focus-ring min-h-[44px] rounded-full text-[12.5px] font-bold text-brand-deep" data-testid="sub-toggle">
            {stopped ? "رجّعها لقائمتي" : "وقّفت هذي الدفعة"}
          </button>
          <span className="flex gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            إلغاء
          </Button>
          <Button onClick={save} disabled={busy} className="rounded-full px-5">
            {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null} حفظ
          </Button>
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}