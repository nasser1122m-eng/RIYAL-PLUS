import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/app/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";
import { base44 } from "@/app/api/base44Client";
import { cn } from "@/app/lib/utils";
import { amountInSar, savedPayment, sourceUsd, switchUnit } from "@/lib/subscription-money";
import { estimatedRenewal, nextPayDate, todayIso } from "@/lib/pay-days";
import { cleanMonths, cycleName, MAX_MONTHS, MIN_MONTHS, monthsOf } from "@/lib/cycle";

const CYCLES = [
  { value: "monthly", label: "شهري" },
  { value: "yearly", label: "سنوي" },
  { value: "weekly", label: "أسبوعي" },
  { value: "months", label: "أخرى" },
];
const FOUR_WEEK_CYCLES = [...CYCLES, { value: "four", label: cycleName({ cycle: "four" }) }];

export default function SubscriptionEditDialog({ subscription, open, onOpenChange, onSaved }) {
  const [payment, setPayment] = useState(() => savedPayment(subscription));
  const inUsd = payment.unit === "USD";
  const price = amountInSar(payment.amount, payment.unit);
  const [cycle, setCycle] = useState("monthly");
  const [months, setMonths] = useState("");
  const [renewal, setRenewal] = useState("");
  const [busy, setBusy] = useState(false);
  const calendarDate = subscription && typeof subscription.renewalEstimated === "boolean"
    ? nextPayDate(subscription, todayIso()) : subscription?.next_renewal;
  const sameCycle = cycle === (subscription?.cycle || "monthly") &&
    (cycle !== "months" || cleanMonths(months) === monthsOf(subscription));
  const sameDate = sameCycle && renewal === (calendarDate || "");

  useEffect(() => {
    if (!subscription) return;
    setPayment(savedPayment(subscription));
    setCycle(subscription.cycle || "monthly");
    setMonths(String(monthsOf(subscription) ?? ""));
    setRenewal(calendarDate || "");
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
    if (!price || price >= 10000000) {
      toast.error("تأكّد من المبلغ واكتب منزلتين عشريتين كحد أقصى");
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
        // Keep the original anchor on unrelated edits, including after a short month.
        next_renewal: sameDate ? subscription.next_renewal : renewal || undefined,
        ...(!sameDate && { renewalEstimated: undefined, renewalAnchorDay: undefined }),
        originalUsd: sourceUsd(payment),
        ...(price !== Number(subscription.amount) && { amountEstimated: undefined }),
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
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-[26px] sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="text-[20px] font-extrabold tracking-tight">{subscription?.name}</DialogTitle>
          <DialogDescription className="text-[13px]">
            صحّح ما يظهر في كشف بنكك لتبقى حسابات التوفير دقيقة.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2">
          <label className="min-w-0">
            <span className="eyebrow">قيمة الدفعة</span>
            <Input type="number" dir="ltr" step="0.01" inputMode="decimal" min="0.01"
              data-testid="edit-sub-amount" value={payment.amount}
              onChange={event => setPayment({ ...payment, amount:event.target.value })}
              className="mt-2 h-11 rounded-2xl font-semibold" />
          </label>
          <label className="min-w-0">
            <span className="eyebrow">العملة</span>
            <select className="focus-ring mt-2 block h-11 w-full rounded-2xl border border-ink/15 bg-white px-2 text-[15px] font-semibold"
              data-testid="edit-sub-currency" value={payment.unit} onChange={event => setPayment(switchUnit(payment, event.target.value, subscription?.originalUsd))}>
              <option value="SAR">ريال سعودي</option>
              <option value="USD">دولار أمريكي</option>
            </select>
          </label>
          {inUsd && !!price && (
            <p className="col-span-2 text-[13px] text-ink-soft" data-testid="edit-sub-sar">
              يعادل <bdi>{price.toFixed(2)}</bdi> ر.س تلقائيًا قبل رسوم البطاقة.
            </p>
          )}
          {subscription?.amountEstimated && price === subscription.amount && (
            <p className="col-span-2 text-[13px] text-brand-deep">تقدير من آخر دفعة. ممكن يختلف مبلغ التجديد.</p>
          )}
        </div>

        <div className="mt-3">
          <span className="eyebrow">دورة الفوترة</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {(subscription?.cycle === "four" ? FOUR_WEEK_CYCLES : CYCLES).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setCycle(option.value)}
                className={cn(
                  "flex-1 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-all",
                  option.value === "four" && "basis-full",
                  cycle === option.value
                    ? "border-brand bg-brand text-on-brand"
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
          <span className="mt-1.5 block text-[13px] leading-[1.7] text-ink-soft">
            {sameDate && renewal && typeof subscription?.renewalEstimated === "boolean"
              ? estimatedRenewal(subscription, renewal) ? "موعد تقديري حسب دورة الاشتراك. عدّله إذا اختلف عن فاتورتك." : "موعد التجديد حسب البريد."
              : "على هذا اليوم يطلع الالتزام في تقويمك، وفي كل دفعة بعده."}
          </span>
        </label>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          {/* Adapted for ريال+: he tells us he stopped a payment, or took it back. We stop nothing for him. */}
          <button type="button" onClick={toggle} disabled={busy} className="focus-ring min-h-[44px] rounded-full text-[13px] font-bold text-brand-deep" data-testid="sub-toggle">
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
